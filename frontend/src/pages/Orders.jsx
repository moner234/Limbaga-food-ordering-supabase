import { useNavigate } from 'react-router-dom';
import { api } from '../api.js';
import { useLoad } from '../hooks.js';
import { peso } from '../format.js';
import Alert from '../components/Alert.jsx';
import OrderBuilder from '../components/OrderBuilder.jsx';

export default function Orders() {
  const nav = useNavigate();
  const { data, error, loading } = useLoad(() => api.get('/menu'));

  async function save(lines) {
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
      {data && <OrderBuilder items={data.items} maxQty={99} submitLabel="Save order & bill" onSubmit={save} />}
    </>
  );
}
