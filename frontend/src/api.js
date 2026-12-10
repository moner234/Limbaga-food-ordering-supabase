import { db, getSession, saveSession, SupabaseError } from './supabase.js';

export const ApiError = SupabaseError;
export const getToken = () => getSession()?.access_token || null;
export const setToken = (token) => { if (!token) saveSession(null); };

const fail = (message, status = 422) => { throw new ApiError(message, status); };
const profile = async (table) => {
  const rows = await db.select(table, `auth_user_id=eq.${getSession()?.user?.id}&limit=1`);
  return rows?.[0] || null;
};
const customerOut = (c) => ({ id: c.id, full_name: c.full_name, email: c.email, phone: c.phone });
const staffOut = (u) => ({ id: u.id, full_name: u.full_name, username: u.username, role: u.role });
const menuOut = (m) => ({ ...m, price: Number(m.price), image_url: m.image ? `${import.meta.env.VITE_SUPABASE_URL}/storage/v1/object/public/menu/${m.image}` : null });
const orderOut = (o) => ({
  ...o, order_no: Number(o.order_no), label: `#${String(o.order_no).padStart(4, '0')}`, total: Number(o.total),
  items: (o.order_items || []).map((i) => ({ ...i, line_id: String(i.id), price: Number(i.price), qty: Number(i.qty), subtotal: Number(i.subtotal) })),
  payment: o.pay_method ? { method: o.pay_method, amount_received: Number(o.pay_amount_received), change: Number(o.pay_change), paid_at: o.paid_at, received_by: o.received_by || '' } : null,
});
const orderSelect = '*,order_items(*)';
async function signIn(email, password) {
  return db.auth('token?grant_type=password', { email, password });
}

