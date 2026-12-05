import { useState } from 'react';
import { Link, Navigate, useNavigate } from 'react-router-dom';
import { api } from '../api.js';
import { useAuth } from '../auth.jsx';
import Alert from '../components/Alert.jsx';
import LoginLayout from '../components/LoginLayout.jsx';

export default function Register() {
  const { type, login } = useAuth();
  const nav = useNavigate();
  const [f, setF] = useState({ full_name: '', email: '', phone: '', password: '', confirm: '', website: '' });
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const set = (k) => (e) => setF({ ...f, [k]: e.target.value });

  if (type === 'customer') return <Navigate to="/menu" replace />;

  async function submit(e) {
    e.preventDefault();
    if (f.password !== f.confirm) return setError('The two passwords do not match.');
    setBusy(true);
    setError('');
    try {
      const { confirm, ...body } = f;
      login(await api.post('/auth/customer/register', body));
      nav('/menu');
    } catch (err) {
      setError(err.message);
      setBusy(false);
    }
  }

  return (
    <LoginLayout>
      <form className="card form" onSubmit={submit} autoComplete="off">
        <h1>Create your account</h1>
        <p className="lead">Order online and pick it up at the counter.</p>
        <Alert>{error}</Alert>
        {/* Honeypot: hidden from people, bots fill it in and get rejected by the API. */}
        <div className="hp" aria-hidden="true">
          <label>Website<input type="text" tabIndex={-1} autoComplete="off" value={f.website} onChange={set('website')} /></label>
        </div>
        <label className="lbl" htmlFor="full_name">Full name</label>
        <input id="full_name" maxLength={50} value={f.full_name} onChange={set('full_name')} required autoFocus />
        <label className="lbl" htmlFor="email">Email</label>
        <input id="email" type="email" maxLength={100} value={f.email} onChange={set('email')} required />
        <label className="lbl" htmlFor="phone">Mobile number</label>
        <input id="phone" type="tel" placeholder="09171234567" value={f.phone} onChange={set('phone')} required />
        <label className="lbl" htmlFor="password">Password</label>
        <input id="password" type="password" minLength={8} maxLength={72} autoComplete="new-password"
               value={f.password} onChange={set('password')} required />
        <div className="hint">At least 8 characters.</div>
        <label className="lbl" htmlFor="confirm">Confirm password</label>
        <input id="confirm" type="password" minLength={8} maxLength={72} autoComplete="new-password"
               value={f.confirm} onChange={set('confirm')} required />
        <button className="btn block" disabled={busy}>{busy ? 'Creating…' : 'Create account'}</button>
        <p className="center muted">Already have an account? <Link to="/login">Log in</Link></p>
      </form>
    </LoginLayout>
  );
}
