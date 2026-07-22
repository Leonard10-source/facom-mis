import { BrowserRouter } from 'react-router-dom';
import { ErrorBoundary } from './components/ui/ErrorBoundary';
import { ToastProvider } from './components/ui/ToastProvider';
import { AuthProvider } from './hooks/useAuth';
import { AppRoutes } from './routes';

export default function RootApp() {
    return (
        <ErrorBoundary>
            <ToastProvider>
                <AuthProvider>
                    <BrowserRouter>
                        <AppRoutes />
                    </BrowserRouter>
                </AuthProvider>
            </ToastProvider>
        </ErrorBoundary>
    );
}
