// صفحة الإعدادات: الملف الشخصي واللغة والإشعارات والحساب
import { useEffect, useState } from 'react';
import { FaUser, FaGlobe, FaRegBell, FaShieldHalved, FaCamera, FaRegEnvelope, FaPhone, FaRegClock, FaCalendarDays, FaCheck, FaLock, FaDownload, FaTrashCan, FaChevronRight, FaArrowRightFromBracket, FaVolumeHigh } from 'react-icons/fa6';
import { useApp } from '../context/AppContext.jsx';
import { Hero, Title, Bi, Modal, Avatar } from '../components/UI.jsx';
import { playAlarm } from '../utils/sound.js';
import { download } from '../utils/export.js';
import { hashPassword } from '../utils/password.js';
import { api, remoteEnabled, friendly } from '../api/client.js';
import { disablePush, enablePush, pushStatus } from '../utils/push.js';
import image from '../assets/hero-settings.jpg';

// المناطق الزمنية المتاحة (القيمة الفارغة = توقيت الجهاز)
const ZONES = [['', 'توقيت الجهاز', 'Device time'], ['Africa/Cairo', 'القاهرة', 'Cairo'], ['Asia/Riyadh', 'الرياض', 'Riyadh'], ['Asia/Dubai', 'دبي', 'Dubai'], ['Europe/London', 'لندن', 'London']];

