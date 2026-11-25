// @vitest-environment jsdom
// Regression: a 403 on an optional audit widget must not replace every real
// dashboard KPI with zeros.
import type { ReactNode } from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import type { Project, User } from '@/types';

const state = vi.hoisted(() => ({
  isApiMode: vi.fn(() => true),
  dashboardStats: vi.fn(),
  monthlyProgress: vi.fn(),
  statusDistribution: vi.fn(),
  listProjects: vi.fn(),
  listNotifications: vi.fn(),
  taskStats: vi.fn(),
  listAudit: vi.fn(),
  predictions: vi.fn(),
}));

vi.mock('@/lib/auth-config', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/lib/auth-config')>();
  return { ...actual, isApiMode: state.isApiMode };
});

vi.mock('@/services/reports.service', () => ({
  reportsService: {
    getDashboardStats: state.dashboardStats,
    getMonthlyProgressData: state.monthlyProgress,
    getProjectStatusDistribution: state.statusDistribution,
  },
}));
vi.mock('@/services/projects.service', () => ({
  projectsService: { getAll: state.listProjects },
}));
vi.mock('@/services/notifications.service', () => ({
  notificationsService: { list: state.listNotifications },
}));
vi.mock('@/services/planning.service', () => ({
  planningService: { getStats: state.taskStats },
}));
vi.mock('@/services/audit.service', () => ({
  auditService: { list: state.listAudit },
}));
vi.mock('@/services/mock/ai.mock-service', () => ({
  aiMockService: { getPredictions: state.predictions },
}));

vi.mock('@/components/dashboard/DashboardLayout', () => ({
  default: ({ children }: { children: ReactNode }) => <div>{children}</div>,
}));
vi.mock('@/components/common/MapView', () => ({
  MapView: () => <div data-testid="map" />,
}));
vi.mock('@/components/3d/LoginScene', () => ({ default: () => null }));

vi.mock('recharts', () => {
  const Box = ({ children }: { children?: ReactNode }) => <div>{children}</div>;
  return {
    ResponsiveContainer: Box, AreaChart: Box, PieChart: Box,
    Area: () => null, Pie: () => null, Cell: () => null,
    XAxis: () => null, YAxis: () => null, Tooltip: () => null,
    CartesianGrid: () => null,
  };
});

import Dashboard from '@/pages/Dashboard';
import { useAuthStore } from '@/stores/auth-store';

const user: User = {
  id: 'u-qhse', firstName: 'Mehdi', lastName: 'Slimani',
  email: 'mehdi.slimani@smartsite.tn', phone: '+216 98 000 000',
  role: 'QHSE_MANAGER', status: 'active', assignedProjects: [],
  permissions: [
    'projects.read', 'employees.read', 'materials.read', 'orders.read',
    'incidents.read', 'ai.read', 'tasks.read', 'audit.read', 'notifications.read',
  ],
  createdAt: '2026-01-01T00:00:00.000Z',
};

const project: Project = {
  id: '6b072efb28adeb2e87ceaf7f', code: 'PRJ-2026-0002',
  name: 'Centre logistique Sfax', description: '', clientId: '6b072efb28adeb2e87ceaf7a',
  projectManagerId: 'u1', siteManagerId: 'u2', status: 'active', location: 'Sfax',
  address: '', startDate: '2026-03-01', expectedEndDate: '2027-12-15',
  budget: 7200000, spent: 0, progress: 0, teamIds: [], employeeIds: [],
  documents: [], aiRiskScore: 0,
  createdAt: '2026-01-01T00:00:00.000Z', updatedAt: '2026-01-01T00:00:00.000Z',
};

beforeEach(() => {
  class Observer { observe() {} unobserve() {} disconnect() {} }
  (window as unknown as { ResizeObserver: unknown }).ResizeObserver = Observer;
  vi.clearAllMocks();
  state.isApiMode.mockReturnValue(true);
  state.dashboardStats.mockResolvedValue({
    projStats: {
      total: 3, active: 2, planning: 0, completed: 0, onHold: 1, avgProgress: 28,
      totalBudget: 24600000, totalSpent: 1200000,
      statusCounts: {
        planning: 0, active: 2, 'on-track': 1, 'at-risk': 1,
        delayed: 0, completed: 0, archived: 0,
      },
    },
    matStats: {
      totalItems: 2, totalValue: 26372, availableValue: 20000,
      lowStockCount: 1, criticalCount: 1, outOfStockCount: 1,
    },
    incStats: {
      total: 3, open: 2, critical: 1, investigating: 0,
      resolved: 1, totalInjuries: 0, overdue: 0,
    },
    empStats: { total: 2, available: 1, assigned: 1, onLeave: 0, teams: 1 },
    poStats: {
      totalOrders: 4, pendingApproval: 1, totalValue: 12480,
      delivered: 1, partiallyDelivered: 1,
    },
  });
  state.monthlyProgress.mockResolvedValue([]);
  state.statusDistribution.mockResolvedValue([]);
  state.listProjects.mockResolvedValue([project]);
  state.listNotifications.mockResolvedValue([]);
  state.taskStats.mockResolvedValue({
    total: 2, todo: 0, inProgress: 1, done: 1, blocked: 0, overdue: 1, late: 1,
  });
  state.listAudit.mockRejectedValue(new Error('Permission requise: audit.read'));
  state.predictions.mockResolvedValue([]);
  useAuthStore.setState({ user, isAuthenticated: true });
});

describe('#QA — tableau de bord tolérant aux refus de permission', () => {
  it('garde les KPI réels quand /audit-logs répond 403', async () => {
    render(<MemoryRouter><Dashboard /></MemoryRouter>);
    await waitFor(() => expect(screen.getByText('Centre logistique Sfax')).toBeInTheDocument());
    expect(screen.getByText('24.6 M DT')).toBeInTheDocument();
    expect(screen.getByText('Tâches terminées')).toBeInTheDocument();
    expect(screen.getByText('Valeurs calculées sur les données réelles de l’API')).toBeInTheDocument();
    expect(state.dashboardStats).toHaveBeenCalledOnce();
    expect(state.listAudit).toHaveBeenCalledOnce();
  });
});
