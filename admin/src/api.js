// عميل لوحة المسؤول. الجلسة تُحفظ في sessionStorage فتُمسح بإغلاق التبويب.
const KEY = 'medi-admin-session';
export const base = () => (window.MEDI_CONFIG?.apiUrl || '').replace(/\/$/, '');
export const session = () => { try { return JSON.parse(sessionStorage.getItem(KEY)); } catch { return null; } };
export const setSession = (s) => { try { s ? sessionStorage.setItem(KEY, JSON.stringify(s)) : sessionStorage.removeItem(KEY); } catch { /* غير متاح */ } };

export class ApiError extends Error { constructor(status, message) { super(message); this.status = status; } }

let refreshing;
async function refresh() {
  const s = session();
  if (!s?.refreshToken) return false;
  refreshing ||= fetch(`${base()}/api/auth/refresh`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ refreshToken: s.refreshToken }) })
    .then(async (r) => { if (!r.ok) return false; const b = await r.json(); setSession({ ...s, token: b.token, refreshToken: b.refreshToken || s.refreshToken }); return true; })
    .catch(() => false).finally(() => { refreshing = null; });
  return refreshing;
}

export async function request(method, path, body, { auth = true, raw = false, retry = true } = {}) {
  const headers = {};
  if (body) headers['Content-Type'] = 'application/json';
  if (auth && session()?.token) headers.Authorization = `Bearer ${session().token}`;
  let res;
  try { res = await fetch(base() + path, { method, headers, body: body ? JSON.stringify(body) : undefined }); } catch { throw new ApiError(0, 'network'); }
  if (res.status === 401 && auth && retry && (await refresh())) return request(method, path, body, { auth, raw, retry: false });
  if (!res.ok) {
    let d = ''; try { const j = await res.json(); d = typeof j.detail === 'string' ? j.detail : JSON.stringify(j.detail); } catch { /* بلا جسم */ }
    throw new ApiError(res.status, d || res.statusText);
  }
  return raw ? res.blob() : res.json();
}

// الدخول: يجب أن يكون الحساب مسؤولاً، وإلا نرفضه حتى لو كانت كلمة المرور صحيحة
export async function login(email, password) {
  const r = await request('POST', '/api/auth/login', { email, password }, { auth: false });
  setSession({ token: r.token, refreshToken: r.refreshToken });
  try {
    const snap = await request('GET', '/api/me/snapshot');
    if (snap.user.role !== 'admin') throw new ApiError(403, 'not-admin');
    setSession({ token: r.token, refreshToken: r.refreshToken, name: snap.user.name, id: snap.user.id });
    return snap.user;
  } catch (e) { setSession(null); throw e; }
}

export const A = {
  stats: () => request('GET', '/api/admin/stats'),
  users: () => request('GET', '/api/admin/users'),
  patchUser: (id, b) => request('PATCH', `/api/admin/users/${id}`, b),
  delUser: (id) => request('DELETE', `/api/admin/users/${id}`),
  meds: () => request('GET', '/api/admin/medications'),
  monitoring: (days) => request('GET', `/api/admin/monitoring?days=${days}`),
  adherence: (period, days) => request('GET', `/api/admin/reports/adherence?period=${period}&days=${days}`),
  adherenceCsv: (period, days) => request('GET', `/api/admin/reports/adherence.csv?period=${period}&days=${days}`, null, { raw: true }),
  reminders: () => request('GET', '/api/admin/reminders'),
  addDrug: (b) => request('POST', '/api/admin/catalog', b),
  putDrug: (id, b) => request('PUT', `/api/admin/catalog/${id}`, b),
  delDrug: (id) => request('DELETE', `/api/admin/catalog/${id}`),
  settings: () => request('GET', '/api/admin/settings'),
  saveSettings: (b) => request('PUT', '/api/admin/settings', b),
};
