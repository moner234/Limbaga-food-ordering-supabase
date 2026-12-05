const URL = (import.meta.env.VITE_SUPABASE_URL || '').replace(/\/$/, '');
const KEY = import.meta.env.VITE_SUPABASE_ANON_KEY || '';
const SESSION_KEY = 'limbaga_supabase_session';

export class SupabaseError extends Error {
  constructor(message, status = 0) { super(message); this.status = status; }
}

export function getSession() {
  try {
    const value = JSON.parse(localStorage.getItem(SESSION_KEY) || 'null');
    return value;
  } catch { return null; }
}

export async function refreshSession() {
  const session = getSession();
  if (!session?.refresh_token) return null;
  if (session.expires_at * 1000 - Date.now() > 5 * 60 * 1000) return session;
  try { return await db.auth('token?grant_type=refresh_token', { refresh_token: session.refresh_token }); }
  catch { saveSession(null); window.dispatchEvent(new Event('auth:expired')); return null; }
}

function saveSession(session) {
  try { session ? localStorage.setItem(SESSION_KEY, JSON.stringify(session)) : localStorage.removeItem(SESSION_KEY); } catch { /* storage blocked */ }
}

async function call(path, { method = 'GET', body, token, prefer, anonymous = false } = {}) {
  if (!URL || !KEY) throw new SupabaseError('Set VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY in frontend/.env.');
  let response;
  const bearer = token || (!anonymous && getSession()?.access_token) || (KEY.startsWith('eyJ') ? KEY : null);
  try {
    response = await fetch(`${URL}${path}`, {
      method,
      headers: {
        apikey: KEY,
        ...(bearer ? { Authorization: `Bearer ${bearer}` } : {}),
        ...(body === undefined ? {} : { 'Content-Type': 'application/json' }),
        ...(prefer ? { Prefer: prefer } : {}),
      },
      ...(body === undefined ? {} : { body: JSON.stringify(body) }),
    });
  } catch { throw new SupabaseError('Cannot reach Supabase. Check your project URL and connection.'); }
  const data = await response.json().catch(() => null);
  if (!response.ok) {
    if (response.status === 401 && getSession()) window.dispatchEvent(new Event('auth:expired'));
    throw new SupabaseError(data?.msg || data?.message || data?.error_description || data?.error || `Supabase request failed (${response.status})`, response.status);
  }
  return data;
}

export const db = {
  select: (table, query = '') => {
    const selection = query.match(/(?:^|&)select=([^&]+)/)?.[1] || '*';
    const filters = query.replace(/(?:^|&)select=[^&]*/, '').replace(/^&/, '');
    return call(`/rest/v1/${table}?select=${selection}${filters ? `&${filters}` : ''}`);
  },
  insert: (table, rows, single = false) => call(`/rest/v1/${table}`, { method: 'POST', body: rows, prefer: single ? 'return=representation' : 'return=minimal' }),
  update: (table, query, values) => call(`/rest/v1/${table}?${query}`, { method: 'PATCH', body: values, prefer: 'return=representation' }),
  delete: (table, query) => call(`/rest/v1/${table}?${query}`, { method: 'DELETE', prefer: 'return=minimal' }),
  rpc: (name, params = {}) => call(`/rest/v1/rpc/${name}`, { method: 'POST', body: params }),
  auth: async (path, body) => {
    const data = await call(`/auth/v1/${path}`, { method: 'POST', body, anonymous: true });
    if (data?.access_token) saveSession({ ...data, expires_at: Math.floor(Date.now() / 1000) + (data.expires_in || 3600) });
    return data;
  },
  user: (token) => call('/auth/v1/user', { token }),
  upload: async (bucket, name, file) => {
    if (!URL || !KEY) throw new SupabaseError('Set VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY in frontend/.env.');
    const bearer = getSession()?.access_token || (KEY.startsWith('eyJ') ? KEY : null);
    const response = await fetch(`${URL}/storage/v1/object/${bucket}/${name}`, { method: 'POST', headers: { apikey: KEY, ...(bearer ? { Authorization: `Bearer ${bearer}` } : {}), 'Content-Type': file.type, 'x-upsert': 'true' }, body: file });
    const data = await response.json().catch(() => null);
    if (!response.ok) throw new SupabaseError(data?.message || 'Photo upload failed.', response.status);
  },
  removeObject: async (bucket, name) => call(`/storage/v1/object/${bucket}`, { method: 'DELETE', body: { prefixes: [name] } }),
  signOut: async () => {
    const token = getSession()?.access_token;
    saveSession(null);
    if (token) await call('/auth/v1/logout', { method: 'POST', token }).catch(() => {});
  },
};

export { saveSession };
