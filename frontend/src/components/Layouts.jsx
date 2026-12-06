import { Link, NavLink, Outlet, useNavigate } from 'react-router-dom';
import { useAuth } from '../auth.jsx';
import { api } from '../api.js';
import { useInterval, useLoad } from '../hooks.js';

export function Splash() {
  return <div className="splash">Loading…</div>;
}

/** Header and page frame for customers. */
export function CustomerLayout() {
  const { loading, type, user, logout } = useAuth();
  const nav = useNavigate();

  return (
    <>
      <header className="site-head">
        <Link to="/menu" className="brand"><b>H</b> Limbaga’s Hitoan</Link>
        <nav>
          <NavLink to="/menu">Menu</NavLink>
          {type === 'customer' && <NavLink to="/orders">My orders</NavLink>}
          {type === 'staff' && <Link to="/staff">Staff area</Link>}
          {type === 'customer' ? (
            <>
              <span className="who">{user.full_name}</span>
              <button className="linkbtn" onClick={() => { logout(); nav('/menu'); }}>Log out</button>
            </>
          ) : !loading && type === null ? (
            <>
              <NavLink to="/login">Log in</NavLink>
              <Link to="/register" className="btn sm">Sign up</Link>
            </>
          ) : null}
        </nav>
      </header>
      <main className="wrap"><Outlet /></main>
      <footer className="site-foot">
        Limbaga’s Hitoan · <Link to="/staff/login">Staff log in</Link>
      </footer>
    </>
  );
}

const STAFF_NAV = [
  ['dashboard', 'Dashboard', 'Home', ['Admin', 'Cashier', 'Manager']],
  ['orders', 'Orders', 'ClipboardList', ['Admin', 'Cashier']],
  ['billing', 'Billing', 'Wallet', ['Admin', 'Cashier']],
  ['menu', 'Menu', 'UtensilsCrossed', ['Admin', 'Manager']],
  ['sales', 'Sales', 'BarChart3', ['Admin', 'Manager']],
  ['users', 'Users', 'Users', ['Admin']],
];

function NavIcon({ name }) {
  const common = { width: 19, height: 19, viewBox: '0 0 24 24', fill: 'none', stroke: 'currentColor', strokeWidth: 1.8, strokeLinecap: 'round', strokeLinejoin: 'round', 'aria-hidden': true };
  const paths = {
    Home: <><path d="m3 10 9-7 9 7" /><path d="M5 9v12h14V9" /><path d="M9 21v-8h6v8" /></>,
    ClipboardList: <><rect x="5" y="4" width="14" height="17" rx="2" /><path d="M9 4.5h6a1 1 0 0 0-1-1h-4a1 1 0 0 0-1 1Z" /><path d="M9 11h6M9 15h6M9 18h3" /></>,
    Wallet: <><rect x="3" y="5" width="18" height="15" rx="2" /><path d="M3 9h18" /><path d="M16 14h2" /></>,
    UtensilsCrossed: <><path d="m16 2 6 6M3 21l9-9" /><path d="m9 6 9 9" /><path d="M2 7l5-5 5 5-5 5-5-5ZM14 17l3-3 5 5-3 3-5-5Z" /></>,
    BarChart3: <><path d="M3 3v18h18" /><path d="M18 17V9M13 17V5M8 17v-3" /></>,
    Users: <><path d="M16 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2" /><circle cx="10" cy="7" r="4" /><path d="M20 21v-2a4 4 0 0 0-3-3.87M16 3.13a4 4 0 0 1 0 7.75" /></>,
    LogOut: <><path d="M10 17l5-5-5-5M15 12H3" /><path d="M12 3h6a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2h-6" /></>,
  };
  return <svg {...common}>{paths[name]}</svg>;
}

/** Sidebar and page frame for staff. */
export function StaffLayout() {
  const { user, logout } = useAuth();
  const nav = useNavigate();
  const { data: dashboard, reload } = useLoad(() => api.get('/staff/dashboard'));
  useInterval(reload, 20000);

  return (
    <div className="shell">
      <aside className="sidebar">
        <Link to="/staff/dashboard" className="brand"><b>H</b> Limbaga’s Hitoan</Link>
        <nav>
          {STAFF_NAV.filter(([, , , roles]) => roles.includes(user.role)).map(([path, label, icon]) => (
            <NavLink key={path} to={`/staff/${path}`} className="sidebar-link">
              <NavIcon name={icon} />
              <span>{label}</span>
              {path === 'billing' && Number(dashboard?.pending) > 0 && <span className="sidebar-badge">{dashboard.pending}</span>}
            </NavLink>
          ))}
        </nav>
        <div className="side-foot">
          <div className="sidebar-user"><span className="sidebar-avatar">{user.full_name?.trim()?.[0]?.toUpperCase() || 'S'}</span><span className="sidebar-user-copy"><b>{user.full_name}</b><span className="muted">{user.role}</span></span></div>
          <button className="sidebar-logout" onClick={() => { logout(); nav('/staff/login'); }}><NavIcon name="LogOut" /><span>Log out</span></button>
        </div>
      </aside>
      <main className="content"><Outlet /></main>
    </div>
  );
}
