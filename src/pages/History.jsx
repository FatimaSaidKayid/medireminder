// صفحة سجل الجرعات والتقارير
import { useState } from 'react';
import { FaCalendarDays, FaCapsules, FaExclamation, FaCheck, FaChartSimple, FaRegClock, FaChevronRight, FaArrowUp, FaArrowDown, FaDownload, FaPrint } from 'react-icons/fa6';
import { useApp } from '../context/AppContext.jsx';
import { Hero, Title, Bi } from '../components/UI.jsx';
import { Ring, LineChart, Donut } from '../components/Charts.jsx';
import { addDays, time12, toKey, toDate, formatDate, DAYS_AR, DAYS_EN } from '../utils/date.js';
import { buildDoses, stats, trend, isActive } from '../utils/schedule.js';
import { download, toCsv } from '../utils/export.js';
import { DOSE_STATUS } from './Schedule.jsx';
import image from '../assets/hero-history.jpg';

// الفترات الجاهزة للتقرير (عدد الأيام)
const RANGES = [[7, 'Last 7 Days', 'آخر 7 أيام'], [30, 'Last 30 Days', 'آخر 30 يوم'], [90, 'Last 3 Months', 'آخر 3 أشهر'], [0, 'Custom Range', 'نطاق مخصص']];

// مفتاح الفترة لجرعة: اليوم نفسه أو بداية الأسبوع (الاثنين) أو أول الشهر
function bucketOf(date, period) {
  if (period === 'monthly') return date.slice(0, 7);
  if (period === 'weekly') { const d = toDate(date); return toKey(addDays(d, -((d.getDay() + 6) % 7))); }
  return date;
}

