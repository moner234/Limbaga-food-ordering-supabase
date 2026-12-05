import { fmtTime, peso } from '../format.js';

export default function Receipt({ order, business }) {
  const pay = order.payment;
  return (
    <div id="receipt">
      <h3>{business.name}</h3>
      <div className="c">{business.address}</div>
      <hr />
      <div className="l"><span>Order {order.label}</span><span>{fmtTime(pay?.paid_at || order.created_at)}</span></div>
      <div className="l"><span>Cashier</span><span>{pay?.received_by || order.created_by_name}</span></div>
      {order.customer_name && <div className="l"><span>Customer</span><span>{order.customer_name}</span></div>}
      {order.fulfillment && <div className="l"><span>Type</span><span>{order.fulfillment}</span></div>}
      <hr />
      {order.items.map((l) => (
        <div className="l" key={l.line_id}>
          <span>{l.qty} × {l.name}</span><span>{peso(l.subtotal)}</span>
        </div>
      ))}
      <hr />
      <div className="l"><b>Total</b><b>{peso(order.total)}</b></div>
      {pay && (
        <>
          <div className="l"><span>Paid by {pay.method}</span><span>{peso(pay.amount_received)}</span></div>
          <div className="l"><span>Change</span><span>{peso(pay.change)}</span></div>
        </>
      )}
      <hr />
      <div className="c">{pay ? 'Thank you! Come again.' : 'Not yet paid'}</div>
    </div>
  );
}
