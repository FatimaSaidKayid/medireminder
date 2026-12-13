// صفحة التعرف على الدواء: تصوير العلبة ← قراءة OCR ← تأكيد البيانات وضبط التذكيرات
import { useState } from 'react';
import { FaCamera, FaImage, FaCheck, FaTriangleExclamation, FaRotateRight, FaPlus, FaXmark } from 'react-icons/fa6';
import { useApp } from '../context/AppContext.jsx';
import { go } from '../hooks/useRoute.js';
import { Hero } from '../components/UI.jsx';
import TimeSelect from '../components/TimeSelect.jsx';
import { prepare, readText, parseMedicine } from '../utils/ocr.js';
import { api, remoteEnabled, friendly, newId } from '../api/client.js';
import { FORMS } from './Medications.jsx';
import { toKey, addDays } from '../utils/date.js';
import image from '../assets/hero-add.jpg';

// مواعيد افتراضية حسب عدد المرات اليومية
const TIMES = { 1: ['08:00'], 2: ['08:00', '20:00'], 3: ['08:00', '14:00', '20:00'], 4: ['06:00', '12:00', '18:00', '22:00'] };

// رسائل تحذير جودة القراءة (عربي، إنجليزي)
const WARN = {
  no_text: ['لم يُقرأ أي نص. صوّر العلبة في إضاءة أفضل.', 'No text was read. Retake the photo in better light.'],
  low_confidence: ['جودة القراءة منخفضة. قد تكون الصورة مهزوزة أو معتمة.', 'Reading quality is low. The photo may be blurry or dark.'],
  no_name: ['لم يُعثر على اسم الدواء. أدخله يدوياً.', 'No medication name found. Enter it manually.'],
  name_unverified: ['الاسم غير موجود في دليل الأدوية. تأكد منه على العلبة.', 'The name is not in the drug catalog. Verify it on the box.'],
  no_strength: ['لم يُعثر على التركيز. أدخله يدوياً.', 'No strength found. Enter it manually.'],
};

