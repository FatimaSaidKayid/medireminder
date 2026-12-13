// إدارة المستخدمين: تعطيل وتفعيل وصلاحيات وحذف. يظهر للمسؤول بيانات الحساب فقط وليس بيانات الأدوية.
import { useState } from 'react';
import { A } from '../api.js';
import { Async, Confirm, Empty, rate, useLoad, useT } from '../ui.jsx';

export default function Users({ me }) {
  const t = useT();
  const st = useLoad(A.users);
  const [q, setQ] = useState('');
  const [ask, setAsk] = useState(null);
  const [msg, setMsg] = useState('');

  const run = async (fn) => { setMsg(''); try { await fn(); st.reload(); } catch (e) { setMsg(e.status === 400 ? t('لا يمكنك تنفيذ هذا على حسابك', 'You cannot do this to your own account') : t('تعذر تنفيذ الإجراء', 'Action failed')); } };

  return (
    <Async state={st}>{(users) => {
      const list = users.filter((u) => `${u.name} ${u.email}`.toLowerCase().includes(q.toLowerCase()));
      return (
        <section className="card">
          <header><h3>{t('المستخدمون', 'Users')} ({users.length})</h3><input type="search" placeholder={t('بحث بالاسم أو البريد', 'Search name or email')} value={q} onChange={(e) => setQ(e.target.value)} /></header>
          {msg && <p className="error" role="alert">{msg}</p>}
          <p className="muted">{t('لحماية الخصوصية لا تُعرض هنا أسماء الأدوية أو الملاحظات أو سجلات الجرعات الفردية.', 'For privacy, medication names, notes and individual dose records are not shown here.')}</p>
          <div className="table-wrap"><table>
            <thead><tr><th>{t('الاسم', 'Name')}</th><th>{t('البريد', 'Email')}</th><th>{t('الدور', 'Role')}</th><th>{t('الحالة', 'Status')}</th><th>{t('أدوية', 'Meds')}</th><th>{t('الالتزام', 'Adherence')}</th><th>{t('التسجيل', 'Joined')}</th><th /></tr></thead>
            <tbody>{list.map((u) => (
              <tr key={u.id} className={u.is_active ? '' : 'off'}>
                <td>{u.name}</td><td dir="ltr">{u.email}</td>
                <td><span className={`tag ${u.role}`}>{u.role === 'admin' ? t('مسؤول', 'Admin') : t('مستخدم', 'User')}</span></td>
                <td>{u.is_active ? t('نشط', 'Active') : t('معطل', 'Disabled')}</td><td>{u.medications}</td><td>{rate(u.adherence)}</td><td dir="ltr">{u.created_at.slice(0, 10)}</td>
                <td className="actions">
                  <button className="btn" disabled={u.id === me.id} onClick={() => run(() => A.patchUser(u.id, { is_active: !u.is_active }))}>{u.is_active ? t('تعطيل', 'Disable') : t('تفعيل', 'Enable')}</button>
                  <button className="btn" disabled={u.id === me.id} onClick={() => run(() => A.patchUser(u.id, { role: u.role === 'admin' ? 'user' : 'admin' }))}>{u.role === 'admin' ? t('إلغاء المسؤول', 'Remove admin') : t('ترقية لمسؤول', 'Make admin')}</button>
                  <button className="btn bad" disabled={u.id === me.id} onClick={() => setAsk(u)}>{t('حذف', 'Delete')}</button>
                </td>
              </tr>))}</tbody>
          </table>{!list.length && <Empty>{t('لا يوجد مستخدمون مطابقون', 'No matching users')}</Empty>}</div>
          {ask && <Confirm text={t(`حذف حساب ${ask.email} وكل بياناته نهائياً؟`, `Permanently delete ${ask.email} and all of their data?`)} onNo={() => setAsk(null)} onYes={() => { const id = ask.id; setAsk(null); run(() => A.delUser(id)); }} />}
        </section>
      );
    }}</Async>
  );
}
