import { Link, NavLink, Outlet, useNavigate } from 'react-router-dom';
import { useAuth } from '../auth.jsx';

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
  ['dashboard', 'Dashboard', ['Admin', 'Cashier', 'Manager']],
  ['orders', 'Orders', ['Admin', 'Cashier']],
  ['billing', 'Billing', ['Admin', 'Cashier']],
  ['menu', 'Menu', ['Admin', 'Manager']],
  ['sales', 'Sales', ['Admin', 'Manager']],
  ['users', 'Users', ['Admin']],
];

/** Sidebar and page frame for staff. */
export function StaffLayout() {
  const { user, logout } = useAuth();
  const nav = useNavigate();

  return (
    <div className="shell">
      <aside className="sidebar">
        <Link to="/staff/dashboard" className="brand"><b>H</b> Limbaga’s Hitoan</Link>
        <nav>
          {STAFF_NAV.filter(([, , roles]) => roles.includes(user.role)).map(([path, label]) => (
            <NavLink key={path} to={`/staff/${path}`}>{label}</NavLink>
          ))}
        </nav>
        <div className="side-foot">
          <div><b>{user.full_name}</b><br /><span className="muted">{user.role}</span></div>
          <button className="linkbtn" onClick={() => { logout(); nav('/staff/login'); }}>Log out</button>
        </div>
      </aside>
      <main className="content"><Outlet /></main>
    </div>
  );
}