export default function History() {
  const { medications, records, now, settings, record, t } = useApp();
  const [days, setDays] = useState(7);
  const [custom, setCustom] = useState({ from: toKey(addDays(now, -13)), to: toKey(now) });
  const [medId, setMedId] = useState('all');
  const [all, setAll] = useState(false);
  const [period, setPeriod] = useState('daily');

  // تحديد بداية ونهاية الفترة المختارة
  let from = days ? addDays(now, 1 - days) : toDate(custom.from || toKey(now));
  let to = days ? now : toDate(custom.to || toKey(now));
  if (to > now) to = now;
  if (from > to) from = to;
  const meds = medId === 'all' ? medications : medications.filter((m) => m.id === medId);
  // الجرعات المنتهية فقط (لها حالة نهائية)
  const done = (a, b) => buildDoses(meds, records, a, b, now).filter((d) => ['taken', 'missed', 'skipped'].includes(d.status));
  const doses = done(from, to);
  const s = stats(doses);

  // مقارنة مع الفترة السابقة بنفس الطول
  const length = Math.round((toDate(toKey(to)) - toDate(toKey(from))) / 864e5) + 1;
  const prev = stats(done(addDays(from, -length), addDays(from, -1)));
  const diff = s.rate !== null && prev.rate !== null ? s.rate - prev.rate : null;
  const points = trend(meds, records, from, to, now);
  // نسبة كل جزء من إجمالي الجرعات
  const pct = (v) => (s.total ? Math.round((v / s.total) * 100) : 0);
  const parts = [['Taken', 'تم تناولها', s.taken, '#1677f2'], ['Missed', 'تم تفويتها', s.missed, '#ffab57'], ['Skipped', 'تم تخطيها', s.skipped, '#c3d2ec']];
  const rows = [...doses].reverse();

  // تقرير يومي/أسبوعي/شهري محسوب من سجلات الجرعات الفعلية فقط
  const groups = {};
  doses.forEach((d) => { (groups[bucketOf(d.date, period)] ||= []).push(d); });
  const report = Object.keys(groups).sort().reverse().map((k) => ({ key: k, ...stats(groups[k]) }));
  const exportReport = () => download(`adherence-${period}-${toKey(now)}.csv`, toCsv([t(['الفترة', 'تم تناولها', 'فائتة', 'متخطاة', 'الإجمالي', 'الالتزام %'], ['Period', 'Taken', 'Missed', 'Skipped', 'Total', 'Adherence %']), ...report.map((r) => [r.key, r.taken, r.missed, r.skipped, r.total, r.rate ?? ''])]), 'text/csv');
  // عدد الأدوية حسب الحالة
  const byStatus = ['ongoing', 'paused', 'stopped', 'completed'].map((k) => [k, medications.filter((m) => (k === 'ongoing' ? isActive(m) : m.status === k)).length]);
  const STATUS_LABEL = { ongoing: ['Active', 'نشطة'], paused: ['Paused', 'موقوفة مؤقتاً'], stopped: ['Stopped', 'متوقفة'], completed: ['Completed', 'مكتملة'] };

  // تصدير سجل الفترة إلى ملف CSV
  const exportCsv = () => download(`dose-history-${toKey(now)}.csv`, toCsv([t(['التاريخ', 'الوقت', 'الدواء', 'الجرعة', 'الحالة', 'ملاحظات'], ['Date', 'Time', 'Medication', 'Dose', 'Status', 'Notes']), ...rows.map((d) => [d.date, d.time, d.med.name, d.med.dose, t(DOSE_STATUS[d.status][1], DOSE_STATUS[d.status][0]), d.record?.note || ''])]), 'text/csv');

  return (
    <>
      <Hero image={image} title={<Title en="History & Reports" ar="سجل الجرعات والتقارير" />} subtitle={t('تابع سجل أدويتك واعرض تقارير مفصلة', 'Track your medication history and view detailed reports')} />

      {/* اختيار الفترة */}
      <section className="grid four ranges">
        {RANGES.map(([n, en, ar]) => <button key={n} className={`card ${days === n ? 'on' : ''}`} onClick={() => setDays(n)}><FaCalendarDays /><Bi en={en} ar={ar} /></button>)}
      </section>
      {days === 0 && (
        <section className="toolbar">
          <label>{t('من', 'From')} <input type="date" value={custom.from} onChange={(e) => setCustom({ ...custom, from: e.target.value })} /></label>
          <label>{t('إلى', 'To')} <input type="date" value={custom.to} onChange={(e) => setCustom({ ...custom, to: e.target.value })} /></label>
        </section>
      )}

      {/* بطاقات الإحصائيات */}
      <section className="grid four">
        <div className="card stat"><Ring value={s.rate} size={84} stroke={8}><b>{s.rate === null ? '—' : `${s.rate}%`}</b></Ring><div><Bi en="Adherence Rate" ar="معدل الالتزام" />{diff !== null && <small className={diff < 0 ? 'down' : 'up'}>{diff < 0 ? <FaArrowDown /> : <FaArrowUp />} {diff > 0 && '+'}{diff}%</small>}</div></div>
        <div className="card stat"><span className="bubble"><FaCapsules /></span><div><b>{s.taken}</b><Bi en="Taken Doses" ar="جرعة تم تناولها" /></div></div>
        <div className="card stat"><span className="bubble pink solid red"><FaExclamation /></span><div><b>{s.missed}</b><Bi en="Missed Doses" ar="جرعات فائتة" /></div></div>
        <div className="card stat"><span className="bubble"><FaCalendarDays /></span><div><b>{s.total}</b><Bi en="Total Doses" ar="إجمالي الجرعات" /></div></div>
      </section>

      {/* الرسم الخطي ومخطط التوزيع */}
      <section className="grid hist">
        <div className="card panel"><header><h3><Title en="Adherence Trend" ar="اتجاه الالتزام" /></h3><span className="tag">{s.rate === null ? '—' : `${s.rate}%`}</span></header>
          <LineChart points={points.map((p) => p.value)} labels={points.map((p) => (days === 7 ? [t(DAYS_AR, DAYS_EN)[p.date.getDay()]] : [`${p.date.getDate()}/${p.date.getMonth() + 1}`]))} />
        </div>
        <div className="card panel"><header><h3><Bi en="Medication Overview" ar="نظرة عامة على الأدوية" /></h3></header>
          <div className="donut-row">
            <Donut size={170} parts={parts.map((p) => ({ value: p[2], color: p[3] }))}><b>{meds.filter(isActive).length}</b><Bi en="Active" ar="أدوية نشطة" /></Donut>
            <ul className="legend">{parts.map(([en, ar, v, c]) => <li key={en}><i style={{ background: c }} /><Bi en={en} ar={ar} /><b>{pct(v)}%</b></li>)}</ul>
          </div>
        </div>
      </section>

      {/* سجل الجرعات */}
      <section className="card panel">
        <header><h3><FaRegClock />{t('النشاط الأخير', 'Recent Activity')}</h3>
          <div className="tools">
            <select value={medId} onChange={(e) => setMedId(e.target.value)} aria-label="medication"><option value="all">{t('كل الأدوية', 'All medications')}</option>{medications.map((m) => <option key={m.id} value={m.id}>{m.name}</option>)}</select>
            <button className="link" onClick={exportCsv}><FaDownload /> {t('تصدير', 'CSV')}</button>
            <button className="link" onClick={() => window.print()}><FaPrint /> {t('طباعة', 'PDF')}</button>
            <button className="link" onClick={() => setAll(!all)}>{all ? t('عرض أقل', 'Show Less') : t('عرض كل السجلات', 'View All Records')} <FaChevronRight /></button>
          </div>
        </header>
        <div className="table-wrap">
          <table className="log">
            <thead><tr>{[['Date & Time', 'التاريخ والوقت'], ['Medication', 'الدواء'], ['Dose', 'الجرعة'], ['Status', 'الحالة'], ['Notes', 'ملاحظات']].map(([en, ar]) => <th key={en}><Bi en={en} ar={ar} /></th>)}</tr></thead>
            <tbody>
              {rows.slice(0, all ? 300 : 3).map((d) => (
                <tr key={d.id}><td>{formatDate(d.date, settings.dateFormat)} – {time12(d.time, settings.lang)}</td><td>{d.med.name}</td><td>{d.med.dose}</td>
                  <td><span className={`state ${d.status}`}>{d.status === 'taken' ? <FaCheck /> : <FaExclamation />}{t(DOSE_STATUS[d.status][1], DOSE_STATUS[d.status][0])}</span></td>
                  <td><input defaultValue={d.record?.note || ''} placeholder="—" aria-label="note" onBlur={(e) => e.target.value !== (d.record?.note || '') && record(d.id, { status: d.status, note: e.target.value })} /></td></tr>
              ))}
            </tbody>
          </table>
          {rows.length === 0 && <p className="empty">{t('لا توجد سجلات', 'No records')}</p>}
        </div>
      </section>

      {/* تقارير الفترات وحالة الأدوية */}
      <section className="card panel">
        <header><h3><FaChartSimple />{t('تقرير الالتزام', 'Adherence Report')}</h3>
          <div className="tools">
            <select value={period} onChange={(e) => setPeriod(e.target.value)} aria-label="period"><option value="daily">{t('يومي', 'Daily')}</option><option value="weekly">{t('أسبوعي', 'Weekly')}</option><option value="monthly">{t('شهري', 'Monthly')}</option></select>
            <button className="link" onClick={exportReport} disabled={!report.length}><FaDownload /> {t('تصدير التقرير', 'Export report')}</button>
          </div>
        </header>
        <ul className="legend status-counts">{byStatus.map(([k, n]) => <li key={k}><Bi en={STATUS_LABEL[k][0]} ar={STATUS_LABEL[k][1]} /><b>{n}</b></li>)}</ul>
        <div className="table-wrap">
          <table className="log">
            <thead><tr>{[['Period', 'الفترة'], ['Taken', 'تم تناولها'], ['Missed', 'فائتة'], ['Skipped', 'متخطاة'], ['Adherence', 'الالتزام']].map(([en, ar]) => <th key={en}><Bi en={en} ar={ar} /></th>)}</tr></thead>
            <tbody>{report.slice(0, 60).map((r) => <tr key={r.key}><td dir="ltr">{r.key}</td><td>{r.taken}</td><td>{r.missed}</td><td>{r.skipped}</td><td>{r.rate === null ? '—' : `${r.rate}%`}</td></tr>)}</tbody>
          </table>
          {report.length === 0 && <p className="empty-state">{medications.length ? t('لا توجد جرعات مسجلة في هذه الفترة بعد', 'No recorded doses in this period yet') : t('أضف دواءً أولاً لتظهر التقارير', 'Add a medication first to see reports')}</p>}
        </div>
      </section>

      {/* إحصائيات حسب كل دواء */}
      <section className="card panel">
        <header><h3><FaChartSimple />{t('حسب الدواء', 'By Medication')}</h3></header>
        {meds.map((m) => { const x = stats(doses.filter((d) => d.med.id === m.id)); return (<div className="bar-row" key={m.id}><span>{m.name}</span><div className="bar"><i style={{ width: `${x.rate || 0}%` }} /></div><b>{x.rate === null ? '—' : `${x.rate}%`}</b></div>); })}
      </section>
    </>
  );
}
