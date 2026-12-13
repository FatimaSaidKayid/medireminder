import uuid
from datetime import datetime, timezone, timedelta
import pytest
from app import domain, reminders, services
from app.auth import AuthError
from app.services import ApiError
from conftest import make_user, med

U = lambda: str(uuid.uuid4())


def test_auth_register_login_wrong_password(ctx):
    uid, tok = make_user(ctx)
    assert ctx.auth.verify(tok) == uid
    ctx.auth.login("a@test.com", "Password123")
    with pytest.raises(AuthError):
        ctx.auth.login("a@test.com", "wrong-password")
    with pytest.raises(AuthError):
        ctx.auth.register("a@test.com", "Password123", "X", "")   # بريد مكرر
    with pytest.raises(AuthError):
        ctx.auth.verify("garbage")


def test_medication_crud_and_isolation(ctx):
    a, _ = make_user(ctx, "a@test.com")
    b, _ = make_user(ctx, "b@test.com", "Sara")
    mid = U()
    services.save_medication(ctx.admin_db, a, med(mid, ("08:00", "20:00")))
    assert [m["id"] for m in services.list_medications(ctx.admin_db, a)] == [mid]
    assert services.list_medications(ctx.admin_db, b) == []
    with pytest.raises(ApiError):                      # المستخدم ب لا يعدّل دواء أ
        services.save_medication(ctx.admin_db, b, med(mid, name="Hacked"))
    with pytest.raises(ApiError):
        services.delete_medication(ctx.admin_db, b, mid)
    with pytest.raises(ApiError):
        services.set_medication_status(ctx.admin_db, b, mid, "stopped")
    assert services.list_medications(ctx.admin_db, a)[0]["name"] == "Paracetamol"
    services.save_medication(ctx.admin_db, a, med(mid, ("09:00",)))
    assert services.list_medications(ctx.admin_db, a)[0]["times"] == ["09:00"]
    with pytest.raises(ApiError):
        services.save_medication(ctx.admin_db, a, med(U(), endDate="2019-01-01"))
    services.delete_medication(ctx.admin_db, a, mid)
    assert services.list_medications(ctx.admin_db, a) == []


def test_pauses_on_status_change(ctx):
    a, _ = make_user(ctx)
    mid = U()
    services.save_medication(ctx.admin_db, a, med(mid))
    m = services.set_medication_status(ctx.admin_db, a, mid, "paused")
    assert len(m["pauses"]) == 1 and "to" not in m["pauses"][0]
    m = services.set_medication_status(ctx.admin_db, a, mid, "ongoing")
    assert m["pauses"][0]["to"]


def test_dose_records_and_foreign_med(ctx):
    a, _ = make_user(ctx)
    b, _ = make_user(ctx, "b@test.com")
    mid = U()
    services.save_medication(ctx.admin_db, a, med(mid))
    today = datetime.now(timezone.utc).date().isoformat()
    d = {"medicationId": mid, "date": today, "time": "08:00", "status": "taken", "note": "", "takenAt": 1700000000000, "snoozeUntil": None}
    services.save_dose(ctx.admin_db, a, d)
    services.save_dose(ctx.admin_db, a, {**d, "status": "skipped"})   # تحديث لا تكرار
    recs = services.list_records(ctx.admin_db, a)
    assert list(recs.values())[0]["status"] == "skipped" and len(recs) == 1
    assert services.list_records(ctx.admin_db, b) == {}
    with pytest.raises(ApiError):
        services.save_dose(ctx.admin_db, b, d)


def test_reports_counts_and_series():
    rows = [{"status": "taken", "dose_date": "2026-01-05"}, {"status": "taken", "dose_date": "2026-01-06"}, {"status": "missed", "dose_date": "2026-01-06"}, {"status": None, "dose_date": "2026-01-06"}]
    c = domain.counts(rows)
    assert (c["taken"], c["missed"], c["total"], c["rate"]) == (2, 1, 3, 67)
    assert domain.counts([])["rate"] is None
    weekly = domain.adherence_series(rows, "weekly")
    assert len(weekly) == 1 and weekly[0]["total"] == 3
    assert len(domain.adherence_series(rows, "daily")) == 2


def _setup_due(ctx, tz="UTC", times=("08:00",)):
    uid, _ = make_user(ctx)
    ctx.admin_db.update("users", {"id": uid}, {"settings": {"lang": "en", "timeZone": tz, "reminders": True, "missedAlerts": True}})
    ctx.admin_db.insert("push_subscriptions", {"user_id": uid, "endpoint": "https://push.example/1", "p256dh": "k", "auth": "a", "tz": tz})
    mid = U()
    services.save_medication(ctx.admin_db, uid, med(mid, times, createdAt=1))
    return uid, mid


