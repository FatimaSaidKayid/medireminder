"""بيانات تجريبية فقط (أدوية وهمية). يعمل مع Supabase: STORAGE=supabase python scripts/seed_demo.py
ينشئ حساب مستخدم تجريبي وسجل جرعات لآخر 14 يوماً حتى تظهر التقارير ولوحة المسؤول."""
import os, random, sys, uuid
from datetime import datetime, timedelta, timezone
sys.path.insert(0, os.path.join(os.path.dirname(__file__), ".."))
from app import services
from app.config import Settings
from app.context import build_app
from app.db import now_iso

DEMO_PASSWORD = os.getenv("DEMO_PASSWORD", "Demo12345!")


def seed(ctx, email="demo@medireminder.test", name="مستخدم تجريبي"):
    try:
        uid = ctx.auth.register(email, DEMO_PASSWORD, name, "").user_id
    except Exception:
        uid = ctx.admin_db.select("users", {"email": email})[0]["id"]
    random.seed(7)
    created = int((datetime.now(timezone.utc) - timedelta(days=20)).timestamp() * 1000)
    meds = [("Paracetamol", "500 mg", "tablet", ["08:00", "20:00"]), ("Vitamin D3", "1000 IU", "capsule", ["09:00"]), ("Cough Syrup (demo)", "10 ml", "syrup", ["14:00"])]
    for n, d, f, times in meds:
        mid = str(uuid.uuid4())
        services.save_medication(ctx.admin_db, uid, {"id": mid, "name": n, "dose": d, "form": f, "status": "ongoing", "color": "blue", "times": times,
            "startDate": (datetime.now(timezone.utc) - timedelta(days=20)).date().isoformat(), "endDate": "", "notes": "demo", "createdAt": created, "pauses": []})
        for back in range(1, 15):
            day = (datetime.now(timezone.utc) - timedelta(days=back)).date().isoformat()
            for t in times:
                status = random.choices(["taken", "missed", "skipped"], [8, 1, 1])[0]
                services.save_dose(ctx.admin_db, uid, {"medicationId": mid, "date": day, "time": t, "status": status, "note": "", "takenAt": None, "snoozeUntil": None})
    return uid


if __name__ == "__main__":
    ctx = build_app(Settings.from_env())
    print("seeded user:", seed(ctx), "password:", DEMO_PASSWORD)
