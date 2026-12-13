// الهيكل العام: القائمة الجانبية والشريط العلوي
import { useState } from 'react';
import { FaHouse, FaCapsules, FaCalendarDays, FaChartSimple, FaGear, FaGlobe, FaRegBell, FaChevronDown, FaRegHeart, FaHeartPulse } from 'react-icons/fa6';
import { useApp } from '../context/AppContext.jsx';
import { go } from '../hooks/useRoute.js';
import { useReminders } from '../hooks/useReminders.js';
import Alarm from './Alarm.jsx';
import ThemeButton from './ThemeButton.jsx';
import { Bi, DoseActions, Avatar } from './UI.jsx';

// عناصر القائمة الرئيسية
const LINKS = [
  ['dashboard', FaHouse, 'Dashboard', 'الرئيسية'],
  ['medications', FaCapsules, 'My Medications', 'أدويتي'],
  ['schedule', FaCalendarDays, 'Schedule', 'جدول المواعيد'],
  ['history', FaChartSimple, 'History & Reports', 'سجل الجرعات والتقارير'],
  ['settings', FaGear, 'Settings', 'الإعدادات'],
];

// القائمة الجانبية الثابتة (تتحول إلى شريط سفلي في الهاتف)
export function Sidebar({ page }) {
  const { t } = useApp();
  // صفحة إضافة الدواء تابعة لقسم أدويتي
  const current = page === 'add' || page === 'scan' ? 'medications' : page;
  return (
    <aside className="sidebar">
      <div className="logo" dir="ltr">
        <span className="logo-mark"><FaHeartPulse /></span>
        <div><b><em>Medi</em>Reminder</b><small>{t('اعتنِ بنفسك. ابقَ بصحة.', 'Take Care. Stay Healthy.')}</small></div>
      </div>
      <nav>
        {LINKS.map(([key, Icon, en, ar]) => (
          <button key={key} className={current === key ? 'active' : ''} aria-current={current === key ? 'page' : undefined} onClick={() => go(key)}>
            <Icon /><Bi en={en} ar={ar} />
          </button>
        ))}
      </nav>
      <div className="promise"><FaRegHeart /><p>{t('صحتك', 'Your Health')}<br />{t('أولويتنا', 'Our Priority')}</p></div>
    </aside>
  );
}

// الشريط العلوي: تبديل اللغة والإشعارات وحساب المستخدم
export function Topbar() {
  const { settings, setLang, user, t, logout } = useApp();
  const alerts = useReminders();
  const [open, setOpen] = useState('');
  // تفتح القائمة المطلوبة أو تغلقها
  const toggle = (name) => setOpen(open === name ? '' : name);

  return (
    <header className="topbar">
      <ThemeButton />
      <div className="lang">
        <FaGlobe />
        <button className={settings.lang === 'en' ? 'on' : ''} onClick={() => setLang('en')}>{t('الإنجليزية', 'English')}</button>
        <button className={settings.lang === 'ar' ? 'on' : ''} onClick={() => setLang('ar')}>{t('العربية', 'Arabic')}</button>
      </div>

      {/* زر الإشعارات مع عدد التنبيهات */}
      <div className="menu-wrap">
        <button className="bell" onClick={() => toggle('bell')} aria-label="notifications">
          <FaRegBell />{alerts.length > 0 && <sup>{alerts.length}</sup>}
        </button>
        {open === 'bell' && (
          <div className="dropdown card wide">
            {alerts.length === 0 && <p>{t('لا توجد إشعارات', 'No notifications')}</p>}
            {alerts.map((a) => (
              <div key={a.key} className={`alert ${a.type}`}>
                <b>{a.title}</b><small>{a.body}</small>
                {a.dose && <DoseActions dose={a.dose} />}
              </div>
            ))}
          </div>
        )}
      </div>

      {/* قائمة المستخدم */}
      <div className="menu-wrap">
        <button className="who" onClick={() => toggle('user')}>
          <Avatar user={user} /><span>{user.name}</span><FaChevronDown />
        </button>
        {open === 'user' && (
          <div className="dropdown card">
            <button onClick={() => { setOpen(''); go('settings'); }}>{t('الإعدادات', 'Settings')}</button>
            <button onClick={logout}>{t('تسجيل الخروج', 'Log out')}</button>
          </div>
        )}
      </div>
      <Alarm alerts={alerts} />
    </header>
  );
}
