# منطق الأعمال: كل دالة تستقبل `app` (الاتصالات) و`uid` (صاحب البيانات)
# ملاحظة أمنية: كل استعلام يتضمن user_id، وسياسات RLS في القاعدة تحمي البيانات مرة ثانية.
import hashlib
import hmac
from datetime import datetime, timedelta, timezone

from . import domain, ocr, ocr_parse
from .db import Conflict, now_iso

DEFAULT_SYSTEM = {"grace_minutes": 60, "push_enabled": True, "registration_open": True, "ocr_min_confidence": 55, "announcement": ""}
USER_FIELDS = "id,email,name,phone,avatar,role,is_active,settings,created_at"


class ApiError(Exception):
    def __init__(self, status: int, message: str) -> None:
        super().__init__(message)
        self.status, self.message = status, message


def ms_to_iso(ms: int | None) -> str | None:
    return datetime.fromtimestamp(ms / 1000, timezone.utc).isoformat() if ms else None


def iso_to_ms(value: str | None) -> int | None:
    return int(datetime.fromisoformat(value.replace("Z", "+00:00")).timestamp() * 1000) if value else None


# ---------- إعدادات النظام ----------
def system_settings(app) -> dict:
    out = dict(DEFAULT_SYSTEM)
    for row in app.admin_db.select("system_settings"):
        out[row["key"]] = row["value"]
    return out


def save_system_settings(app, values: dict) -> dict:
    for key, value in values.items():
        app.admin_db.upsert("system_settings", {"key": key, "value": value, "updated_at": now_iso()})
    return system_settings(app)


# ---------- الحساب ----------
def public_user(row: dict) -> dict:
    s = row.get("settings") or {}
    return {"id": row["id"], "email": row["email"], "name": row["name"], "phone": row.get("phone", ""), "avatar": row.get("avatar", ""), "role": row.get("role", "user"), "settings": s}


def snapshot(db, uid: str, days: int = 400) -> dict:
    """كل بيانات المستخدم دفعة واحدة بالشكل الذي يفهمه التطبيق."""
    user = db.select("users", {"id": uid})
    if not user:
        raise ApiError(404, "User not found")
    return {"user": public_user(user[0]), "medications": list_medications(db, uid), "records": list_records(db, uid, days)}


def update_profile(db, uid: str, data: dict) -> dict:
    patch = {k: v for k, v in data.items() if v is not None}
    if patch:
        db.update("users", {"id": uid}, patch)
    return public_user(db.select("users", {"id": uid})[0])


def update_settings(db, uid: str, settings: dict) -> dict:
    db.update("users", {"id": uid}, {"settings": settings})
    return settings


# ---------- الأدوية ----------
def _row_to_med(row: dict, times: list[str]) -> dict:
    return {"id": row["id"], "name": row["name"], "dose": row["dose"], "form": row["form"], "status": row["status"], "color": row["color"],
            "times": sorted(times), "startDate": row["start_date"], "endDate": row.get("end_date") or "", "notes": row.get("notes", ""),
            "createdAt": iso_to_ms(row["created_at"]), "pauses": row.get("pauses") or []}


def list_medications(db, uid: str) -> list[dict]:
    meds = db.select("medications", {"user_id": uid}, order="created_at.asc")
    sched: dict[str, list[str]] = {}
    for s in db.select("medication_schedules", {"user_id": uid}):
        sched.setdefault(s["medication_id"], []).append(s["time_of_day"])
    return [_row_to_med(m, sched.get(m["id"], [])) for m in meds]


def save_medication(db, uid: str, med: dict) -> dict:
    if med["endDate"] and med["endDate"] < med["startDate"]:
        raise ApiError(422, "End date must be after start date")
    existing = db.select("medications", {"id": med["id"]})
    if existing and existing[0]["user_id"] != uid:       # معرّف يخص مستخدماً آخر
        raise ApiError(404, "Medication not found")
    created_ms = existing and iso_to_ms(existing[0]["created_at"]) or min(med["createdAt"] or int(datetime.now().timestamp() * 1000), int((datetime.now(timezone.utc) + timedelta(days=1)).timestamp() * 1000))
    row = {"id": med["id"], "user_id": uid, "name": med["name"].strip(), "dose": med["dose"].strip(), "form": med["form"], "status": med["status"], "color": med["color"],
           "start_date": med["startDate"], "end_date": med["endDate"] or None, "notes": med["notes"], "pauses": med["pauses"], "created_at": ms_to_iso(created_ms)}
    saved = db.upsert("medications", row)
    # نستبدل مواعيد الجرعات بالقائمة الجديدة
    db.delete("medication_schedules", {"medication_id": med["id"], "user_id": uid})
    for t in med["times"]:
        db.insert("medication_schedules", {"medication_id": med["id"], "user_id": uid, "time_of_day": t})
    return _row_to_med(saved, med["times"])


