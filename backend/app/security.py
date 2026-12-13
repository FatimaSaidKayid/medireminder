# أدوات الأمان: تجزئة كلمات المرور (للوضع المحلي) وتحديد معدل الطلبات
import hashlib
import hmac
import os
import threading
import time
from collections import defaultdict, deque


def hash_password(password: str, salt: bytes | None = None) -> str:
    # PBKDF2 مع ملح عشوائي وعدد تكرارات كبير يبطئ هجمات التخمين
    salt = salt or os.urandom(16)
    digest = hashlib.pbkdf2_hmac("sha256", password.encode(), salt, 240_000)
    return f"{salt.hex()}${digest.hex()}"


def verify_password(password: str, stored: str) -> bool:
    try:
        salt_hex, digest_hex = stored.split("$")
        again = hashlib.pbkdf2_hmac("sha256", password.encode(), bytes.fromhex(salt_hex), 240_000)
        return hmac.compare_digest(again.hex(), digest_hex)  # مقارنة آمنة ضد هجمات التوقيت
    except ValueError:
        return False


class RateLimiter:
    """يسمح بعدد محدود من الطلبات لكل مفتاح (مثل عنوان IP) خلال نافذة زمنية."""

    def __init__(self, limit: int, window: int) -> None:
        self.limit, self.window = limit, window
        self.hits: dict[str, deque] = defaultdict(deque)
        self.lock = threading.Lock()

    def allow(self, key: str) -> bool:
        now = time.monotonic()
        with self.lock:
            q = self.hits[key]
            while q and now - q[0] > self.window:
                q.popleft()
            if len(q) >= self.limit:
                return False
            q.append(now)
            return True
