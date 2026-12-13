import sys, pathlib
sys.path.insert(0, str(pathlib.Path(__file__).resolve().parents[1]))
import pytest
from app.config import Settings
from app.context import build_app
from app.pusher import FakePusher


@pytest.fixture
def ctx():
    c = build_app(Settings(storage="memory", local_jwt_secret="test-secret"))
    c.pusher = FakePusher()
    return c


def make_user(ctx, email="a@test.com", name="Ali"):
    s = ctx.auth.register(email, "Password123", name, "")
    return s.user_id, s.token


def med(mid, times=("08:00",), **kw):
    base = {"id": mid, "name": "Paracetamol", "dose": "500 mg", "form": "tablet", "status": "ongoing", "color": "blue", "times": list(times),
            "startDate": "2020-01-01", "endDate": "", "notes": "", "createdAt": 1, "pauses": []}
    base.update(kw)
    return base
