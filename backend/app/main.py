# نقطة تشغيل FastAPI: المسارات رقيقة وتستدعي services.py / reminders.py (المنطق المختبَر)
import asyncio
import hmac
from contextlib import asynccontextmanager

from fastapi import Depends, FastAPI, File, Form, Header, HTTPException, Request, UploadFile
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse, PlainTextResponse

from . import reminders, schemas, services
from .auth import AuthError
from .config import Settings
from .context import build_app
from .security import RateLimiter
from .services import ApiError

limiter = RateLimiter(limit=20, window=60)


def create_app(settings: Settings | None = None) -> FastAPI:
    settings = settings or Settings.from_env()
    ctx = build_app(settings)

    @asynccontextmanager
    async def lifespan(_: FastAPI):
        task = None
        if settings.scheduler == "inprocess":
            async def loop():
                while True:
                    await asyncio.sleep(60)
                    try:
                        await asyncio.to_thread(reminders.tick, ctx)
                    except Exception as exc:  # noqa: BLE001  لا نوقف الحلقة بسبب خطأ عابر
                        print("tick failed:", exc)
            task = asyncio.create_task(loop())
        yield
        if task:
            task.cancel()

    app = FastAPI(title="MediReminder API", lifespan=lifespan)
    app.state.ctx = ctx
    app.add_middleware(CORSMiddleware, allow_origins=settings.cors_origins, allow_methods=["*"], allow_headers=["*"])

    @app.middleware("http")
    async def security_headers(request: Request, call_next):
        resp = await call_next(request)
        resp.headers.update({"X-Content-Type-Options": "nosniff", "X-Frame-Options": "DENY", "Referrer-Policy": "no-referrer",
                             "Strict-Transport-Security": "max-age=31536000; includeSubDomains", "Cache-Control": "no-store"})
        return resp

    @app.exception_handler(ApiError)
    async def api_error(_: Request, e: ApiError):
        return JSONResponse({"detail": e.message}, status_code=e.status)

    @app.exception_handler(AuthError)
    async def auth_error(_: Request, e: AuthError):
        return JSONResponse({"detail": e.message}, status_code=e.status)

    # ---------- التبعيات ----------
    def token_of(authorization: str = Header(default="")) -> str:
        if not authorization.lower().startswith("bearer "):
            raise HTTPException(401, "Not authenticated")
        return authorization[7:].strip()

    def current(token: str = Depends(token_of)) -> dict:
        try:
            uid = ctx.auth.verify(token)
        except AuthError:
            raise HTTPException(401, "Invalid or expired session")
        rows = ctx.admin_db.select("users", {"id": uid}, cols="id,role,is_active")
        if not rows or not rows[0]["is_active"]:
            raise HTTPException(403, "Account disabled")
        return {"id": uid, "role": rows[0]["role"], "db": ctx.user_db(token), "token": token}

    def admin(u: dict = Depends(current)) -> dict:
        if u["role"] != "admin":     # الدور يؤخذ من قاعدة البيانات لا من محتوى التوكن
            raise HTTPException(403, "Admin only")
        return u

    def throttle(request: Request) -> None:
        if not limiter.allow(request.client.host if request.client else "x"):
            raise HTTPException(429, "Too many attempts, try again later")

    def session_out(s) -> dict:
        return {"token": s.token, "refreshToken": s.refresh_token, "needsConfirmation": s.needs_confirmation, "userId": s.user_id}

    api = "/api"

    @app.get("/health")
    def health():
        return {"ok": True, "storage": settings.storage}

    # ---------- المصادقة ----------
    @app.post(f"{api}/auth/register")
    def register(body: schemas.RegisterIn, _: None = Depends(throttle)):
        if not services.system_settings(ctx)["registration_open"]:
            raise ApiError(403, "Registration is closed")
        return session_out(ctx.auth.register(body.email, body.password, body.name, body.phone))

    @app.post(f"{api}/auth/login")
    def login(body: schemas.LoginIn, _: None = Depends(throttle)):
        return session_out(ctx.auth.login(body.email, body.password))

    @app.post(f"{api}/auth/refresh")
    def refresh(body: schemas.RefreshIn, _: None = Depends(throttle)):
        return session_out(ctx.auth.refresh_session(body.refreshToken))

    @app.post(f"{api}/auth/recover")
    def recover(body: schemas.RecoverIn, _: None = Depends(throttle)):
        try:
            ctx.auth.recover(body.email)
        except AuthError:
            pass                      # نفس الرد دائماً حتى لا نكشف الحسابات الموجودة
        return {"ok": True}

    @app.post(f"{api}/auth/logout")
    def logout(_: dict = Depends(current)):
        return {"ok": True}           # الجلسة تُحذف في المتصفح وتنتهي صلاحية التوكن

    # ---------- حسابي ----------
    @app.get(f"{api}/me/snapshot")
    def snapshot(u: dict = Depends(current)):
        return services.snapshot(u["db"], u["id"])

    @app.patch(f"{api}/me")
    def patch_me(body: schemas.ProfileIn, u: dict = Depends(current)):
        return services.update_profile(u["db"], u["id"], body.model_dump())

    @app.put(f"{api}/me/settings")
    def put_settings(body: schemas.SettingsIn, u: dict = Depends(current)):
        return services.update_settings(u["db"], u["id"], body.model_dump())

    @app.post(f"{api}/me/password")
    def password(body: schemas.PasswordIn, u: dict = Depends(current)):
        ctx.auth.update_password(u["token"], body.password)
        return {"ok": True}

    @app.delete(f"{api}/me")
    def delete_me(u: dict = Depends(current)):
        ctx.auth.delete_user(u["id"])
        ctx.admin_db.delete("users", {"id": u["id"]})
        return {"ok": True}

    # ---------- الأدوية والجرعات ----------
    @app.put(api + "/medications/{med_id}")
    def put_med(med_id: str, body: schemas.MedicationIn, u: dict = Depends(current)):
        if body.id != med_id:
            raise ApiError(422, "id mismatch")
        return services.save_medication(u["db"], u["id"], body.model_dump())

    @app.patch(api + "/medications/{med_id}/status")
    def med_status(med_id: str, body: schemas.StatusIn, u: dict = Depends(current)):
        return services.set_medication_status(u["db"], u["id"], med_id, body.status)

    @app.delete(api + "/medications/{med_id}")
    def del_med(med_id: str, u: dict = Depends(current)):
        services.delete_medication(u["db"], u["id"], med_id)
        return {"ok": True}

    @app.put(f"{api}/doses")
    def put_dose(body: schemas.DoseIn, u: dict = Depends(current)):
        return services.save_dose(u["db"], u["id"], body.model_dump())

    @app.get(f"{api}/doses")
    def get_doses(days: int = 90, u: dict = Depends(current)):
        return services.list_records(u["db"], u["id"], min(max(days, 1), 800))

    # ---------- OCR ----------
    @app.post(f"{api}/ocr")
    async def ocr_endpoint(image: UploadFile = File(...), lang: str = Form("ara+eng"), u: dict = Depends(current)):
        if not (image.content_type or "").startswith("image/"):
            raise ApiError(415, "Only images are accepted")
        data = await image.read(8 * 1024 * 1024 + 1)
        return await asyncio.to_thread(services.run_ocr, ctx, u["db"], u["id"], data, lang)

    @app.post(api + "/ocr/{ocr_id}/confirm")
    def ocr_confirm(ocr_id: str, body: schemas.OcrConfirmIn, u: dict = Depends(current)):
        return services.confirm_ocr(u["db"], u["id"], ocr_id, body.model_dump())

    @app.get(f"{api}/catalog")
    def catalog(_: dict = Depends(current)):
        return services.catalog_map(ctx.admin_db)

    # ---------- الإشعارات ----------
    @app.get(f"{api}/push/public-key")
    def public_key():
        return {"key": settings.vapid_public_key, "enabled": bool(settings.vapid_public_key and ctx.pusher.enabled)}

    @app.post(f"{api}/push/subscribe")
    def subscribe(body: schemas.PushSubscribeIn, u: dict = Depends(current)):
        services.subscribe_push(u["db"], u["id"], body.model_dump())
        return {"ok": True}

    @app.delete(f"{api}/push/subscribe")
    def unsubscribe(body: schemas.PushUnsubscribeIn, u: dict = Depends(current)):
        services.unsubscribe_push(u["db"], u["id"], body.endpoint)
        return {"ok": True}

    @app.get(f"{api}/reminders")
    def my_reminders(u: dict = Depends(current)):
        return services.my_reminders(u["db"], u["id"])

    # ---------- لوحة المسؤول ----------
    @app.get(f"{api}/admin/stats")
    def a_stats(_: dict = Depends(admin)):
        return services.admin_stats(ctx)

    @app.get(f"{api}/admin/users")
    def a_users(_: dict = Depends(admin)):
        return services.admin_users(ctx)

    @app.patch(api + "/admin/users/{uid}")
    def a_user_patch(uid: str, body: schemas.AdminUserPatch, a: dict = Depends(admin)):
        return services.admin_patch_user(ctx, a["id"], uid, body.model_dump())

    @app.delete(api + "/admin/users/{uid}")
    def a_user_delete(uid: str, a: dict = Depends(admin)):
        services.admin_delete_user(ctx, a["id"], uid)
        return {"ok": True}

    @app.get(f"{api}/admin/medications")
    def a_meds(_: dict = Depends(admin)):
        return services.admin_medications(ctx)

    @app.get(f"{api}/admin/monitoring")
    def a_monitor(days: int = 14, _: dict = Depends(admin)):
        return services.admin_monitoring(ctx, min(max(days, 1), 365))

    @app.get(f"{api}/admin/reports/adherence")
    def a_adherence(period: str = "daily", days: int = 30, _: dict = Depends(admin)):
        if period not in ("daily", "weekly", "monthly"):
            raise ApiError(422, "Invalid period")
        return services.admin_adherence(ctx, period, min(max(days, 1), 400))

    @app.get(f"{api}/admin/reports/adherence.csv")
    def a_adherence_csv(period: str = "daily", days: int = 30, _: dict = Depends(admin)):
        rows = services.admin_adherence(ctx, period, min(max(days, 1), 400))
        keys = ["period", "taken", "missed", "skipped", "total", "rate"]
        lines = [",".join(keys)] + [",".join(str(r.get(k, "")) for k in keys) for r in rows]
        return PlainTextResponse("﻿" + "\n".join(lines), media_type="text/csv")

    @app.get(f"{api}/admin/reminders")
    def a_reminders(_: dict = Depends(admin)):
        return services.admin_reminders(ctx)

    @app.post(f"{api}/admin/catalog")
    def a_cat_add(body: schemas.CatalogIn, _: dict = Depends(admin)):
        return services.admin_save_catalog(ctx, body.model_dump())

    @app.put(api + "/admin/catalog/{item_id}")
    def a_cat_put(item_id: str, body: schemas.CatalogIn, _: dict = Depends(admin)):
        return services.admin_save_catalog(ctx, body.model_dump(), item_id)

    @app.delete(api + "/admin/catalog/{item_id}")
    def a_cat_del(item_id: str, _: dict = Depends(admin)):
        services.admin_delete_catalog(ctx, item_id)
        return {"ok": True}

    @app.get(f"{api}/admin/settings")
    def a_settings(_: dict = Depends(admin)):
        return services.system_settings(ctx)

    @app.put(f"{api}/admin/settings")
    def a_settings_put(body: schemas.SystemSettingsIn, _: dict = Depends(admin)):
        return services.save_system_settings(ctx, body.model_dump())

    # ---------- الجدولة الخارجية ----------
    @app.post("/internal/tick")
    def tick(x_cron_secret: str = Header(default="")):
        if not settings.cron_secret or not hmac.compare_digest(x_cron_secret, settings.cron_secret):
            raise HTTPException(403, "Forbidden")
        return reminders.tick(ctx)

    return app


app = None  # يُنشأ عبر: uvicorn app.main:create_app --factory
