"""يولّد مفاتيح VAPID لإشعارات Web Push. شغّله مرة واحدة: python scripts/gen_vapid.py
انسخ الناتج إلى متغيرات البيئة في الخادم (VAPID_PUBLIC_KEY و VAPID_PRIVATE_KEY_PEM). المفتاح الخاص سر: لا ترفعه إلى GitHub."""
import base64

from cryptography.hazmat.primitives import serialization
from cryptography.hazmat.primitives.asymmetric import ec

key = ec.generate_private_key(ec.SECP256R1())
pem = key.private_bytes(serialization.Encoding.PEM, serialization.PrivateFormat.PKCS8, serialization.NoEncryption()).decode()
pub = key.public_key().public_bytes(serialization.Encoding.X962, serialization.PublicFormat.UncompressedPoint)
print("VAPID_PUBLIC_KEY=" + base64.urlsafe_b64encode(pub).decode().rstrip("="))
print('VAPID_PRIVATE_KEY_PEM="' + pem.strip().replace("\n", "\\n") + '"')
