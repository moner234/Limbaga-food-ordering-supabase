import { useState } from 'react';
import { api } from '../api.js';
import { useAuth } from '../auth.jsx';
import { useLoad } from '../hooks.js';
import Alert from '../components/Alert.jsx';

const ROLES = ['Admin', 'Cashier', 'Manager'];

export default function Users() {
  const { user: me } = useAuth();
  const { data, error, loading, reload } = useLoad(() => api.get('/staff/users'));
  const [form, setForm] = useState(null);   // null = closed, {} = new user, user object = editing
  const [flash, setFlash] = useState({ kind: 'ok', text: '' });

  async function remove(u) {
    if (!window.confirm(`Delete user “${u.username}”?`)) return;
    try {
      await api.del(`/staff/users/${u.id}`);
      setFlash({ kind: 'ok', text: `User “${u.username}” was deleted.` });
      reload();
    } catch (e) {
      setFlash({ kind: 'err', text: e.message });
    }
  }

  return (
    <>
      <div className="page-head">
        <div><h1>Users</h1><p className="muted">Staff accounts and what each role can do.</p></div>
        <button className="btn" onClick={() => setForm({})}>+ Add user</button>
      </div>
      <Alert kind="ok">This creates the staff profile. Create the matching Supabase Auth user and link it using the SQL instructions in README.md.</Alert>
      <Alert kind={flash.kind}>{flash.text}</Alert>
      <Alert>{error}</Alert>

      {form && (
        <UserForm
          user={form}
          isSelf={form.id === me.id}
          onCancel={() => setForm(null)}
          onSaved={(text) => { setForm(null); setFlash({ kind: 'ok', text }); reload(); }}
        />
      )}

      <section className="card">
        {loading && !data && <p className="muted">Loading…</p>}
        {data && (
          <div className="scroll">
            <table className="tbl">
              <thead><tr><th>Name</th><th>Username</th><th>Role</th><th></th></tr></thead>
              <tbody>
                {data.users.map((u) => (
                  <tr key={u.id}>
                    <td><b>{u.full_name}</b>{u.id === me.id && <span className="muted"> (you)</span>}</td>
                    <td>{u.username}</td>
                    <td><span className="tag Role">{u.role}</span></td>
                    <td className="acts">
                      <button className="btn sm ghost" onClick={() => setForm(u)}>Edit</button>
                      {u.id !== me.id && !u.has_orders && <button className="btn sm danger" onClick={() => remove(u)}>Delete</button>}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </>
  );
}

function UserForm({ user, isSelf, onCancel, onSaved }) {
  const editing = !!user.id;
  const [f, setF] = useState({ full_name: user.full_name || '', username: user.username || '', role: user.role || 'Cashier' });
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const set = (k) => (e) => setF({ ...f, [k]: e.target.value });

  async function submit(e) {
    e.preventDefault();
    setBusy(true);
    setError('');
    try {
      if (editing) {
        await api.put(`/staff/users/${user.id}`, { full_name: f.full_name, role: f.role });
        onSaved(`Changes saved for “${user.username}”.`);
      } else {
        await api.post('/staff/users', f);
        onSaved(`User “${f.username}” was created.`);
      }
    } catch (err) {
      setError(err.message);
      setBusy(false);
    }
  }

  return (
    <form className="card form-wide" onSubmit={submit} autoComplete="off">
      <h2>{editing ? `Edit ${user.username}` : 'Add a user'}</h2>
      <Alert>{error}</Alert>
      <div className="grid2">
        <div>
          <label className="lbl" htmlFor="u-name">Full name</label>
          <input id="u-name" maxLength={100} value={f.full_name} onChange={set('full_name')} required autoFocus />
        </div>
        <div>
          <label className="lbl" htmlFor="u-user">Username</label>
          <input id="u-user" value={f.username} onChange={set('username')} disabled={editing} required />
        </div>
        <div>
          <label className="lbl" htmlFor="u-role">Role</label>
          <select id="u-role" value={f.role} onChange={set('role')} disabled={isSelf}>
            {ROLES.map((r) => <option key={r}>{r}</option>)}
          </select>
        </div>
      </div>
      <div className="acts">
        <button className="btn" disabled={busy}>{busy ? 'Saving…' : 'Save'}</button>
        <button type="button" className="btn ghost" onClick={onCancel}>Cancel</button>
      </div>
    </form>
  );
}
