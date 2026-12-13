// شاشة استقبال المستخدمين: إنشاء حساب، دخول، واستعادة كلمة المرور
// تعمل بوضعين: محلي (بدون خادم، بيانات في المتصفح) أو متصل بالخادم عند ضبط apiUrl في config.js
import { useState } from 'react';
import { FaHeartPulse } from 'react-icons/fa6';
import { useApp } from '../context/AppContext.jsx';
import { hashPassword } from '../utils/password.js';
import ThemeButton from '../components/ThemeButton.jsx';
import { go } from '../hooks/useRoute.js';
import { api, friendly, remoteEnabled } from '../api/client.js';

const readRecovery = () => { try { return sessionStorage.getItem('medi-recovery') || ''; } catch { return ''; } };

export default function Login() {
  const { accounts, register, login, remoteAuth, setLang, settings, t } = useApp();
  const remote = remoteEnabled();
  // mode: up (حساب جديد) | in (دخول) | forgot (استعادة) | reset (كلمة مرور جديدة من رابط البريد)
  const [mode, setMode] = useState(readRecovery() ? 'reset' : remote || Object.keys(accounts).length ? 'in' : 'up');
  const [form, setForm] = useState({ name: '', email: '', phone: '', password: '', confirm: '' });
  const [error, setError] = useState('');
  const [info, setInfo] = useState('');
  const [busy, setBusy] = useState(false);
  const isNew = mode === 'up';
  const validEmail = (e) => /^\S+@\S+\.\S+$/.test(e);

  // التحقق من البيانات ثم تنفيذ العملية المطلوبة
  async function submit(e) {
    e.preventDefault();
    setError(''); setInfo('');
    const email = form.email.trim().toLowerCase();
    if (mode === 'forgot') {
      if (!validEmail(email)) return setError(t('اكتب بريداً إلكترونياً صحيحاً', 'Enter a valid email'));
      setBusy(true);
      try { await api.recover(email); setInfo(t('إذا كان البريد مسجلاً فسيصلك رابط لإعادة تعيين كلمة المرور.', 'If the email is registered, you will receive a reset link.')); } catch (err) { setError(friendly(err, t)); }
      return setBusy(false);
    }
    if (mode === 'reset') {
      if (form.password.length < 8) return setError(t('كلمة المرور 8 أحرف على الأقل', 'Password needs 8+ characters'));
      if (form.password !== form.confirm) return setError(t('كلمتا المرور غير متطابقتين', 'Passwords do not match'));
      setBusy(true);
      try {
        await api.setPassword(form.password, readRecovery());
        sessionStorage.removeItem('medi-recovery');
        setMode('in'); setForm({ ...form, password: '', confirm: '' });
        setInfo(t('تم تغيير كلمة المرور. سجّل الدخول بها.', 'Password changed. Sign in with it.'));
      } catch (err) { setError(friendly(err, t)); }
      return setBusy(false);
    }
    if (isNew && !form.name.trim()) return setError(t('اكتب اسمك', 'Enter your name'));
    if (!validEmail(email)) return setError(t('اكتب بريداً إلكترونياً صحيحاً', 'Enter a valid email'));
    if (form.password.length < 8) return setError(t('كلمة المرور 8 أحرف على الأقل', 'Password needs 8+ characters'));
    if (isNew && form.password !== form.confirm) return setError(t('كلمتا المرور غير متطابقتين', 'Passwords do not match'));

    if (remote) {
      setBusy(true);
      const res = await remoteAuth(mode, { ...form, email, name: form.name.trim(), phone: form.phone.trim() });
      setBusy(false);
      if (res.error) return setError(res.error);
      if (res.confirm) { setMode('in'); return setInfo(t('أرسلنا رسالة تأكيد إلى بريدك. افتحها ثم سجّل الدخول.', 'We sent a confirmation email. Open it, then sign in.')); }
      return go('dashboard');
    }

    // الوضع المحلي (بدون خادم)
    const passwordHash = await hashPassword(form.password);
    const found = Object.entries(accounts).find(([, a]) => a.user.email === email);
    if (isNew) {
      if (found) return setError(t('هذا البريد مسجل بالفعل', 'This email is already registered'));
      go('dashboard');
      return register({ name: form.name.trim(), email, phone: form.phone.trim(), passwordHash });
    }
    if (!found || found[1].user.passwordHash !== passwordHash) return setError(t('البريد أو كلمة المرور غير صحيحة', 'Wrong email or password'));
    go('dashboard');
    return login(found[0]);
  }

  // حقل إدخال مرتبط بالنموذج
  const input = (key, type, label, auto) => <input type={type} placeholder={label} aria-label={label} name={key} autoComplete={auto} value={form[key]} onChange={(e) => setForm({ ...form, [key]: e.target.value })} disabled={busy} />;
  // التبديل بين النماذج مع مسح الرسائل
  const tab = (key, label) => <button type="button" className={mode === key ? 'on' : ''} onClick={() => { setMode(key); setError(''); setInfo(''); }}>{label}</button>;
  const main = { up: t('إنشاء الحساب', 'Create account'), in: t('دخول', 'Sign in'), forgot: t('إرسال رابط الاستعادة', 'Send reset link'), reset: t('حفظ كلمة المرور', 'Save password') }[mode];
  const showTabs = mode === 'up' || mode === 'in';

  return (
    <div className="login" dir={settings.lang === 'ar' ? 'rtl' : 'ltr'}>
      <form className="card stack" onSubmit={submit} noValidate>
        <ThemeButton />
        <span className="logo-mark"><FaHeartPulse /></span>
        <h1 dir="ltr">MediReminder</h1>
        <p>{t('مرحباً بك! نظّم أدويتك وتابع مواعيدك', 'Welcome! Organize your medications')}</p>
        {showTabs && <div className="tabs">{tab('up', t('حساب جديد', 'Sign up'))}{tab('in', t('تسجيل الدخول', 'Sign in'))}</div>}
        {mode === 'forgot' && <p>{t('اكتب بريدك لنرسل لك رابط إعادة تعيين كلمة المرور.', 'Enter your email and we will send you a reset link.')}</p>}
        {mode === 'reset' && <p>{t('اختر كلمة مرور جديدة.', 'Choose a new password.')}</p>}
        {isNew && input('name', 'text', t('الاسم الكامل', 'Full name'), 'name')}
        {mode !== 'reset' && input('email', 'email', t('البريد الإلكتروني', 'Email'), 'email')}
        {isNew && input('phone', 'tel', t('رقم الهاتف (اختياري)', 'Phone (optional)'), 'tel')}
        {mode !== 'forgot' && input('password', 'password', mode === 'reset' ? t('كلمة المرور الجديدة', 'New password') : t('كلمة المرور', 'Password'), isNew || mode === 'reset' ? 'new-password' : 'current-password')}
        {(isNew || mode === 'reset') && input('confirm', 'password', t('تأكيد كلمة المرور', 'Confirm password'), 'new-password')}
        {error && <p className="error" role="alert">{error}</p>}
        {info && <p className="ok-note" role="status">{info}</p>}
        <button className="btn primary" disabled={busy}>{busy ? <><span className="spinner sm" />{t('لحظة...', 'Please wait...')}</> : main}</button>
        {remote && mode === 'in' && <button type="button" className="link" onClick={() => { setMode('forgot'); setError(''); setInfo(''); }}>{t('نسيت كلمة المرور؟', 'Forgot password?')}</button>}
        {(mode === 'forgot' || mode === 'reset') && <button type="button" className="link" onClick={() => { setMode('in'); setError(''); setInfo(''); }}>{t('العودة لتسجيل الدخول', 'Back to sign in')}</button>}
        <button type="button" className="link" onClick={() => setLang(settings.lang === 'ar' ? 'en' : 'ar')}>{t('التبديل إلى الإنجليزية', 'Switch to Arabic')}</button>
        <small>{t('التطبيق أداة للتذكير والتنظيم، ولا يحدد الجرعات ولا يعدل الوصفات ولا يحل محل الطبيب أو الصيدلي.', 'A reminder and organization tool. It does not set doses, change prescriptions, or replace your doctor or pharmacist.')}</small>
      </form>
    </div>
  );
}
