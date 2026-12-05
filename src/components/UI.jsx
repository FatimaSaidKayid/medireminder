import { FaCapsules, FaSyringe, FaPrescriptionBottle } from 'react-icons/fa6';
import { useApp } from '../context/AppContext.jsx';

export const Bi = ({ en, ar, className = '' }) => {
  const { t } = useApp();
  return <span className={`bi ${className}`}>{t(ar, en)}</span>;
};

export const Title = ({ en, ar }) => {
  const { t } = useApp();
  return <span className="title">{t(ar, en)}</span>;
};

export const Hero = ({ image, title, subtitle }) => {
  const { settings } = useApp();
  return (
    <section className="hero" dir={settings.rtl ? 'rtl' : 'ltr'}>
      <div className="hero-text"><h1>{title}</h1><p>{subtitle}</p></div>
      <img src={image} alt="" />
    </section>
  );
};

export const Pill = ({ med, size = '' }) => {
  const Icon = med.form === 'syrup' ? FaPrescriptionBottle : med.form === 'injection' ? FaSyringe : null;
  return (
    <span className={`pill-box ${size}`}>
      {Icon ? <Icon className={`pill-icon c-${med.color}`} />
        : <span className={`${med.form === 'tablet' && med.color === 'white' ? 'tablet' : 'capsule'} c-${med.color}`} />}
    </span>
  );
};

export const Modal = ({ title, onClose, children }) => (
  <div className="overlay" onClick={onClose}>
    <div className="modal card" role="dialog" aria-modal="true" onClick={(e) => e.stopPropagation()}>
      <header><h3>{title}</h3><button className="x" onClick={onClose} aria-label="close">×</button></header>
      {children}
    </div>
  </div>
);

export const DoseActions = ({ dose, onDone }) => {
  const { record, notify, t, now } = useApp();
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

export const MedsIcon = FaCapsules;

export const Avatar = ({ user }) => (user.avatar
  ? <img className="avatar" src={user.avatar} alt="" />
  : <span className="avatar">{user.name.trim().charAt(0).toUpperCase() || '?'}</span>);
