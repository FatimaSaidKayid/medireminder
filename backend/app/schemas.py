# نماذج البيانات المستقبَلة من التطبيق (تتحقق من المدخلات قبل أي معالجة)
import re
from typing import Literal

from pydantic import BaseModel, Field, field_validator

EMAIL = re.compile(r"^[^@\s]+@[^@\s]+\.[^@\s]+$")
TIME = re.compile(r"^([01]\d|2[0-3]):[0-5]\d$")
DATE = re.compile(r"^\d{4}-\d{2}-\d{2}$")


def _email(v: str) -> str:
    v = v.strip().lower()
    if not EMAIL.match(v) or len(v) > 254:
        raise ValueError("invalid email")
    return v


class RegisterIn(BaseModel):
    email: str
    password: str = Field(min_length=8, max_length=128)
    name: str = Field(min_length=1, max_length=80)
    phone: str = Field(default="", max_length=30)
    _e = field_validator("email")(_email)


class LoginIn(BaseModel):
    email: str
    password: str = Field(min_length=1, max_length=128)
    _e = field_validator("email")(_email)


class RecoverIn(BaseModel):
    email: str
    _e = field_validator("email")(_email)


class RefreshIn(BaseModel):
    refresh_token: str = Field(min_length=10, max_length=500)


class PasswordIn(BaseModel):
    password: str = Field(min_length=8, max_length=128)


class ProfileIn(BaseModel):
    name: str | None = Field(default=None, min_length=1, max_length=80)
    phone: str | None = Field(default=None, max_length=30)
    avatar: str | None = Field(default=None, max_length=120_000)   # صورة مصغرة بصيغة data URL


class SettingsIn(BaseModel):
    lang: Literal["ar", "en"] = "ar"
    timeZone: str = Field(default="", max_length=64)
    deviceTimeZone: str = Field(default="", max_length=64)
    dateFormat: Literal["DD/MM/YYYY", "MM/DD/YYYY", "YYYY-MM-DD"] = "DD/MM/YYYY"
    reminders: bool = True
    sound: bool = True
    missedAlerts: bool = True
    tips: bool = False


class MedicationIn(BaseModel):
    id: str = Field(pattern=r"^[0-9a-fA-F-]{36}$")
    name: str = Field(min_length=1, max_length=120)
    dose: str = Field(min_length=1, max_length=60)
    form: Literal["tablet", "capsule", "syrup", "injection"] = "tablet"
    status: Literal["ongoing", "progress", "paused", "stopped", "completed"] = "ongoing"
    color: str = Field(default="blue", max_length=12)
    times: list[str] = Field(min_length=1, max_length=12)
    startDate: str
    endDate: str = ""
    notes: str = Field(default="", max_length=500)
    createdAt: int = 0
    pauses: list[dict] = Field(default_factory=list, max_length=200)

    @field_validator("times")
    @classmethod
    def _times(cls, v: list[str]) -> list[str]:
        if not all(TIME.match(t) for t in v):
            raise ValueError("times must be HH:MM")
        return sorted(set(v))

    @field_validator("startDate")
    @classmethod
    def _start(cls, v: str) -> str:
        if not DATE.match(v):
            raise ValueError("invalid date")
        return v

    @field_validator("endDate")
    @classmethod
    def _end(cls, v: str) -> str:
        if v and not DATE.match(v):
            raise ValueError("invalid date")
        return v

    @field_validator("pauses")
    @classmethod
    def _pauses(cls, v: list[dict]) -> list[dict]:
        # نقبل رقمين فقط في كل فترة إيقاف حتى لا يخزن المستخدم بيانات عشوائية
        return [{k: int(p[k]) for k in ("from", "to") if p.get(k) is not None} for p in v if "from" in p]


class StatusIn(BaseModel):
    status: Literal["ongoing", "progress", "paused", "stopped", "completed"]


class DoseIn(BaseModel):
    medicationId: str = Field(pattern=r"^[0-9a-fA-F-]{36}$")
    date: str
    time: str
    status: Literal["taken", "missed", "skipped"] | None = None
    note: str = Field(default="", max_length=300)
    takenAt: int | None = None
    snoozeUntil: int | None = None

    @field_validator("date")
    @classmethod
    def _d(cls, v: str) -> str:
        if not DATE.match(v):
            raise ValueError("invalid date")
        return v

    @field_validator("time")
    @classmethod
    def _t(cls, v: str) -> str:
        if not TIME.match(v):
            raise ValueError("invalid time")
        return v


class OcrConfirmIn(BaseModel):
    name: str = Field(min_length=1, max_length=120)
    dose: str = Field(min_length=1, max_length=60)
    form: Literal["tablet", "capsule", "syrup", "injection"] = "tablet"
    medicationId: str | None = Field(default=None, pattern=r"^[0-9a-fA-F-]{36}$")


class PushKeys(BaseModel):
    p256dh: str = Field(max_length=200)
    auth: str = Field(max_length=100)


class PushSubscribeIn(BaseModel):
    endpoint: str = Field(pattern=r"^https://", max_length=1000)
    keys: PushKeys
    tz: str = Field(default="", max_length=64)


class PushUnsubscribeIn(BaseModel):
    endpoint: str = Field(max_length=1000)


class AdminUserPatch(BaseModel):
    is_active: bool | None = None
    role: Literal["user", "admin"] | None = None


class CatalogIn(BaseModel):
    name: str = Field(min_length=1, max_length=120)
    name_ar: str = Field(default="", max_length=120)
    forms: list[Literal["tablet", "capsule", "syrup", "injection"]] = Field(default_factory=list)
    strengths: list[str] = Field(default_factory=list, max_length=30)
    active: bool = True


class SystemSettingsIn(BaseModel):
    grace_minutes: int = Field(ge=5, le=360)
    push_enabled: bool
    registration_open: bool
    ocr_min_confidence: int = Field(ge=0, le=100)
    announcement: str = Field(default="", max_length=300)
