// صفحة إضافة دواء (وتستخدم أيضاً لتعديل دواء موجود)
import { useState } from 'react';
import { FaMagnifyingGlass, FaRegClock, FaPlus, FaCalendarDays, FaRegNoteSticky, FaArrowLeft, FaCheck, FaCircleMinus, FaCapsules, FaPrescriptionBottle, FaSyringe, FaTablets, FaXmark, FaCamera } from 'react-icons/fa6';
import { useApp } from '../context/AppContext.jsx';
import { go } from '../hooks/useRoute.js';
import { Hero, Title, Bi } from '../components/UI.jsx';
import TimeSelect from '../components/TimeSelect.jsx';
import { FORMS } from './Medications.jsx';
import { toKey, addDays } from '../utils/date.js';
import image from '../assets/hero-add.jpg';

// أيقونة كل شكل دوائي ولونه الافتراضي
const FORM_ICONS = { tablet: [FaTablets, 'white'], capsule: [FaCapsules, 'blue'], syrup: [FaPrescriptionBottle, 'blue'], injection: [FaSyringe, 'blue'] };
// اقتراحات الجرعة (يمكن للمستخدم كتابة أي قيمة حسب وصفة الطبيب)
const DOSES = { en: ['250 mg', '500 mg', '1000 mg', '1000 IU', '5 ml', '10 ml', '1 tablet'], ar: ['250 ملجم', '500 ملجم', '1000 ملجم', '1000 وحدة', '5 مل', '10 مل', 'قرص واحد'] };
// مواعيد افتراضية حسب عدد المرات
const DEFAULT_TIMES = { 1: ['08:00'], 2: ['08:00', '20:00'], 3: ['08:00', '14:00', '20:00'], 4: ['06:00', '12:00', '18:00', '22:00'] };

