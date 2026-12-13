# إرسال إشعارات Web Push. نغلفها في صنف حتى نستبدلها بنسخة وهمية في الاختبارات.
import json


class PushResult:
    def __init__(self, ok: bool, gone: bool = False, error: str = "") -> None:
        self.ok, self.gone, self.error = ok, gone, error


class WebPusher:
    def __init__(self, private_pem: str, subject: str) -> None:
        self.pem, self.subject = private_pem, subject

    @property
    def enabled(self) -> bool:
        return bool(self.pem)

    def send(self, sub: dict, payload: dict) -> PushResult:
        from py_vapid import Vapid
        from pywebpush import WebPushException, webpush
        try:
            webpush(
                subscription_info={"endpoint": sub["endpoint"], "keys": {"p256dh": sub["p256dh"], "auth": sub["auth"]}},
                data=json.dumps(payload, ensure_ascii=False),
                vapid_private_key=Vapid.from_pem(self.pem.encode()),
                vapid_claims={"sub": self.subject},
                ttl=3600,
            )
            return PushResult(True)
        except WebPushException as exc:
            status = getattr(exc.response, "status_code", 0)
            # 404/410 تعني أن المستخدم ألغى الاشتراك أو انتهت صلاحيته
            return PushResult(False, gone=status in (404, 410), error=f"{status}: {str(exc)[:120]}")
        except Exception as exc:  # noqa: BLE001
            return PushResult(False, error=str(exc)[:160])


class FakePusher:
    """للاختبارات: يسجل الرسائل بدل إرسالها."""

    enabled = True

    def __init__(self, fail_for: set[str] | None = None, gone: set[str] | None = None) -> None:
        self.sent: list[tuple[str, dict]] = []
        self.fail_for, self.gone = fail_for or set(), gone or set()

    def send(self, sub: dict, payload: dict) -> PushResult:
        if sub["endpoint"] in self.gone:
            return PushResult(False, gone=True, error="410")
        if sub["endpoint"] in self.fail_for:
            return PushResult(False, error="boom")
        self.sent.append((sub["endpoint"], payload))
        return PushResult(True)
