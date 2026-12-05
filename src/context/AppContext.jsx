import { createContext, useContext, useEffect, useMemo, useState } from 'react';
import { createAccount, DEFAULT_SETTINGS } from '../data/account.js';
import { nowIn } from '../utils/date.js';

const STORAGE_KEY = 'medireminder-v2';
const AppContext = createContext(null);

function load() {
  try {
    const saved = JSON.parse(localStorage.getItem(STORAGE_KEY));
    if (saved?.accounts) return saved;
  } catch { /* التخزين غير متاح أو تالف */ }
  return { accounts: {}, current: null, guest: DEFAULT_SETTINGS };
}

export function AppProvider({ children }) {
  const [store, setStore] = useState(load);
  const [tick, setTick] = useState(0);
  const [toast, setToast] = useState('');
  const data = useMemo(() => store.accounts[store.current] || createAccount({}, store.guest), [store]);

  useEffect(() => {
    try { localStorage.setItem(STORAGE_KEY, JSON.stringify(store)); } catch { /* نتجاهل خطأ التخزين */ }
  }, [store]);

  useEffect(() => {
    const timer = setInterval(() => setTick((t) => t + 1), 5000);
    return () => clearInterval(timer);
  }, []);

  const { lang, timeZone } = data.settings;
  const rtl = lang === 'ar';
  useEffect(() => {
    document.documentElement.lang = lang;
    document.documentElement.dir = rtl ? 'rtl' : 'ltr';
  }, [lang, rtl]);

  useEffect(() => { document.documentElement.dataset.theme = store.theme || 'light'; }, [store.theme]);

  useEffect(() => {
    if (!toast) return undefined;
    const timer = setTimeout(() => setToast(''), 3000);
    return () => clearTimeout(timer);
  }, [toast]);

  const now = useMemo(() => nowIn(timeZone), [timeZone, tick, store]);

  const actions = useMemo(() => {
    const setData = (change) => setStore((s) => {
      const account = s.accounts[s.current];
      if (!account) return { ...s, guest: change(createAccount({}, s.guest)).settings };
      return { ...s, accounts: { ...s.accounts, [s.current]: change(account) } };
    });
    return {
      toggleTheme: () => setStore((s) => ({ ...s, theme: s.theme === 'dark' ? 'light' : 'dark' })),
      patch: (changes) => setData((d) => ({ ...d, ...changes })),
      register: (user) => setStore((s) => {
        const id = `u${Date.now()}`;
        return { ...s, current: id, accounts: { ...s.accounts, [id]: createAccount(user, s.guest) } };
      }),
      login: (id) => setStore((s) => ({ ...s, current: id })),
      logout: () => setStore((s) => ({ ...s, current: null, guest: { ...DEFAULT_SETTINGS, lang: s.accounts[s.current]?.settings.lang || 'ar', rtl: s.accounts[s.current]?.settings.rtl || false } })),
      deleteAccount: () => setStore((s) => {
        const accounts = { ...s.accounts };
        delete accounts[s.current];
        return { ...s, accounts, current: null };
      }),
      setLang: (l) => setData((d) => ({ ...d, settings: { ...d.settings, lang: l, rtl: l === 'ar' } })),
      saveMed: (med) => setData((d) => ({
        ...d,
        medications: d.medications.some((m) => m.id === med.id)
          ? d.medications.map((m) => (m.id === med.id ? med : m))
          : [...d.medications, med],
      })),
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
      removeMed: (id) => setData((d) => ({ ...d, medications: d.medications.filter((m) => m.id !== id) })),
      record: (doseKey, value) => setData((d) => ({ ...d, records: { ...d.records, [doseKey]: { ...d.records[doseKey], ...value } } })),
      notify: setToast,
    };
  }, []);

  const t = (ar, en) => (lang === 'ar' ? ar : en);

  return <AppContext.Provider value={{ ...data, settings: { ...data.settings, rtl }, theme: store.theme || 'light', ...actions, accounts: store.accounts, current: store.current, loggedIn: Boolean(store.accounts[store.current]), now, t, toast }}>{children}</AppContext.Provider>;
}

export const useApp = () => useContext(AppContext);
