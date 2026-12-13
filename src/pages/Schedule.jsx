// صفحة جدول المواعيد: عرض أسبوعي وعرض يومي مع خط زمني
import { useState } from 'react';
import { FaCalendarDays, FaChevronLeft, FaChevronRight, FaCheck, FaRegClock, FaChartSimple, FaExclamation, FaCapsules, FaXmark } from 'react-icons/fa6';
import { useApp } from '../context/AppContext.jsx';
import { Hero, Title, Bi, Pill, Modal, DoseActions } from '../components/UI.jsx';
import { Ring } from '../components/Charts.jsx';
import { addDays, time12, toKey, pad, DAYS_AR, DAYS_EN } from '../utils/date.js';
import { buildDoses, stats, isActive } from '../utils/schedule.js';
import image from '../assets/hero-schedule.jpg';

// أسماء حالات الجرعة باللغتين
export const DOSE_STATUS = { taken: ['Taken', 'تم تناولها'], missed: ['Missed', 'فائتة'], skipped: ['Skipped', 'تم تخطيها'], due: ['Due now', 'اقترب موعدها'], upcoming: ['Upcoming', 'قادمة'] };

export default function Schedule() {
  const { medications, records, now, t, settings } = useApp();
  const [view, setView] = useState('week');
  const [offset, setOffset] = useState(0);
  const [selected, setSelected] = useState(null);
  const [all, setAll] = useState(false);

  // بداية الفترة المعروضة: يوم الأحد للأسبوع أو اليوم المختار
  const start = view === 'week' ? addDays(now, -now.getDay() + offset * 7) : addDays(now, offset);
  const end = view === 'week' ? addDays(start, 6) : start;
  const doses = buildDoses(medications, records, start, end, now);
  const days = Array.from({ length: 7 }, (_, i) => addDays(start, i));
  // صفوف الجدول: كل الأوقات الموجودة في الفترة
  const times = [...new Set(doses.map((d) => d.time))].sort();
  const next = buildDoses(medications, records, now, addDays(now, 7), now).filter((d) => d.status === 'due' || d.status === 'upcoming');
  const s = stats(doses);

  // نص الفترة المعروضة
  const month = (d) => d.toLocaleDateString(t('ar-EG', 'en-GB'), { month: 'short' });
  const range = view === 'week' ? `${start.getDate()} ${month(start)} – ${end.getDate()} ${month(end)}, ${end.getFullYear()}` : `${start.getDate()} ${month(start)}, ${start.getFullYear()}`;
  // تبديل نمط العرض والعودة إلى الفترة الحالية
  const change = (v) => { setView(v); setOffset(0); };
  const dayName = (d) => (d.date === toKey(now) ? t('اليوم', 'Today') : d.date === toKey(addDays(now, 1)) ? t('غداً', 'Tomorrow') : d.date.slice(5).split('-').reverse().join('/'));

  // بطاقة الجرعة داخل الجدول
  const Chip = ({ d }) => (
    <button className={`chip c-${d.med.color} ${d.status}`} onClick={() => setSelected(d)} title={DOSE_STATUS[d.status][settings.lang === 'ar' ? 1 : 0]}>
      <b>{d.med.name}</b><span>{d.med.dose}</span>{d.status === 'taken' && <FaCheck />}{d.status === 'missed' && <FaXmark />}
    </button>
  );

  return (
    <>
      <Hero image={image} title={<Title en="Schedule" ar="جدول المواعيد" />} subtitle={t('اعرض وأدر جدول أدويتك', 'View and manage your medication schedule')} />

      {/* أزرار نمط العرض والتنقل بين الفترات */}
      <section className="sched-bar">
        <div className="switch">
          <button className={view === 'week' ? 'on' : ''} onClick={() => change('week')}><FaCalendarDays /><Bi en="Weekly View" ar="عرض أسبوعي" /></button>
          <button className={view === 'day' ? 'on' : ''} onClick={() => change('day')}><FaCalendarDays /><Bi en="Daily View" ar="عرض يومي" /></button>
        </div>
        <div className="pager card">
          <button onClick={() => setOffset(offset - 1)} aria-label="previous"><FaChevronLeft /></button>
          <button className="range" onClick={() => setOffset(0)}><FaCalendarDays /> {range}</button>
          <button onClick={() => setOffset(offset + 1)} aria-label="next"><FaChevronRight /></button>
        </div>
      </section>

      <section className="grid sched">
        <div className="card panel table-wrap">
          {view === 'week' ? (
            <table className="week">
              <thead><tr><th />{days.map((d) => <th key={toKey(d)} className={toKey(d) === toKey(now) ? 'today' : ''}><b>{t(DAYS_AR, DAYS_EN)[d.getDay()]}</b><span>{pad(d.getDate())}/{pad(d.getMonth() + 1)}</span></th>)}</tr></thead>
              <tbody>{times.map((time) => (<tr key={time}><th>{time12(time, settings.lang)}</th>{days.map((d) => <td key={toKey(d)}>{doses.filter((x) => x.time === time && x.date === toKey(d)).map((x) => <Chip key={x.id} d={x} />)}</td>)}</tr>))}</tbody>
            </table>
          ) : (
            /* الخط الزمني اليومي */
            <ol className="timeline">
              {doses.map((d) => (<li key={d.id} className={d.status}><b>{time12(d.time, settings.lang)}</b><button onClick={() => setSelected(d)}><Pill med={d.med} size="round" /><span><b>{d.med.name}</b><small>{d.med.dose}</small></span><em>{DOSE_STATUS[d.status][settings.lang === 'ar' ? 1 : 0]}</em></button></li>))}
            </ol>
          )}
          {doses.length === 0 && <p className="empty">{t('لا توجد جرعات في هذه الفترة', 'No doses in this period')}</p>}
        </div>

        {/* قائمة الجرعات القادمة */}
        <aside className="card panel next">
          <header><h3>{t('الجرعات القادمة', 'Next Doses')}</h3><FaRegClock /></header>
          {next.slice(0, all ? 20 : 3).map((d) => (<button key={d.id} onClick={() => setSelected(d)}><Pill med={d.med} size="round" /><span><b>{dayName(d)}, {time12(d.time, settings.lang)}</b><small>{d.med.name} • {d.med.dose}</small></span></button>))}
          <button className="more" onClick={() => setAll(!all)}>{all ? t('عرض أقل', 'Show Less') : t('عرض كل الجرعات القادمة', 'View All Upcoming Doses')} <FaChevronRight /></button>
        </aside>
      </section>

      {/* نظرة عامة على أدوية الفترة */}
      <section className="card panel">
        <header className="end"><h3><Bi en="Medicine Overview" ar="نظرة عامة على أدويتك" /><FaChartSimple /></h3></header>
        <div className="grid four">
          <div className="card stat"><span className="bubble pink solid red"><FaExclamation /></span><div><b>{s.missed}</b><Bi en="Missed Doses" ar="جرعات فائتة" /></div></div>
          <div className="card stat"><span className="bubble green solid"><FaCheck /></span><div><b>{s.taken}</b><Bi en="Taken Doses" ar="جرعة تم تناولها" /></div></div>
          <div className="card stat"><Ring value={s.rate} size={78} stroke={8} color="#18a7bd"><b>{s.rate === null ? '—' : `${s.rate}%`}</b></Ring><div><Bi en="Adherence Rate" ar="معدل الالتزام" /></div></div>
          <div className="card stat"><span className="bubble"><FaCapsules /></span><div><b>{medications.filter(isActive).length}</b><Bi en="Active Medications" ar="أدوية نشطة" /></div></div>
        </div>
      </section>

      {/* تفاصيل الجرعة وتسجيل حالتها (الجرعات البعيدة لا يمكن تسجيلها مسبقاً) */}
      {selected && (
        <Modal title={`${selected.med.name} • ${selected.med.dose}`} onClose={() => setSelected(null)}>
          <p dir="ltr">{selected.date} • {time12(selected.time, settings.lang)}</p>
          {selected.status === 'upcoming' ? <p>{t('لم يحن موعد هذه الجرعة بعد', 'This dose is not due yet')}</p> : <DoseActions dose={selected} onDone={() => setSelected(null)} />}
        </Modal>
      )}
    </>
  );
}
