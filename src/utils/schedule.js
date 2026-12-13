// منطق جدول الجرعات والإحصائيات (قلب التطبيق)
import { addDays, toDate, toKey } from './date.js';

// المدة بالدقائق التي تعتبر الجرعة بعدها فائتة إذا لم تسجل
export const GRACE_MIN = 60;

// مفتاح فريد لكل جرعة: رقم الدواء + التاريخ + الوقت
export const doseId = (medId, date, time) => `${medId}|${date}|${time}`;

// حالات العلاج التي تعتبر الدواء فيها نشطاً
export const isActive = (med) => med.status === 'ongoing' || med.status === 'progress';

// تتحقق هل هذه الجرعة مطلوبة (داخل مدة العلاج وليست أثناء فترة إيقاف)
function isDue(med, date, time) {
  if (date < med.startDate || (med.endDate && date > med.endDate)) return false;
  const at = toDate(date, time).getTime();
  // لا نحسب جرعات سبقت إضافة الدواء
  if (at < Math.floor(med.createdAt / 60000) * 60000) return false;
  // نستبعد الجرعات الواقعة داخل أي فترة إيقاف (مفتوحة أو منتهية)
  return !(med.pauses || []).some((p) => at >= p.from && (!p.to || at < p.to));
}

// تحدد حالة الجرعة: المسجلة أولاً، وإلا نحسبها من الوقت الحالي
export function statusOf(record, date, time, now) {
  if (record?.status) return record.status;
  const at = record?.snoozeUntil || toDate(date, time).getTime();
  const diff = (at - now.getTime()) / 60000;
  if (diff < -GRACE_MIN) return 'missed';
  if (diff <= GRACE_MIN) return 'due';
  return 'upcoming';
}

// تنشئ تلقائياً كل الجرعات بين تاريخين، مرتبة حسب الوقت
export function buildDoses(meds, records, from, to, now) {
  const list = [];
  // نمر على كل يوم في الفترة المطلوبة
  for (let d = new Date(from); toKey(d) <= toKey(to); d = addDays(d, 1)) {
    const date = toKey(d);
    // ثم على كل دواء وكل موعد من مواعيده
    meds.forEach((med) => med.times.forEach((time) => {
      const id = doseId(med.id, date, time);
      const record = records[id];
      // الجرعة المسجلة تبقى في السجل حتى لو توقف الدواء لاحقاً
      if (record?.status || isDue(med, date, time)) {
        list.push({ id, med, date, time, record, status: statusOf(record, date, time, now) });
      }
    }));
  }
  return list.sort((a, b) => (a.date + a.time).localeCompare(b.date + b.time));
}

// تحسب الإحصائيات: المتناولة والفائتة والمتخطاة ونسبة الالتزام
export function stats(doses) {
  const count = (s) => doses.filter((d) => d.status === s).length;
  const taken = count('taken'), missed = count('missed'), skipped = count('skipped');
  const total = taken + missed + skipped;
  return { taken, missed, skipped, total, rate: total ? Math.round((taken / total) * 100) : null };
}

// تجمع نسبة الالتزام على شكل نقاط للرسم البياني (يومياً أو على مجموعات أيام)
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
