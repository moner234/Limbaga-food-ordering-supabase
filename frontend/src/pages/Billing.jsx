import { useState } from 'react';
import { Link, useLocation, useParams } from 'react-router-dom';
import { api } from '../api.js';
import { useInterval, useLoad } from '../hooks.js';
import { fmtTime, peso } from '../format.js';
import Alert from '../components/Alert.jsx';
import Receipt from '../components/Receipt.jsx';

export default function Billing() {
  const { id } = useParams();
  return id ? <OrderBill id={id} /> : <BillList />;
}

function BillList() {
  const pending = useLoad(() => api.get('/staff/orders?status=Pending'));
  const done = useLoad(() => api.get('/staff/orders?status=Completed&limit=8'));
  // Online orders show up on their own, no refresh needed.
  useInterval(() => { pending.reload(); done.reload(); }, 10000);

  const Row = ({ o, paid }) => (
    <Link className="b-row" to={`/staff/billing/${o.id}`}>
      <span>
        <b>{o.label}</b> · {fmtTime(paid ? o.payment?.paid_at : o.created_at)}
        {!paid && <> · {o.created_by_name}</>}
      </span>
      <b>{peso(o.total)}</b>
    </Link>
  );

  return (
    <>
      <div className="page-head"><div><h1>Billing &amp; receipt</h1></div></div>
      <Alert>{pending.error || done.error}</Alert>
      <div className="two">
        <section className="card">
          <h2>Waiting for payment</h2>
          {pending.data?.orders.length === 0 && <p className="muted">No pending orders. Save an order on the Orders page first.</p>}
          {pending.data?.orders.map((o) => <Row key={o.id} o={o} />)}
        </section>
        <section className="card">
          <h2>Recently paid</h2>
          {done.data?.orders.length === 0 && <p className="muted">No paid orders yet.</p>}
          {done.data?.orders.map((o) => <Row key={o.id} o={o} paid />)}
        </section>
      </div>
    </>
  );
}

function OrderBill({ id }) {
  const { state } = useLocation();
  const { data, error, loading, reload } = useLoad(() => api.get(`/staff/orders/${id}`), [id]);
  const [method, setMethod] = useState('Cash');
  const [received, setReceived] = useState('');
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState('');
  const [paidMsg, setPaidMsg] = useState('');
  const [cancelMsg, setCancelMsg] = useState('');

  const order = data?.order;
  const total = order?.total || 0;
  const cash = received === '' ? total : Number(received);
  const change = Math.max(0, cash - total);
  const pending = order?.status === 'Pending';

  async function pay(e) {
    e.preventDefault();
    setBusy(true);
    setProblem('');
    try {
      await api.post(`/staff/orders/${id}/pay`, { method, received: method === 'Cash' ? cash : total });
      setPaidMsg('Payment received. The receipt is ready to print.');
      reload();
    } catch (err) {
      setProblem(err.message);
    } finally {
      setBusy(false);
    }
  }

  async function cancel() {
    if (!window.confirm(`Cancel order ${order.label}? This will keep it in the history as cancelled.`)) return;
    setBusy(true);
    setProblem('');
    setCancelMsg('');
    try {
      await api.post(`/staff/orders/${id}/cancel`, {});
      setCancelMsg('Order cancelled. It remains in the order history.');
      reload();
    } catch (err) {
      setProblem(err.message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <div className="page-head">
        <div><h1>Billing &amp; receipt</h1></div>
        <Link to="/staff/billing">← All orders</Link>
      </div>
      <Alert kind="ok">{paidMsg || state?.flash}</Alert>
      <Alert kind="ok">{cancelMsg}</Alert>
      <Alert>{error}</Alert>
      {loading && !data && <p className="muted">Loading…</p>}
      {order && (
        <div className="two">
          <section className="card"><Receipt order={order} business={data.business} /></section>
          <section className="card no-print">
            {pending ? (
              <form onSubmit={pay}>
                <h2>Take payment</h2>
                <div className="methods">
                  {['Cash', 'GCash', 'Maya'].map((m) => (
                    <label key={m} className={method === m ? 'on' : ''}>
                      <input type="radio" name="method" checked={method === m} onChange={() => setMethod(m)} />{m}
                    </label>
                  ))}
                </div>
                {method === 'Cash' ? (
                  <div className="amts">
                    <div>
                      <label className="lbl" htmlFor="received">Amount received</label>
                      <input id="received" type="number" min="0" step="0.01" placeholder={total.toFixed(2)}
                             value={received} onChange={(e) => setReceived(e.target.value)} />
                    </div>
                    <div>
                      <label className="lbl">Change</label>
                      <input value={peso(change)} readOnly />
                    </div>
                  </div>
                ) : (
                  <p className="muted">Confirm once the {method} payment of {peso(total)} has arrived.</p>
                )}
                <Alert>{problem}</Alert>
                <button className="btn block" disabled={busy || (method === 'Cash' && cash + 0.001 < total)}>
                  {busy ? 'Saving…' : `Confirm payment · ${peso(total)}`}
                </button>
                <button type="button" className="btn block danger" disabled={busy} onClick={cancel}>
                  {busy ? 'Saving…' : 'Cancel unpaid order'}
                </button>
              </form>
            ) : (
              <>
                <h2>Paid</h2>
                <p className="muted">This order was paid by {order.payment?.method} on {fmtTime(order.payment?.paid_at)}.</p>
                <button className="btn block" onClick={() => window.print()}>Print receipt</button>
                <p className="center"><Link to="/staff/orders">Start a new order</Link></p>
              </>
            )}
          </section>
        </div>
      )}
    </>
  );
}
