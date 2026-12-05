import { useState } from 'react';
import { Link, Navigate, useNavigate } from 'react-router-dom';
import { api } from '../api.js';
import { useAuth } from '../auth.jsx';
import Alert from '../components/Alert.jsx';

const ROLES = ['Admin', 'Cashier', 'Manager'];

export default function StaffLogin() {
  const { type, login } = useAuth();
  const nav = useNavigate();
  const [role, setRole] = useState('Admin');
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  if (type === 'staff') return <Navigate to="/staff/dashboard" replace />;

  async function submit(e) {
    e.preventDefault();
    setBusy(true);
    setError('');
    try {
      login(await api.post('/auth/staff/login', { username, password, role }));
      nav('/staff/dashboard');
    } catch (err) {
      setError(err.message);
      setBusy(false);
    }
  }

  return (
    <div className="login-page">
      <section className="login-panel">
        <div className="badge"><b>H</b> Food ordering system</div>
        <h1>Limbaga’s Hitoan</h1>
        <p>Order, bill, and report: all in one place, made for a busy kitchen.</p>
      </section>
      <main className="login-side">
        <form className="card form" onSubmit={submit}>
          <h2>Welcome back</h2>
          <p className="muted">Log in to continue to your dashboard.</p>
          <Alert>{error}</Alert>
          <div className="roles" role="radiogroup" aria-label="Role">
            {ROLES.map((r) => (
              <label key={r}>
                <input type="radio" name="role" value={r} checked={role === r} onChange={() => setRole(r)} />
                <span>{r}</span>
              </label>
            ))}
          </div>
          <label className="lbl" htmlFor="username">Username</label>
          <input id="username" value={username} onChange={(e) => setUsername(e.target.value)} autoComplete="username" required autoFocus />
          <label className="lbl" htmlFor="password">Password</label>
          <input id="password" type="password" value={password} onChange={(e) => setPassword(e.target.value)} autoComplete="current-password" required />
          <button className="btn block" disabled={busy}>{busy ? 'Logging in…' : 'Log in'}</button>
          <p className="center muted">Ordering as a customer? <Link to="/menu">Browse the menu or create an account</Link></p>
        </form>
      </main>
    </div>
  );
}
