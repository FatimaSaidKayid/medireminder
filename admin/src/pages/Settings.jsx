// إعدادات النظام
import { useEffect, useState } from 'react';
import { A } from '../api.js';
import { Async, useLoad, useT } from '../ui.jsx';

function Form({ initial }) {
  const t = useT();
  const [v, setV] = useState(initial);
  const [msg, setMsg] = useState({ ok: '', err: '' });
  useEffect(() => setV(initial), [initial]);
  const save = async (e) => {
    e.preventDefault(); setMsg({ ok: '', err: '' });
    try { setV(await A.saveSettings({ ...v, grace_minutes: +v.grace_minutes, ocr_min_confidence: +v.ocr_min_confidence })); setMsg({ ok: t('تم حفظ الإعدادات', 'Settings saved'), err: '' }); }
    catch (x) { setMsg({ ok: '', err: x.status === 422 ? t('قيم غير صحيحة', 'Invalid values') : t('تعذر الحفظ', 'Could not save') }); }
  };
  return (
    <form className="card stack" onSubmit={save}>
      <label>{t('مهلة اعتبار الجرعة فائتة (دقيقة)', 'Minutes before a dose counts as missed')}<input type="number" min="5" max="360" value={v.grace_minutes} onChange={(e) => setV({ ...v, grace_minutes: e.target.value })} /></label>
      <label>{t('أقل ثقة لقراءة OCR (٪) قبل التحذير', 'Minimum OCR confidence (%) before warning')}<input type="number" min="0" max="100" value={v.ocr_min_confidence} onChange={(e) => setV({ ...v, ocr_min_confidence: e.target.value })} /></label>
      <label className="check"><input type="checkbox" checked={v.push_enabled} onChange={(e) => setV({ ...v, push_enabled: e.target.checked })} />{t('تفعيل إشعارات Web Push', 'Enable Web Push notifications')}</label>
      <label className="check"><input type="checkbox" checked={v.registration_open} onChange={(e) => setV({ ...v, registration_open: e.target.checked })} />{t('السماح بتسجيل مستخدمين جدد', 'Allow new registrations')}</label>
      <label>{t('إعلان للمسؤولين (اختياري)', 'Admin note (optional)')}<input maxLength={300} value={v.announcement} onChange={(e) => setV({ ...v, announcement: e.target.value })} /></label>
      {msg.err && <p className="error" role="alert">{msg.err}</p>}
      {msg.ok && <p className="ok" role="status">{msg.ok}</p>}
      <button className="btn primary">{t('حفظ', 'Save')}</button>
    </form>
  );
}

export default function Settings() {
  const st = useLoad(A.settings);
  return <Async state={st}>{(d) => <Form initial={d} />}</Async>;
}
