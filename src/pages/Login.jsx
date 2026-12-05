// شاشة استقبال المستخدمين: إنشاء حساب جديد أو تسجيل الدخول
import { useState } from 'react';
import { FaHeartPulse } from 'react-icons/fa6';
import { useApp } from '../context/AppContext.jsx';
import { hashPassword } from '../utils/password.js';
import ThemeButton from '../components/ThemeButton.jsx';
import { go } from '../hooks/useRoute.js';

export default function Login() {
  const { accounts, register, login, setLang, settings, t } = useApp();
  // إذا لم يوجد أي حساب نبدأ بنموذج إنشاء الحساب
  const [mode, setMode] = useState(Object.keys(accounts).length ? 'in' : 'up');
  const [form, setForm] = useState({ name: '', email: '', phone: '', password: '', confirm: '' });
  const [error, setError] = useState('');
  const isNew = mode === 'up';

  // التحقق من البيانات ثم إنشاء الحساب أو الدخول
  async function submit(e) {
    e.preventDefault();
    const email = form.email.trim().toLowerCase();
    if (isNew && !form.name.trim()) return setError(t('اكتب اسمك', 'Enter your name'));
    if (!/^\S+@\S+\.\S+$/.test(email)) return setError(t('اكتب بريداً إلكترونياً صحيحاً', 'Enter a valid email'));
    if (form.password.length < 8) return setError(t('كلمة المرور 8 أحرف على الأقل', 'Password needs 8+ characters'));
    if (isNew && form.password !== form.confirm) return setError(t('كلمتا المرور غير متطابقتين', 'Passwords do not match'));
    const passwordHash = await hashPassword(form.password);
    // نبحث عن حساب بنفس البريد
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
  const input = (key, type, label) => <input type={type} placeholder={label} aria-label={label} name={key} value={form[key]} onChange={(e) => setForm({ ...form, [key]: e.target.value })} />;
  // التبديل بين النموذجين مع مسح رسالة الخطأ
  const tab = (key, label) => <button type="button" className={mode === key ? 'on' : ''} onClick={() => { setMode(key); setError(''); }}>{label}</button>;

  return (
    <div className="login" dir={settings.lang === 'ar' ? 'rtl' : 'ltr'}>
      <form className="card stack" onSubmit={submit} noValidate>
        <ThemeButton />
        <span className="logo-mark"><FaHeartPulse /></span>
        <h1 dir="ltr">MediReminder</h1>
        <p>{t('مرحباً بك! نظّم أدويتك وتابع مواعيدك', 'Welcome! Organize your medications')}</p>
        <div className="tabs">{tab('up', t('حساب جديد', 'Sign up'))}{tab('in', t('تسجيل الدخول', 'Sign in'))}</div>
        {isNew && input('name', 'text', t('الاسم الكامل', 'Full name'))}
        {input('email', 'email', t('البريد الإلكتروني', 'Email'))}
        {isNew && input('phone', 'tel', t('رقم الهاتف (اختياري)', 'Phone (optional)'))}
        {input('password', 'password', t('كلمة المرور', 'Password'))}
        {isNew && input('confirm', 'password', t('تأكيد كلمة المرور', 'Confirm password'))}
        {error && <p className="error" role="alert">{error}</p>}
        <button className="btn primary">{isNew ? t('إنشاء الحساب', 'Create account') : t('دخول', 'Sign in')}</button>
        <button type="button" className="link" onClick={() => setLang(settings.lang === 'ar' ? 'en' : 'ar')}>{t('التبديل إلى الإنجليزية', 'Switch to Arabic')}</button>
        <small>{t('التطبيق أداة للتذكير وليس بديلاً عن الطبيب', 'A reminder tool, not a substitute for your doctor')}</small>
      </form>
    </div>
  );
}
