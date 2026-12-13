# المصادقة: تسجيل الحساب والدخول واستعادة كلمة المرور والتحقق من الجلسة
#  - SupabaseAuth: يستخدم Supabase Auth (كلمات المرور مشفرة عندهم)
#  - LocalAuth: للتجربة المحلية بدون Supabase
import time
import uuid
from dataclasses import dataclass
from datetime import datetime, timedelta, timezone

import jwt

from .db import Conflict, MemoryDb, now_iso
from .security import hash_password, verify_password


class AuthError(Exception):
    def __init__(self, message: str, status: int = 400) -> None:
        super().__init__(message)
        self.message, self.status = message, status


@dataclass
class Session:
    user_id: str
    token: str
    refresh_token: str = ""
    needs_confirmation: bool = False


class LocalAuth:
    def __init__(self, db: MemoryDb, secret: str) -> None:
        self.db, self.secret = db, secret
        self.passwords: dict[str, str] = {}      # user_id → hash
        self.refresh: dict[str, str] = {}
        self.recovery: dict[str, str] = {}

    def _issue(self, uid: str) -> Session:
        exp = datetime.now(timezone.utc) + timedelta(hours=12)
        token = jwt.encode({"sub": uid, "exp": exp, "aud": "authenticated"}, self.secret, algorithm="HS256")
        refresh = uuid.uuid4().hex
        self.refresh[refresh] = uid
        return Session(uid, token, refresh)

    def register(self, email: str, password: str, name: str, phone: str) -> Session:
        if self.db.select("users", {"email": email}):
            raise AuthError("This email is already registered", 409)
        uid = str(uuid.uuid4())
        self.db.insert("users", {"id": uid, "email": email, "name": name, "phone": phone})
        self.passwords[uid] = hash_password(password)
        return self._issue(uid)

    def login(self, email: str, password: str) -> Session:
        rows = self.db.select("users", {"email": email})
        if not rows or not verify_password(password, self.passwords.get(rows[0]["id"], "")):
            raise AuthError("Wrong email or password", 401)
        return self._issue(rows[0]["id"])

    def refresh_session(self, refresh_token: str) -> Session:
        uid = self.refresh.pop(refresh_token, None)
        if not uid:
            raise AuthError("Session expired", 401)
        return self._issue(uid)

    def recover(self, email: str) -> None:
        rows = self.db.select("users", {"email": email})
        if rows:  # في الوضع المحلي لا يوجد بريد، فنحتفظ بالرمز للاختبار فقط
            self.recovery[email] = uuid.uuid4().hex

    def verify(self, token: str) -> str:
        try:
            return jwt.decode(token, self.secret, algorithms=["HS256"], audience="authenticated")["sub"]
        except jwt.PyJWTError:
            raise AuthError("Invalid or expired session", 401)

    def update_password(self, token: str, password: str) -> None:
        self.passwords[self.verify(token)] = hash_password(password)

    def delete_user(self, uid: str) -> None:
        self.passwords.pop(uid, None)
        self.db.delete("users", {"id": uid})


class SupabaseAuth:
    def __init__(self, url: str, anon_key: str, service_key: str, client=None) -> None:
        import httpx
        self.url, self.anon, self.service = url, anon_key, service_key
        self.http = client or httpx.Client(timeout=15)
        self.cache: dict[str, tuple[float, str]] = {}   # token → (وقت الانتهاء، uid)

    def _call(self, method: str, path: str, *, key: str | None = None, token: str | None = None, json=None):
        headers = {"apikey": key or self.anon, "Authorization": f"Bearer {token or key or self.anon}"}
        return self.http.request(method, f"{self.url}/auth/v1{path}", json=json, headers=headers)

    @staticmethod
    def _error(resp) -> AuthError:
        try:
            body = resp.json()
            msg = body.get("msg") or body.get("error_description") or body.get("message") or "Request failed"
        except ValueError:
            msg = "Request failed"
        return AuthError(msg, 409 if resp.status_code == 422 and "registered" in msg.lower() else (401 if resp.status_code in (400, 401) else resp.status_code))

    def _session(self, body: dict) -> Session:
        return Session(body["user"]["id"], body["access_token"], body.get("refresh_token", ""))

    def register(self, email, password, name, phone) -> Session:
        resp = self._call("POST", "/signup", json={"email": email, "password": password, "data": {"name": name, "phone": phone}})
        if resp.status_code >= 400:
            raise self._error(resp)
        body = resp.json()
        if "access_token" not in body:   # تأكيد البريد مفعّل في Supabase
            return Session(body.get("id", ""), "", needs_confirmation=True)
        return self._session(body)

    def login(self, email, password) -> Session:
        resp = self._call("POST", "/token?grant_type=password", json={"email": email, "password": password})
        if resp.status_code >= 400:
            raise AuthError("Wrong email or password", 401)
        return self._session(resp.json())

    def refresh_session(self, refresh_token: str) -> Session:
        resp = self._call("POST", "/token?grant_type=refresh_token", json={"refresh_token": refresh_token})
        if resp.status_code >= 400:
            raise AuthError("Session expired", 401)
        return self._session(resp.json())

    def recover(self, email: str) -> None:
        self._call("POST", "/recover", json={"email": email})   # لا نكشف إن كان البريد مسجلاً

    def verify(self, token: str) -> str:
        hit = self.cache.get(token)
        if hit and hit[0] > time.time():
            return hit[1]
        resp = self._call("GET", "/user", token=token)
        if resp.status_code != 200:
            raise AuthError("Invalid or expired session", 401)
        uid = resp.json()["id"]
        self.cache[token] = (time.time() + 60, uid)
        if len(self.cache) > 2000:
            self.cache.clear()
        return uid

    def update_password(self, token: str, password: str) -> None:
        resp = self._call("PUT", "/user", token=token, json={"password": password})
        if resp.status_code >= 400:
            raise self._error(resp)

    def delete_user(self, uid: str) -> None:
        resp = self._call("DELETE", f"/admin/users/{uid}", key=self.service)
        if resp.status_code >= 400:
            raise self._error(resp)
