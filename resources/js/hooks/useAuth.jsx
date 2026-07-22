import { createContext, useContext, useEffect, useMemo, useState } from 'react';
import { api } from '../api/client';

const AuthContext = createContext(null);

const emptyAuth = { user: null, menus: [], permissions: {}, security: null };

export function AuthProvider({ children }) {
    const [auth, setAuth] = useState(emptyAuth);
    const [loading, setLoading] = useState(true);

    async function refresh() {
        const data = await api('/me');
        setAuth(data || emptyAuth);
        return data;
    }

    async function login(credentials) {
        const data = await api('/login', { method: 'POST', body: credentials });
        if (data?.mfa_required) {
            return data;
        }
        setAuth(data || emptyAuth);
        return data;
    }

    async function verifyMfa(code) {
        const data = await api('/login/mfa', { method: 'POST', body: { code } });
        setAuth(data || emptyAuth);
        return data;
    }

    async function logout() {
        await api('/logout', { method: 'POST' }).catch(() => null);
        setAuth(emptyAuth);
    }

    async function updateProfile(payload) {
        const data = await api('/profile', { method: 'PUT', body: payload });
        setAuth(data || emptyAuth);
        return data;
    }

    useEffect(() => {
        refresh().finally(() => setLoading(false));
    }, []);

    const value = useMemo(() => ({
        auth,
        isAuthenticated: Boolean(auth.user),
        loading,
        login,
        verifyMfa,
        logout,
        refresh,
        setAuth,
        updateProfile,
    }), [auth, loading]);

    return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
    const context = useContext(AuthContext);
    if (!context) throw new Error('useAuth must be used within AuthProvider');
    return context;
}
