import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { api } from '../api.js';
import { useLoad } from '../hooks.js';
import { peso } from '../format.js';
import Alert from '../components/Alert.jsx';
import OrderBuilder from '../components/OrderBuilder.jsx';

export default function Orders() {
  const nav = useNavigate();
  const { data, error, loading } = useLoad(() => api.get('/menu'));
  const [payNow, setPayNow] = useState(false);
  const [method, setMethod] = useState('Cash');
  const [received, setReceived] = useState('');

  async function save(lines) {
    if (payNow) {
      // Quick checkout: runs sp_checkout_counter_order (order + payment in one go)
      const { order } = await api.post('/staff/checkout', {
        items: lines,
        method,
        received: method === 'Cash' ? Number(received) : null,
      });
      nav(`/staff/billing/${order.id}`, {
        state: { flash: `Order ${order.label} paid. Total ${peso(order.total)}.` },
      });
      return;
    }
    const { order } = await api.post('/staff/orders', { items: lines });
    nav(`/staff/billing/${order.id}`, {
      state: { flash: `Order ${order.label} saved. Total ${peso(order.total)}. Take the payment below.` },
    });
  }

  return (
    <>
      <div className="page-head"><div><h1>New order</h1><p className="muted">Tap items, then save the order and take payment.</p></div></div>
      <Alert>{error}</Alert>
      {loading && <p className="muted">Loading the menu…</p>}
      {data && (
        <OrderBuilder items={data.items} maxQty={99} submitLabel={payNow ? 'Pay now (quick checkout)' : 'Save order & bill'} onSubmit={save}>
          <label className="check">
            <input type="checkbox" checked={payNow} onChange={(e) => setPayNow(e.target.checked)} /> Pay now (quick checkout)
          </label>
          {payNow && (
            <>
              <label>Payment method
                <select value={method} onChange={(e) => setMethod(e.target.value)}>
                  <option>Cash</option><option>GCash</option><option>Maya</option>
                </select>
              </label>
              {method === 'Cash' && (
                <label>Amount received
                  <input type="number" min="0" step="0.01" value={received} onChange={(e) => setReceived(e.target.value)} />
                </label>
              )}
            </>
          )}
        </OrderBuilder>
      )}
    </>
  );
}