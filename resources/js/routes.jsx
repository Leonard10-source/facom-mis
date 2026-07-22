import { lazy, Suspense } from 'react';
import { Navigate, Route, Routes, useLocation } from 'react-router-dom';
import { Shell } from './components/layout/Shell';
import { useAuth } from './hooks/useAuth';
import { workspaceModuleKeys } from './modules/resources/resourceConfigs';

const AdminPage = lazy(() => import('./modules/admin/AdminPage'));
const DashboardPage = lazy(() => import('./modules/dashboard/DashboardPage'));
const ExecutivePage = lazy(() => import('./modules/executive/ExecutivePage'));
const HrPage = lazy(() => import('./modules/resources/HrPage'));
const DocumentsPage = lazy(() => import('./modules/resources/DocumentsPage'));
const FinancePage = lazy(() => import('./modules/resources/FinancePage'));
const ProjectsPage = lazy(() => import('./modules/resources/ProjectsPage'));
const BeneficiariesPage = lazy(() => import('./modules/resources/BeneficiariesPage'));
const MealPage = lazy(() => import('./modules/resources/MealPage'));
const LogisticsPage = lazy(() => import('./modules/resources/LogisticsPage'));
const PartnershipsPage = lazy(() => import('./modules/resources/PartnershipsPage'));
const CommunicationPage = lazy(() => import('./modules/resources/CommunicationPage'));
const SecurityPage = lazy(() => import('./modules/resources/SecurityPage'));
const ResourcePage = lazy(() => import('./modules/resources/ResourcePage'));
const WorkspacePage = lazy(() => import('./modules/resources/WorkspacePage'));
const Login = lazy(() => import('./modules/auth/Login'));
const ModulePage = lazy(() => import('./modules/module/ModulePage'));
const ProfilePage = lazy(() => import('./modules/profile/ProfilePage'));

function PageLoader() {
    return <div className="loading">Chargement FACOM MIS...</div>;
}

function RequireAuth({ children }) {
    const { isAuthenticated, loading, auth } = useAuth();
    const location = useLocation();

    if (loading) return <PageLoader />;
    if (!isAuthenticated) return <Navigate to="/login" replace state={{ from: location }} />;

    const security = auth?.security || {};
    const onProfile = location.pathname.startsWith('/profile');
    if (!onProfile && security.must_change_password && security.password_change_enforced) {
        return <Navigate to="/profile" replace />;
    }
    if (!onProfile && security.mfa_recommended && !security.mfa_active && security.mfa_enforced) {
        return <Navigate to="/profile" replace />;
    }

    return children;
}

function TrainingPage() {
    return <ResourcePage menuKey="training" />;
}

function AssetsPage() {
    return <ResourcePage menuKey="assets" />;
}

function makeWorkspacePage(menuKey) {
    return function ConfiguredWorkspacePage() {
        return <WorkspacePage menuKey={menuKey} />;
    };
}

const workspaceRoutes = workspaceModuleKeys.flatMap((menuKey) => {
    const Page = makeWorkspacePage(menuKey);
    return [
        <Route key={`${menuKey}-root`} path={`modules/${menuKey}`} element={<Page />} />,
        <Route key={`${menuKey}-section`} path={`modules/${menuKey}/:section`} element={<Page />} />,
    ];
});

export function AppRoutes() {
    return (
        <Suspense fallback={<PageLoader />}>
            <Routes>
                <Route path="/login" element={<Login />} />
                <Route path="/" element={<RequireAuth><Shell /></RequireAuth>}>
                    <Route index element={<Navigate to="/dashboard" replace />} />
                    <Route path="dashboard" element={<DashboardPage />} />

                    <Route path="modules/executive" element={<ExecutivePage />} />
                    <Route path="modules/executive/:section" element={<ExecutivePage />} />

                    <Route path="modules/hr" element={<HrPage />} />
                    <Route path="modules/hr/:section" element={<HrPage />} />

                    <Route path="modules/documents" element={<DocumentsPage />} />
                    <Route path="modules/documents/:section" element={<DocumentsPage />} />
                    <Route path="modules/finance" element={<FinancePage />} />
                    <Route path="modules/finance/:section" element={<FinancePage />} />
                    <Route path="modules/projects" element={<ProjectsPage />} />
                    <Route path="modules/projects/:section" element={<ProjectsPage />} />
                    <Route path="modules/beneficiaries" element={<BeneficiariesPage />} />
                    <Route path="modules/beneficiaries/:section" element={<BeneficiariesPage />} />
                    <Route path="modules/meal" element={<MealPage />} />
                    <Route path="modules/meal/:section" element={<MealPage />} />
                    <Route path="modules/logistics" element={<LogisticsPage />} />
                    <Route path="modules/logistics/:section" element={<LogisticsPage />} />
                    <Route path="modules/partnerships" element={<PartnershipsPage />} />
                    <Route path="modules/partnerships/:section" element={<PartnershipsPage />} />
                    <Route path="modules/communication" element={<CommunicationPage />} />
                    <Route path="modules/communication/:section" element={<CommunicationPage />} />
                    <Route path="modules/audit" element={<SecurityPage />} />
                    <Route path="modules/audit/:section" element={<SecurityPage />} />
                    <Route path="modules/training" element={<TrainingPage />} />
                    <Route path="modules/training/:section" element={<TrainingPage />} />
                    <Route path="modules/assets" element={<AssetsPage />} />
                    <Route path="modules/assets/:section" element={<AssetsPage />} />

                    {workspaceRoutes}

                    <Route path="modules/:menuKey" element={<ModulePage />} />
                    <Route path="modules/:menuKey/:section" element={<ModulePage />} />
                    <Route path="admin/:section" element={<AdminPage />} />
                    <Route path="admin/:section/:view" element={<AdminPage />} />
                    <Route path="profile" element={<ProfilePage />} />
                </Route>
                <Route path="*" element={<Navigate to="/dashboard" replace />} />
            </Routes>
        </Suspense>
    );
}
