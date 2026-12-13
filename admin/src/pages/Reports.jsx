// تقارير الالتزام: يومي / أسبوعي / شهري مع تصدير CSV
import { useState } from 'react';
import { A } from '../api.js';
import { Async, Bars, Empty, rate, useLoad, useT } from '../ui.jsx';

export default function Reports() {
  const t = useT();
  const [period, setPeriod] = useState('daily');
  const [days, setDays] = useState(30);
  const [busy, setBusy] = useState(false);
  const st = useLoad(() => A.adherence(period, days), [period, days]);
  const exportCsv = async () => {
    setBusy(true);
    try { const b = await A.adherenceCsv(period, days); const a = document.createElement('a'); a.href = URL.createObjectURL(b); a.download = `adherence-${period}.csv`; a.click(); URL.revokeObjectURL(a.href); } catch { /* يظهر الزر مرة أخرى */ }
    setBusy(false);
  };
  return (
    <>
      <div className="toolbar">
        <label>{t('النوع', 'Type')} <select value={period} onChange={(e) => setPeriod(e.target.value)}><option value="daily">{t('يومي', 'Daily')}</option><option value="weekly">{t('أسبوعي', 'Weekly')}</option><option value="monthly">{t('شهري', 'Monthly')}</option></select></label>
        <label>{t('المدة', 'Range')} <select value={days} onChange={(e) => setDays(+e.target.value)}>{[14, 30, 90, 180, 365].map((d) => <option key={d} value={d}>{d} {t('يوماً', 'days')}</option>)}</select></label>
        <button className="btn" disabled={busy} onClick={exportCsv}>{t('تصدير CSV', 'Export CSV')}</button>
      </div>
      <Async state={st}>{(rows) => (
        <section className="card">
          {rows.length ? <Bars points={rows} /> : <Empty>{t('لا توجد سجلات في هذه الفترة', 'No records in this period')}</Empty>}
          {rows.length > 0 && <div className="table-wrap"><table>
            <thead><tr><th>{t('الفترة', 'Period')}</th><th>{t('تم', 'Taken')}</th><th>{t('فائتة', 'Missed')}</th><th>{t('متخطاة', 'Skipped')}</th><th>{t('الالتزام', 'Adherence')}</th></tr></thead>
            <tbody>{[...rows].reverse().map((r) => <tr key={r.period}><td dir="ltr">{r.period}</td><td>{r.taken}</td><td>{r.missed}</td><td>{r.skipped}</td><td>{rate(r.rate)}</td></tr>)}</tbody>
          </table></div>}
        </section>
      )}</Async>
    </>
  );
}
