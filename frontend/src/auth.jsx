import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { api, getToken, setToken } from './api.js';
import { db, refreshSession } from './supabase.js';

const AuthContext = createContext(null);
export const useAuth = () => useContext(AuthContext);

const LOGGED_OUT = { loading: false, type: null, user: null };

export function AuthProvider({ children }) {
  // Restore the Supabase session and resolve it to a customer or staff profile.
  const [state, setState] = useState({ loading: !!getToken(), type: null, user: null });

  useEffect(() => {
    if (!getToken()) return;
    refreshSession().then(() => api.get('/auth/me'))
      .then((d) => setState({ loading: false, type: d.type, user: d.user }))
      .catch(() => { setToken(null); setState(LOGGED_OUT); });
  }, []);

  useEffect(() => {
    const expired = () => { setToken(null); setState(LOGGED_OUT); };
    window.addEventListener('auth:expired', expired);
    return () => window.removeEventListener('auth:expired', expired);
  }, []);

  useEffect(() => {
    const refresh = () => { refreshSession().catch(() => {}); };
    const timer = window.setInterval(refresh, 60_000);
    window.addEventListener('focus', refresh);
    return () => { window.clearInterval(timer); window.removeEventListener('focus', refresh); };
  }, []);

  const login = useCallback((d) => {
    setToken(d.token);
    setState({ loading: false, type: d.type, user: d.user });
  }, []);

  const logout = useCallback(() => {
    db.signOut();
    setToken(null);
    setState(LOGGED_OUT);
  }, []);

  const value = useMemo(() => ({ ...state, login, logout }), [state, login, logout]);
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}
