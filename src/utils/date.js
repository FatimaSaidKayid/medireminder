export const pad = (n) => String(n).padStart(2, '0');

export const toKey = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;

export const toDate = (key, time = '00:00') => new Date(`${key}T${time}:00`);

export const addDays = (d, n) => { const x = new Date(d); x.setDate(x.getDate() + n); return x; };

export const time12 = (t, lang = 'en') => {
  const [h, m] = t.split(':').map(Number);
  const suffix = lang === 'ar' ? (h < 12 ? 'ص' : 'م') : h < 12 ? 'AM' : 'PM';
  return `${pad(h % 12 || 12)}:${pad(m)} ${suffix}`;
};

export const formatDate = (key, format = 'DD/MM/YYYY') => {
  const [y, m, d] = key.split('-');
  return format.replace('YYYY', y).replace('MM', m).replace('DD', d);
};

export const DAYS_EN = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
export const DAYS_AR = ['الأحد', 'الاثنين', 'الثلاثاء', 'الأربعاء', 'الخميس', 'الجمعة', 'السبت'];

export const nowIn = (timeZone) => {
  if (!timeZone) return new Date();
  return new Date(new Date().toLocaleString('en-US', { timeZone }));
};
