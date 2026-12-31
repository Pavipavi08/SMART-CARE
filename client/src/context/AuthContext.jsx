import { createContext, useContext, useEffect, useState } from 'react';
import { api, getStoredUser, getToken, setSession, clearSession } from '../api';

const AuthCtx = createContext(null);

export function AuthProvider({ children }) {
  const [user, setUser] = useState(getStoredUser());
  const [loading, setLoading] = useState(!!getToken());

  useEffect(() => {
    if (!getToken()) { setLoading(false); return; }
    api.get('/auth/me')
      .then((me) => setUser({ ...getStoredUser(), ...me }))
      .catch(() => clearSession())
      .finally(() => setLoading(false));
  }, []);

  const login = async (email, password) => {
    const data = await api.post('/auth/login', { email, password });
    setSession(data.token, data.user);
    setUser(data.user);
    return data.user;
  };

  const register = async (payload) => {
    const data = await api.post('/auth/register', payload);
    setSession(data.token, data.user);
    setUser(data.user);
    return data.user;
  };

  const logout = () => { clearSession(); setUser(null); location.href = '/'; };

  return <AuthCtx.Provider value={{ user, loading, login, register, logout }}>{children}</AuthCtx.Provider>;
}

export const useAuth = () => useContext(AuthCtx);

export function dashboardPath(role) {
  return {
    patient: '/dashboard/patient', doctor: '/dashboard/doctor', nurse: '/dashboard/nurse',
    lab_technician: '/dashboard/lab', admin: '/dashboard/admin', blood_donor: '/dashboard/donor',
  }[role] || '/';
}
