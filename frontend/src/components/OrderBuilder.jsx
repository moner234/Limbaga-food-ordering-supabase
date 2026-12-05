import { useMemo, useState } from 'react';
import { peso } from '../format.js';
import Alert from './Alert.jsx';

/**
 * Menu grid on the left, order on the right. Used for the customer menu and the staff Orders page.
 *   items        menu items from GET /menu
 *   maxQty       most of one item per order
 *   onSubmit     async (lines) => ...   lines = [{ id, qty }]; throw an Error to show a message
 *   locked       if given, shown instead of the submit button (e.g. "Log in to order")
 *   children     extra fields shown above the total (pickup/dine-in, note)
 */
export default function OrderBuilder({ items, maxQty, submitLabel, onSubmit, locked, children }) {
  const [cart, setCart] = useState({});        // { itemId: qty }
  const [cat, setCat] = useState('All');
  const [q, setQ] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const categories = useMemo(() => ['All', ...new Set(items.map((m) => m.category))], [items]);
  const byId = useMemo(() => Object.fromEntries(items.map((m) => [m.id, m])), [items]);

  const shown = items.filter(
    (m) => (cat === 'All' || m.category === cat) && m.name.toLowerCase().includes(q.trim().toLowerCase())
  );
  const lines = Object.entries(cart).filter(([id]) => byId[id]).map(([id, qty]) => ({ ...byId[id], qty }));
  const total = lines.reduce((s, l) => s + l.price * l.qty, 0);

  const change = (id, d) =>
    setCart((c) => {
      const n = Math.min(maxQty, (c[id] || 0) + d);
      const next = { ...c };
      if (n <= 0) delete next[id]; else next[id] = n;
      return next;
    });

  async function submit(e) {
    e.preventDefault();
    setBusy(true);
    setError('');
    try {
      await onSubmit(lines.map((l) => ({ id: l.id, qty: l.qty })));
      setCart({});
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="pos">
      <section>
        <input className="search" type="search" placeholder="Search the menu…" value={q}
               onChange={(e) => setQ(e.target.value)} aria-label="Search the menu" />
        <div className="tabs">
          {categories.map((c) => (
            <button key={c} type="button" className={'tab' + (c === cat ? ' on' : '')} onClick={() => setCat(c)}>{c}</button>
          ))}
        </div>
        {items.length === 0 && <p className="muted">No items are available right now.</p>}
        <div className="tiles">
          {shown.map((m) => (
            <button key={m.id} type="button" className="tile" onClick={() => change(m.id, 1)}>
              {m.image_url
                ? <img src={m.image_url} alt="" loading="lazy" />
                : <span className="ph">{m.name[0]}</span>}
              <span className="body">
                <b>{m.name}</b>
                {m.description && <small>{m.description}</small>}
                <span className="price">{peso(m.price)}</span>
              </span>
            </button>
          ))}
        </div>
      </section>

      <form className="card cart" onSubmit={submit}>
        <h2>Your order</h2>
        {lines.length === 0 && <p className="muted">Tap an item to add it.</p>}
        {lines.map((l) => (
          <div className="cart-line" key={l.id}>
            <span>{l.name}<small>{peso(l.price)} each</small></span>
            <span className="qty">
              <button type="button" onClick={() => change(l.id, -1)} aria-label={`Remove one ${l.name}`}>−</button>
              <b>{l.qty}</b>
              <button type="button" onClick={() => change(l.id, 1)} aria-label={`Add one ${l.name}`}>+</button>
            </span>
          </div>
        ))}
        <div className="total"><span>Total</span><span>{peso(total)}</span></div>
        {children}
        <Alert>{error}</Alert>
        {locked || (
          <button className="btn block" type="submit" disabled={busy || lines.length === 0}>
            {busy ? 'Saving…' : submitLabel}
          </button>
        )}
      </form>
    </div>
  );
}
