import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { api } from '../api.js';
import { useAuth } from '../auth.jsx';
import { useLoad } from '../hooks.js';
import Alert from '../components/Alert.jsx';
import OrderBuilder from '../components/OrderBuilder.jsx';

export default function MenuPage() {
  const { type } = useAuth();
  const nav = useNavigate();
  const { data, error, loading } = useLoad(() => api.get('/menu'));
  const [fulfillment, setFulfillment] = useState('Pickup');
  const [note, setNote] = useState('');
  const isCustomer = type === 'customer';

  async function place(lines) {
    const { order } = await api.post('/customer/orders', { items: lines, fulfillment, note });
    nav('/orders', {
      state: { flash: `Order ${order.label} placed. Show this number at the counter and pay when you pick it up.` },
    });
  }

  return (
    <>
      <h1>Order online</h1>
      <p className="lead">Pick your food, place the order, and pay at the counter when you pick it up.</p>
      <Alert>{error}</Alert>
      {loading && <p className="muted">Loading the menu…</p>}
      {data && (
        <OrderBuilder
          items={data.items}
          maxQty={20}
          submitLabel="Place order"
          onSubmit={place}
          locked={!isCustomer && (
            <div>
              <Link className="btn block" to="/login">Log in to place your order</Link>
              <p className="center muted"><Link to="/register">Create an account</Link></p>
            </div>
          )}
        >
          {isCustomer && (
            <>
              <label className="lbl" htmlFor="fulfillment">How will you get it?</label>
              <select id="fulfillment" value={fulfillment} onChange={(e) => setFulfillment(e.target.value)}>
                <option>Pickup</option>
                <option>Dine-in</option>
              </select>
              <label className="lbl" htmlFor="note">Note (optional)</label>
              <input id="note" type="text" maxLength={100} placeholder="No spicy, extra rice…"
                     value={note} onChange={(e) => setNote(e.target.value)} />
              <p className="hint">No online payment. You pay at the counter with cash, GCash, or Maya.</p>
            </>
          )}
        </OrderBuilder>
      )}
    </>
  );
}