export default function Scan() {
  const { saveMed, notify, t, now } = useApp();
  // الخطوة: capture (تصوير) ثم reading (قراءة) ثم confirm (تأكيد)
  const [step, setStep] = useState('capture');
  const [preview, setPreview] = useState('');
  const [progress, setProgress] = useState(0);
  const [error, setError] = useState('');
  const [raw, setRaw] = useState('');
  const [form, setForm] = useState({ name: '', dose: '', form: 'tablet', times: TIMES[2], startDate: toKey(now), endDate: toKey(addDays(now, 30)), notes: '' });
  const [sure, setSure] = useState(true);
  const [ocrId, setOcrId] = useState('');
  const [warns, setWarns] = useState([]);
  const set = (k, v) => setForm((f) => ({ ...f, [k]: v }));

  // عند اختيار صورة: نصغرها ثم نقرأها ونعبئ النموذج
  async function onFile(e) {
    const file = e.target.files[0];
    e.target.value = '';
    if (!file) return;
    setError(''); setProgress(0); setStep('reading');
    setPreview((old) => { if (old) URL.revokeObjectURL(old); return URL.createObjectURL(file); });
    try {
      let done = false;
      setOcrId(''); setWarns([]);
      if (remoteEnabled()) {
        // نرسل الصورة المصغرة إلى خدمة OCR في الخادم (عربي + إنجليزي)، وإن تعذر نقرأ داخل المتصفح
        try {
          setProgress(30);
          const r = await api.ocr(await prepare(file), 'ara+eng');
          setRaw((r.text || '').trim()); setOcrId(r.id); setWarns(r.warnings || []);
          setSure(r.quality === 'good');
          setForm((f) => ({ ...f, name: r.name, dose: r.dose, form: r.form }));
          done = true;
        } catch (err) { if (err.status && err.status < 500 && err.status !== 401) throw err; }
      }
      if (!done) {
        const text = await readText(await prepare(file), setProgress);
        const found = parseMedicine(text);
        setRaw(text.trim());
        setSure(found.confident && Boolean(found.dose));
        setWarns([!text.trim() && 'no_text', !found.name && 'no_name', !found.dose && 'no_strength'].filter(Boolean));
        setForm((f) => ({ ...f, name: found.name, dose: found.dose, form: found.form }));
      }
      setStep('confirm');
    } catch (err) {
      // فشل التحميل (غالباً لا يوجد إنترنت) أو الصورة غير صالحة
      setError(err.status ? friendly(err, t) : t('تعذرت قراءة الصورة. تأكد من اتصال الإنترنت وجرب صورة أوضح، أو أدخل البيانات يدوياً.', 'Could not read the image. Check your internet connection and try a clearer photo, or enter the data manually.'));
      setStep('capture');
    }
  }

  // التحقق ثم الحفظ وإنشاء المواعيد
  function save(e) {
    e.preventDefault();
    const times = [...new Set(form.times.filter(Boolean))].sort();
    if (!form.name.trim() || !form.dose.trim() || !times.length) return setError(t('راجع اسم الدواء والتركيز والمواعيد', 'Check the name, strength and times'));
    const id = newId();
    saveMed({ id, status: 'ongoing', color: form.form === 'tablet' ? 'white' : 'blue', pauses: [], createdAt: Date.now(), ...form, name: form.name.trim(), dose: form.dose.trim(), times });
    // نسجل في الخادم أن المستخدم راجع النتيجة وأكدها (بعد حفظ الدواء)
    if (ocrId) setTimeout(() => api.confirmOcr(ocrId, { name: form.name.trim(), dose: form.dose.trim(), form: form.form, medicationId: id }).catch(() => null), 1500);
    notify(t('تم حفظ الدواء وضبط التذكيرات', 'Medication saved and reminders set'));
    return go('medications');
  }

  const steps = [['capture', t('تصوير العلبة', 'Photo')], ['reading', t('قراءة النص', 'Reading')], ['confirm', t('التأكيد والتذكير', 'Confirm')]];
  const at = steps.findIndex(([k]) => k === step);
  const pick = (cap) => (
    <label className={`btn ${cap ? 'primary' : 'outline'} big`}>
      {cap ? <FaCamera /> : <FaImage />}{cap ? t('تصوير العلبة', 'Take a photo') : t('اختيار صورة', 'Choose a photo')}
      <input type="file" accept="image/*" capture={cap ? 'environment' : undefined} onChange={onFile} hidden />
    </label>
  );

  return (
    <>
      <Hero image={image} title={t('التعرف على الدواء', 'Smart Medication Recognition')} subtitle={t('صوّر العلبة ودع التطبيق يقرأ الاسم والتركيز', 'Photograph the box and let the app read the name and strength')} />
      <ol className="steps">{steps.map(([k, label], i) => <li key={k} className={i <= at ? 'on' : ''}><b>{i + 1}</b>{label}</li>)}</ol>

      {step === 'capture' && (
        <section className="card panel scan-box">
          <p>{t('ضع العلبة في ضوء جيد بحيث يظهر الاسم والتركيز بوضوح، ثم صوّرها.', 'Place the box in good light so the name and strength are clear, then take the photo.')}</p>
          <div className="actions">{pick(true)}{pick(false)}</div>
          <small>{remoteEnabled() ? t('تُرسل الصورة إلى خدمة القراءة لاستخراج النص فقط، ولا تُحفظ. تُقرأ العربية والإنجليزية.', 'The photo is sent to the reading service only to extract text and is not stored. Arabic and English are supported.') : t('تتم القراءة داخل متصفحك والصورة لا تُرفع إلى أي خادم. يحتاج تحميل أداة القراءة إلى إنترنت في أول استخدام.', 'Reading happens in your browser and the photo is never uploaded. The reader tool needs an internet connection the first time.')}</small>
          {error && <p className="error" role="alert"><FaTriangleExclamation /> {error}</p>}
          <button className="link" onClick={() => go('add')}>{t('أو أدخل البيانات يدوياً', 'Or enter the data manually')}</button>
        </section>
      )}

      {step === 'reading' && (
        <section className="card panel scan-box">
          {preview && <img className="scan-img" src={preview} alt="" />}
          <p role="status">{t('جارٍ قراءة العلبة...', 'Reading the box...')} {progress}%</p>
          <div className="bar"><i style={{ width: `${progress}%` }} /></div>
        </section>
      )}

      {step === 'confirm' && (
        <form className="card form" onSubmit={save} noValidate>
          <div className="scan-top">
            {preview && <img className="scan-img sm" src={preview} alt="" />}
            <div>
              <p className={sure ? 'ok-note' : 'warn-note'}>{sure ? <FaCheck /> : <FaTriangleExclamation />} {sure ? t('تمت القراءة. راجع البيانات قبل الحفظ.', 'Read successfully. Review the data before saving.') : t('القراءة غير مؤكدة. صحّح الحقول يدوياً من العلبة.', 'The reading is uncertain. Correct the fields from the box.')}</p>
              {warns.length > 0 && <ul className="warn-list">{warns.map((w) => <li key={w}>{WARN[w] ? t(WARN[w][0], WARN[w][1]) : w}</li>)}</ul>}
              <button type="button" className="link" onClick={() => setStep('capture')}><FaRotateRight /> {t('إعادة التصوير', 'Retake')}</button>
            </div>
          </div>
          <div className="grid two">
            <label><span className="label"><b>{t('اسم الدواء', 'Medication name')} <i>*</i></b></span><span className="field"><input value={form.name} onChange={(e) => set('name', e.target.value)} /></span></label>
            <label><span className="label"><b>{t('التركيز / الجرعة', 'Strength / dose')} <i>*</i></b></span><span className="field"><input dir="ltr" value={form.dose} onChange={(e) => set('dose', e.target.value)} placeholder="500 mg" /></span></label>
            <label><span className="label"><b>{t('الشكل الدوائي', 'Form')}</b></span>
              <select value={form.form} onChange={(e) => set('form', e.target.value)}>{Object.entries(FORMS).map(([k, [en, ar]]) => <option key={k} value={k}>{t(ar, en)}</option>)}</select></label>
            <label><span className="label"><b>{t('عدد مرات الاستخدام يومياً', 'Times per day')}</b></span>
              <select value={Math.min(form.times.length, 4)} onChange={(e) => set('times', TIMES[e.target.value])}>{[1, 2, 3, 4].map((n) => <option key={n} value={n}>{n}</option>)}</select></label>
          </div>
          <div><span className="label"><b>{t('مواعيد الجرعات (حسب وصفة الطبيب)', 'Dose times (as prescribed)')}</b></span>
            <div className="times-row">
              {form.times.map((time, i) => (
                <span className="field time" key={i}><TimeSelect value={time} onChange={(v) => set('times', form.times.map((x, j) => (j === i ? v : x)))} />
                  {form.times.length > 1 && <button type="button" onClick={() => set('times', form.times.filter((_, j) => j !== i))} aria-label="remove"><FaXmark /></button>}</span>
              ))}
              <button type="button" className="add-time" onClick={() => set('times', [...form.times, '12:00'])}><FaPlus />{t('إضافة وقت', 'Add time')}</button>
            </div>
          </div>
          <div className="grid two">
            <label><span className="label"><b>{t('تاريخ البداية', 'Start date')}</b></span><span className="field"><input type="date" value={form.startDate} onChange={(e) => set('startDate', e.target.value)} /></span></label>
            <label><span className="label"><b>{t('تاريخ النهاية (اختياري)', 'End date (optional)')}</b></span><span className="field"><input type="date" value={form.endDate} onChange={(e) => set('endDate', e.target.value)} /></span></label>
          </div>
          {raw && <details className="raw"><summary>{t('النص الذي قرأه التطبيق', 'Text read from the box')}</summary><pre dir="ltr">{raw}</pre></details>}
          <small>{t('القراءة الآلية (OCR) تتعرف على النص المطبوع فقط ولا تثبت هوية الدواء ولا صحة الوصفة. قد تخطئ. طابق الاسم والتركيز مع العلبة والوصفة، ومواعيد الجرعات يحددها طبيبك أو الصيدلي.', 'Automatic reading (OCR) only recognizes printed text; it does not prove the identity of a drug or the validity of a prescription. It can be wrong. Match the name and strength with the box and prescription; dose times are set by your doctor or pharmacist.')}</small>
          {error && <p className="error" role="alert"><FaTriangleExclamation /> {error}</p>}
          <footer className="page-foot"><button type="button" className="btn outline big" onClick={() => go('medications')}>{t('إلغاء', 'Cancel')}</button><button className="btn primary big wide-btn"><FaCheck /> {t('تأكيد وضبط التذكيرات', 'Confirm & set reminders')}</button></footer>
        </form>
      )}
    </>
  );
}
