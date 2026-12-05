import { useState } from 'react';
import { api } from '../api.js';
import { useLoad } from '../hooks.js';
import { fmtDay, peso, todayYmd } from '../format.js';
import Alert from '../components/Alert.jsx';

const RANGES = [['today', 'Today'], ['week', 'This week'], ['month', 'This month']];

export default function Sales() {
  const [query, setQuery] = useState({ range: 'today' });
  const [from, setFrom] = useState(todayYmd());
  const [to, setTo] = useState(todayYmd());
  const { data, error, loading } = useLoad(() => api.get('/staff/sales?' + new URLSearchParams(query)), [JSON.stringify(query)]);
  const maxQty = data ? Math.max(1, ...data.best.map((b) => b.qty)) : 1;

  return (
    <>
      <div className="page-head">
        <div>
          <h1>Sales report</h1>
          {data && <p className="muted">{fmtDay(data.from)}{data.from !== data.to && ` to ${fmtDay(data.to)}`}</p>}
        </div>
        <button className="btn ghost no-print" onClick={() => window.print()}>Print report</button>
      </div>
      <Alert>{error}</Alert>

      <div className="bar no-print">
        {RANGES.map(([k, label]) => (
          <button key={k} className={'tab' + (query.range === k ? ' on' : '')} onClick={() => setQuery({ range: k })}>{label}</button>
        ))}
        <input type="date" value={from} onChange={(e) => setFrom(e.target.value)} aria-label="From date" />
        <input type="date" value={to} onChange={(e) => setTo(e.target.value)} aria-label="To date" />
        <button className="btn sm" onClick={() => setQuery({ range: 'custom', from, to })}>Apply dates</button>
      </div>

      {loading && !data && <p className="muted">Loading…</p>}
      {data && (
        <>
          <section className="stats">
            <div className="stat"><div className="label">Total sales</div><div className="value">{peso(data.sales)}</div></div>
            <div className="stat"><div className="label">Paid orders</div><div className="value">{data.count}</div></div>
            <div className="stat"><div className="label">Average order</div><div className="value">{peso(data.average)}</div></div>
          </section>

          <div className="two">
            <section className="card">
              <h2>Best-selling items</h2>
              {data.best.length === 0 ? <p className="muted">No sales in this period.</p> : (
                <table className="tbl">
                  <thead><tr><th>Item</th><th className="num">Sold</th><th className="num">Sales</th></tr></thead>
                  <tbody>
                    {data.best.map((b) => (
                      <tr key={b.name}>
                        <td>{b.name}<div className="meter"><i style={{ width: `${(b.qty / maxQty) * 100}%` }} /></div></td>
                        <td className="num">{b.qty}</td>
                        <td className="num">{peso(b.sales)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </section>
            <section className="card">
              <h2>By payment method</h2>
              {data.by_method.length === 0 ? <p className="muted">Nothing yet.</p> : (
                <table className="tbl">
                  <thead><tr><th>Method</th><th className="num">Orders</th><th className="num">Total</th></tr></thead>
                  <tbody>
                    {data.by_method.map((m) => (
                      <tr key={m.method}><td>{m.method}</td><td className="num">{m.orders}</td><td className="num">{peso(m.total)}</td></tr>
                    ))}
                  </tbody>
                </table>
              )}
            </section>
          </div>

          <section className="card">
            <h2>Sales by day</h2>
            {data.by_day.length === 0 ? <p className="muted">No sales in this period.</p> : (
              <table className="tbl">
                <thead><tr><th>Date</th><th className="num">Orders</th><th className="num">Total</th></tr></thead>
                <tbody>
                  {data.by_day.map((d) => (
                    <tr key={d.date}><td>{fmtDay(d.date)}</td><td className="num">{d.orders}</td><td className="num">{peso(d.total)}</td></tr>
                  ))}
                </tbody>
              </table>
            )}
          </section>
        </>
      )}
    </>
  );
}
