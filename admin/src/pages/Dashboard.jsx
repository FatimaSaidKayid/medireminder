// لوحة المسؤول الرئيسية: إحصائيات عامة (بدون بيانات شخصية)
import { A } from '../api.js';
import { Async, Bars, Stat, rate, useLoad, useT } from '../ui.jsx';

export default function Dashboard() {
  const t = useT();
  const st = useLoad(A.stats);
  return (
    <Async state={st}>{(d) => (
      <>
        <section className="grid">
          <Stat label={t('المستخدمون', 'Users')} value={d.users.total} sub={`${t('نشطون', 'active')}: ${d.users.active} • ${t('جدد (7 أيام)', 'new (7d)')}: ${d.users.new_7d}`} />
          <Stat label={t('الأدوية المسجلة', 'Medications')} value={d.medications.total} sub={`${t('نشطة', 'active')}: ${d.medications.active} • ${t('متوقفة', 'stopped')}: ${d.medications.stopped}`} />
          <Stat label={t('الالتزام العام', 'Overall adherence')} value={rate(d.adherence.rate)} sub={`${t('تناول', 'taken')}: ${d.adherence.taken} • ${t('فائتة', 'missed')}: ${d.adherence.missed}`} />
          <Stat label={t('الإشعارات', 'Notifications')} value={d.reminders.total} sub={`${t('أُرسلت', 'sent')}: ${d.reminders.sent} • ${t('فشلت', 'failed')}: ${d.reminders.failed} • ${t('استجاب المستخدم', 'responded')}: ${d.reminders.responded}`} />
        </section>
        <section className="card"><h3>{t('الالتزام اليومي (آخر 14 يوماً)', 'Daily adherence (last 14 days)')}</h3>
          {d.series.length ? <Bars points={d.series} /> : <p className="muted">{t('لا توجد سجلات جرعات بعد', 'No dose records yet')}</p>}</section>
      </>
    )}</Async>
  );
}
