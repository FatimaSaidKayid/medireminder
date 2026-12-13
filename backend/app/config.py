# إعدادات الخادم: تُقرأ كلها من متغيرات البيئة حتى لا تُكتب الأسرار في الكود
import os

try:  # يقرأ ملف .env الموجود بجانب مجلد app أو في مجلد التشغيل
    from dotenv import load_dotenv
    load_dotenv()
except ImportError:  # المكتبة اختيارية
    pass
from dataclasses import dataclass, field


def _list(value: str) -> list[str]:
    return [v.strip() for v in value.split(",") if v.strip()]


@dataclass
class Settings:
    storage: str = "memory"
    supabase_url: str = ""
    supabase_anon_key: str = ""
    supabase_service_key: str = ""
    cors_origins: list[str] = field(default_factory=list)
    local_jwt_secret: str = "dev-secret-change-me"
    cron_secret: str = ""
    vapid_public_key: str = ""
    vapid_private_key_pem: str = ""
    vapid_subject: str = "mailto:admin@example.com"
    scheduler: str = "external"

    @classmethod
    def from_env(cls) -> "Settings":
        return cls(
            storage=os.getenv("STORAGE", "memory"),
            supabase_url=os.getenv("SUPABASE_URL", "").rstrip("/"),
            supabase_anon_key=os.getenv("SUPABASE_ANON_KEY", ""),
            supabase_service_key=os.getenv("SUPABASE_SERVICE_KEY", ""),
            cors_origins=_list(os.getenv("CORS_ORIGINS", "http://localhost:5173,http://localhost:5174")),
            local_jwt_secret=os.getenv("LOCAL_JWT_SECRET", "dev-secret-change-me"),
            cron_secret=os.getenv("CRON_SECRET", ""),
            vapid_public_key=os.getenv("VAPID_PUBLIC_KEY", ""),
            # الأسطر الجديدة تُكتب \n داخل متغير البيئة، فنعيدها كما كانت
            vapid_private_key_pem=os.getenv("VAPID_PRIVATE_KEY_PEM", "").replace("\\n", "\n"),
            vapid_subject=os.getenv("VAPID_SUBJECT", "mailto:admin@example.com"),
            scheduler=os.getenv("SCHEDULER", "external"),
        )

    def validate(self) -> None:
        # نفشل مبكراً برسالة واضحة بدل أخطاء غامضة أثناء التشغيل
        if self.storage == "supabase":
            missing = [n for n, v in [("SUPABASE_URL", self.supabase_url), ("SUPABASE_ANON_KEY", self.supabase_anon_key), ("SUPABASE_SERVICE_KEY", self.supabase_service_key)] if not v]
            if missing:
                raise RuntimeError("Missing environment variables: " + ", ".join(missing))
        elif self.storage != "memory":
            raise RuntimeError("STORAGE must be 'memory' or 'supabase'")
