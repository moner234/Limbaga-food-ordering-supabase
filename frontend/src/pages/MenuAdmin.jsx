import { useState } from 'react';
import { api } from '../api.js';
import { useLoad } from '../hooks.js';
import { fmtTime, peso } from '../format.js';
import Alert from '../components/Alert.jsx';

const CATEGORIES = ['Food', 'Drinks', 'Desserts', 'Special'];
const EMPTY = { id: '', name: '', category: 'Food', price: '', description: '', available: true, image_url: null };

export default function MenuAdmin() {
  const [q, setQ] = useState('');
  const [cat, setCat] = useState('');
  const [status, setStatus] = useState('');
  const { data, error, loading, reload } = useLoad(
    () => api.get('/staff/menu?' + new URLSearchParams({ q, cat, status })),
    [q, cat, status]
  );
  const log = useLoad(() => api.get('/staff/menu-log'));
  const [form, setForm] = useState(null);     // null = closed, otherwise the item being added/edited
  const [flash, setFlash] = useState({ kind: 'ok', text: '' });

  async function remove(item) {
    if (!window.confirm(`Delete “${item.name}”?`)) return;
    try {
      await api.del(`/staff/menu/${item.id}`);
      setFlash({ kind: 'ok', text: 'Item deleted.' });
      reload(); log.reload();
    } catch (e) {
      setFlash({ kind: 'err', text: e.message });
    }
  }

  return (
    <>
      <div className="page-head">
        <div><h1>Menu</h1><p className="muted">Add, edit, and hide the dishes people can order.</p></div>
        <button className="btn" onClick={() => setForm({ ...EMPTY })}>+ Add item</button>
      </div>
      <Alert kind={flash.kind}>{flash.text}</Alert>
      <Alert>{error}</Alert>

      {form && (
        <ItemForm
          item={form}
          onCancel={() => setForm(null)}
          onSaved={(msg) => { setForm(null); setFlash({ kind: 'ok', text: msg }); reload(); log.reload(); }}
        />
      )}

      <div className="bar">
        <input type="search" placeholder="Search by name…" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Search" />
        <select value={cat} onChange={(e) => setCat(e.target.value)} aria-label="Category">
          <option value="">All categories</option>
          {CATEGORIES.map((c) => <option key={c}>{c}</option>)}
        </select>
        <select value={status} onChange={(e) => setStatus(e.target.value)} aria-label="Status">
          <option value="">Any status</option>
          <option>Available</option>
          <option>Unavailable</option>
        </select>
      </div>

      <section className="card">
        {loading && !data && <p className="muted">Loading…</p>}
        {data?.items.length === 0 && <p className="muted">No items match.</p>}
        {data?.items.length > 0 && (
          <div className="scroll">
            <table className="tbl">
              <thead><tr><th></th><th>Name</th><th>Category</th><th className="num">Price</th><th>Status</th><th></th></tr></thead>
              <tbody>
                {data.items.map((m) => (
                  <tr key={m.id}>
                    <td className="thumb">{m.image_url ? <img src={m.image_url} alt="" /> : <span className="ph">{m.name[0]}</span>}</td>
                    <td><b>{m.name}</b><br /><span className="muted small">{m.description}</span></td>
                    <td>{m.category}</td>
                    <td className="num">{peso(m.price)}</td>
                    <td><span className={`tag ${m.available ? 'Completed' : 'Off'}`}>{m.available ? 'Available' : 'Hidden'}</span></td>
                    <td className="acts">
                      <button className="btn sm ghost" onClick={() => setForm(m)}>Edit</button>
                      <button className="btn sm danger" onClick={() => remove(m)}>Delete</button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      <section className="card">
        <h2>Price &amp; availability history</h2>
        <p className="muted small">Recorded automatically whenever a price or availability changes.</p>
        {log.data?.log.length === 0 && <p className="muted">No changes recorded yet.</p>}
        {log.data?.log.length > 0 && (
          <div className="scroll">
            <table className="tbl">
              <thead><tr><th>When</th><th>Item</th><th className="num">Old price</th><th className="num">New price</th><th>Availability</th><th>By</th></tr></thead>
              <tbody>
                {log.data.log.map((r) => (
                  <tr key={r.id}>
                    <td>{fmtTime(r.changed_at)}</td>
                    <td>{r.item_name}</td>
                    <td className="num">{peso(r.old_price)}</td>
                    <td className="num">{peso(r.new_price)}</td>
                    <td>{r.old_available === r.new_available ? (r.new_available ? 'Available' : 'Hidden') : `${r.old_available ? 'Available' : 'Hidden'} → ${r.new_available ? 'Available' : 'Hidden'}`}</td>
                    <td>{r.changed_by}</td>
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

function ItemForm({ item, onCancel, onSaved }) {
  const editing = !!item.id;
  const [f, setF] = useState({ ...item, price: item.price === '' ? '' : String(item.price) });
  const [photo, setPhoto] = useState(null);
  const [removePhoto, setRemovePhoto] = useState(false);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  async function submit(e) {
    e.preventDefault();
    setBusy(true);
    setError('');
    const fd = new FormData();
    fd.append('name', f.name);
    fd.append('category', f.category);
    fd.append('price', f.price);
    fd.append('description', f.description);
    fd.append('available', f.available ? '1' : '0');
    if (photo) fd.append('photo', photo);
    if (removePhoto) fd.append('remove_photo', '1');
    try {
      await api.post(editing ? `/staff/menu/${item.id}` : '/staff/menu', fd);
      onSaved(editing ? `Saved changes to ${f.name}.` : `Added ${f.name} to the menu.`);
    } catch (err) {
      setError(err.message);
      setBusy(false);
    }
  }

  return (
    <form className="card form-wide" onSubmit={submit}>
      <h2>{editing ? `Edit ${item.name}` : 'Add a menu item'}</h2>
      <Alert>{error}</Alert>
      <div className="grid2">
        <div>
          <label className="lbl" htmlFor="m-name">Name</label>
          <input id="m-name" maxLength={50} value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} required autoFocus />
        </div>
        <div>
          <label className="lbl" htmlFor="m-cat">Category</label>
          <select id="m-cat" value={f.category} onChange={(e) => setF({ ...f, category: e.target.value })}>
            {CATEGORIES.map((c) => <option key={c}>{c}</option>)}
          </select>
        </div>
        <div>
          <label className="lbl" htmlFor="m-price">Price (₱)</label>
          <input id="m-price" type="number" min="0" step="0.01" value={f.price} onChange={(e) => setF({ ...f, price: e.target.value })} required />
        </div>
        <div>
          <label className="lbl" htmlFor="m-photo">Photo (JPG, PNG, WebP · max 2 MB)</label>
          <input id="m-photo" type="file" accept="image/jpeg,image/png,image/webp" onChange={(e) => setPhoto(e.target.files[0] || null)} />
        </div>
      </div>
      <label className="lbl" htmlFor="m-desc">Description</label>
      <input id="m-desc" maxLength={100} value={f.description} onChange={(e) => setF({ ...f, description: e.target.value })} />
      <div className="checks">
        <label><input type="checkbox" checked={f.available} onChange={(e) => setF({ ...f, available: e.target.checked })} /> Available to order</label>
        {editing && item.image_url && !photo && (
          <label><input type="checkbox" checked={removePhoto} onChange={(e) => setRemovePhoto(e.target.checked)} /> Remove current photo</label>
        )}
      </div>
      <div className="acts">
        <button className="btn" disabled={busy}>{busy ? 'Saving…' : 'Save'}</button>
        <button type="button" className="btn ghost" onClick={onCancel}>Cancel</button>
      </div>
    </form>
  );
}