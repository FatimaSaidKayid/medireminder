// الحالة المركزية للتطبيق باستخدام React Context
import { createContext, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { createAccount, DEFAULT_SETTINGS } from '../data/account.js';
import { nowIn } from '../utils/date.js';
import { api, friendly, getSession, remoteEnabled, setSession } from '../api/client.js';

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
  // حالة المزامنة مع الخادم: idle | loading | error
  const [sync, setSync] = useState(remoteEnabled() && getSession() ? 'loading' : 'idle');
  const storeRef = useRef(store);
  storeRef.current = store;
  // بيانات المستخدم الحالي فقط، أو قالب فارغ للزائر
  const data = useMemo(() => store.accounts[store.current] || createAccount({}, store.guest), [store]);

  // عند فتح التطبيق وفيه جلسة محفوظة نحمّل بياناتنا من الخادم
  useEffect(() => {
    if (!remoteEnabled()) return;
    if (!getSession()) { setStore((s) => (s.current ? { ...s, current: null, accounts: {} } : s)); return; }
    actions.reload();
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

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
    const lang = () => (storeRef.current.accounts[storeRef.current.current]?.settings.lang || storeRef.current.guest.lang || 'ar');
    const tr = (ar, en) => (lang() === 'ar' ? ar : en);
    // نحمّل كل بيانات المستخدم من الخادم ونضعها كحساب محلي مؤقت (نسخة للعرض)
    const loadSnapshot = async (guest) => {
      const snap = await api.snapshot();
      const u = snap.user;
      const settings = { ...DEFAULT_SETTINGS, ...(guest || {}), ...u.settings, deviceTimeZone: Intl.DateTimeFormat().resolvedOptions().timeZone };
      settings.rtl = settings.lang === 'ar';
      const account = createAccount({ name: u.name, email: u.email, phone: u.phone, avatar: u.avatar, role: u.role }, settings);
      account.medications = snap.medications;
      account.records = snap.records;
      setStore((s) => ({ ...s, current: u.id, accounts: { [u.id]: account } }));
      // أول دخول: نحفظ اللغة المختارة وتوقيت الجهاز في الخادم
      if (!u.settings || !u.settings.lang || u.settings.deviceTimeZone !== settings.deviceTimeZone) api.putSettings(settings).catch(() => null);
      setSync('idle');
    };
    // ننفذ كتابة على الخادم؛ عند الفشل نخبر المستخدم ونعيد تحميل الحالة الصحيحة
    const remote = (fn) => {
      if (!remoteEnabled() || !getSession()) return;
      fn().catch((err) => {
        setToast(err.status === 401 ? tr('انتهت الجلسة. سجّل الدخول مرة أخرى', 'Session expired. Please sign in again') : tr('تعذر حفظ التغيير على الخادم', 'Could not save the change to the server'));
        if (err.status === 401) { setSession(null); setStore((s) => ({ ...s, current: null, accounts: {} })); } else loadSnapshot().catch(() => null);
      });
    };
    return {
    // الدخول والتسجيل عبر الخادم: ترجع نص الخطأ أو null عند النجاح
    remoteAuth: async (mode, form) => {
      try {
        const res = mode === 'up' ? await api.register({ email: form.email, password: form.password, name: form.name, phone: form.phone }) : await api.login({ email: form.email, password: form.password });
        if (res.needsConfirmation) return { confirm: true };
        setSession({ token: res.token, refreshToken: res.refreshToken, userId: res.userId });
        await loadSnapshot(storeRef.current.guest);
        return { ok: true };
      } catch (err) { return { error: friendly(err, tr) }; }
    },
    reload: () => loadSnapshot().catch(() => setSync('error')),
    // التبديل بين الوضع النهاري والليلي (يحفظ على الجهاز)
    toggleTheme: () => setStore((s) => ({ ...s, theme: s.theme === 'dark' ? 'light' : 'dark' })),
    // تعديل أي جزء من بيانات المستخدم
    patch: (changes) => {
      setData((d) => ({ ...d, ...changes }));
      if (changes.user) remote(() => api.patchMe({ name: changes.user.name, phone: changes.user.phone || '', avatar: changes.user.avatar || '' }));
      if (changes.settings) remote(() => api.putSettings(changes.settings));
    },
    // إنشاء حساب جديد ببيانات فارغة ثم الدخول إليه
    register: (user) => setStore((s) => {
      const id = `u${Date.now()}`;
      return { ...s, current: id, accounts: { ...s.accounts, [id]: createAccount(user, s.guest) } };
    }),
    // الدخول إلى حساب موجود
    login: (id) => setStore((s) => ({ ...s, current: id })),
    // الخروج مع إبقاء لغة آخر مستخدم لشاشة الدخول
    logout: () => { if (remoteEnabled()) { api.logout(); setSession(null); } setStore((s) => ({ ...s, current: null, accounts: remoteEnabled() ? {} : s.accounts, guest: { ...DEFAULT_SETTINGS, lang: s.accounts[s.current]?.settings.lang || 'ar', rtl: s.accounts[s.current]?.settings.rtl || false } })); },
    // حذف الحساب الحالي وبياناته فقط
    deleteAccount: () => { if (remoteEnabled() && getSession()) { api.deleteMe().then(() => { setSession(null); setStore((s) => ({ ...s, current: null, accounts: {} })); }).catch(() => setToast(tr('تعذر حذف الحساب', 'Could not delete the account'))); return; } setStore((s) => {
      const accounts = { ...s.accounts };
      delete accounts[s.current];
      return { ...s, accounts, current: null };
    }); },
    // اختيار اللغة: العربية من اليمين لليسار والإنجليزية من اليسار لليمين
    setLang: (l) => {
      setData((d) => ({ ...d, settings: { ...d.settings, lang: l, rtl: l === 'ar' } }));
      const acc = storeRef.current.accounts[storeRef.current.current];
      if (acc) remote(() => api.putSettings({ ...acc.settings, lang: l, rtl: l === 'ar' }));
    },
    // إضافة دواء جديد أو تحديث دواء موجود
    saveMed: (med) => { remote(() => api.putMed(med)); setData((d) => ({
      ...d,
      medications: d.medications.some((m) => m.id === med.id)
        ? d.medications.map((m) => (m.id === med.id ? med : m))
        : [...d.medications, med],
    })); },
    // تغيير حالة العلاج مع فتح أو إغلاق فترة الإيقاف
    setMedStatus: (id, status) => { remote(() => api.setStatus(id, status)); setData((d) => ({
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
    })); },
    // حذف دواء مع إبقاء بقية البيانات
    removeMed: (id) => { remote(() => api.delMed(id)); setData((d) => ({ ...d, medications: d.medications.filter((m) => m.id !== id) })); },
    // تسجيل حالة جرعة (تم / فاتت / تخطي / تأجيل)
    record: (doseKey, value) => {
      const acc = storeRef.current.accounts[storeRef.current.current];
      const merged = { ...(acc?.records[doseKey] || {}), ...value };
      const [medicationId, date, time] = doseKey.split('|');
      remote(() => api.putDose({ medicationId, date, time, status: merged.status || null, note: merged.note || '', takenAt: merged.takenAt || null, snoozeUntil: merged.snoozeUntil || null }));
      setData((d) => ({ ...d, records: { ...d.records, [doseKey]: merged } }));
    },
    notify: setToast,
    };
  }, []);

  // دالة الترجمة: تعيد النص المناسب للغة الحالية
  const t = (ar, en) => (lang === 'ar' ? ar : en);

  return <AppContext.Provider value={{ ...data, settings: { ...data.settings, rtl }, theme: store.theme || 'light', ...actions, sync, accounts: store.accounts, current: store.current, loggedIn: Boolean(store.accounts[store.current]), now, t, toast }}>{children}</AppContext.Provider>;
}

// خطاف مختصر للوصول إلى الحالة من أي مكون
export const useApp = () => useContext(AppContext);
