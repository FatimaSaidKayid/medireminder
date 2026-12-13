// إدارة بيانات الأدوية: دليل الأدوية المستخدم في OCR + أكثر الأدوية استخداماً (مجمّعة بالاسم فقط)
import { useState } from 'react';
import { A } from '../api.js';
import { Async, Confirm, Empty, useLoad, useT } from '../ui.jsx';

const FORMS = ['tablet', 'capsule', 'syrup', 'injection'];
const blank = { name: '', name_ar: '', forms: ['tablet'], strengths: '', active: true };

export default function Medications() {
  const t = useT();
  const st = useLoad(A.meds);
  const [edit, setEdit] = useState(null);
  const [ask, setAsk] = useState(null);
  const [err, setErr] = useState('');

  const save = async (e) => {
    e.preventDefault(); setErr('');
    const body = { name: edit.name.trim(), name_ar: edit.name_ar.trim(), forms: edit.forms, strengths: String(edit.strengths).split(',').map((s) => s.trim()).filter(Boolean), active: edit.active };
    if (!body.name) return setErr(t('اكتب اسم الدواء', 'Enter the drug name'));
    try { await (edit.id ? A.putDrug(edit.id, body) : A.addDrug(body)); setEdit(null); st.reload(); }
    catch (x) { setErr(x.status === 409 ? t('الدواء موجود بالفعل', 'This drug already exists') : t('تعذر الحفظ', 'Could not save')); }
  };

  return (
    <Async state={st}>{(d) => (
      <>
        <section className="card">
          <header><h3>{t('دليل الأدوية (يُستخدم لتصحيح قراءة OCR)', 'Drug catalog (used to correct OCR)')} ({d.catalog.length})</h3><button className="btn primary" onClick={() => { setErr(''); setEdit({ ...blank }); }}>{t('إضافة دواء', 'Add drug')}</button></header>
          <div className="table-wrap"><table>
            <thead><tr><th>{t('الاسم', 'Name')}</th><th>{t('بالعربية', 'Arabic')}</th><th>{t('الأشكال', 'Forms')}</th><th>{t('التراكيز', 'Strengths')}</th><th>{t('الحالة', 'Status')}</th><th /></tr></thead>
            <tbody>{d.catalog.map((c) => (
              <tr key={c.id}><td dir="ltr">{c.name}</td><td>{c.name_ar}</td><td>{(c.forms || []).join(', ')}</td><td dir="ltr">{(c.strengths || []).join(', ')}</td><td>{c.active ? t('مفعل', 'Active') : t('معطل', 'Hidden')}</td>
                <td className="actions"><button className="btn" onClick={() => { setErr(''); setEdit({ ...c, strengths: (c.strengths || []).join(', ') }); }}>{t('تعديل', 'Edit')}</button><button className="btn bad" onClick={() => setAsk(c)}>{t('حذف', 'Delete')}</button></td></tr>))}</tbody>
          </table>{!d.catalog.length && <Empty>{t('الدليل فارغ', 'The catalog is empty')}</Empty>}</div>
        </section>
        <section className="card">
          <h3>{t('أكثر الأدوية استخداماً', 'Most used medications')}</h3>
          <p className="muted">{t('أرقام مجمّعة بالاسم فقط دون ربطها بمستخدمين.', 'Aggregated by name only, not linked to users.')}</p>
          <div className="table-wrap"><table>
            <thead><tr><th>{t('الدواء', 'Medication')}</th><th>{t('عدد المستخدمين', 'Users')}</th><th>{t('نشط', 'Active')}</th><th>{t('الإجمالي', 'Total')}</th></tr></thead>
            <tbody>{d.usage.map((u) => <tr key={u.name}><td>{u.name}</td><td>{u.users}</td><td>{u.active}</td><td>{u.total}</td></tr>)}</tbody>
          </table>{!d.usage.length && <Empty>{t('لا توجد بيانات استخدام بعد', 'No usage data yet')}</Empty>}</div>
        </section>
        {edit && (
          <div className="overlay"><form className="modal card stack" onSubmit={save}>
            <h3>{edit.id ? t('تعديل دواء', 'Edit drug') : t('إضافة دواء', 'Add drug')}</h3>
            <label>{t('الاسم (إنجليزي)', 'Name (English)')}<input dir="ltr" value={edit.name} onChange={(e) => setEdit({ ...edit, name: e.target.value })} /></label>
            <label>{t('الاسم بالعربية', 'Arabic name')}<input value={edit.name_ar} onChange={(e) => setEdit({ ...edit, name_ar: e.target.value })} /></label>
            <label>{t('التراكيز (افصل بفاصلة)', 'Strengths (comma-separated)')}<input dir="ltr" placeholder="250 mg, 500 mg" value={edit.strengths} onChange={(e) => setEdit({ ...edit, strengths: e.target.value })} /></label>
            <div className="row">{FORMS.map((f) => <label key={f} className="check"><input type="checkbox" checked={edit.forms.includes(f)} onChange={(e) => setEdit({ ...edit, forms: e.target.checked ? [...edit.forms, f] : edit.forms.filter((x) => x !== f) })} />{f}</label>)}</div>
            <label className="check"><input type="checkbox" checked={edit.active} onChange={(e) => setEdit({ ...edit, active: e.target.checked })} />{t('مفعل', 'Active')}</label>
            {err && <p className="error" role="alert">{err}</p>}
            <div className="row"><button className="btn primary">{t('حفظ', 'Save')}</button><button type="button" className="btn" onClick={() => setEdit(null)}>{t('إلغاء', 'Cancel')}</button></div>
          </form></div>
        )}
        {ask && <Confirm text={t(`حذف ${ask.name} من الدليل؟`, `Remove ${ask.name} from the catalog?`)} onNo={() => setAsk(null)} onYes={async () => { const id = ask.id; setAsk(null); try { await A.delDrug(id); st.reload(); } catch { setErr(t('تعذر الحذف', 'Could not delete')); } }} />}
      </>
    )}</Async>
  );
}