async function request(method, path, body) {
  const url = new URL(path, 'https://app.local');
  const p = url.pathname;
  const q = url.searchParams;

  if (method === 'GET' && p === '/menu') {
    const rows = await db.select('menu_items', 'available=eq.true&order=category,name');
    return { items: rows.map(menuOut) };
  }
  if (method === 'POST' && p === '/auth/customer/register') {
    if (body.website) fail('Something went wrong. Try again.', 400);
    if ((body.full_name || '').trim().length < 2) fail('Enter your full name (2 to 50 characters).');
    let phone = (body.phone || '').replace(/[\s\-()]/g, '');
    if (/^\+639\d{9}$/.test(phone)) phone = `0${phone.slice(3)}`;
    if (!/^09\d{9}$/.test(phone)) fail('Enter a valid mobile number, like 09171234567.');
    const data = await db.auth('signup', { email: body.email, password: body.password, data: { account_type: 'customer', full_name: body.full_name.trim(), phone } });
    if (!data.access_token) fail('Check your email to confirm your account, then log in.', 202);
    const customer = await profile('customers');
    return { token: data.access_token, type: 'customer', user: customerOut(customer || { ...data.user.user_metadata, email: body.email }) };
  }
  if (method === 'POST' && p === '/auth/customer/login') {
    const data = await signIn(body.email, body.password);
    const c = await profile('customers');
    if (!c) fail('This account is not set up as a customer.', 403);
    return { token: data.access_token, type: 'customer', user: customerOut(c) };
  }
  if (method === 'POST' && p === '/auth/staff/login') {
    const data = await signIn(`${body.username.trim().toLowerCase()}@staff.limbaga.local`, body.password);
    const u = await profile('users');
    if (!u || u.role !== body.role) { await db.signOut(); fail('Wrong username, password, or role.', 401); }
    return { token: data.access_token, type: 'staff', user: staffOut(u) };
  }
  if (method === 'GET' && p === '/auth/me') {
    const session = getSession();
    if (!session) fail('Please log in.', 401);
    await db.user(session.access_token);
    const u = await profile('users');
    if (u) return { type: 'staff', user: staffOut(u) };
    const c = await profile('customers');
    if (c) return { type: 'customer', user: customerOut(c) };
    fail('Account profile not found. Contact the administrator.', 403);
  }
  if (method === 'GET' && p === '/customer/orders') {
    const c = await profile('customers');
    if (!c) fail('Please log in as a customer.', 401);
    const rows = await db.select('orders', `${orderSelect}&customer_id=eq.${c.id}&order=created_at.desc&limit=20`);
    return { orders: rows.map(orderOut) };
  }
  if (method === 'POST' && p === '/customer/orders') {
    const result = await db.rpc('txn_place_customer_order', { p_items: body.items, p_fulfillment: body.fulfillment, p_note: body.note || '' });
    return { order: orderOut(result) };
  }
  if (method === 'GET' && p === '/staff/dashboard') {
    return db.rpc('staff_dashboard_data');
  }
  if (method === 'GET' && p === '/staff/menu-log') {
    return { log: await db.select('menu_audit_log', 'order=changed_at.desc&limit=15') };
  }
  if (method === 'GET' && p === '/staff/menu') {
    let query = 'order=category,name';
    if (q.get('cat')) query += `&category=eq.${encodeURIComponent(q.get('cat'))}`;
    if (q.get('status') === 'Available') query += '&available=eq.true';
    if (q.get('status') === 'Unavailable') query += '&available=eq.false';
    if (q.get('q')) query += `&name=ilike.*${encodeURIComponent(q.get('q'))}*`;
    return { items: (await db.select('menu_items', query)).map(menuOut) };
  }
  if (method === 'GET' && p === '/staff/orders') {
    const status = q.get('status');
    let query = `select=${orderSelect}&order=${status === 'Pending' ? 'created_at.asc' : status === 'Completed' ? 'paid_at.desc' : 'created_at.desc'}&limit=${Number(q.get('limit') || 50)}`;
    if (status) query += `&status=eq.${status}`;
    return { orders: (await db.select('orders', query)).map(orderOut) };
  }
  if (method === 'GET' && p === '/staff/users') {
    const users = await db.select('users', 'order=role,full_name');
    const ids = users.map(u => u.id);
    const referenced = ids.length ? await db.select('orders', `select=created_by,received_by_id&or=(created_by.in.(${ids.join(',')}),received_by_id.in.(${ids.join(',')}))`) : [];
    return { users: users.map(u => ({ ...staffOut(u), has_orders: referenced.some(o => o.created_by === u.id || o.received_by_id === u.id) })) };
  }
  if (method === 'GET' && p === '/staff/sales') {
    const today = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Manila' }).format(new Date());
    let from = q.get('from') || today, to = q.get('to') || today;
    if (q.get('range') === 'month') from = today.slice(0, 8) + '01';
    if (q.get('range') === 'week') {
      const [year, month, day] = today.split('-').map(Number);
      const d = new Date(Date.UTC(year, month - 1, day));
      d.setUTCDate(d.getUTCDate() - ((d.getUTCDay() + 6) % 7));
      from = `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, '0')}-${String(d.getUTCDate()).padStart(2, '0')}`;
    }
    if (from > to) [from, to] = [to, from];
    return db.rpc('sp_generate_sales_report', { p_from: from, p_to: to });
  }

  const menuId = p.match(/^\/staff\/menu\/([0-9a-f-]+)$/i)?.[1];
  if (menuId && method === 'DELETE') {
    const old = (await db.select('menu_items', `id=eq.${menuId}&limit=1`))[0];
    await db.delete('menu_items', `id=eq.${menuId}`);
    if (old?.image) await db.removeObject('menu', old.image).catch(() => {});
    return { ok: true };
  }
  if ((p === '/staff/menu' || menuId) && method === 'POST') return saveMenu(menuId, body);
  const orderId = p.match(/^\/staff\/orders\/([0-9a-f-]+)$/i)?.[1];
  if (orderId && method === 'GET') {
    const rows = await db.select('orders', `${orderSelect}&id=eq.${orderId}&limit=1`);
    if (!rows[0]) fail('Order not found.', 404);
    return { order: orderOut(rows[0]), business: { name: import.meta.env.VITE_BUSINESS_NAME || 'Limbaga’s Hitoan', address: import.meta.env.VITE_BUSINESS_ADDRESS || '' } };
  }
  const payOrderId = p.match(/^\/staff\/orders\/([0-9a-f-]+)\/pay$/i)?.[1];
  if (payOrderId && method === 'POST') return { order: orderOut(await db.rpc('txn_pay_order', { p_order_id: payOrderId, p_method: body.method, p_received: body.received })) };
  const cancelOrderId = p.match(/^\/staff\/orders\/([0-9a-f-]+)\/cancel$/i)?.[1];
  if (cancelOrderId && method === 'POST') return { order: orderOut(await db.rpc('cancel_order', { p_order_id: cancelOrderId })) };
  if (method === 'POST' && p === '/staff/checkout') return { order: orderOut(await db.rpc('sp_checkout_counter_order', { p_items: body.items, p_method: body.method, p_received: body.received ?? null })) };
  if (method === 'POST' && p === '/staff/orders') return { order: orderOut(await db.rpc('txn_place_counter_order', { p_items: body.items })) };
  const userId = p.match(/^\/staff\/users\/([0-9a-f-]+)$/i)?.[1];
  if (userId && method === 'DELETE') return db.rpc('sp_delete_staff_profile', { p_id: userId });
  if (userId && method === 'PUT') {
    return { user: staffOut(await db.rpc('staff_update_profile', { p_id: userId, p_full_name: body.full_name, p_role: body.role })) };
  }
  if (p === '/staff/users' && method === 'POST') {
    const rows = await db.insert('users', { full_name: body.full_name, username: body.username, role: body.role }, true);
    return { user: staffOut(rows[0]) };
  }
  fail('Unknown Supabase operation: ' + method + ' ' + p, 404);
}

async function saveMenu(id, form) {
  const value = (key, fallback = '') => form instanceof FormData ? (form.get(key) ?? fallback) : (form[key] ?? fallback);
  const previous = id ? (await db.select('menu_items', `id=eq.${id}&limit=1`))[0] : null;
  let image = previous?.image || null;
  const photo = form instanceof FormData ? form.get('photo') : null;
  if (photo instanceof File && photo.size) {
    if (photo.size > 2 * 1024 * 1024 || !['image/jpeg', 'image/png', 'image/webp'].includes(photo.type)) fail('Photo must be a JPG, PNG, or WebP image no larger than 2 MB.');
    const ext = { 'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp' }[photo.type];
    image = `${crypto.randomUUID()}.${ext}`;
    await db.upload('menu', image, photo);
  } else if (value('remove_photo') === '1') image = null;
  const item = { name: value('name'), category: value('category'), price: Number(value('price')), description: value('description'), available: value('available') === '1' || value('available') === true, image, updated_at: new Date().toISOString() };
  const rows = id ? await db.update('menu_items', `id=eq.${id}`, item) : await db.insert('menu_items', item, true);
  if (previous?.image && previous.image !== image) await db.removeObject('menu', previous.image).catch(() => {});
  return { item: menuOut(Array.isArray(rows) ? rows[0] : rows) };
}

export const api = {
  get: (path) => request('GET', path),
  post: (path, body = {}) => request('POST', path, body),
  put: (path, body = {}) => request('PUT', path, body),
  del: (path) => request('DELETE', path),
};
