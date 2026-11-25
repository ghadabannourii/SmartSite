import { Suspense, lazy, useEffect } from 'react';
import { Toaster } from '@/components/ui/toaster';
import { Toaster as Sonner } from '@/components/ui/sonner';
import { TooltipProvider } from '@/components/ui/tooltip';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { BrowserRouter, Routes, Route, Navigate, useLocation } from 'react-router-dom';
import { isApiMode } from '@/lib/auth-config';
import { routeGuard } from '@/constants/route-access';
import { permissionsFor, useAuthStore } from '@/stores/auth-store';
import { usePermissionsStore } from '@/stores/permissions-store';
import { homePathFor } from '@/utils/home-route';
import type { Permission, UserRole } from '@/types';
import { PageSkeleton } from '@/components/common/LoadingSkeleton';

// ─── Lazy page imports ─────────────────────────────────────────
// Public
const Index = lazy(() => import('./pages/Index'));
const Login = lazy(() => import('./pages/Login'));
const Register = lazy(() => import('./pages/Register'));
const NotFound = lazy(() => import('./pages/NotFound'));
const Unauthorized = lazy(() => import('./pages/Unauthorized'));

// Dashboard
const Dashboard = lazy(() => import('./pages/Dashboard'));

// Management
const Projects = lazy(() => import('./pages/projects/Projects'));
const ProjectDetail = lazy(() => import('./pages/projects/ProjectDetail'));
const ProjectForm = lazy(() => import('./pages/projects/ProjectForm'));
const Employees = lazy(() => import('./pages/employees/Employees'));
const Clients = lazy(() => import('./pages/clients/Clients'));
const ClientDetail = lazy(() => import('./pages/clients/ClientDetail'));
const Suppliers = lazy(() => import('./pages/suppliers/Suppliers'));
const SupplierDetail = lazy(() => import('./pages/suppliers/SupplierDetail'));

// Materials
const Materials = lazy(() => import('./pages/materials/MaterialsEnhanced'));
const Procurement = lazy(() => import('./pages/procurement/Procurement'));
const Planning = lazy(() => import('./pages/planning/Planning'));
const Progress = lazy(() => import('./pages/progress/Progress'));
const Incidents = lazy(() => import('./pages/incidents/Incidents'));
const IncidentDetail = lazy(() => import('./pages/incidents/IncidentDetail'));

// Intelligence
const AICopilot = lazy(() => import('./pages/ai/AICopilot'));
const AIPredictions = lazy(() => import('./pages/ai/AIPredictions'));
const RAG = lazy(() => import('./pages/ai/RAG'));
const ComputerVision = lazy(() => import('./pages/ai/ComputerVision'));
const ToolCalling = lazy(() => import('./pages/ai/ToolCalling'));
const Reports = lazy(() => import('./pages/reports/Reports'));

// Administration
const Users = lazy(() => import('./pages/users/Users'));
const Permissions = lazy(() => import('./pages/admin/Permissions'));
const Notifications = lazy(() => import('./pages/notifications/Notifications'));
const AuditLogs = lazy(() => import('./pages/audit/AuditLogs'));
const Settings = lazy(() => import('./pages/settings/Settings'));

// Client Portal
const ClientPortal = lazy(() => import('./pages/portal/ClientPortal'));

// ─── Query Client ───────────────────────────────────────────────
const queryClient = new QueryClient({
  defaultOptions: { queries: { retry: 1, staleTime: 30000 } },
});

// ─── Guards ────────────────────────────────────────────────────
/** The client portal is a sealed space: no internal screen is reachable from it. */
const CLIENT_ZONES = ['/client', '/notifications', '/settings'];

