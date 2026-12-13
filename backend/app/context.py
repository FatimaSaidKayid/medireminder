# حاوية الاتصالات: قاعدة البيانات، المصادقة، إرسال الإشعارات
from dataclasses import dataclass

from .auth import LocalAuth, SupabaseAuth
from .config import Settings
from .db import MemoryDb, PostgrestDb
from .pusher import WebPusher


@dataclass
class App:
    settings: Settings
    admin_db: object      # بصلاحيات الخدمة: للجدولة والإدارة فقط
    auth: object
    pusher: object

    def user_db(self, token: str):
        """قاعدة بيانات بصلاحيات المستخدم نفسه (RLS مفعّلة في Supabase)."""
        return self.admin_db.scoped(token, self.settings.supabase_anon_key) if isinstance(self.admin_db, PostgrestDb) else self.admin_db


def build_app(settings: Settings) -> App:
    settings.validate()
    pusher = WebPusher(settings.vapid_private_key_pem, settings.vapid_subject)
    if settings.storage == "supabase":
        db = PostgrestDb(settings.supabase_url, settings.supabase_service_key)
        auth = SupabaseAuth(settings.supabase_url, settings.supabase_anon_key, settings.supabase_service_key)
    else:
        db = MemoryDb()
        auth = LocalAuth(db, settings.local_jwt_secret)
    return App(settings, db, auth, pusher)
