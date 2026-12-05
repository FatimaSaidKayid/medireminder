// نقطة بداية التطبيق: نربط React بعنصر root الموجود في index.html
import React from 'react';
import { createRoot } from 'react-dom/client';
import App from './App.jsx';
import { AppProvider } from './context/AppContext.jsx';
import './styles.css';

// نغلف التطبيق بمزود الحالة حتى تصل البيانات إلى كل الصفحات
createRoot(document.getElementById('root')).render(
  <React.StrictMode>
    <AppProvider>
      <App />
    </AppProvider>
  </React.StrictMode>
);
