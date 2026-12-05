import { useApp } from './context/AppContext.jsx';
import { useRoute } from './hooks/useRoute.js';
import { Sidebar, Topbar } from './components/Layout.jsx';
import Dashboard from './pages/Dashboard.jsx';
import Medications from './pages/Medications.jsx';
import AddMedication from './pages/AddMedication.jsx';
import Schedule from './pages/Schedule.jsx';
import History from './pages/History.jsx';
import Settings from './pages/Settings.jsx';
import Login from './pages/Login.jsx';

const PAGES = { dashboard: Dashboard, medications: Medications, add: AddMedication, schedule: Schedule, history: History, settings: Settings };

export default function App() {
  const { loggedIn, toast } = useApp();
  const { page, param } = useRoute();
  const Page = PAGES[page] || Dashboard;

  if (!loggedIn) return <Login />;

  return (
    <div className="app">
      <Sidebar page={page} />
      <main>
        <Topbar />
        <div className="page"><Page key={param || page} param={param} /></div>
      </main>
      {toast && <div className="toast" role="status">{toast}</div>}
    </div>
  );
}