function ProtectedRoute({
  children,
  permission,
  mode = 'all',
  allowedRoles,
}: {
  children: React.ReactNode;
  /** Capability required to open the screen, read from the live matrix. */
  permission?: Permission | Permission[];
  mode?: 'all' | 'any';
  allowedRoles?: UserRole[];
}) {
  const { isAuthenticated, user } = useAuthStore();
  const location = useLocation();

  if (!isAuthenticated || !user) return <Navigate to="/login" replace />;

  if (user.role === 'CLIENT' && !CLIENT_ZONES.some(zone => location.pathname.startsWith(zone))) {
    return <Navigate to="/unauthorized" replace />;
  }

  if (allowedRoles && !allowedRoles.includes(user.role)) {
    return <Navigate to="/unauthorized" replace />;
  }

  if (permission) {
    // API mode: permissions come from the backend profile. Demo mode: the
    // locally editable matrix, exactly as before.
    const held = permissionsFor(user);
    const required = Array.isArray(permission) ? permission : [permission];
    const granted = mode === 'any'
      ? required.some(p => held.includes(p))
      : required.every(p => held.includes(p));
    if (!granted) return <Navigate to="/unauthorized" replace />;
  }

  return <>{children}</>;
}

function PublicRoute({ children }: { children: React.ReactNode }) {
  const { isAuthenticated, user } = useAuthStore();
  if (isAuthenticated && user) {
    return <Navigate to={homePathFor(user.role)} replace />;
  }
  return <>{children}</>;
}

/**
 * API-mode bootstrap: the access token is memory-only, so a reload must
 * verify the refresh cookie through /auth/me before any guard can redirect an
 * authenticated user to /login. Demo mode renders children immediately.
 */
export function SessionBootstrap({ children }: { children: React.ReactNode }) {
  const isRestoring = useAuthStore(s => s.isRestoring);
  const restoreSession = useAuthStore(s => s.restoreSession);
  const apiMode = isApiMode();
  const user = useAuthStore(s => s.user);
  const reloadPermissions = usePermissionsStore(s => s.reload);

  useEffect(() => {
    if (apiMode && isRestoring) void restoreSession();
  }, [apiMode, isRestoring, restoreSession]);

  useEffect(() => {
    // API mode: the editable admin matrix is fetched from /permissions once a
    // session exists. Guards themselves keep trusting /auth/me permissions.
    if (apiMode && (user?.permissions ?? []).includes('permissions.read')) void reloadPermissions();
  }, [apiMode, user, reloadPermissions]);

  if (apiMode && isRestoring) {
    return (
      <div className="min-h-screen bg-background p-6" role="status" aria-label="Restauration de la session">
        <PageSkeleton />
      </div>
    );
  }

  return <>{children}</>;
}

// ─── Fallback ──────────────────────────────────────────────────
function SuspenseFallback() {
  return (
    <div className="min-h-screen bg-background p-6">
      <PageSkeleton />
    </div>
  );
}

