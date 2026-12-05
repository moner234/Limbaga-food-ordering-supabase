import { useState } from 'react';
import { Link, Navigate, useNavigate } from 'react-router-dom';
import { api } from '../api.js';
import { useAuth } from '../auth.jsx';
import Alert from '../components/Alert.jsx';
import LoginLayout from '../components/LoginLayout.jsx';

export default function CustomerLogin() {
  const { type, login } = useAuth();
  const nav = useNavigate();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  if (type === 'customer') return <Navigate to="/menu" replace />;

  async function submit(e) {
    e.preventDefault();
    setBusy(true);
    setError('');
    try {
      login(await api.post('/auth/customer/login', { email, password }));
      nav('/menu');
    } catch (err) {
      setError(err.message);
      setBusy(false);
    }
  }

  return (
    <LoginLayout>
      <form className="card form" onSubmit={submit}>
        <h1>Welcome back</h1>
        <p className="lead">Log in to order online.</p>
        <Alert>{error}</Alert>
        <label className="lbl" htmlFor="email">Email</label>
        <input id="email" type="email" value={email} onChange={(e) => setEmail(e.target.value)} required autoFocus />
        <label className="lbl" htmlFor="password">Password</label>
        <input id="password" type="password" value={password} onChange={(e) => setPassword(e.target.value)} required />
        <button className="btn block" disabled={busy}>{busy ? 'Logging in…' : 'Log in'}</button>
        <p className="center muted">New here? <Link to="/register">Create an account</Link></p>
        <p className="center muted"><Link to="/staff/login">Staff log in</Link></p>
      </form>
    </LoginLayout>
  );
}
