// تطبيق المسؤول: تسجيل دخول للمسؤولين فقط ثم 7 شاشات
import { useState } from 'react';
import { ApiError, login, request, session, setSession } from './api.js';
import { LangCtx, useT } from './ui.jsx';
import Dashboard from './pages/Dashboard.jsx';
import Users from './pages/Users.jsx';
import Medications from './pages/Medications.jsx';
import Monitoring from './pages/Monitoring.jsx';
import Reports from './pages/Reports.jsx';
import Reminders from './pages/Reminders.jsx';
import Settings from './pages/Settings.jsx';

const NAV = [['dashboard', 'لوحة التحكم', 'Dashboard', Dashboard], ['users', 'إدارة المستخدمين', 'Users', Users], ['meds', 'إدارة الأدوية', 'Medications', Medications], ['monitor', 'متابعة الجرعات', 'Dose monitoring', Monitoring], ['reports', 'تقارير الالتزام', 'Adherence reports', Reports], ['reminders', 'متابعة الإشعارات', 'Reminders', Reminders], ['settings', 'الإعدادات', 'Settings', Settings]];

function LoginForm({ onDone }) {
  const t = useT();
  const [f, setF] = useState({ email: '', password: '' });
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);
  const submit = async (e) => {
    e.preventDefault(); setErr(''); setBusy(true);
    try { onDone(await login(f.email.trim().toLowerCase(), f.password)); }
    catch (x) { setErr(x.message === 'not-admin' ? t('هذا الحساب ليس حساب مسؤول', 'This account is not an administrator') : x.status === 0 ? t('تعذر الاتصال بالخادم', 'Cannot reach the server') : t('البريد أو كلمة المرور غير صحيحة', 'Wrong email or password')); }
    setBusy(false);
  };
  return (
    <div className="login"><form className="card stack" onSubmit={submit}>
      <h1 dir="ltr">MediReminder Admin</h1>
      <input type="email" name="email" placeholder={t('البريد الإلكتروني', 'Email')} autoComplete="username" value={f.email} onChange={(e) => setF({ ...f, email: e.target.value })} />
      <input type="password" name="password" placeholder={t('كلمة المرور', 'Password')} autoComplete="current-password" value={f.password} onChange={(e) => setF({ ...f, password: e.target.value })} />
      {err && <p className="error" role="alert">{err}</p>}
      <button className="btn primary" disabled={busy}>{busy ? t('لحظة...', 'Please wait...') : t('دخول', 'Sign in')}</button>
    </form></div>
  );
}

export default function App() {
  const [lang, setLang] = useState(() => { try { return localStorage.getItem('admin-lang') || 'ar'; } catch { return 'ar'; } });
  const [me, setMe] = useState(() => (session()?.id ? { id: session().id, name: session().name } : null));
  const [page, setPage] = useState('dashboard');
  const t = (ar, en) => (lang === 'ar' ? ar : en);
  const flip = () => { const n = lang === 'ar' ? 'en' : 'ar'; setLang(n); try { localStorage.setItem('admin-lang', n); } catch { /* غير متاح */ } };
  document.documentElement.lang = lang; document.documentElement.dir = lang === 'ar' ? 'rtl' : 'ltr';
  const logout = () => { request('POST', '/api/auth/logout').catch(() => null); setSession(null); setMe(null); };
  const Page = NAV.find((n) => n[0] === page)[3];

  return (
    <LangCtx.Provider value={{ lang, t }}>
      {!me ? <LoginForm onDone={setMe} /> : (
        <div className="shell">
          <aside>
            <h2 dir="ltr">MediReminder<small> Admin</small></h2>
            <nav>{NAV.map(([k, ar, en]) => <button key={k} className={page === k ? 'on' : ''} onClick={() => setPage(k)}>{t(ar, en)}</button>)}</nav>
            <div className="foot"><small>{me.name}</small><button className="btn" onClick={flip}>{lang === 'ar' ? 'English' : 'العربية'}</button><button className="btn" onClick={logout}>{t('خروج', 'Log out')}</button></div>
          </aside>
          <main><h1>{t(...NAV.find((n) => n[0] === page).slice(1, 3))}</h1><Page me={me} /></main>
        </div>
      )}
    </LangCtx.Provider>
  );
}
