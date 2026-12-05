// زر التبديل بين الوضع النهاري والوضع الليلي
import { FaMoon, FaSun } from 'react-icons/fa6';
import { useApp } from '../context/AppContext.jsx';

export default function ThemeButton() {
  const { theme, toggleTheme, t } = useApp();
  const dark = theme === 'dark';
  const label = dark ? t('الوضع النهاري', 'Light mode') : t('الوضع الليلي', 'Dark mode');
  return <button type="button" className="theme-btn" onClick={toggleTheme} aria-label={label} title={label}>{dark ? <FaSun /> : <FaMoon />}</button>;
}
