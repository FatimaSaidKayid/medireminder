// اشتراك المتصفح في Web Push وربطه بالخادم. لا يضمن النظام وصول كل إشعار: يعتمد على المتصفح والجهاز.
import { api } from '../api/client.js';

export const pushSupported = () => 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window;

// المفتاح العام يأتي بصيغة base64url ونحوله إلى بايتات
const toBytes = (b64) => {
  const pad = '='.repeat((4 - (b64.length % 4)) % 4);
  const raw = atob((b64 + pad).replace(/-/g, '+').replace(/_/g, '/'));
  return Uint8Array.from(raw, (c) => c.charCodeAt(0));
};

// هل هذا الجهاز مشترك حالياً؟
export async function pushStatus() {
  if (!pushSupported()) return 'unsupported';
  if (Notification.permission === 'denied') return 'denied';
  const reg = await navigator.serviceWorker.getRegistration();
  const sub = reg && (await reg.pushManager.getSubscription());
  return sub ? 'on' : 'off';
}

// تفعيل: نطلب الإذن ثم نشترك ونرسل الاشتراك للخادم
export async function enablePush() {
  if (!pushSupported()) throw new Error('unsupported');
  const { key, enabled } = await api.pushKey();
  if (!enabled || !key) throw new Error('server-disabled');
  if ((await Notification.requestPermission()) !== 'granted') throw new Error('denied');
  const reg = await navigator.serviceWorker.ready;
  const sub = (await reg.pushManager.getSubscription()) || (await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: toBytes(key) }));
  const j = sub.toJSON();
  await api.subscribe({ endpoint: j.endpoint, keys: j.keys, tz: Intl.DateTimeFormat().resolvedOptions().timeZone });
}

// إيقاف: نلغي الاشتراك في المتصفح والخادم
export async function disablePush() {
  const reg = await navigator.serviceWorker.getRegistration();
  const sub = reg && (await reg.pushManager.getSubscription());
  if (!sub) return;
  await api.unsubscribe(sub.endpoint).catch(() => null);
  await sub.unsubscribe();
}
