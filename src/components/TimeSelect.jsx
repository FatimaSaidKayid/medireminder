// حقل اختيار الوقت بلغة الواجهة (الساعة والدقيقة والفترة)
import { useApp } from '../context/AppContext.jsx';
import { pad } from '../utils/date.js';

export default function TimeSelect({ value, onChange }) {
  const { t } = useApp();
  const [h, m] = value.split(':').map(Number);
  const pm = h >= 12;
  // نحول الاختيار من نظام 12 ساعة إلى صيغة 24 ساعة المخزنة
  const emit = (hour, minute, isPm) => onChange(`${pad((hour % 12) + (isPm ? 12 : 0))}:${pad(minute)}`);

  return (
    <span className="time-select">
      <span dir="ltr">
        <select aria-label={t('الساعة', 'Hour')} value={h % 12 || 12} onChange={(e) => emit(Number(e.target.value), m, pm)}>
          {Array.from({ length: 12 }, (_, i) => i + 1).map((n) => <option key={n} value={n}>{pad(n)}</option>)}
        </select>
        :
        <select aria-label={t('الدقيقة', 'Minute')} value={m} onChange={(e) => emit(h, Number(e.target.value), pm)}>
          {Array.from({ length: 60 }, (_, i) => i).map((n) => <option key={n} value={n}>{pad(n)}</option>)}
        </select>
      </span>
      <select aria-label={t('الفترة', 'Period')} value={pm ? 'pm' : 'am'} onChange={(e) => emit(h, m, e.target.value === 'pm')}>
        <option value="am">{t('ص', 'AM')}</option>
        <option value="pm">{t('م', 'PM')}</option>
      </select>
    </span>
  );
}