export default function AddMedication({ param }) {
  const { medications, saveMed, notify, t, now } = useApp();
  // إذا وجد رقم دواء في الرابط فنحن في وضع التعديل
  const editing = medications.find((m) => m.id === param);
  const [form, setForm] = useState(() => editing || { name: '', dose: '', form: 'tablet', times: DEFAULT_TIMES[2], startDate: toKey(now), endDate: toKey(addDays(now, 30)), notes: '' });
  const [error, setError] = useState('');
  // دالة مختصرة لتحديث حقل واحد
  const set = (key, value) => setForm((f) => ({ ...f, [key]: value }));
  const setTime = (i, value) => set('times', form.times.map((x, j) => (j === i ? value : x)));

  // التحقق من البيانات ثم الحفظ وإنشاء المواعيد
  function submit(e) {
    e.preventDefault();
    const times = [...new Set(form.times.filter(Boolean))].sort();
    if (!form.name.trim() || !form.dose.trim() || !times.length || !form.startDate) return setError(t('يرجى ملء كل الحقول المطلوبة', 'Please fill all required fields'));
    if (form.endDate && form.endDate < form.startDate) return setError(t('تاريخ النهاية يجب أن يكون بعد تاريخ البداية', 'End date must be after start date'));
    saveMed({
      id: newId(), status: 'ongoing', color: FORM_ICONS[form.form][1], pauses: [],
      // عند الإضافة نحسب الجرعات ابتداءً من لحظة الحفظ
      createdAt: Date.now(),
      ...form, name: form.name.trim(), times,
    });
    notify(t('تم حفظ الدواء وإنشاء المواعيد', 'Medication saved and scheduled'));
    return go('medications');
  }

  // عنوان الحقل باللغتين مع علامة الإلزام
  const Label = ({ en, ar, required }) => <span className="label"><b>{t(ar, en)} {required && <i>*</i>}</b></span>;

  return (
    <>
      <Hero image={image} title={<Title en={editing ? 'Edit Medication' : 'Add Medication'} ar={editing ? 'تعديل دواء' : 'إضافة دواء'} />} subtitle={t('أدخل بيانات الدواء', 'Enter the medication details below')} />
      <button type="button" className="btn soft scan-link" onClick={() => go('scan')}><FaCamera /> {t('عندك العلبة؟ صوّرها لقراءة الاسم والتركيز', 'Have the box? Photograph it to read name and strength')}</button>
      <form className="card form" onSubmit={submit} noValidate>
        {/* أولاً: بيانات الدواء */}
        <div className="grid two">
          <label><Label en="Medication Name" ar="اسم الدواء" required /><span className="field"><input value={form.name} onChange={(e) => set('name', e.target.value)} placeholder={t('مثال: باراسيتامول', 'e.g. Paracetamol')} /><FaMagnifyingGlass /></span></label>
          <div className="dose-form">
            <label><Label en="Dosage & Form" ar="الجرعة والشكل الدوائي" required /><span className="field"><input list="doses" value={form.dose} onChange={(e) => set('dose', e.target.value)} placeholder={t('اختر الجرعة', 'Select dosage')} /></span><datalist id="doses">{DOSES[t('ar', 'en')].map((d) => <option key={d} value={d} />)}</datalist></label>
            <div className="forms">
              {Object.entries(FORMS).map(([k, [en, ar]]) => { const Icon = FORM_ICONS[k][0]; return (<button type="button" key={k} className={form.form === k ? 'on' : ''} aria-pressed={form.form === k} onClick={() => setForm((f) => ({ ...f, form: k, color: FORM_ICONS[k][1] }))}><Icon /><Bi en={en} ar={ar} /></button>); })}
            </div>
          </div>

          {/* ثانياً: نظام الاستخدام */}
          <label><Label en="Frequency" ar="عدد مرات الاستخدام" required />
            <select value={form.times.length} onChange={(e) => { const n = Number(e.target.value); set('times', DEFAULT_TIMES[n] || form.times); }}>
              {[1, 2, 3, 4].map((n) => <option key={n} value={n}>{t(n === 1 ? 'مرة يومياً' : n === 2 ? 'مرتان يومياً' : `${n} مرات يومياً`, `${n} time${n > 1 ? 's' : ''} daily`)}</option>)}
              {form.times.length > 4 && <option value={form.times.length}>{t(`${form.times.length} مرات يومياً`, `${form.times.length} times daily`)}</option>}
            </select>
          </label>
          <div><Label en="Dose Times" ar="مواعيد الجرعات" required />
            <div className="times-row">
              {form.times.map((time, i) => (
                <span className="field time" key={i}><FaRegClock /><TimeSelect value={time} onChange={(v) => setTime(i, v)} />
                  {form.times.length > 1 && <button type="button" onClick={() => set('times', form.times.filter((_, j) => j !== i))} aria-label="remove"><FaXmark /></button>}</span>
              ))}
              <button type="button" className="add-time" onClick={() => set('times', [...form.times, '12:00'])}><FaPlus /><Bi en="Add Time" ar="إضافة وقت" /></button>
            </div>
          </div>
        </div>

        {/* ثالثاً: مدة العلاج */}
        <div className="grid two dates">
          <label className="date"><span className="bubble sm"><FaCalendarDays /></span><Label en="Start Date" ar="تاريخ بداية العلاج" required /><span className="field"><input type="date" value={form.startDate} onChange={(e) => set('startDate', e.target.value)} /></span></label>
          <label className="date"><Label en="End Date (Optional)" ar="تاريخ نهاية العلاج (اختياري)" /><span className="field"><input type="date" value={form.endDate} onChange={(e) => set('endDate', e.target.value)} /></span></label>
        </div>

        {/* رابعاً: الملاحظات مع عداد الأحرف */}
        <label className="notes"><span className="bubble sm"><FaRegNoteSticky /></span><div><b>{t('ملاحظات (اختيارية)', 'Notes (Optional)')}</b><textarea maxLength={500} value={form.notes} onChange={(e) => set('notes', e.target.value)} placeholder={t('أضف أي ملاحظات إضافية...', 'Add any additional notes...')} /><small>{form.notes.length}/500</small></div></label>

        {error && <p className="error" role="alert"><FaCircleMinus /> {error}</p>}
        <footer className="page-foot">
          <button type="button" className="btn outline big" onClick={() => go('medications')}><FaArrowLeft /> {t('إلغاء', 'Cancel')}</button>
          <button type="submit" className="btn primary big wide-btn"><FaCheck /> {t('حفظ الدواء', 'Save Medication')}</button>
        </footer>
      </form>
    </>
  );
}
