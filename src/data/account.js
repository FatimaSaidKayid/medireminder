
export const DEFAULT_SETTINGS = { lang: 'ar', rtl: false, timeZone: '', dateFormat: 'DD/MM/YYYY', reminders: true, sound: true, missedAlerts: true, tips: false };

export const createAccount = (user, settings = DEFAULT_SETTINGS) => ({
  user: { name: '', email: '', phone: '', avatar: '', passwordHash: '', ...user },
  settings: { ...settings },
  medications: [],
  records: {},
});
