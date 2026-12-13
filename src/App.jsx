// المكون الرئيسي: يختار الصفحة المعروضة حسب الرابط
import { useApp } from './context/AppContext.jsx';
import { useRoute } from './hooks/useRoute.js';
import { Sidebar, Topbar } from './components/Layout.jsx';
import Dashboard from './pages/Dashboard.jsx';
import Medications from './pages/Medications.jsx';
import AddMedication from './pages/AddMedication.jsx';
import Schedule from './pages/Schedule.jsx';
import History from './pages/History.jsx';
import Settings from './pages/Settings.jsx';
import Scan from './pages/Scan.jsx';
import Login from './pages/Login.jsx';

// جدول يربط اسم المسار بالمكون الخاص به
const PAGES = { dashboard: Dashboard, medications: Medications, add: AddMedication, scan: Scan, schedule: Schedule, history: History, settings: Settings };

export default function App() {
  const { loggedIn, toast, sync, reload, t } = useApp();
  const { page, param } = useRoute();
  const Page = PAGES[page] || Dashboard;

  // إذا سجل المستخدم خروجه نعرض شاشة الدخول فقط
  // أثناء تحميل بياناتنا من الخادم نعرض حالة تحميل بدل شاشة الدخول
  if (!loggedIn && sync === 'loading') return <div className="boot" role="status"><span className="spinner" />{t('جارٍ التحميل...', 'Loading...')}</div>;
  if (!loggedIn && sync === 'error') return <div className="boot"><p>{t('تعذر الاتصال بالخادم', 'Cannot reach the server')}</p><button className="btn primary" onClick={reload}>{t('إعادة المحاولة', 'Retry')}</button></div>;
  if (!loggedIn) return <Login />;

  return (
    <div className="app">
      <Sidebar page={page} />
      <main>
        <Topbar />
        {/* المفتاح يعيد تهيئة الصفحة عند تغير المعامل */}
        <div className="page"><Page key={param || page} param={param} /></div>
      </main>
      {toast && <div className="toast" role="status">{toast}</div>}
    </div>
  );
}
