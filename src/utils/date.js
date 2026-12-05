// دوال مساعدة للتعامل مع التواريخ والأوقات

// تضيف صفراً على يسار الأرقام الصغيرة (5 تصبح 05)
export const pad = (n) => String(n).padStart(2, '0');

// تحول كائن التاريخ إلى نص بصيغة YYYY-MM-DD حسب التوقيت المحلي
export const toKey = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;

// تدمج تاريخاً (YYYY-MM-DD) مع وقت (HH:MM) في كائن Date
export const toDate = (key, time = '00:00') => new Date(`${key}T${time}:00`);

// تضيف أو تطرح عدداً من الأيام من تاريخ معين
export const addDays = (d, n) => { const x = new Date(d); x.setDate(x.getDate() + n); return x; };

// تحول الوقت من نظام 24 ساعة إلى 12 ساعة بالإنجليزية أو العربية
export const time12 = (t, lang = 'en') => {
  const [h, m] = t.split(':').map(Number);
  const suffix = lang === 'ar' ? (h < 12 ? 'ص' : 'م') : h < 12 ? 'AM' : 'PM';
  return `${pad(h % 12 || 12)}:${pad(m)} ${suffix}`;
};

// تعرض التاريخ حسب التنسيق الذي اختاره المستخدم في الإعدادات
export const formatDate = (key, format = 'DD/MM/YYYY') => {
  const [y, m, d] = key.split('-');
  return format.replace('YYYY', y).replace('MM', m).replace('DD', d);
};

// أسماء الأيام باللغتين، وترتيبها يطابق دالة getDay (الأحد = 0)
export const DAYS_EN = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
export const DAYS_AR = ['الأحد', 'الاثنين', 'الثلاثاء', 'الأربعاء', 'الخميس', 'الجمعة', 'السبت'];

// تعيد التاريخ والوقت الحاليين داخل المنطقة الزمنية المختارة
export const nowIn = (timeZone) => {
  if (!timeZone) return new Date();
  return new Date(new Date().toLocaleString('en-US', { timeZone }));
};
