# طبقة الوصول إلى البيانات: واجهة واحدة لها تنفيذان
#  - MemoryDb: تخزين مؤقت في الذاكرة للتجربة والاختبارات
#  - PostgrestDb: قاعدة Supabase الحقيقية عبر واجهة PostgREST
# باقي الكود لا يعرف أيهما يستخدم.
import threading
import uuid
from datetime import datetime, timezone
from typing import Any

# مرشح بسيط: قيمة عادية تعني "يساوي"، أو ('gte', v) / ('lte', v) / ('in', [..]) / ('neq', v)
Filters = dict[str, Any]


class DbError(Exception):
    """خطأ عام في قاعدة البيانات."""


class Conflict(DbError):
    """محاولة إدخال صف مكرر."""


def now_iso() -> str:
    return datetime.now(timezone.utc).isoformat()


def _op(value: Any) -> tuple[str, Any]:
    return value if isinstance(value, tuple) else ("eq", value)


# المفاتيح الفريدة لكل جدول (تقابل قيود unique في SQL)
UNIQUE = {
    "users": ("id",), "medications": ("id",), "dose_records": ("user_id", "medication_id", "dose_date", "dose_time"),
    "medication_schedules": ("medication_id", "time_of_day"), "reminder_history": ("user_id", "medication_id", "dose_date", "dose_time", "kind"),
    "push_subscriptions": ("endpoint",), "system_settings": ("key",), "drug_catalog": ("name",), "ocr_results": ("id",),
}
# الحذف المتسلسل (on delete cascade)
CASCADE = {
    "users": [("medications", "user_id"), ("medication_schedules", "user_id"), ("dose_records", "user_id"), ("reminder_history", "user_id"), ("ocr_results", "user_id"), ("push_subscriptions", "user_id")],
    "medications": [("medication_schedules", "medication_id"), ("dose_records", "medication_id"), ("reminder_history", "medication_id")],
}
DEFAULTS = {
    "users": {"role": "user", "is_active": True, "settings": {}, "name": "", "phone": "", "avatar": ""},
    "dose_records": {"source": "user", "note": "", "status": None, "taken_at": None, "snooze_until": None},
    "reminder_history": {"channel": "push", "status": "pending", "error": "", "response": None, "responded_at": None},
    "ocr_results": {"confirmed": False, "confirmed_data": None, "medication_id": None},
    "drug_catalog": {"name_ar": "", "forms": [], "strengths": [], "active": True},
}


class MemoryDb:
    def __init__(self) -> None:
        self.tables: dict[str, list[dict]] = {}
        self.lock = threading.RLock()

    def scoped(self, token: str | None = None) -> "MemoryDb":
        return self

    @staticmethod
    def _match(row: dict, filters: Filters) -> bool:
        for key, raw in filters.items():
            op, val = _op(raw)
            cur = row.get(key)
            if op == "eq" and cur != val: return False
            if op == "neq" and cur == val: return False
            if op == "in" and cur not in val: return False
            if op == "gte" and (cur is None or cur < val): return False
            if op == "lte" and (cur is None or cur > val): return False
        return True

    def select(self, table: str, filters: Filters | None = None, cols: str | None = None, order: str | None = None, limit: int | None = None) -> list[dict]:
        with self.lock:
            rows = [dict(r) for r in self.tables.get(table, []) if self._match(r, filters or {})]
        if order:
            # الصيغة: "col.asc" أو "col.desc"
            col, _, direction = order.partition(".")
            rows.sort(key=lambda r: (r.get(col) is None, r.get(col)), reverse=direction == "desc")
        if limit is not None:
            rows = rows[:limit]
        if cols and cols != "*":
            keep = [c.strip() for c in cols.split(",")]
            rows = [{k: r.get(k) for k in keep} for r in rows]
        return rows

    def _prepare(self, table: str, row: dict) -> dict:
        row = {**DEFAULTS.get(table, {}), **row}
        if table not in ("system_settings",) and "id" not in row and table != "users":
            row["id"] = str(uuid.uuid4())
        if "created_at" not in row and table != "system_settings":
            row["created_at"] = now_iso()
        return row

    def _find(self, table: str, row: dict) -> dict | None:
        keys = UNIQUE.get(table)
        if not keys:
            return None
        for r in self.tables.get(table, []):
            if all(r.get(k) == row.get(k) for k in keys):
                return r
        return None

    def insert(self, table: str, row: dict) -> dict:
        with self.lock:
            row = self._prepare(table, row)
            if self._find(table, row) is not None:
                raise Conflict(f"duplicate in {table}")
            self.tables.setdefault(table, []).append(row)
            return dict(row)

    def upsert(self, table: str, row: dict) -> dict:
        with self.lock:
            existing = self._find(table, row)
            if existing is not None:
                existing.update(row)
                return dict(existing)
            return self.insert(table, row)

    def update(self, table: str, filters: Filters, patch: dict) -> list[dict]:
        with self.lock:
            hit = [r for r in self.tables.get(table, []) if self._match(r, filters)]
            for r in hit:
                r.update(patch)
            return [dict(r) for r in hit]

    def delete(self, table: str, filters: Filters) -> int:
        with self.lock:
            rows = self.tables.get(table, [])
            gone = [r for r in rows if self._match(r, filters)]
            self.tables[table] = [r for r in rows if r not in gone]
            for r in gone:
                for child, fk in CASCADE.get(table, []):
                    self.delete(child, {fk: r["id"]})
            return len(gone)


