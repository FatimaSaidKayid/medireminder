// متابعة الجرعات: إجماليات وآخر العمليات بمعرفات مستعارة (U-XXXX) بدل هوية المستخدم
import { useState } from 'react';
import { A } from '../api.js';
import { Async, Bars, Empty, Stat, rate, useLoad, useT } from '../ui.jsx';

export default function Monitoring() {
  const t = useT();
  const [days, setDays] = useState(14);
  const st = useLoad(() => A.monitoring(days), [days]);
  const label = { taken: t('تم', 'Taken'), missed: t('فائتة', 'Missed'), skipped: t('تخطي', 'Skipped') };
  return (
    <>
      <div className="toolbar"><label>{t('الفترة', 'Period')} <select value={days} onChange={(e) => setDays(+e.target.value)}>{[7, 14, 30, 90].map((d) => <option key={d} value={d}>{d} {t('يوماً', 'days')}</option>)}</select></label></div>
      <Async state={st}>{(d) => (
        <>
          <section className="grid">
            <Stat label={t('الالتزام', 'Adherence')} value={rate(d.totals.rate)} />
            <Stat label={t('تم تناولها', 'Taken')} value={d.by_status.taken} />
            <Stat label={t('فائتة', 'Missed')} value={d.by_status.missed} sub={`${t('منها تلقائياً', 'auto-marked')}: ${d.auto_missed}`} />
            <Stat label={t('متخطاة', 'Skipped')} value={d.by_status.skipped} />
          </section>
          <section className="card"><h3>{t('الاتجاه اليومي', 'Daily trend')}</h3>{d.series.length ? <Bars points={d.series} /> : <Empty>{t('لا توجد سجلات', 'No records')}</Empty>}</section>
          <section className="card"><h3>{t('آخر السجلات', 'Latest records')}</h3>
            <div className="table-wrap"><table>
              <thead><tr><th>{t('المستخدم (مستعار)', 'User (pseudonym)')}</th><th>{t('التاريخ', 'Date')}</th><th>{t('الوقت', 'Time')}</th><th>{t('الحالة', 'Status')}</th><th>{t('المصدر', 'Source')}</th></tr></thead>
              <tbody>{d.recent.map((r, i) => <tr key={i}><td dir="ltr">{r.user}</td><td dir="ltr">{r.date}</td><td dir="ltr">{r.time}</td><td><span className={`tag ${r.status}`}>{label[r.status] || '—'}</span></td><td>{r.source === 'auto' ? t('تلقائي', 'Automatic') : t('المستخدم', 'User')}</td></tr>)}</tbody>
            </table>{!d.recent.length && <Empty>{t('لا توجد سجلات', 'No records')}</Empty>}</div></section>
        </>
      )}</Async>
    </>
  );
}
