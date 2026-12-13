// الصفحة الرئيسية: ملخص الحالة والجرعات القادمة والرسم الأسبوعي
import { useState } from 'react';
import { FaCheck, FaCalendarDays, FaCapsules, FaCamera, FaHeart, FaChartColumn, FaBolt, FaGear, FaChartSimple, FaArrowLeft, FaArrowRight, FaChevronRight, FaArrowTrendUp } from 'react-icons/fa6';
import { useApp } from '../context/AppContext.jsx';
import { go } from '../hooks/useRoute.js';
import { Hero, Pill, Modal, DoseActions } from '../components/UI.jsx';
import { Ring, LineChart } from '../components/Charts.jsx';
import { addDays, time12, toKey, DAYS_AR, DAYS_EN } from '../utils/date.js';
import { buildDoses, stats, trend, isActive } from '../utils/schedule.js';
import image from '../assets/hero-dashboard.jpg';

export default function Dashboard() {
  const { medications, records, now, t, settings, user } = useApp();
  const [selected, setSelected] = useState(null);
  const ar = settings.lang === 'ar';

  // حساب التزام آخر 7 أيام
  const from = addDays(now, -6);
  const week = stats(buildDoses(medications, records, from, now, now));
  const rate = week.rate ?? 0;
  const points = trend(medications, records, from, now, now);
  // الجرعات القادمة خلال اليوم والغد
  const upcoming = buildDoses(medications, records, now, addDays(now, 1), now).filter((d) => d.status === 'due' || d.status === 'upcoming');
  const active = medications.filter(isActive).length;
  // الجرعات المتأخرة (لم تُسجل وتجاوزت موعدها) خلال آخر يومين
  const overdue = buildDoses(medications, records, addDays(now, -1), now, now).filter((d) => d.status === 'missed' && !d.record?.status);

  // المؤشر العام لحالة الالتزام
  const mood = week.rate === null ? t('لا توجد بيانات بعد', 'No data yet') : rate >= 85 ? t('ممتازة', 'Excellent') : rate >= 60 ? t('جيدة', 'Good') : t('تحتاج متابعة', 'Needs attention');
  const healthy = week.rate === null || rate >= 70;

  // اختصارات الانتقال إلى الوظائف الرئيسية
  const quick = [['scan', FaCamera, 'مسح علبة دواء', 'Scan Medicine Box'], ['add', FaCapsules, 'إضافة دواء', 'Add Medication'], ['schedule', FaCalendarDays, 'عرض الجدول', 'View Schedule'], ['history', FaChartSimple, 'عرض التقارير', 'View Reports'], ['settings', FaGear, 'الإعدادات', 'Settings']];
  const Arrow = ar ? FaArrowLeft : FaArrowRight;

  return (
    <>
      <Hero image={image} title={<span>{t('مرحبًا بك في MediReminder!', 'Welcome to MediReminder!')}</span>} subtitle={<span>{t('معاً الالتزام أفضل بأدويتك وصحة أفضل', 'Together for better adherence and better health')}</span>} />

      {overdue.length > 0 && (
        <section className="card panel overdue" role="alert">
          <header><h3>{t('جرعات متأخرة أو فائتة', 'Late or missed doses')} ({overdue.length})</h3></header>
          {overdue.slice(0, 5).map((d) => <div className="bar-row" key={d.id}><span>{d.med.name} • {d.med.dose}</span><small>{d.date} {time12(d.time, settings.lang)}</small><button className="link" onClick={() => setSelected(d)}>{t('تسجيل', 'Record')}</button></div>)}
        </section>
      )}

      {/* ترحيب بالمستخدم الجديد قبل إضافة أول دواء */}
      {medications.length === 0 && (
        <section className="card welcome">
          <div><h3>{t('أهلاً', 'Hello')} {user.name} 👋</h3><p>{t('ابدأ بإضافة أول دواء لإنشاء جدول جرعاتك.', 'Add your first medication to build your schedule.')}</p></div>
          <button className="btn primary" onClick={() => go('add')}>{t('إضافة أول دواء', 'Add first medication')}</button>
        </section>
      )}

      {/* بطاقات الملخص الأربع */}
      <section className="grid four">
        <button className="card stat" onClick={() => go('history')}><span className="bubble green solid"><FaCheck /></span><div><b>{week.rate === null ? '—' : `${rate}%`}</b><span>{t('نسبة الالتزام', 'Adherence')}</span></div><FaArrowTrendUp className="trend" /></button>
        <button className="card stat" onClick={() => go('schedule')}><span className="bubble"><FaCalendarDays /></span><div><b>{upcoming.length}</b><span>{t('مواعيد قادمة', 'Upcoming doses')}</span></div><FaChevronRight className="go" /></button>
        <button className="card stat" onClick={() => go('medications')}><span className="bubble"><FaCapsules /></span><div><b>{active}</b><span>{t('أدوية نشطة', 'Active medications')}</span></div><FaChevronRight className="go" /></button>
        <div className="card stat"><span className="bubble pink"><FaHeart /></span><div><b className="small">{week.rate === null ? t('أهلاً بك', 'Welcome!') : healthy ? t('صحة جيدة!', 'Good Health!') : t('انتبه!', 'Take Care!')}</b><span>{week.rate === null ? t('ابدأ رحلتك', 'Get started') : healthy ? t('صحتك بخير', 'You are doing well') : t('انتبه لجرعاتك', 'Watch your doses')}</span></div></div>
      </section>

      <section className="grid dash">
        {/* قائمة الجرعات القادمة */}
        <div className="card panel">
          <header><h3><FaCalendarDays />{t('مواعيدك القادمة', 'Upcoming doses')}</h3><button className="link" onClick={() => go('schedule')}>{t('عرض الكل', 'View all')} <Arrow /></button></header>
          {upcoming.length === 0 && <p className="empty">{t('لا توجد جرعات قادمة', 'No upcoming doses')}</p>}
          {upcoming.slice(0, 3).map((d) => (
            <button className="dose-row" key={d.id} onClick={() => setSelected(d)}>
              <Pill med={d.med} size="round" />
              <div><b>{d.med.name}</b><small><bdi dir="ltr">{d.med.dose}</bdi>{d.med.notes && ` - ${d.med.notes}`}</small></div>
              <span className="time-chip"><b>{time12(d.time, settings.lang)}</b><small>{d.date === toKey(now) ? t('اليوم', 'Today') : t('غداً', 'Tomorrow')}</small></span>
            </button>
          ))}
        </div>

        {/* حلقة النسبة والرسم البياني الأسبوعي */}
        <div className="card panel">
          <header><h3><FaChartColumn />{t('نسبة الالتزام بالعلاج', 'Treatment adherence')}</h3></header>
          <div className="chart-row">
            <div className="ring-col"><Ring value={rate} size={116} stroke={12}><b>{week.rate === null ? '—' : `${rate}%`}</b></Ring><span>{mood}</span></div>
            <LineChart points={points.map((p) => p.value)} labels={points.map((p) => [(ar ? DAYS_AR : DAYS_EN)[p.date.getDay()]])} />
          </div>
        </div>
      </section>

      {/* الإجراءات السريعة */}
      <section className="card panel">
        <header><h3><FaBolt />{t('إجراءات سريعة', 'Quick actions')}</h3></header>
        <div className="grid quick-grid">
          {quick.map(([path, Icon, a, e]) => (<button key={path} className="quick" onClick={() => go(path)}><Icon /><span><b>{t(a, e)}</b></span></button>))}
        </div>
      </section>

      {/* نافذة تسجيل الجرعة المختارة */}
      {selected && <Modal title={`${selected.med.name} • ${time12(selected.time, settings.lang)}`} onClose={() => setSelected(null)}><p>{selected.med.dose}</p><DoseActions dose={selected} onDone={() => setSelected(null)} /></Modal>}
    </>
  );
}
