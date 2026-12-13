// متابعة الإشعارات: المرسلة والفاشلة واستجابات المستخدمين
import { A } from '../api.js';
import { Async, Empty, Stat, useLoad, useT } from '../ui.jsx';

export default function Reminders() {
  const t = useT();
  const st = useLoad(A.reminders);
  const status = { sent: t('أُرسل', 'Sent'), failed: t('فشل', 'Failed'), no_subscription: t('بلا اشتراك', 'No subscription') };
  const kind = (k) => (k.startsWith('snooze') ? t('تأجيل', 'Snooze') : { due: t('موعد الجرعة', 'Due'), missed: t('جرعة فائتة', 'Missed'), end: t('انتهاء العلاج', 'Course end') }[k] || k);
  return (
    <Async state={st}>{(d) => (
      <>
        <section className="grid">
          <Stat label={t('إجمالي الإشعارات', 'Total')} value={d.summary.total} />
          <Stat label={t('أُرسلت', 'Sent')} value={d.summary.sent} />
          <Stat label={t('فشلت', 'Failed')} value={d.summary.failed} sub={`${t('بلا اشتراك', 'no subscription')}: ${d.summary.no_subscription}`} />
          <Stat label={t('استجاب المستخدم', 'User responded')} value={d.summary.responded} sub={`${t('أجهزة مشتركة', 'subscribed devices')}: ${d.subscriptions}`} />
        </section>
        <section className="card"><h3>{t('آخر الإشعارات', 'Latest notifications')}</h3>
          <p className="muted">{t('لا يضمن Web Push وصول كل إشعار؛ يعتمد على المتصفح والجهاز.', 'Web Push delivery is not guaranteed; it depends on the browser and device.')}</p>
          <div className="table-wrap"><table>
            <thead><tr><th>{t('المستخدم (مستعار)', 'User (pseudonym)')}</th><th>{t('الجرعة', 'Dose')}</th><th>{t('النوع', 'Type')}</th><th>{t('الحالة', 'Status')}</th><th>{t('الإرسال', 'Sent at')}</th><th>{t('استجابة', 'Response')}</th></tr></thead>
            <tbody>{d.items.map((r, i) => <tr key={i}><td dir="ltr">{r.user}</td><td dir="ltr">{r.dose_date} {r.dose_time}</td><td>{kind(r.kind)}</td><td><span className={`tag ${r.status}`}>{status[r.status] || r.status}</span></td><td dir="ltr">{(r.sent_at || '').slice(0, 16).replace('T', ' ')}</td><td>{r.response || '—'}</td></tr>)}</tbody>
          </table>{!d.items.length && <Empty>{t('لم تُرسل إشعارات بعد', 'No notifications sent yet')}</Empty>}</div></section>
      </>
    )}</Async>
  );
}
