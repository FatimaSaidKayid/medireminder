// صفحة أدويتي: عرض الأدوية والبحث والتصفية وتغيير حالة العلاج
import { useState } from 'react';
import { FaMagnifyingGlass, FaFilter, FaRegClock, FaCalendarDays, FaCircleCheck, FaHourglassHalf, FaPause, FaStop, FaFlagCheckered, FaChevronDown, FaEllipsisVertical, FaPlus, FaCamera } from 'react-icons/fa6';
import { useApp } from '../context/AppContext.jsx';
import { go } from '../hooks/useRoute.js';
import { Hero, Title, Bi, Pill, Modal } from '../components/UI.jsx';
import { time12, formatDate } from '../utils/date.js';
import image from '../assets/hero-medications.jpg';

// تعريف حالات العلاج الخمس: الأيقونة والاسم باللغتين
export const STATUS = {
  ongoing: [FaCircleCheck, 'Ongoing', 'مستمر'],
  progress: [FaHourglassHalf, 'In Progress', 'قيد العلاج'],
  paused: [FaPause, 'Paused', 'موقوف مؤقتاً'],
  stopped: [FaStop, 'Stopped', 'متوقف'],
  completed: [FaFlagCheckered, 'Completed', 'مكتمل'],
};
// أسماء الأشكال الدوائية
export const FORMS = { tablet: ['Tablet', 'أقراص'], capsule: ['Capsule', 'كبسولة'], syrup: ['Syrup', 'شراب'], injection: ['Injection', 'حقنة'] };
// نص عدد مرات الاستخدام باللغتين
const freq = (n) => [`${n} time${n > 1 ? 's' : ''} daily`, n === 1 ? 'مرة واحدة يومياً' : n === 2 ? 'مرتان يومياً' : `${n} مرات يومياً`];

export default function Medications() {
  const { medications, settings, setMedStatus, removeMed, t } = useApp();
  const [query, setQuery] = useState('');
  const [filter, setFilter] = useState('all');
  const [open, setOpen] = useState('');
  const [menu, setMenu] = useState('');
  const [removing, setRemoving] = useState(null);

  // تطبيق البحث بالاسم والتصفية بالحالة
  const list = medications.filter((m) => m.name.toLowerCase().includes(query.trim().toLowerCase()) && (filter === 'all' || m.status === filter));

  return (
    <>
      <Hero image={image} title={<Title en="My Medications" ar="أدويتي" />} subtitle={t('أدر أدويتك بسهولة', 'Manage your medications easily')} />

      {/* شريط البحث والتصفية */}
      <section className="toolbar">
        <label className="search"><FaMagnifyingGlass /><input value={query} onChange={(e) => setQuery(e.target.value)} placeholder={t('ابحث عن دواء...', 'Search for medication...')} /></label>
        <select value={filter} onChange={(e) => setFilter(e.target.value)} aria-label="status">
          <option value="all">{t('كل الحالات', 'All Statuses')}</option>
          {Object.entries(STATUS).map(([k, [, en, ar]]) => <option key={k} value={k}>{t(ar, en)}</option>)}
        </select>
        <button className="card filter" onClick={() => { setQuery(''); setFilter('all'); }} title={t('إعادة ضبط التصفية', 'Reset filters')}><FaFilter /> {t('إعادة الضبط', 'Reset filter')}</button>
      </section>

      {/* بطاقة مستقلة لكل دواء */}
      {list.map((m) => {
        const [Icon, en, ar] = STATUS[m.status];
        const stoppedNow = !['ongoing', 'progress'].includes(m.status);
        return (
          <article className="card med" key={m.id}>
            <div className="med-row">
              <div className="med-name"><Pill med={m} /><div><h3>{m.name}</h3><small>{m.dose} • {t(FORMS[m.form][1], FORMS[m.form][0])}</small></div></div>
              <div className="med-col"><FaRegClock /><Bi en={freq(m.times.length)[0]} ar={freq(m.times.length)[1]} /></div>
              <div className="med-col times"><FaCalendarDays /><Bi en={m.times.map((x) => time12(x)).join(', ')} ar={m.times.map((x) => time12(x, 'ar')).join('، ')} /></div>
              <div className={`badge ${m.status}`}><Icon /><Bi en={en} ar={ar} /></div>
              <button className={`round-btn ${open === m.id ? 'flip' : ''}`} onClick={() => setOpen(open === m.id ? '' : m.id)} aria-label="details"><FaChevronDown /></button>
              {/* قائمة العمليات على الدواء */}
              <div className="menu-wrap">
                <button className="dots" onClick={() => setMenu(menu === m.id ? '' : m.id)} aria-label="menu"><FaEllipsisVertical /></button>
                {menu === m.id && (
                  <div className="dropdown card" onClick={() => setMenu('')}>
                    <button onClick={() => go(`add/${m.id}`)}>{t('تعديل البيانات', 'Edit')}</button>
                    {stoppedNow ? <button onClick={() => setMedStatus(m.id, 'ongoing')}>{t('إعادة تفعيل', 'Reactivate')}</button>
                      : <><button onClick={() => setMedStatus(m.id, 'paused')}>{t('إيقاف مؤقت', 'Pause')}</button><button onClick={() => setMedStatus(m.id, 'stopped')}>{t('إيقاف العلاج', 'Stop')}</button><button onClick={() => setMedStatus(m.id, 'completed')}>{t('مكتمل', 'Mark completed')}</button></>}
                    <button className="danger" onClick={() => setRemoving(m)}>{t('حذف', 'Delete')}</button>
                  </div>
                )}
              </div>
            </div>
            {/* تفاصيل الدواء */}
            {open === m.id && (
              <div className="details">
                <span><b>{t('تاريخ البداية', 'Start date')}:</b> {formatDate(m.startDate, settings.dateFormat)}</span>
                <span><b>{t('تاريخ النهاية', 'End date')}:</b> {m.endDate ? formatDate(m.endDate, settings.dateFormat) : '—'}</span>
                <span><b>{t('ملاحظات', 'Notes')}:</b> {m.notes || '—'}</span>
              </div>
            )}
          </article>
        );
      })}
      {list.length === 0 && <p className="card empty">{t('لا توجد أدوية مطابقة', 'No matching medications')}</p>}

      <footer className="page-foot">
        <p>{t(`عرض ${list.length} من ${medications.length} من الأدوية`, `Showing ${list.length} of ${medications.length} medications`)}</p>
        <button className="btn outline big" onClick={() => go('scan')}><FaCamera /><Bi en="Scan Box" ar="مسح العلبة" /></button>
        <button className="btn primary big" onClick={() => go('add')}><FaPlus /><Bi en="Add Medication" ar="إضافة دواء" /></button>
      </footer>

      {/* تأكيد الحذف */}
      {removing && (
        <Modal title={t('حذف الدواء؟', 'Delete medication?')} onClose={() => setRemoving(null)}>
          <p>{removing.name}</p>
          <div className="actions"><button className="btn bad" onClick={() => { removeMed(removing.id); setRemoving(null); }}>{t('حذف', 'Delete')}</button><button className="btn soft" onClick={() => setRemoving(null)}>{t('إلغاء', 'Cancel')}</button></div>
        </Modal>
      )}
    </>
  );
}