// ─── App ───────────────────────────────────────────────────────
const App = () => (
  <QueryClientProvider client={queryClient}>
    <TooltipProvider>
      <Toaster />
      <Sonner position="top-right" />
      <BrowserRouter>
        <SessionBootstrap>
        <Suspense fallback={<SuspenseFallback />}>
          <Routes>
            {/* ─── Public ─────────────────────────────────────── */}
            <Route path="/" element={<PublicRoute><Index /></PublicRoute>} />
            <Route path="/login" element={<PublicRoute><Login /></PublicRoute>} />
            <Route path="/register" element={<PublicRoute><Register /></PublicRoute>} />
            <Route path="/unauthorized" element={<Unauthorized />} />

            {/* ─── Dashboard ──────────────────────────────────── */}
            <Route path="/dashboard" element={<ProtectedRoute {...routeGuard('/dashboard')}><Dashboard /></ProtectedRoute>} />

            {/* ─── Management ─────────────────────────────────── */}
            <Route path="/projects" element={<ProtectedRoute {...routeGuard('/projects')}><Projects /></ProtectedRoute>} />
            <Route path="/projects/new" element={<ProtectedRoute permission="projects.create"><ProjectForm /></ProtectedRoute>} />
            <Route path="/projects/:id" element={<ProtectedRoute permission="projects.read"><ProjectDetail /></ProtectedRoute>} />
            <Route path="/projects/:id/edit" element={<ProtectedRoute permission="projects.update"><ProjectForm /></ProtectedRoute>} />
            <Route path="/employees" element={<ProtectedRoute {...routeGuard('/employees')}><Employees /></ProtectedRoute>} />
            <Route path="/clients" element={<ProtectedRoute {...routeGuard('/clients')}><Clients /></ProtectedRoute>} />
            <Route path="/clients/:id" element={<ProtectedRoute permission="clients.read"><ClientDetail /></ProtectedRoute>} />
            <Route path="/suppliers" element={<ProtectedRoute {...routeGuard('/suppliers')}><Suppliers /></ProtectedRoute>} />
            <Route path="/suppliers/:id" element={<ProtectedRoute permission="suppliers.read"><SupplierDetail /></ProtectedRoute>} />

            {/* ─── Operations ─────────────────────────────────── */}
            <Route path="/materials" element={<ProtectedRoute {...routeGuard('/materials')}><Materials /></ProtectedRoute>} />
            <Route path="/procurement" element={<ProtectedRoute {...routeGuard('/procurement')}><Procurement /></ProtectedRoute>} />
            <Route path="/planning" element={<ProtectedRoute {...routeGuard('/planning')}><Planning /></ProtectedRoute>} />
            <Route path="/progress" element={<ProtectedRoute {...routeGuard('/progress')}><Progress /></ProtectedRoute>} />
            <Route path="/incidents" element={<ProtectedRoute {...routeGuard('/incidents')}><Incidents /></ProtectedRoute>} />
            <Route path="/incidents/:id" element={<ProtectedRoute permission="incidents.read"><IncidentDetail /></ProtectedRoute>} />

            {/* ─── Intelligence ───────────────────────────────── */}
            <Route path="/ai-copilot" element={<ProtectedRoute {...routeGuard('/ai-copilot')}><AICopilot /></ProtectedRoute>} />
            <Route path="/ai-predictions" element={<ProtectedRoute {...routeGuard('/ai-predictions')}><AIPredictions /></ProtectedRoute>} />
            <Route path="/rag" element={<ProtectedRoute {...routeGuard('/rag')}><RAG /></ProtectedRoute>} />
            <Route path="/computer-vision" element={<ProtectedRoute {...routeGuard('/computer-vision')}><ComputerVision /></ProtectedRoute>} />
            <Route path="/tool-calling" element={<ProtectedRoute {...routeGuard('/tool-calling')}><ToolCalling /></ProtectedRoute>} />
            <Route path="/reports" element={<ProtectedRoute {...routeGuard('/reports')}><Reports /></ProtectedRoute>} />

            {/* ─── Administration ─────────────────────────────── */}
            <Route path="/users" element={<ProtectedRoute {...routeGuard('/users')}><Users /></ProtectedRoute>} />
            <Route path="/permissions" element={<ProtectedRoute {...routeGuard('/permissions')}><Permissions /></ProtectedRoute>} />
            <Route path="/notifications" element={<ProtectedRoute {...routeGuard('/notifications')}><Notifications /></ProtectedRoute>} />
            <Route path="/audit" element={<ProtectedRoute {...routeGuard('/audit')}><AuditLogs /></ProtectedRoute>} />
            <Route path="/settings" element={<ProtectedRoute {...routeGuard('/settings')}><Settings /></ProtectedRoute>} />

            {/* ─── Client Portal ───────────────────────────────── */}
            <Route path="/client/*" element={<ProtectedRoute {...routeGuard('/client')}><ClientPortal /></ProtectedRoute>} />

            {/* ─── Legacy routes redirect ─────────────────────── */}
            <Route path="/sites" element={<Navigate to="/projects" replace />} />
            <Route path="/teams" element={<Navigate to="/employees" replace />} />
            <Route path="/safety" element={<Navigate to="/incidents" replace />} />
            <Route path="/ai-insights" element={<Navigate to="/ai-predictions" replace />} />
            <Route path="/finance" element={<Navigate to="/reports" replace />} />
            <Route path="/alerts" element={<Navigate to="/notifications" replace />} />
            <Route path="/portal/*" element={<Navigate to="/dashboard" replace />} />

            {/* ─── 404 ─────────────────────────────────────────── */}
            <Route path="*" element={<NotFound />} />
          </Routes>
        </Suspense>
        </SessionBootstrap>
      </BrowserRouter>
    </TooltipProvider>
  </QueryClientProvider>
);

export default App;
