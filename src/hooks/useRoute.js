// نظام تنقل بسيط بين الصفحات يعتمد على الجزء الذي بعد # في الرابط
import { useEffect, useState } from 'react';

// تقرأ المسار الحالي وتقسمه، مثال: #/add/m1
const read = () => window.location.hash.replace(/^#\/?/, '').split('/');

// تنتقل إلى صفحة أخرى
export const go = (path) => { window.location.hash = `/${path}`; };

// خطاف يعيد اسم الصفحة والمعامل ويتحدث عند تغير الرابط
export function useRoute() {
  const [parts, setParts] = useState(read);
  useEffect(() => {
    const onChange = () => { setParts(read()); window.scrollTo(0, 0); };
    window.addEventListener('hashchange', onChange);
    return () => window.removeEventListener('hashchange', onChange);
  }, []);
  return { page: parts[0] || 'dashboard', param: parts[1] };
}