def test_tick_sends_once_and_dedupes(ctx):
    uid, mid = _setup_due(ctx)
    now = datetime.now(timezone.utc).replace(hour=8, minute=5, second=0, microsecond=0)
    r1 = reminders.tick(ctx, now)
    sent_first = len(ctx.pusher.sent)
    assert r1["due"] >= 1 and sent_first >= 1
    reminders.tick(ctx, now + timedelta(minutes=1))
    assert len(ctx.pusher.sent) == sent_first          # لا تكرار
    hist = ctx.admin_db.select("reminder_history", {"user_id": uid})
    assert all(h["status"] == "sent" for h in hist)


def test_tick_marks_missed_after_grace_and_skips_taken(ctx):
    uid, mid = _setup_due(ctx)
    now = datetime.now(timezone.utc).replace(hour=10, minute=0, second=0, microsecond=0)
    today = now.date().isoformat()
    services.save_dose(ctx.admin_db, uid, {"medicationId": mid, "date": today, "time": "08:00", "status": "taken", "note": "", "takenAt": 1, "snoozeUntil": None})
    reminders.tick(ctx, now)
    rec = [r for r in ctx.admin_db.select("dose_records", {"user_id": uid}) if r["dose_date"] == today]
    assert rec[0]["status"] == "taken"                  # لم تُستبدل
    # يوم الأمس لم يُسجَّل → يصبح فائتاً تلقائياً
    y = (now - timedelta(days=1)).date().isoformat()
    ys = [r for r in ctx.admin_db.select("dose_records", {"user_id": uid}) if r["dose_date"] == y]
    assert ys == [] or ys[0]["status"] == "missed"


def test_tick_missed_alert_and_no_subscription_and_gone(ctx):
    uid, mid = _setup_due(ctx)
    ctx.pusher.gone = {"https://push.example/1"}
    now = datetime.now(timezone.utc).replace(hour=9, minute=30, second=0, microsecond=0)
    reminders.tick(ctx, now)
    assert ctx.admin_db.select("push_subscriptions", {"user_id": uid}) == []   # حُذف الاشتراك المنتهي
    assert any(h["status"] in ("failed", "no_subscription", "sent") for h in ctx.admin_db.select("reminder_history", {"user_id": uid}))
    m = [r for r in ctx.admin_db.select("dose_records", {"user_id": uid}) if r["status"] == "missed" and r["source"] == "auto"]
    assert m


def test_tick_respects_user_timezone(ctx):
    uid, mid = _setup_due(ctx, tz="Africa/Cairo", times=("08:00",))
    # 05:30 UTC = 07:30 بتوقيت القاهرة (شتاءً +2): لم يحن الوقت بعد
    now = datetime(2026, 1, 15, 5, 30, tzinfo=timezone.utc)
    reminders.tick(ctx, now)
    assert not [h for h in ctx.admin_db.select("reminder_history", {"user_id": uid}) if h["dose_date"] == "2026-01-15"]
    reminders.tick(ctx, datetime(2026, 1, 15, 6, 10, tzinfo=timezone.utc))
    assert [h for h in ctx.admin_db.select("reminder_history", {"user_id": uid}) if h["dose_date"] == "2026-01-15"]


def test_admin_privacy_no_personal_medical_data(ctx):
    a, _ = make_user(ctx)
    mid = U()
    services.save_medication(ctx.admin_db, a, med(mid, name="SecretDrug", notes="private note"))
    import json
    blob = json.dumps([services.admin_users(ctx), services.admin_monitoring(ctx, 30), services.admin_reminders(ctx), services.admin_stats(ctx)], default=str)
    assert "private note" not in blob and "SecretDrug" not in blob
    assert a not in json.dumps([services.admin_monitoring(ctx, 30), services.admin_reminders(ctx)], default=str)   # معرّفات مستعارة فقط
    usage = services.admin_medications(ctx)["usage"]
    assert usage[0]["name"] == "SecretDrug" and "user_id" not in usage[0]        # تجميع باسم الدواء فقط


def test_admin_cannot_self_demote_or_delete(ctx):
    a, _ = make_user(ctx)
    ctx.admin_db.update("users", {"id": a}, {"role": "admin"})
    with pytest.raises(ApiError):
        services.admin_patch_user(ctx, a, a, {"is_active": False, "role": None})
    with pytest.raises(ApiError):
        services.admin_delete_user(ctx, a, a)
    b, _ = make_user(ctx, "b@test.com")
    services.admin_delete_user(ctx, a, b)
    assert ctx.admin_db.select("users", {"id": b}) == []
