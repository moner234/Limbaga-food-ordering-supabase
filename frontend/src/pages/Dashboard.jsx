import { Link } from 'react-router-dom';
import { api } from '../api.js';
import { useAuth } from '../auth.jsx';
import { useInterval, useLoad } from '../hooks.js';
import { fmtTime, peso } from '../format.js';
import Alert from '../components/Alert.jsx';

export default function Dashboard() {
  const { user } = useAuth();
  const { data, error, loading, reload } = useLoad(() => api.get('/staff/dashboard'));
  useInterval(reload, 20000);

  return (
    <>
      <div className="page-head"><div><h1>Dashboard</h1><p className="muted">Welcome, {user.full_name}.</p></div></div>
      <Alert>{error}</Alert>
      {loading && !data && <p className="muted">Loading…</p>}
      {data && (
        <>
          <section className="stats">
            <div className="stat"><div className="label">Orders today</div><div className="value">{data.orders_today}</div></div>
            <div className="stat"><div className="label">Revenue today</div><div className="value">{peso(data.revenue_today)}</div></div>
            <div className="stat"><div className="label">Waiting for payment</div><div className="value">{data.pending}</div></div>
            <div className="stat"><div className="label">Items on the menu</div><div className="value">{data.menu_count}</div></div>
          </section>
          <section className="card">
            <h2>Recent orders</h2>
            {data.recent.length === 0 ? <p className="muted">No orders yet.</p> : (
              <div className="scroll">
                <table className="tbl">
                  <thead><tr><th>Order</th><th>Time</th><th>Taken by</th><th className="num">Total</th><th>Status</th></tr></thead>
                  <tbody>
                    {data.recent.map((o) => (
                      <tr key={o.id}>
                        <td><b>{o.label}</b></td>
                        <td>{fmtTime(o.created_at)}</td>
                        <td>{o.created_by_name}</td>
                        <td className="num">{peso(o.total)}</td>
                        <td><span className={`tag ${o.status}`}>{o.status === 'Completed' ? 'Paid' : 'Pending'}</span></td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
            {['Admin', 'Cashier'].includes(user.role) && <p><Link to="/staff/billing">Go to billing →</Link></p>}
          </section>
        </>
      )}
    </>
  );
}
