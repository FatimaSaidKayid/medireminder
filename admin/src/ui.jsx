// مكونات مشتركة: الترجمة، التحميل، الأخطاء، الحالات الفارغة، الرسوم
import { createContext, useContext, useEffect, useState } from 'react';

export const LangCtx = createContext({ lang: 'ar', t: (a) => a });
export const useT = () => useContext(LangCtx).t;
export const useLang = () => useContext(LangCtx);

// يحمّل بيانات من الخادم ويعرض حالات التحميل والخطأ والفراغ
export function useLoad(fn, deps = []) {
  const [state, set] = useState({ loading: true, error: '', data: null });
  const [n, setN] = useState(0);
  useEffect(() => {
    let off = false;
    set((s) => ({ ...s, loading: true, error: '' }));
    fn().then((data) => !off && set({ loading: false, error: '', data })).catch((e) => !off && set({ loading: false, error: e.status === 403 ? 'forbidden' : 'failed', data: null }));
    return () => { off = true; };
  }, [...deps, n]); // eslint-disable-line react-hooks/exhaustive-deps
  return { ...state, reload: () => setN((x) => x + 1) };
}

export function Async({ state, children }) {
  const t = useT();
  if (state.loading && !state.data) return <div className="state" role="status"><span className="spinner" />{t('جارٍ التحميل...', 'Loading...')}</div>;
  if (state.error) return <div className="state err" role="alert">{state.error === 'forbidden' ? t('ليست لديك صلاحية', 'You do not have permission') : t('تعذر تحميل البيانات', 'Could not load data')} <button className="btn" onClick={state.reload}>{t('إعادة المحاولة', 'Retry')}</button></div>;
  return children(state.data);
}

export const Empty = ({ children }) => <div className="state">{children}</div>;
export const Stat = ({ label, value, sub }) => <div className="card stat"><small>{label}</small><b>{value ?? '—'}</b>{sub && <small>{sub}</small>}</div>;
export const rate = (v) => (v === null || v === undefined ? '—' : `${v}%`);

// رسم أعمدة بسيط: كل نقطة {period, rate}
export function Bars({ points }) {
  if (!points.length) return null;
  return (
    <div className="bars" role="img" aria-label="chart">
      {points.map((p) => <div key={p.period} className="bar-col" title={`${p.period}: ${rate(p.rate)} (${p.total})`}><i style={{ height: `${p.rate ?? 0}%` }} /><small dir="ltr">{p.period.slice(5)}</small></div>)}
    </div>
  );
}

export function Confirm({ text, onYes, onNo }) {
  const t = useT();
  return <div className="overlay"><div className="modal card" role="dialog"><p>{text}</p><div className="row"><button className="btn bad" onClick={onYes}>{t('تأكيد', 'Confirm')}</button><button className="btn" onClick={onNo}>{t('إلغاء', 'Cancel')}</button></div></div></div>;
}
