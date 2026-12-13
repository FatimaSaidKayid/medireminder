// مكونات صغيرة مشتركة تستخدم في أكثر من صفحة
import { FaCapsules, FaSyringe, FaPrescriptionBottle } from 'react-icons/fa6';
import { useApp } from '../context/AppContext.jsx';

// نص يظهر باللغة المختارة فقط
export const Bi = ({ en, ar, className = '' }) => {
  const { t } = useApp();
  return <span className={`bi ${className}`}>{t(ar, en)}</span>;
};

// عنوان باللغة المختارة فقط
export const Title = ({ en, ar }) => {
  const { t } = useApp();
  return <span className="title">{t(ar, en)}</span>;
};

// البانر العلوي لكل صفحة: صورة على اليسار ونص على اليمين
export const Hero = ({ image, title, subtitle }) => {
  const { settings } = useApp();
  // النص يبدأ من جانب بداية اللغة، والصورة كاملة في الجانب المقابل
  return (
    <section className="hero" dir={settings.rtl ? 'rtl' : 'ltr'}>
      <div className="hero-text"><h1>{title}</h1><p>{subtitle}</p></div>
      <img src={image} alt="" />
    </section>
  );
};

// رسمة قرص أو كبسولة بالألوان باستخدام CSS فقط
export const Pill = ({ med, size = '' }) => {
  const Icon = med.form === 'syrup' ? FaPrescriptionBottle : med.form === 'injection' ? FaSyringe : null;
  return (
    <span className={`pill-box ${size}`}>
      {Icon ? <Icon className={`pill-icon c-${med.color}`} />
        : <span className={`${med.form === 'tablet' && med.color === 'white' ? 'tablet' : 'capsule'} c-${med.color}`} />}
    </span>
  );
};

// نافذة منبثقة تغلق بالضغط خارجها
export const Modal = ({ title, onClose, children }) => (
  <div className="overlay" onClick={onClose}>
    <div className="modal card" role="dialog" aria-modal="true" onClick={(e) => e.stopPropagation()}>
      <header><h3>{title}</h3><button className="x" onClick={onClose} aria-label="close">×</button></header>
      {children}
    </div>
  </div>
);

// أزرار تسجيل حالة الجرعة وتأجيلها
export const DoseActions = ({ dose, onDone }) => {
  const { record, notify, t, now } = useApp();
  // تسجل الحالة المختارة ثم تغلق النافذة إن وجدت
  const set = (value) => { record(dose.id, value); notify(t('تم تحديث السجل', 'Record updated')); onDone?.(); };
  return (
    <div className="actions">
      <button className="btn ok" onClick={() => set({ status: 'taken', takenAt: Date.now(), snoozeUntil: null })}>{t('تم التناول', 'Taken')}</button>
      <button className="btn bad" onClick={() => set({ status: 'missed', snoozeUntil: null })}>{t('فاتت', 'Missed')}</button>
      <button className="btn soft" onClick={() => set({ status: 'skipped', snoozeUntil: null })}>{t('تخطي', 'Skip')}</button>
      <button className="btn warn" onClick={() => set({ status: null, snoozeUntil: now.getTime() + 15 * 60000 })}>{t('تأجيل 15 دقيقة', 'Snooze 15 min')}</button>
    </div>
  );
};

// أيقونة افتراضية للأدوية
export const MedsIcon = FaCapsules;

// تأخذ أول حرف من الاسم الأول وأول حرف من الاسم الأخير
const initials = (name) => {
  const words = name.trim().split(/\s+/).filter(Boolean);
  if (!words.length) return '?';
  const picked = words.length > 1 ? [words[0], words.at(-1)] : [words[0]];
  // المسافة الرفيعة تمنع اتصال الحرفين العربيين ببعضهما
  return picked.map((w) => Array.from(w)[0].toUpperCase()).join('\u2009');
};

// صورة المستخدم، وإلى أن يضع صورة نعرض الأحرف الأولى من اسمه
export const Avatar = ({ user }) => (user.avatar
  ? <img className="avatar" src={user.avatar} alt="" />
  : <span className="avatar" aria-label={user.name}>{initials(user.name)}</span>);