def set_medication_status(db, uid: str, med_id: str, status: str) -> dict:
    rows = db.select("medications", {"id": med_id, "user_id": uid})
    if not rows:
        raise ApiError(404, "Medication not found")
    now_ms = int(datetime.now().timestamp() * 1000)
    active = status in domain.ACTIVE
    pauses = list(rows[0].get("pauses") or [])
    open_pause = any(p.get("to") is None for p in pauses)
    if active and open_pause:
        pauses = [p if p.get("to") is not None else {**p, "to": now_ms} for p in pauses]
    elif not active and not open_pause:
        pauses.append({"from": now_ms})
    db.update("medications", {"id": med_id, "user_id": uid}, {"status": status, "pauses": pauses})
    return next(m for m in list_medications(db, uid) if m["id"] == med_id)


def delete_medication(db, uid: str, med_id: str) -> None:
    if not db.delete("medications", {"id": med_id, "user_id": uid}):
        raise ApiError(404, "Medication not found")


# ---------- سجل الجرعات ----------
def _key(row: dict) -> str:
    return f"{row['medication_id']}|{row['dose_date']}|{row['dose_time']}"


def list_records(db, uid: str, days: int = 400) -> dict:
    since = (datetime.now(timezone.utc) - timedelta(days=days)).date().isoformat()
    rows = db.select("dose_records", {"user_id": uid, "dose_date": ("gte", since)})
    return {_key(r): {"status": r["status"], "note": r.get("note", ""), "takenAt": iso_to_ms(r.get("taken_at")), "snoozeUntil": iso_to_ms(r.get("snooze_until"))} for r in rows}


def save_dose(db, uid: str, d: dict) -> dict:
    if not db.select("medications", {"id": d["medicationId"], "user_id": uid}):
        raise ApiError(404, "Medication not found")
    row = {"user_id": uid, "medication_id": d["medicationId"], "dose_date": d["date"], "dose_time": d["time"], "status": d["status"], "note": d["note"],
           "taken_at": ms_to_iso(d["takenAt"]) if d["status"] == "taken" else None, "snooze_until": ms_to_iso(d["snoozeUntil"]), "source": "user", "updated_at": now_iso()}
    saved = db.upsert("dose_records", row)
    # نسجل استجابة المستخدم على الإشعارات المرتبطة بهذه الجرعة
    response = d["status"] or ("snoozed" if d["snoozeUntil"] else None)
    if response:
        for rem in db.select("reminder_history", {"user_id": uid, "medication_id": d["medicationId"], "dose_date": d["date"], "dose_time": d["time"]}):
            if not rem.get("response") or response != "snoozed":
                db.update("reminder_history", {"id": rem["id"]}, {"response": response, "responded_at": now_iso()})
    return {"status": saved["status"], "note": saved["note"], "takenAt": iso_to_ms(saved.get("taken_at")), "snoozeUntil": iso_to_ms(saved.get("snooze_until"))}


# ---------- التعرف على الأدوية ----------
def catalog_map(db) -> dict[str, str]:
    return {r["name"]: r.get("name_ar", "") for r in db.select("drug_catalog", {"active": True})}


def run_ocr(app, db, uid: str, image: bytes, lang: str) -> dict:
    if lang not in ("ara+eng", "eng", "ara"):
        raise ApiError(422, "Unsupported language")
    try:
        result = ocr.read_image(image, lang)
    except ValueError:
        raise ApiError(413, "Image too large")
    except Exception as exc:  # noqa: BLE001  الصورة تالفة أو Tesseract غير مثبت
        raise ApiError(422, "Could not read the image") from exc
    parsed = ocr_parse.parse_medicine(result["text"], catalog_map(app.admin_db))
    quality, warnings = ocr.assess(result["confidence"], parsed, result["text"], int(system_settings(app)["ocr_min_confidence"]))
    saved = db.insert("ocr_results", {"user_id": uid, "raw_text": result["text"][:4000], "parsed": parsed, "confidence": result["confidence"], "quality": quality, "language": lang})
    return {"id": saved["id"], "text": result["text"], "name": parsed["name"], "dose": parsed["dose"], "form": parsed["form"], "confidence": result["confidence"], "quality": quality, "warnings": warnings}


