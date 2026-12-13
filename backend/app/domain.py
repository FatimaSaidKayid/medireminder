# منطق الجرعات الخالص (بدون قاعدة بيانات) حتى يسهل اختباره
# مطابق لمنطق التطبيق في src/utils/schedule.js
from datetime import date, datetime, timedelta
from zoneinfo import ZoneInfo

ACTIVE = ("ongoing", "progress")


def get_tz(name: str) -> ZoneInfo:
    try:
        return ZoneInfo(name) if name else ZoneInfo("UTC")
    except Exception:
        return ZoneInfo("UTC")


def scheduled_ms(day: str, hhmm: str, tz: ZoneInfo) -> int:
    """يحول (تاريخ، وقت) بتوقيت المستخدم إلى لحظة مطلقة بالميلي ثانية."""
    y, m, d = map(int, day.split("-"))
    h, mi = map(int, hhmm.split(":"))
    return int(datetime(y, m, d, h, mi, tzinfo=tz).timestamp() * 1000)


def is_due(med: dict, day: str, hhmm: str, tz: ZoneInfo) -> bool:
    """هل هذه الجرعة مطلوبة؟ ضمن مدة العلاج، بعد إنشاء الدواء، وخارج فترات الإيقاف."""
    if day < med["start_date"] or (med.get("end_date") and day > med["end_date"]):
        return False
    at = scheduled_ms(day, hhmm, tz)
    if at < (med["created_ms"] // 60000) * 60000:
        return False
    return not any(at >= p["from"] and (p.get("to") is None or at < p["to"]) for p in med.get("pauses", []))


def expected_doses(meds: list[dict], local_now: datetime, lookback_days: int = 2) -> list[dict]:
    """كل الجرعات المطلوبة من قبل `lookback_days` يوماً حتى نهاية اليوم المحلي الحالي."""
    tz = local_now.tzinfo
    out = []
    for back in range(lookback_days, -1, -1):
        day = (local_now.date() - timedelta(days=back)).isoformat()
        for med in meds:
            for hhmm in med["times"]:
                if is_due(med, day, hhmm, tz):
                    out.append({"med": med, "date": day, "time": hhmm, "at": scheduled_ms(day, hhmm, tz)})
    return out


def counts(rows: list[dict]) -> dict:
    """يحسب المأخوذة والفائتة والمتخطاة ونسبة الالتزام من سجلات فعلية فقط."""
    taken = sum(1 for r in rows if r.get("status") == "taken")
    missed = sum(1 for r in rows if r.get("status") == "missed")
    skipped = sum(1 for r in rows if r.get("status") == "skipped")
    total = taken + missed + skipped
    return {"taken": taken, "missed": missed, "skipped": skipped, "total": total, "rate": round(taken * 100 / total) if total else None}


def bucket(day: str, period: str) -> str:
    """مفتاح الفترة: اليوم نفسه أو بداية الأسبوع (الاثنين) أو أول الشهر."""
    d = date.fromisoformat(day)
    if period == "weekly":
        return (d - timedelta(days=d.weekday())).isoformat()
    if period == "monthly":
        return d.strftime("%Y-%m")
    return day


def adherence_series(rows: list[dict], period: str) -> list[dict]:
    groups: dict[str, list[dict]] = {}
    for r in rows:
        groups.setdefault(bucket(r["dose_date"], period), []).append(r)
    return [{"period": k, **counts(v)} for k, v in sorted(groups.items())]
