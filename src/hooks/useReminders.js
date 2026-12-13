// نظام التذكير: يراقب مواعيد الجرعات ويرسل إشعارات
import { useEffect, useRef } from 'react';
import { useApp } from '../context/AppContext.jsx';
import { addDays, time12, toDate, toKey } from '../utils/date.js';
import { buildDoses, isActive } from '../utils/schedule.js';

// ترسل إشعار متصفح إذا كان المستخدم قد منح الإذن
function push(title, body) {
  try {
    if (!('Notification' in window) || Notification.permission !== 'granted') return;
    const options = { body, icon: './icons/icon-192.png' };
    // هواتف Android تتطلب إرسال الإشعار عبر عامل الخدمة
    if (navigator.serviceWorker?.controller) navigator.serviceWorker.ready.then((r) => r.showNotification(title, options));
    else new Notification(title, options);
  } catch { /* بعض المتصفحات في الهواتف لا تدعم هذه الطريقة */ }
}

// تعيد قائمة التنبيهات الحالية وترسل الجديد منها
export function useReminders() {
  const { medications, records, settings, now, t, loggedIn } = useApp();
  const sent = useRef(new Set());
  const doses = buildDoses(medications, records, addDays(now, -1), now, now);

  // الجرعات التي حان موعدها ولم تسجل (مع احترام التأجيل)
  const due = settings.reminders
    ? doses.filter((d) => d.status === 'due' && (d.record?.snoozeUntil || toDate(d.date, d.time).getTime()) <= now.getTime())
    : [];
  // الجرعات الفائتة غير المسجلة
  const missed = settings.missedAlerts ? doses.filter((d) => d.status === 'missed' && !d.record?.status) : [];
  // الأدوية التي انتهت مدة علاجها
  const ended = medications.filter((m) => isActive(m) && m.endDate && m.endDate < toKey(now));

  const alerts = [
    ...due.map((d) => ({ key: `due-${d.id}-${d.record?.snoozeUntil || ''}`, type: 'due', dose: d, title: t('حان موعد الدواء', 'Time for your medication'), body: `${d.med.name} • ${d.med.dose} • ${time12(d.time, settings.lang)}` })),
    ...missed.map((d) => ({ key: `missed-${d.id}`, type: 'missed', dose: d, title: t('جرعة فائتة', 'Missed dose'), body: `${d.med.name} • ${time12(d.time, settings.lang)}` })),
    ...ended.map((m) => ({ key: `end-${m.id}`, type: 'end', title: t('انتهت مدة العلاج', 'Treatment period ended'), body: m.name })),
  ];

  // نرسل كل تنبيه مرة واحدة فقط
  useEffect(() => {
    if (!loggedIn) return;
    alerts.forEach((a) => {
      if (sent.current.has(a.key)) return;
      sent.current.add(a.key);
      push(a.title, a.body);
    });
  });

  // النصيحة الصحية الاختيارية تظهر في القائمة فقط
  if (settings.tips) alerts.push({ key: 'tip', type: 'tip', title: t('نصيحة صحية', 'Health tip'), body: t('اشرب كمية كافية من الماء خلال اليوم.', 'Stay hydrated during the day.') });
  return alerts;
}