def confirm_ocr(db, uid: str, ocr_id: str, data: dict) -> dict:
    # التأكيد صريح من المستخدم: لا يُحفظ شيء تلقائياً من نتيجة القراءة
    rows = db.update("ocr_results", {"id": ocr_id, "user_id": uid}, {"confirmed": True, "confirmed_data": {"name": data["name"], "dose": data["dose"], "form": data["form"]}, "medication_id": data.get("medicationId")})
    if not rows:
        raise ApiError(404, "OCR result not found")
    return {"ok": True}


# ---------- الإشعارات ----------
def subscribe_push(db, uid: str, data: dict) -> None:
    db.upsert("push_subscriptions", {"user_id": uid, "endpoint": data["endpoint"], "p256dh": data["keys"]["p256dh"], "auth": data["keys"]["auth"], "tz": data["tz"]})


def unsubscribe_push(db, uid: str, endpoint: str) -> None:
    db.delete("push_subscriptions", {"user_id": uid, "endpoint": endpoint})


def my_reminders(db, uid: str, limit: int = 100) -> list[dict]:
    return db.select("reminder_history", {"user_id": uid}, cols="id,medication_id,dose_date,dose_time,kind,status,sent_at,response", order="sent_at.desc", limit=limit)


# ---------- لوحة المسؤول: تجميعات بدون كشف بيانات طبية شخصية ----------
def pseudo(app, uid: str) -> str:
    """معرّف مستعار ثابت للمستخدم (لا يمكن عكسه) يظهر للمسؤول في شاشات المتابعة."""
    return "U-" + hmac.new(app.settings.local_jwt_secret.encode() or b"k", uid.encode(), hashlib.sha256).hexdigest()[:8].upper()


def admin_stats(app) -> dict:
    db = app.admin_db
    users = db.select("users", cols="id,role,is_active,created_at")
    meds = db.select("medications", cols="status")
    recs = db.select("dose_records", cols="status,dose_date")
    rem = db.select("reminder_history", cols="status,response")
    week_ago = (datetime.now(timezone.utc) - timedelta(days=7)).isoformat()
    return {
        "users": {"total": len(users), "active": sum(u["is_active"] for u in users), "admins": sum(u["role"] == "admin" for u in users), "new_7d": sum(1 for u in users if u["created_at"] >= week_ago)},
        "medications": {"total": len(meds), "active": sum(m["status"] in domain.ACTIVE for m in meds), "stopped": sum(m["status"] in ("stopped", "completed", "paused") for m in meds)},
        "adherence": domain.counts(recs),
        "reminders": {"total": len(rem), "sent": sum(r["status"] == "sent" for r in rem), "failed": sum(r["status"] == "failed" for r in rem), "responded": sum(1 for r in rem if r.get("response"))},
        "series": domain.adherence_series([r for r in recs if r["dose_date"] >= (datetime.now(timezone.utc) - timedelta(days=14)).date().isoformat()], "daily"),
    }


def admin_users(app) -> list[dict]:
    # بيانات الحساب اللازمة للإدارة فقط. لا أدوية ولا ملاحظات ولا سجلات جرعات.
    db = app.admin_db
    meds, recs = {}, {}
    for m in db.select("medications", cols="user_id"):
        meds[m["user_id"]] = meds.get(m["user_id"], 0) + 1
    for r in db.select("dose_records", cols="user_id,status"):
        recs.setdefault(r["user_id"], []).append(r)
    return [{"id": u["id"], "email": u["email"], "name": u["name"], "role": u["role"], "is_active": u["is_active"], "created_at": u["created_at"],
             "medications": meds.get(u["id"], 0), "adherence": domain.counts(recs.get(u["id"], []))["rate"]} for u in db.select("users", cols="id,email,name,role,is_active,created_at", order="created_at.desc")]


