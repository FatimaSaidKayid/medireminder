// عميل الخادم: يرسل التوكن، ويجدد الجلسة تلقائياً عند انتهائها، ويوحّد رسائل الخطأ
const SESSION_KEY = 'medireminder-session';

export const apiUrl = () => (window.MEDI_CONFIG?.apiUrl || '').replace(/\/$/, '');
export const remoteEnabled = () => Boolean(apiUrl());

export const getSession = () => {
  try { return JSON.parse(localStorage.getItem(SESSION_KEY)); } catch { return null; }
};
export const setSession = (s) => {
  try { if (s) localStorage.setItem(SESSION_KEY, JSON.stringify(s)); else localStorage.removeItem(SESSION_KEY); } catch { /* التخزين غير متاح */ }
};

// خطأ يحمل حالة HTTP ورسالة الخادم
export class ApiError extends Error {
  constructor(status, message) { super(message); this.status = status; }
}

// ترجمة أخطاء الخادم الشائعة إلى رسالة مفهومة للمستخدم
export function friendly(err, t) {
  const m = String(err?.message || '');
  if (err?.status === 0 || err instanceof TypeError) return t('تعذر الاتصال بالخادم. تحقق من الإنترنت وحاول مرة أخرى', 'Cannot reach the server. Check your connection and try again');
  if (err?.status === 401) return t('البريد أو كلمة المرور غير صحيحة، أو انتهت الجلسة', 'Wrong email or password, or the session expired');
  if (err?.status === 429) return t('محاولات كثيرة. انتظر دقيقة ثم حاول', 'Too many attempts. Wait a minute and try again');
  if (err?.status === 409 || /already|registered|exists/i.test(m)) return t('هذا البريد مسجل بالفعل', 'This email is already registered');
  if (err?.status === 403) return t('غير مسموح بهذا الإجراء', 'This action is not allowed');
  if (err?.status === 413) return t('الصورة كبيرة جداً', 'The image is too large');
  if (err?.status === 422) return t('بيانات غير صحيحة. راجع الحقول', 'Invalid data. Please check the fields');
  return t('حدث خطأ غير متوقع', 'Something went wrong');
}

let refreshing = null;
async function refresh() {
  const s = getSession();
  if (!s?.refreshToken) return false;
  refreshing ||= fetch(`${apiUrl()}/api/auth/refresh`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ refreshToken: s.refreshToken }) })
    .then(async (r) => {
      if (!r.ok) return false;
      const b = await r.json();
      setSession({ token: b.token, refreshToken: b.refreshToken || s.refreshToken, userId: b.userId });
      return true;
    }).catch(() => false).finally(() => { refreshing = null; });
  return refreshing;
}

// طلب عام. body: كائن JSON أو FormData
export async function request(method, path, body, { auth = true, retry = true, token } = {}) {
  const headers = {};
  const s = getSession();
  if (token) headers.Authorization = `Bearer ${token}`;
  else if (auth && s?.token) headers.Authorization = `Bearer ${s.token}`;
  const isForm = body instanceof FormData;
  if (body && !isForm) headers['Content-Type'] = 'application/json';
  let res;
  try {
    res = await fetch(`${apiUrl()}${path}`, { method, headers, body: body ? (isForm ? body : JSON.stringify(body)) : undefined });
  } catch { throw new ApiError(0, 'network'); }
  if (res.status === 401 && auth && retry && (await refresh())) return request(method, path, body, { auth, retry: false });
  if (!res.ok) {
    let detail = '';
    try { const j = await res.json(); detail = typeof j.detail === 'string' ? j.detail : JSON.stringify(j.detail); } catch { /* لا يوجد جسم */ }
    throw new ApiError(res.status, detail || res.statusText);
  }
  return res.status === 204 ? null : res.json();
}

export const api = {
  register: (b) => request('POST', '/api/auth/register', b, { auth: false }),
  login: (b) => request('POST', '/api/auth/login', b, { auth: false }),
  recover: (email) => request('POST', '/api/auth/recover', { email }, { auth: false }),
  logout: () => request('POST', '/api/auth/logout').catch(() => null),
  snapshot: () => request('GET', '/api/me/snapshot'),
  patchMe: (b) => request('PATCH', '/api/me', b),
  putSettings: (b) => request('PUT', '/api/me/settings', b),
  setPassword: (password, token) => request('POST', '/api/me/password', { password }, { auth: false, token }),
  deleteMe: () => request('DELETE', '/api/me'),
  putMed: (m) => request('PUT', `/api/medications/${m.id}`, m),
  setStatus: (id, status) => request('PATCH', `/api/medications/${id}/status`, { status }),
  delMed: (id) => request('DELETE', `/api/medications/${id}`),
  putDose: (d) => request('PUT', '/api/doses', d),
  ocr: (file, lang) => { const f = new FormData(); f.append('image', file, file.name || 'box.jpg'); f.append('lang', lang); return request('POST', '/api/ocr', f); },
  confirmOcr: (id, b) => request('POST', `/api/ocr/${id}/confirm`, b),
  catalog: () => request('GET', '/api/catalog'),
  pushKey: () => request('GET', '/api/push/public-key', null, { auth: false }),
  subscribe: (b) => request('POST', '/api/push/subscribe', b),
  unsubscribe: (endpoint) => request('DELETE', '/api/push/subscribe', { endpoint }),
};

// معرّف فريد لكل دواء (الخادم يتطلب UUID)
export const newId = () => (crypto.randomUUID ? crypto.randomUUID() : 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (c) => { const r = (Math.random() * 16) | 0; return (c === 'x' ? r : (r & 3) | 8).toString(16); }));