export default function Settings() {
  const { user, settings, medications, records, accounts, current, patch, setLang, logout, deleteAccount, notify, t } = useApp();
  // نعدل نسخة مؤقتة ولا نحفظها إلا بزر حفظ التغييرات
  const [profile, setProfile] = useState(user);
  const [prefs, setPrefs] = useState(settings);
  const [modal, setModal] = useState('');
  const [pass, setPass] = useState({ old: '', next: '' });
  const [error, setError] = useState('');
  // حالة إشعارات Web Push لهذا الجهاز
  const remote = remoteEnabled();
  const [push, setPush] = useState('...');
  const [pushBusy, setPushBusy] = useState(false);
  useEffect(() => { if (remote) pushStatus().then(setPush).catch(() => setPush('unsupported')); }, [remote]);
  async function togglePush() {
    setPushBusy(true);
    try {
      if (push === 'on') await disablePush(); else await enablePush();
      setPush(await pushStatus());
      notify(push === 'on' ? t('تم إيقاف الإشعارات على هذا الجهاز', 'Notifications turned off on this device') : t('تم تفعيل الإشعارات على هذا الجهاز', 'Notifications enabled on this device'));
    } catch (err) {
      const m = { denied: ['تم رفض إذن الإشعارات. فعّله من إعدادات المتصفح.', 'Notification permission was denied. Enable it in the browser settings.'], 'server-disabled': ['الإشعارات غير مفعلة على الخادم.', 'Push is not enabled on the server.'], unsupported: ['هذا المتصفح لا يدعم الإشعارات.', 'This browser does not support push notifications.'] }[err.message];
      notify(m ? t(m[0], m[1]) : friendly(err, t));
    }
    setPushBusy(false);
  }

  // اختيار صورة شخصية وتصغيرها قبل حفظها
  function pickImage(e) {
    const file = e.target.files[0];
    if (!file) return;
    const img = new Image();
    img.onload = () => {
      const c = document.createElement('canvas'); c.width = c.height = 240;
      const side = Math.min(img.width, img.height);
      c.getContext('2d').drawImage(img, (img.width - side) / 2, (img.height - side) / 2, side, side, 0, 0, 240, 240);
      setProfile((p) => ({ ...p, avatar: c.toDataURL('image/jpeg', 0.85) }));
      URL.revokeObjectURL(img.src);
    };
    img.src = URL.createObjectURL(file);
  }

  // حفظ التغييرات وطلب إذن الإشعارات عند تفعيلها
  function save() {
    if (!profile.name.trim() || !/^\S+@\S+\.\S+$/.test(profile.email)) return notify(t('تأكد من الاسم والبريد الإلكتروني', 'Check name and email'));
    const email = profile.email.trim().toLowerCase();
    // نمنع استخدام بريد يخص حساباً آخر
    if (!remote && Object.entries(accounts).some(([id, a]) => id !== current && a.user.email === email)) return notify(t('هذا البريد مستخدم في حساب آخر', 'Email already in use'));
    patch({ user: { ...profile, email, passwordHash: user.passwordHash }, settings: { ...prefs, lang: settings.lang, rtl: settings.rtl } });
    if (prefs.reminders && 'Notification' in window && Notification.permission === 'default') Notification.requestPermission();
    return notify(t('تم حفظ التغييرات', 'Changes saved'));
  }

  // تغيير كلمة المرور بعد التحقق من القديمة
  async function changePassword(e) {
    e.preventDefault();
    if (!remote && user.passwordHash && (await hashPassword(pass.old)) !== user.passwordHash) return setError(t('كلمة المرور الحالية غير صحيحة', 'Current password is wrong'));
    if (pass.next.length < 8) return setError(t('8 أحرف على الأقل', 'At least 8 characters'));
    if (remote) {
      try { await api.setPassword(pass.next, (JSON.parse(localStorage.getItem('medireminder-session')) || {}).token); } catch (err) { return setError(friendly(err, t)); }
    } else patch({ user: { ...user, passwordHash: await hashPassword(pass.next) } });
    setModal(''); setPass({ old: '', next: '' });
    return notify(t('تم تغيير كلمة المرور', 'Password changed'));
  }

  // تصدير كل بيانات المستخدم بدون كلمة المرور
  const exportData = () => { const { passwordHash, ...safe } = user; download('medireminder-data.json', JSON.stringify({ user: safe, settings, medications, records }, null, 2), 'application/json'); };

  // حقل إدخال في الملف الشخصي
  const field = (key, en, ar, Icon, type = 'text') => (<label><b><Title en={en} ar={ar} /></b><span className="field">{Icon && <Icon />}<input type={type} dir="ltr" readOnly={remote && key === 'email'} value={profile[key]} onChange={(e) => setProfile({ ...profile, [key]: e.target.value })} /></span></label>);
  const toggles = [['sound', 'Alarm Sound', 'صوت التنبيه', 'تشغيل صوت عند موعد الدواء', 'Play a sound at dose time'], ['reminders', 'Medication Reminders', 'تذكيرات الأدوية', 'استلم تذكيرات بمواعيد أدويتك', 'Get reminders for your medication schedule'], ['missedAlerts', 'Missed Dose Alerts', 'تنبيهات الجرعات الفائتة', 'نبهني عند تفويت جرعة', 'Notify me if I miss a dose'], ['tips', 'Health Tips', 'نصائح صحية', 'استقبل نصائح صحية يومية', 'Receive daily health tips']];
  const account = [['password', FaLock, 'Change Password', 'تغيير كلمة المرور'], ['privacy', FaShieldHalved, 'Privacy & Security', 'الخصوصية والأمان'], ['export', FaDownload, 'Export Data', 'تصدير البيانات'], ['delete', FaTrashCan, 'Delete Account', 'حذف الحساب']];

  return (
    <>
      <Hero image={image} title={<Title en="Settings" ar="الإعدادات" />} subtitle={t('خصص تجربتك في MediReminder', 'Customize your MediReminder experience')} />
      <section className="grid settings">
        <div className="column">
          {/* بيانات المستخدم */}
          <div className="card panel"><header><h3><FaUser /><Title en="Profile Information" ar="بيانات المستخدم" /></h3></header>
            <div className="profile">
              <div className="photo-col">
              <label className="photo"><Avatar user={profile} /><span><FaCamera /></span><input type="file" accept="image/*" onChange={pickImage} hidden /></label>
              {profile.avatar && <button type="button" className="link remove-photo" onClick={() => setProfile({ ...profile, avatar: '' })}>{t('إزالة الصورة', 'Remove photo')}</button>}
              </div>
              <div>{field('name', 'Full Name', 'الاسم الكامل')}{field('email', 'Email', 'البريد الإلكتروني', FaRegEnvelope, 'email')}{field('phone', 'Phone', 'رقم الهاتف', FaPhone, 'tel')}</div>
            </div>
          </div>
          {/* إعدادات الإشعارات */}
          <div className="card panel"><header><h3><FaRegBell /><Title en="Notifications" ar="الإشعارات" /></h3></header>
            {toggles.map(([k, en, ar, hintAr, hintEn]) => (<label className="toggle" key={k}><span><b><Title en={en} ar={ar} /></b><small>{t(hintAr, hintEn)}</small></span><input type="checkbox" role="switch" checked={Boolean(prefs[k] ?? true)} onChange={(e) => setPrefs({ ...prefs, [k]: e.target.checked })} /></label>))}
            {remote && (
              <div className="toggle"><span><b>{t('إشعارات الجهاز (Web Push)', 'Device notifications (Web Push)')}</b>
                <small>{push === 'unsupported' ? t('غير مدعومة في هذا المتصفح', 'Not supported in this browser') : push === 'denied' ? t('محظورة من إعدادات المتصفح', 'Blocked in browser settings') : t('تصلك التذكيرات حتى والتطبيق مغلق، متى سمح المتصفح والجهاز. لا يضمن النظام وصول كل إشعار.', 'Get reminders even when the app is closed, if your browser and device allow it. Delivery is not guaranteed.')}</small></span>
                <button type="button" className="btn soft" disabled={pushBusy || ['unsupported', 'denied', '...'].includes(push)} onClick={togglePush}>{push === 'on' ? t('إيقاف', 'Turn off') : t('تفعيل', 'Enable')}</button></div>
            )}
            <button className="btn soft test-sound" onClick={playAlarm}><FaVolumeHigh />{t('تجربة الصوت', 'Test sound')}</button>
          </div>
        </div>
        <div className="column">
          {/* اللغة والمنطقة */}
          <div className="card panel"><header><h3><FaGlobe /><Title en="Language & Region" ar="اللغة والمنطقة" /></h3></header>
            <b><Title en="Language" ar="اللغة" /></b>
            <div className="lang-pick">
              <button className={settings.lang === 'ar' ? 'on' : ''} onClick={() => setLang('ar')}><span>{t('العربية', 'Arabic')} {settings.lang === 'ar' && <FaCheck />}</span></button>
              <button className={settings.lang === 'en' ? 'on' : ''} onClick={() => setLang('en')}><span>{t('الإنجليزية', 'English')} {settings.lang === 'en' && <FaCheck />}</span></button>
            </div>
            <label className="select-row"><span className="bubble sm"><FaRegClock /></span><span><b><Title en="Time Zone" ar="المنطقة الزمنية" /></b><select value={prefs.timeZone} onChange={(e) => setPrefs({ ...prefs, timeZone: e.target.value })}>{ZONES.map(([v, ar, en]) => <option key={v} value={v}>{t(ar, en)}</option>)}</select></span></label>
            <label className="select-row"><span className="bubble sm"><FaCalendarDays /></span><span><b><Title en="Date Format" ar="صيغة التاريخ" /></b><select value={prefs.dateFormat} onChange={(e) => setPrefs({ ...prefs, dateFormat: e.target.value })}>{[['DD/MM/YYYY', 'يوم/شهر/سنة'], ['MM/DD/YYYY', 'شهر/يوم/سنة'], ['YYYY-MM-DD', 'سنة-شهر-يوم']].map(([f, ar]) => <option key={f} value={f}>{t(ar, f)}</option>)}</select></span></label>
          </div>
          {/* إعدادات الحساب */}
          <div className="card panel"><header><h3><FaShieldHalved /><Title en="Account Settings" ar="إعدادات الحساب" /></h3></header>
            {account.map(([k, Icon, en, ar]) => <button className="account" key={k} onClick={() => { setError(''); if (k === 'export') exportData(); else setModal(k); }}><Icon /><Title en={en} ar={ar} /><FaChevronRight /></button>)}
          </div>
        </div>
      </section>
      <footer className="page-foot">
        <button className="btn soft big" onClick={logout}><FaArrowRightFromBracket /><Title en="Log Out" ar="تسجيل الخروج" /></button>
        <button className="btn primary big wide-btn" onClick={save}><FaCheck /><Title en="Save Changes" ar="حفظ التغييرات" /></button>
      </footer>

      {/* النوافذ المنبثقة */}
      {modal === 'password' && (<Modal title={t('تغيير كلمة المرور', 'Change password')} onClose={() => setModal('')}><form onSubmit={changePassword} className="stack">
        {!remote && user.passwordHash && <input type="password" placeholder={t('كلمة المرور الحالية', 'Current password')} value={pass.old} onChange={(e) => setPass({ ...pass, old: e.target.value })} />}
        <input type="password" placeholder={t('كلمة المرور الجديدة', 'New password')} value={pass.next} onChange={(e) => setPass({ ...pass, next: e.target.value })} />
        {error && <p className="error">{error}</p>}<button className="btn primary">{t('حفظ', 'Save')}</button></form></Modal>)}
      {modal === 'privacy' && (<Modal title={t('الخصوصية والأمان', 'Privacy & Security')} onClose={() => setModal('')}><p>{t('في هذه النسخة تحفظ بياناتك على هذا الجهاز فقط ولا ترسل لأي طرف آخر.', 'In this version your data is stored only on this device and is not shared.')}</p><p>{t('التطبيق أداة للتذكير والتنظيم والتوثيق، وليس بديلاً عن الطبيب أو الصيدلي، ولا يحدد الجرعات أو يعدل الوصفات.', 'This app is a reminder and documentation tool. It does not replace your doctor or pharmacist and never sets or changes doses.')}</p></Modal>)}
      {modal === 'delete' && (<Modal title={t('حذف الحساب', 'Delete account')} onClose={() => setModal('')}><p>{t('سيتم حذف جميع بياناتك نهائياً.', 'All your data will be permanently deleted.')}</p><div className="actions"><button className="btn bad" onClick={deleteAccount}>{t('حذف نهائي', 'Delete')}</button><button className="btn soft" onClick={() => setModal('')}>{t('إلغاء', 'Cancel')}</button></div></Modal>)}
    </>
  );
}