def admin_patch_user(app, actor: str, target: str, patch: dict) -> dict:
    if target == actor and (patch.get("is_active") is False or patch.get("role") == "user"):
        raise ApiError(400, "You cannot disable or demote yourself")
    clean = {k: v for k, v in patch.items() if v is not None}
    rows = app.admin_db.update("users", {"id": target}, clean)
    if not rows:
        raise ApiError(404, "User not found")
    return {"id": target, **clean}


def admin_delete_user(app, actor: str, target: str) -> None:
    if target == actor:
        raise ApiError(400, "You cannot delete yourself")
    if not app.admin_db.select("users", {"id": target}):
        raise ApiError(404, "User not found")
    app.auth.delete_user(target)
    app.admin_db.delete("users", {"id": target})   # يضمن الحذف أيضاً في الوضع المحلي


def admin_medications(app) -> dict:
    """دليل الأدوية + أكثر الأدوية استخداماً (مجمّعة حسب الاسم بدون ربطها بمستخدمين)."""
    db = app.admin_db
    usage: dict[str, dict] = {}
    for m in db.select("medications", cols="name,status,user_id"):
        key = m["name"].strip().lower()
        e = usage.setdefault(key, {"name": m["name"].strip(), "users": set(), "active": 0, "total": 0})
        e["users"].add(m["user_id"])
        e["total"] += 1
        e["active"] += m["status"] in domain.ACTIVE
    top = sorted(({"name": e["name"], "users": len(e["users"]), "active": e["active"], "total": e["total"]} for e in usage.values()), key=lambda x: -x["total"])[:50]
    return {"catalog": db.select("drug_catalog", order="name.asc"), "usage": top}


def admin_monitoring(app, days: int) -> dict:
    db = app.admin_db
    since = (datetime.now(timezone.utc) - timedelta(days=days)).date().isoformat()
    rows = db.select("dose_records", {"dose_date": ("gte", since)}, cols="user_id,dose_date,dose_time,status,source,updated_at")
    meds = {m["id"]: m for m in db.select("medications", cols="id,form,status")}
    recent = sorted(rows, key=lambda r: r.get("updated_at") or "", reverse=True)[:100]
    return {"totals": domain.counts(rows), "auto_missed": sum(r["source"] == "auto" for r in rows), "by_status": {k: sum(1 for r in rows if r["status"] == k) for k in ("taken", "missed", "skipped")},
            "recent": [{"user": pseudo(app, r["user_id"]), "date": r["dose_date"], "time": r["dose_time"], "status": r["status"], "source": r["source"]} for r in recent], "series": domain.adherence_series(rows, "daily")}


def admin_adherence(app, period: str, days: int) -> list[dict]:
    since = (datetime.now(timezone.utc) - timedelta(days=days)).date().isoformat()
    return domain.adherence_series(app.admin_db.select("dose_records", {"dose_date": ("gte", since)}, cols="dose_date,status"), period)


def admin_reminders(app, limit: int = 200) -> dict:
    db = app.admin_db
    rows = db.select("reminder_history", cols="user_id,dose_date,dose_time,kind,status,error,sent_at,response", order="sent_at.desc", limit=limit)
    for r in rows:
        r["user"] = pseudo(app, r.pop("user_id"))
    allrows = db.select("reminder_history", cols="status,response")
    return {"summary": {"total": len(allrows), "sent": sum(r["status"] == "sent" for r in allrows), "failed": sum(r["status"] == "failed" for r in allrows),
                        "no_subscription": sum(r["status"] == "no_subscription" for r in allrows), "responded": sum(1 for r in allrows if r.get("response"))},
            "subscriptions": len(db.select("push_subscriptions", cols="id")), "items": rows}


def admin_save_catalog(app, data: dict, item_id: str | None = None) -> dict:
    db = app.admin_db
    if item_id:
        rows = db.update("drug_catalog", {"id": item_id}, data)
        if not rows:
            raise ApiError(404, "Not found")
        return rows[0]
    try:
        return db.insert("drug_catalog", data)
    except Conflict:
        raise ApiError(409, "Drug already exists")


def admin_delete_catalog(app, item_id: str) -> None:
    if not app.admin_db.delete("drug_catalog", {"id": item_id}):
        raise ApiError(404, "Not found")
