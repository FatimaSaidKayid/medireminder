import { addDays, toDate, toKey } from './date.js';

export const GRACE_MIN = 60;

export const doseId = (medId, date, time) => `${medId}|${date}|${time}`;

export const isActive = (med) => med.status === 'ongoing' || med.status === 'progress';

function isDue(med, date, time) {
  if (date < med.startDate || (med.endDate && date > med.endDate)) return false;
  const at = toDate(date, time).getTime();
  if (at < Math.floor(med.createdAt / 60000) * 60000) return false;
  return !(med.pauses || []).some((p) => at >= p.from && (!p.to || at < p.to));
}

export function statusOf(record, date, time, now) {
  if (record?.status) return record.status;
  const at = record?.snoozeUntil || toDate(date, time).getTime();
  const diff = (at - now.getTime()) / 60000;
  if (diff < -GRACE_MIN) return 'missed';
  if (diff <= GRACE_MIN) return 'due';
  return 'upcoming';
}

export function buildDoses(meds, records, from, to, now) {
  const list = [];
  for (let d = new Date(from); toKey(d) <= toKey(to); d = addDays(d, 1)) {
    const date = toKey(d);
    meds.forEach((med) => med.times.forEach((time) => {
      const id = doseId(med.id, date, time);
      const record = records[id];
      if (record?.status || isDue(med, date, time)) {
        list.push({ id, med, date, time, record, status: statusOf(record, date, time, now) });
      }
    }));
  }
  return list.sort((a, b) => (a.date + a.time).localeCompare(b.date + b.time));
}

export function stats(doses) {
  const count = (s) => doses.filter((d) => d.status === s).length;
  const taken = count('taken'), missed = count('missed'), skipped = count('skipped');
  const total = taken + missed + skipped;
  return { taken, missed, skipped, total, rate: total ? Math.round((taken / total) * 100) : null };
}

export function trend(meds, records, from, to, now, points = 7) {
  const days = Math.round((toDate(toKey(to)) - toDate(toKey(from))) / 864e5) + 1;
  const size = Math.max(1, Math.ceil(days / points));
  const out = [];
  for (let i = 0; i < days; i += size) {
    const start = addDays(from, i);
    const end = addDays(from, Math.min(i + size - 1, days - 1));
    out.push({ date: end, value: stats(buildDoses(meds, records, start, end, now)).rate });
  }
  return out;
}
