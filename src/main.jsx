// نقطة بداية التطبيق: نربط React بعنصر root الموجود في index.html
import React from 'react';
import { createRoot } from 'react-dom/client';
import App from './App.jsx';
import { AppProvider } from './context/AppContext.jsx';
import './styles.css';

// رابط استعادة كلمة المرور القادم من البريد يحمل التوكن بعد علامة #. نحفظه مؤقتاً ثم نمسحه من الرابط.
try {
  const h = new URLSearchParams(window.location.hash.replace(/^#\/?/, ''));
  if (h.get('type') === 'recovery' && h.get('access_token')) {
    sessionStorage.setItem('medi-recovery', h.get('access_token'));
    window.history.replaceState(null, '', `${window.location.pathname}${window.location.search}#/`);
  }
} catch { /* التخزين غير متاح */ }

// نسجل عامل الخدمة حتى يمكن تثبيت التطبيق (يعمل على https أو localhost فقط)
if ('serviceWorker' in navigator && window.location.protocol.startsWith('http')) {
  window.addEventListener('load', () => navigator.serviceWorker.register('./sw.js').catch(() => {}));
}

// نغلف التطبيق بمزود الحالة حتى تصل البيانات إلى كل الصفحات
createRoot(document.getElementById('root')).render(
  <React.StrictMode>
    <AppProvider>
      <App />
    </AppProvider>
  </React.StrictMode>
);
