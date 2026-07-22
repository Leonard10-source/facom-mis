import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ToastProvider } from '../../components/ui/ToastProvider';
import { AuthProvider } from '../../hooks/useAuth';
import Login from './Login';

function jsonResponse(payload, status = 200) {
    return new Response(JSON.stringify(payload), {
        status,
        headers: { 'content-type': 'application/json' },
    });
}

function renderLogin() {
    return render(
        <ToastProvider>
            <AuthProvider>
                <MemoryRouter initialEntries={['/login']}>
                    <Login />
                </MemoryRouter>
            </AuthProvider>
        </ToastProvider>,
    );
}

describe('Login', () => {
    beforeEach(() => {
        localStorage.clear();
        globalThis.fetch = vi.fn().mockResolvedValue(jsonResponse({ user: null, menus: [], permissions: {} }));
    });

    it('renders email and password fields', async () => {
        renderLogin();
        expect(await screen.findByLabelText('Email')).toBeInTheDocument();
        expect(screen.getByLabelText(/mot de passe/i)).toBeInTheDocument();
        expect(screen.getByRole('checkbox', { name: /memoriser mon email/i })).toBeInTheDocument();
    });

    it('submits credentials to login endpoint', async () => {
        fetch
            .mockResolvedValueOnce(jsonResponse({ user: null, menus: [], permissions: {} }))
            .mockResolvedValueOnce(jsonResponse({ user: { name: 'Admin' }, menus: [], permissions: {} }));

        renderLogin();
        fireEvent.change(await screen.findByLabelText('Email'), { target: { value: 'admin@facom.test' } });
        fireEvent.change(screen.getByLabelText(/mot de passe/i), { target: { value: 'Password123!' } });
        fireEvent.click(screen.getByRole('checkbox', { name: /memoriser mon email/i }));
        fireEvent.click(screen.getByRole('button', { name: /se connecter/i }));

        await waitFor(() => expect(fetch).toHaveBeenCalledWith('/api/login', expect.objectContaining({ method: 'POST' })));
        expect(localStorage.getItem('facom.login.email')).toBe('admin@facom.test');
    });

    it('prefills remembered email on load', async () => {
        localStorage.setItem('facom.login.remember', '1');
        localStorage.setItem('facom.login.email', 'saved@facom.org');
        localStorage.setItem('facom.login.knownEmails', JSON.stringify(['saved@facom.org']));

        renderLogin();
        expect(await screen.findByLabelText('Email')).toHaveValue('saved@facom.org');
        expect(screen.getByRole('checkbox', { name: /memoriser mon email/i })).toBeChecked();
    });

    it('shows validation error returned by api', async () => {
        fetch
            .mockResolvedValueOnce(jsonResponse({ user: null, menus: [], permissions: {} }))
            .mockResolvedValueOnce(jsonResponse({ message: 'Identifiants invalides.' }, 422));

        renderLogin();
        fireEvent.change(await screen.findByLabelText('Email'), { target: { value: 'bad@facom.test' } });
        fireEvent.change(screen.getByLabelText(/mot de passe/i), { target: { value: 'bad' } });
        fireEvent.click(screen.getByRole('button', { name: /se connecter/i }));

        expect(await screen.findByRole('alert')).toHaveTextContent('Identifiants invalides.');
    });
});
