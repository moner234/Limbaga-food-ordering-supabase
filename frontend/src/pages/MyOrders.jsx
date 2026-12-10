import { Link, useLocation } from 'react-router-dom';
import { api } from '../api.js';
import { useInterval, useLoad } from '../hooks.js';
import { fmtTime, peso } from '../format.js';
import Alert from '../components/Alert.jsx';

export default function MyOrders() {
  const { state } = useLocation();
  const { data, error, loading, reload } = useLoad(() => api.get('/customer/orders'));
  useInterval(reload, 15000); // so "Waiting for payment" turns to "Paid" once the cashier takes payment

  return (
    <>
      <h1>My orders</h1>
      <p className="lead">Your latest orders. Pay for pending ones at the counter.</p>
      <Alert kind="ok">{state?.flash}</Alert>
      <Alert>{error}</Alert>
      {loading && !data && <p className="muted">Loading…</p>}
      {data?.orders.length === 0 && (
        <div className="card">No orders yet. <Link to="/menu">Browse the menu</Link> to place your first one.</div>
      )}
      {data?.orders.map((o) => (
        <section key={o.id} className="card order-card">
          <div className="between">
            <b>{o.label} · {fmtTime(o.created_at)}</b>
            <span className={`tag ${o.status}`}>{o.status === 'Completed' ? 'Paid' : o.status === 'Cancelled' ? 'Cancelled' : 'Waiting for payment'}</span>
          </div>
          {o.items.map((l) => (
            <div className="between line" key={l.line_id}><span>{l.name} × {l.qty}</span><span>{peso(l.subtotal)}</span></div>
          ))}
          <div className="between line"><b>Total</b><b>{peso(o.total)}</b></div>
          <div className="muted small">{o.fulfillment}{o.note ? ` · Note: ${o.note}` : ''}</div>
        </section>
      ))}
    </>
  );
}
