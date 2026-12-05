import { useEffect, useRef } from 'react';
import { useApp } from '../context/AppContext.jsx';
import { addDays, time12, toDate, toKey } from '../utils/date.js';
import { buildDoses, isActive } from '../utils/schedule.js';

function push(title, body) {
  try {
    if ('Notification' in window && Notification.permission === 'granted') new Notification(title, { body });
  } catch { /* بعض المتصفحات في الهواتف لا تدعم هذه الطريقة */ }
}

export function useReminders() {
  const { medications, records, settings, now, t, loggedIn } = useApp();
  const sent = useRef(new Set());
  const doses = buildDoses(medications, records, addDays(now, -1), now, now);

  const due = settings.reminders
    ? doses.filter((d) => d.status === 'due' && (d.record?.snoozeUntil || toDate(d.date, d.time).getTime()) <= now.getTime())
    : [];
  const missed = settings.missedAlerts ? doses.filter((d) => d.status === 'missed' && !d.record?.status) : [];
  const ended = medications.filter((m) => isActive(m) && m.endDate && m.endDate < toKey(now));

  const alerts = [
    ...due.map((d) => ({ key: `due-${d.id}-${d.record?.snoozeUntil || ''}`, type: 'due', dose: d, title: t('حان موعد الدواء', 'Time for your medication'), body: `${d.med.name} • ${d.med.dose} • ${time12(d.time, settings.lang)}` })),
    ...missed.map((d) => ({ key: `missed-${d.id}`, type: 'missed', dose: d, title: t('جرعة فائتة', 'Missed dose'), body: `${d.med.name} • ${time12(d.time, settings.lang)}` })),
    ...ended.map((m) => ({ key: `end-${m.id}`, type: 'end', title: t('انتهت مدة العلاج', 'Treatment period ended'), body: m.name })),
  ];

  useEffect(() => {
    if (!loggedIn) return;
    alerts.forEach((a) => {
      if (sent.current.has(a.key)) return;
      sent.current.add(a.key);
      push(a.title, a.body);
    });
  });

  if (settings.tips) alerts.push({ key: 'tip', type: 'tip', title: t('نصيحة صحية', 'Health tip'), body: t('اشرب كمية كافية من الماء خلال اليوم.', 'Stay hydrated during the day.') });
  return alerts;
}
