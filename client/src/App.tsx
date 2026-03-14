import { Routes, Route, Link, useLocation } from 'react-router-dom';
import Dashboard from './pages/Dashboard';
import TripDetail from './pages/TripDetail';
import Upload from './pages/Upload';
import EmailFilters from './pages/EmailFilters';
import Settings from './pages/Settings';

const navItems = [
  { path: '/', label: 'Trips' },
  { path: '/filters', label: 'Email Filters' },
  { path: '/settings', label: 'Settings' },
];

export default function App() {
  const location = useLocation();

  return (
    <div style={{ display: 'flex', minHeight: '100vh', fontFamily: '-apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif' }}>
      {/* Sidebar */}
      <nav style={{
        width: 220, background: '#1a1a2e', color: '#fff', padding: '20px 0',
        display: 'flex', flexDirection: 'column', flexShrink: 0,
      }}>
        <div style={{ padding: '0 20px 20px', borderBottom: '1px solid #333', marginBottom: 10 }}>
          <h2 style={{ margin: 0, fontSize: 18 }}>Expense Tracker</h2>
        </div>
        {navItems.map(item => (
          <Link
            key={item.path}
            to={item.path}
            style={{
              padding: '12px 20px', color: location.pathname === item.path ? '#4fc3f7' : '#ccc',
              textDecoration: 'none', background: location.pathname === item.path ? '#16213e' : 'transparent',
              borderLeft: location.pathname === item.path ? '3px solid #4fc3f7' : '3px solid transparent',
            }}
          >
            {item.label}
          </Link>
        ))}
      </nav>

      {/* Main content */}
      <main style={{ flex: 1, padding: 30, background: '#f5f5f5', overflowY: 'auto' }}>
        <Routes>
          <Route path="/" element={<Dashboard />} />
          <Route path="/trip/:id" element={<TripDetail />} />
          <Route path="/trip/:id/upload" element={<Upload />} />
          <Route path="/filters" element={<EmailFilters />} />
          <Route path="/settings" element={<Settings />} />
        </Routes>
      </main>
    </div>
  );
}
