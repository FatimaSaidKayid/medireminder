// الحالة المركزية للتطبيق باستخدام React Context
import { createContext, useContext, useEffect, useMemo, useState } from 'react';
import { createAccount, DEFAULT_SETTINGS } from '../data/account.js';
import { nowIn } from '../utils/date.js';

// مفتاح التخزين في المتصفح (يقوم مقام قاعدة البيانات في هذه النسخة)
const STORAGE_KEY = 'medireminder-v2';
const AppContext = createContext(null);

// نقرأ الحسابات المحفوظة، وإن لم توجد نبدأ بتطبيق فارغ
function load() {
  try {
    const saved = JSON.parse(localStorage.getItem(STORAGE_KEY));
    if (saved?.accounts) return saved;
  } catch { /* التخزين غير متاح أو تالف */ }
  return { accounts: {}, current: null, guest: DEFAULT_SETTINGS };
}

// المزود: يحفظ البيانات ويوفر دوال التعديل لكل المكونات
export function AppProvider({ children }) {
  const [store, setStore] = useState(load);
  const [tick, setTick] = useState(0);
  const [toast, setToast] = useState('');
  // بيانات المستخدم الحالي فقط، أو قالب فارغ للزائر
  const data = useMemo(() => store.accounts[store.current] || createAccount({}, store.guest), [store]);

  // نحفظ كل تغيير تلقائياً
  useEffect(() => {
    try { localStorage.setItem(STORAGE_KEY, JSON.stringify(store)); } catch { /* نتجاهل خطأ التخزين */ }
  }, [store]);

  // نحدث الوقت كل 5 ثوانٍ حتى تتغير حالات الجرعات تلقائياً
  useEffect(() => {
    const timer = setInterval(() => setTick((t) => t + 1), 5000);
    return () => clearInterval(timer);
  }, []);

  // نغير لغة واتجاه الصفحة حسب اختيار المستخدم
  const { lang, timeZone } = data.settings;
  // الاتجاه يتبع اللغة دائماً
  const rtl = lang === 'ar';
  useEffect(() => {
    document.documentElement.lang = lang;
    document.documentElement.dir = rtl ? 'rtl' : 'ltr';
  }, [lang, rtl]);

  // نطبق المظهر المختار على الصفحة كلها
  useEffect(() => { document.documentElement.dataset.theme = store.theme || 'light'; }, [store.theme]);

  // نخفي رسالة التأكيد بعد ثلاث ثوانٍ
  useEffect(() => {
    if (!toast) return undefined;
    const timer = setTimeout(() => setToast(''), 3000);
    return () => clearTimeout(timer);
  }, [toast]);

  // الوقت الحالي داخل المنطقة الزمنية المختارة
  const now = useMemo(() => nowIn(timeZone), [timeZone, tick, store]);

  // دوال تعديل البيانات
  const actions = useMemo(() => {
    // تعدل بيانات الحساب الحالي، أو إعدادات الزائر قبل الدخول
    const setData = (change) => setStore((s) => {
      const account = s.accounts[s.current];
      if (!account) return { ...s, guest: change(createAccount({}, s.guest)).settings };
      return { ...s, accounts: { ...s.accounts, [s.current]: change(account) } };
    });
    return {
    // التبديل بين الوضع النهاري والليلي (يحفظ على الجهاز)
    toggleTheme: () => setStore((s) => ({ ...s, theme: s.theme === 'dark' ? 'light' : 'dark' })),
    // تعديل أي جزء من بيانات المستخدم
    patch: (changes) => setData((d) => ({ ...d, ...changes })),
    // إنشاء حساب جديد ببيانات فارغة ثم الدخول إليه
    register: (user) => setStore((s) => {
      const id = `u${Date.now()}`;
      return { ...s, current: id, accounts: { ...s.accounts, [id]: createAccount(user, s.guest) } };
    }),
    // الدخول إلى حساب موجود
    login: (id) => setStore((s) => ({ ...s, current: id })),
    // الخروج مع إبقاء لغة آخر مستخدم لشاشة الدخول
    logout: () => setStore((s) => ({ ...s, current: null, guest: { ...DEFAULT_SETTINGS, lang: s.accounts[s.current]?.settings.lang || 'ar', rtl: s.accounts[s.current]?.settings.rtl || false } })),
    // حذف الحساب الحالي وبياناته فقط
    deleteAccount: () => setStore((s) => {
      const accounts = { ...s.accounts };
      delete accounts[s.current];
      return { ...s, accounts, current: null };
    }),
    // اختيار اللغة: العربية من اليمين لليسار والإنجليزية من اليسار لليمين
    setLang: (l) => setData((d) => ({ ...d, settings: { ...d.settings, lang: l, rtl: l === 'ar' } })),
    // إضافة دواء جديد أو تحديث دواء موجود
    saveMed: (med) => setData((d) => ({
      ...d,
      medications: d.medications.some((m) => m.id === med.id)
        ? d.medications.map((m) => (m.id === med.id ? med : m))
        : [...d.medications, med],
    })),
    // تغيير حالة العلاج مع فتح أو إغلاق فترة الإيقاف
    setMedStatus: (id, status) => setData((d) => ({
      ...d,
      medications: d.medications.map((m) => {
        if (m.id !== id) return m;
        const active = status === 'ongoing' || status === 'progress';
        const open = (m.pauses || []).some((p) => !p.to);
        let pauses = m.pauses || [];
        if (active && open) pauses = pauses.map((p) => (p.to ? p : { ...p, to: Date.now() }));
        if (!active && !open) pauses = [...pauses, { from: Date.now() }];
        return { ...m, status, pauses };
      }),
    })),
    // حذف دواء مع إبقاء بقية البيانات
    removeMed: (id) => setData((d) => ({ ...d, medications: d.medications.filter((m) => m.id !== id) })),
    // تسجيل حالة جرعة (تم / فاتت / تخطي / تأجيل)
    record: (doseKey, value) => setData((d) => ({ ...d, records: { ...d.records, [doseKey]: { ...d.records[doseKey], ...value } } })),
    notify: setToast,
    };
  }, []);

  // دالة الترجمة: تعيد النص المناسب للغة الحالية
  const t = (ar, en) => (lang === 'ar' ? ar : en);

  return <AppContext.Provider value={{ ...data, settings: { ...data.settings, rtl }, theme: store.theme || 'light', ...actions, accounts: store.accounts, current: store.current, loggedIn: Boolean(store.accounts[store.current]), now, t, toast }}>{children}</AppContext.Provider>;
}

// خطاف مختصر للوصول إلى الحالة من أي مكون
export const useApp = () => useContext(AppContext);
