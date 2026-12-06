import { Link } from 'react-router-dom';
import { api } from '../api.js';
import { useAuth } from '../auth.jsx';
import { useInterval, useLoad } from '../hooks.js';
import { fmtDay, fmtTime, peso, todayYmd } from '../format.js';
import Alert from '../components/Alert.jsx';

const canSeeSales = (role) => role === 'Admin' || role === 'Manager';

function lastSevenDays() {
  const [year, month, day] = todayYmd().split('-').map(Number);
  const last = new Date(Date.UTC(year, month - 1, day));
  return Array.from({ length: 7 }, (_, i) => {
    const date = new Date(last);
    date.setUTCDate(last.getUTCDate() - (6 - i));
    return `${date.getUTCFullYear()}-${String(date.getUTCMonth() + 1).padStart(2, '0')}-${String(date.getUTCDate()).padStart(2, '0')}`;
  });
}

const DAYS = lastSevenDays();
const REPORT_QUERY = new URLSearchParams({ range: 'custom', from: DAYS[0], to: DAYS[6] });

export default function Dashboard() {
  const { user } = useAuth();
  const { data, error, loading, reload } = useLoad(() => api.get('/staff/dashboard'));
  const showSales = canSeeSales(user.role);
  const sales = useLoad(() => showSales ? api.get(`/staff/sales?${REPORT_QUERY}`) : Promise.resolve(null), [showSales]);
  const menu = useLoad(() => showSales ? api.get('/staff/menu') : Promise.resolve(null), [showSales]);
  useInterval(reload, 20000);

  return (
    <>
      <div className="page-head">
        <div><h1>Dashboard</h1><p className="muted">Welcome, {user.full_name}.</p></div>
      </div>
      <Alert>{error}</Alert>
      {loading && !data && <p className="muted">Loading dashboard…</p>}
      {!loading && !data && !error && <p className="muted">Dashboard data is unavailable.</p>}
      {data && (
        <>
          <section className="stats">
            <div className="stat"><div className="label">Orders today</div><div className="value">{data.orders_today}</div></div>
            <div className="stat"><div className="label">Revenue today</div><div className="value">{peso(data.revenue_today)}</div></div>
            <div className="stat"><div className="label">Waiting for payment</div><div className="value">{data.pending}</div></div>
            <div className="stat"><div className="label">Items on the menu</div><div className="value">{data.menu_count}</div></div>
          </section>

          {showSales && (
            <>
              <SalesState sales={sales} menu={menu} />
            </>
          )}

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

function SalesState({ sales, menu }) {
  return (
    <>
      {sales.error && <Alert>{sales.error}</Alert>}
      {menu.error && <Alert>Menu photos could not be loaded: {menu.error}</Alert>}
      {(sales.loading || menu.loading) && <p className="muted">Loading sales overview…</p>}
      {!sales.loading && !sales.data && !sales.error && <p className="muted">Sales overview is unavailable.</p>}
      {sales.data && <SalesSections report={sales.data} menuItems={menu.data?.items || []} menuReady={!menu.loading} />}
    </>
  );
}

function SalesSections({ report, menuItems, menuReady }) {
  const byDate = new Map(report.by_day.map((item) => [item.date, item]));
  const chartData = DAYS.map((date) => ({ date, total: Number(byDate.get(date)?.total || 0) }));
  const max = Math.max(0, ...chartData.map((d) => d.total));
  const points = chartData.map((d, i) => ({
    x: 24 + i * 152,
    y: max > 0 ? 164 - (d.total / max) * 128 : 164,
  }));
  const line = points.map((p, i) => `${i === 0 ? 'M' : 'L'} ${p.x} ${p.y}`).join(' ');
  const area = `${line} L ${points[points.length - 1].x} 176 L ${points[0].x} 176 Z`;
  const best = [...report.best].sort((a, b) => Number(b.qty) - Number(a.qty)).slice(0, 5);
  const methodTotal = report.by_method.reduce((sum, method) => sum + Number(method.total || 0), 0);

  return (
    <div className="dashboard-grid">
      <section className="card dashboard-chart">
        <div className="dashboard-card-head"><div><h2>Sales by day</h2><p className="muted small">Last 7 days · {fmtDay(DAYS[0])} – {fmtDay(DAYS[6])}</p></div></div>
        {chartData.every((d) => d.total === 0) ? <p className="muted dashboard-empty">No sales in the last 7 days.</p> : (
          <div className="sales-chart-wrap">
            <svg className="sales-chart" viewBox="0 0 960 210" role="img" aria-label="Area chart of sales by day for the last seven days">
              <defs><linearGradient id="sales-fill" x1="0" x2="0" y1="0" y2="1"><stop offset="0%" stopColor="var(--amber)" stopOpacity=".38" /><stop offset="100%" stopColor="var(--amber)" stopOpacity=".02" /></linearGradient></defs>
              {[36, 78, 120, 176].map((y) => <line key={y} x1="24" x2="936" y1={y} y2={y} className="chart-gridline" />)}
              <path d={area} fill="url(#sales-fill)" />
              <path d={line} className="chart-line" />
              {points.map((p, i) => <g key={chartData[i].date}><circle cx={p.x} cy={p.y} r="4" className="chart-dot" /><title>{fmtDay(chartData[i].date)}: {peso(chartData[i].total)}</title></g>)}
              {chartData.map((d, i) => <text key={d.date} x={points[i].x} y="201" textAnchor="middle" className="chart-label">{fmtDay(d.date).replace(/,?\s*\d{4}$/, '')}</text>)}
            </svg>
          </div>
        )}
      </section>

      <section className="card">
        <h2>Best sellers</h2>
        {best.length === 0 ? <p className="muted dashboard-empty">No items sold in this period.</p> : (
          <div className="seller-list">
            {best.map((item) => {
              const match = menuItems.find((m) => m.name.trim().toLowerCase() === item.name.trim().toLowerCase());
              return (
                <div className="seller-row" key={item.name}>
                  {match?.image_url ? <img className="seller-photo" src={match.image_url} alt="" /> : <span className="seller-photo ph">{item.name?.[0] || '•'}</span>}
                  <div className="seller-info"><b>{item.name}</b><span className="muted small">{item.qty} sold</span></div>
                  <strong className="seller-sales">{peso(item.sales)}</strong>
                </div>
              );
            })}
            {!menuReady && <p className="muted small">Loading menu photos…</p>}
          </div>
        )}
      </section>

      <section className="card">
        <h2>Sales by payment method</h2>
        {report.by_method.length === 0 ? <p className="muted dashboard-empty">No payment data in this period.</p> : (
          <div className="method-list">
            {['Cash', 'GCash', 'Maya'].map((name) => {
              const method = report.by_method.find((m) => m.method.toLowerCase() === name.toLowerCase());
              const amount = Number(method?.total || 0);
              const share = methodTotal > 0 ? amount / methodTotal * 100 : 0;
              return <div className="method-row" key={name}>
                <div className="between"><b>{name}</b><span className="muted">{method ? peso(amount) : '—'}</span></div>
                <div className="method-track"><span style={{ width: `${share}%` }} /></div>
                <small className="muted">{method ? `${share.toFixed(0)}% of sales` : 'No sales recorded'}</small>
              </div>;
            })}
          </div>
        )}
      </section>
    </div>
  );
}