class PostgrestDb:
    """يتصل بـ Supabase عبر REST. إن أُعطي token يعمل بصلاحيات المستخدم فتُطبَّق سياسات RLS."""

    def __init__(self, url: str, key: str, token: str | None = None, client=None) -> None:
        import httpx
        self.base = f"{url}/rest/v1"
        self.key = key
        self.token = token or key
        self.http = client or httpx.Client(timeout=15)

    def scoped(self, token: str | None = None, anon_key: str | None = None) -> "PostgrestDb":
        # نسخة تستخدم مفتاح anon وجلسة المستخدم، فتمنعه سياسات RLS من رؤية بيانات غيره
        return PostgrestDb(self.base.removesuffix("/rest/v1"), anon_key or self.key, token, self.http)

    def _headers(self, prefer: str | None = None) -> dict:
        h = {"apikey": self.key, "Authorization": f"Bearer {self.token}", "Content-Type": "application/json"}
        if prefer:
            h["Prefer"] = prefer
        return h

    @staticmethod
    def _params(filters: Filters | None) -> dict:
        params: dict[str, str] = {}
        for key, raw in (filters or {}).items():
            op, val = _op(raw)
            params[key] = f"in.({','.join(map(str, val))})" if op == "in" else f"{op}.{val if val is not None else 'null'}"
        return params

    def _send(self, method: str, table: str, params: dict | None = None, json: Any = None, prefer: str | None = None) -> list[dict]:
        resp = self.http.request(method, f"{self.base}/{table}", params=params, json=json, headers=self._headers(prefer))
        if resp.status_code == 409:
            raise Conflict(resp.text)
        if resp.status_code >= 400:
            raise DbError(f"{resp.status_code}: {resp.text[:300]}")
        return resp.json() if resp.content else []

    def select(self, table, filters=None, cols=None, order=None, limit=None):
        params = self._params(filters)
        params["select"] = cols or "*"
        if order: params["order"] = order
        if limit is not None: params["limit"] = str(limit)
        return self._send("GET", table, params)

    def insert(self, table, row):
        return self._send("POST", table, json=row, prefer="return=representation")[0]

    def upsert(self, table, row):
        keys = ",".join(UNIQUE.get(table, ("id",)))
        return self._send("POST", table, {"on_conflict": keys}, row, "resolution=merge-duplicates,return=representation")[0]

    def update(self, table, filters, patch):
        return self._send("PATCH", table, self._params(filters), patch, "return=representation")

    def delete(self, table, filters):
        return len(self._send("DELETE", table, self._params(filters), prefer="return=representation"))
