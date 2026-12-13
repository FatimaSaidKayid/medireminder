# جدولة التذكيرات: تعمل كل دقيقة (عبر /internal/tick) فتُرسل الإشعارات وتسجل الجرعات الفائتة
from datetime import datetime, timedelta, timezone

from . import domain
from .db import Conflict, now_iso
from .services import iso_to_ms, system_settings


def _texts(lang: str, kind: str, med: dict, time: str) -> tuple[str, str]:
    ar = lang == "ar"
    if kind == "missed":
        return ("جرعة فائتة" if ar else "Missed dose"), f"{med['name']} • {med['dose']} • {time}"
    if kind == "end":
        return ("انتهت مدة العلاج" if ar else "Treatment period ended"), med["name"]
    return ("حان موعد الدواء" if ar else "Time for your medication"), f"{med['name']} • {med['dose']} • {time}"


def _send(app, user: dict, subs: list[dict], rem_id: str, kind: str, med: dict, day: str, time: str) -> None:
    lang = (user.get("settings") or {}).get("lang", "ar")
    title, body = _texts(lang, kind, med, time)
    payload = {"title": title, "body": body, "tag": f"{med['id']}-{day}-{time}", "url": "./#/schedule", "dose": {"medicationId": med["id"], "date": day, "time": time}}
    if not subs:
        app.admin_db.update("reminder_history", {"id": rem_id}, {"status": "no_subscription"})
        return
    ok, last_error = False, ""
    for sub in subs:
        res = app.pusher.send(sub, payload)
        if res.ok:
            ok = True
        else:
            last_error = res.error
            if res.gone:            # الاشتراك لم يعد صالحاً فنحذفه
                app.admin_db.delete("push_subscriptions", {"id": sub["id"]})
    app.admin_db.update("reminder_history", {"id": rem_id}, {"status": "sent" if ok else "failed", "error": "" if ok else last_error})


def _log(app, user_id: str, med_id: str, day: str, time: str, kind: str) -> str | None:
    """يسجل الإشعار قبل إرساله. القيد الفريد يمنع إرسال النسخة نفسها مرتين."""
    try:
        return app.admin_db.insert("reminder_history", {"user_id": user_id, "medication_id": med_id, "dose_date": day, "dose_time": time, "kind": kind, "sent_at": now_iso()})["id"]
    except Conflict:
        return None


def tick(app, now: datetime | None = None) -> dict:
    now = now or datetime.now(timezone.utc)
    now_ms = int(now.timestamp() * 1000)
    cfg = system_settings(app)
    grace_ms = int(cfg["grace_minutes"]) * 60_000
    db = app.admin_db
    stats = {"due": 0, "missed": 0, "end": 0, "auto_missed": 0}

    users = db.select("users", {"is_active": True})
    subs_all = db.select("push_subscriptions")
    for user in users:
        uid, settings = user["id"], user.get("settings") or {}
        subs = [s for s in subs_all if s["user_id"] == uid]
        tz = domain.get_tz(settings.get("timeZone") or settings.get("deviceTimeZone") or (subs[0]["tz"] if subs else ""))
        local = now.astimezone(tz)
        meds_rows = db.select("medications", {"user_id": uid})
        if not meds_rows:
            continue
        sched: dict[str, list[str]] = {}
        for s in db.select("medication_schedules", {"user_id": uid}):
            sched.setdefault(s["medication_id"], []).append(s["time_of_day"])
        meds = [{"id": m["id"], "name": m["name"], "dose": m["dose"], "status": m["status"], "start_date": m["start_date"], "end_date": m.get("end_date"),
                 "created_ms": iso_to_ms(m["created_at"]), "pauses": m.get("pauses") or [], "times": sched.get(m["id"], [])} for m in meds_rows]
        recs = {f"{r['medication_id']}|{r['dose_date']}|{r['dose_time']}": r for r in db.select("dose_records", {"user_id": uid, "dose_date": ("gte", (local.date() - timedelta(days=3)).isoformat())})}
        push_on = cfg["push_enabled"] and app.pusher.enabled

        for dose in domain.expected_doses(meds, local):
            med, day, time, at = dose["med"], dose["date"], dose["time"], dose["at"]
            rec = recs.get(f"{med['id']}|{day}|{time}")
            if rec and rec.get("status"):
                continue                                   # الجرعة مسجلة بالفعل
            snooze_ms = iso_to_ms(rec.get("snooze_until")) if rec else None
            ready_at = snooze_ms or at
            if now_ms >= at + grace_ms and (not snooze_ms or now_ms >= snooze_ms + grace_ms):
                # انتهت المهلة بدون استجابة: نسجلها فائتة في السجل (مصدر: auto) ثم ننبه المستخدم
                db.upsert("dose_records", {"user_id": uid, "medication_id": med["id"], "dose_date": day, "dose_time": time, "status": "missed", "source": "auto", "snooze_until": None, "updated_at": now_iso()})
                stats["auto_missed"] += 1
                if push_on and settings.get("missedAlerts", True) and (rid := _log(app, uid, med["id"], day, time, "missed")):
                    _send(app, user, subs, rid, "missed", med, day, time)
                    stats["missed"] += 1
            elif now_ms >= ready_at and settings.get("reminders", True) and push_on:
                kind = f"snooze:{snooze_ms}" if snooze_ms else "due"
                if rid := _log(app, uid, med["id"], day, time, kind):
                    _send(app, user, subs, rid, "due", med, day, time)
                    stats["due"] += 1

        # تنبيه انتهاء مدة العلاج مرة واحدة
        for m in meds:
            if m["status"] in domain.ACTIVE and m["end_date"] and m["end_date"] < local.date().isoformat() and push_on and settings.get("reminders", True):
                if rid := _log(app, uid, m["id"], m["end_date"], "00:00", "end"):
                    _send(app, user, subs, rid, "end", m, m["end_date"], "")
                    stats["end"] += 1
    return stats
