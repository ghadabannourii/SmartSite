// @vitest-environment jsdom
// Regression: a user allowed to read projects but not the client directory
// must still see the project list when /clients/all answers 403.
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import type { ReactNode } from 'react';
import type { User } from '@/types';

const state = vi.hoisted(() => ({
  isApiMode: vi.fn(() => true),
  listProjects: vi.fn(),
  getDeletedProjects: vi.fn(),
  getAllClients: vi.fn(),
  toastError: vi.fn(),
}));

vi.mock('@/lib/auth-config', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/lib/auth-config')>();
  return { ...actual, isApiMode: state.isApiMode };
});

vi.mock('@/services/projects.service', () => ({
  projectsService: {
    list: state.listProjects,
    getAll: vi.fn(async () => []),
    getDeleted: state.getDeletedProjects,
    getById: vi.fn(),
    getHistory: vi.fn(),
    create: vi.fn(),
    update: vi.fn(),
    delete: vi.fn(),
    restore: vi.fn(),
    getStats: vi.fn(async () => ({})),
    resetToDefaults: vi.fn(),
  },
}));

vi.mock('@/services/clients.service', () => ({
  clientsService: { getAll: state.getAllClients },
}));

vi.mock('sonner', () => ({ toast: { error: state.toastError, success: vi.fn() } }));
vi.mock('@/components/dashboard/DashboardLayout', () => ({
  default: ({ children }: { children: ReactNode }) => <div>{children}</div>,
}));
vi.mock('@/components/common/MapView', () => ({
  MapView: () => <div data-testid="map" />,
}));
vi.mock('@/components/3d/LoginScene', () => ({ default: () => null }));

import Projects from '@/pages/projects/Projects';
import { useAuthStore } from '@/stores/auth-store';

const qhseUser: User = {
  id: 'u-qhse',
  firstName: 'Mehdi',
  lastName: 'Slimani',
  email: 'mehdi.slimani@smartsite.tn',
  phone: '+216 98 000 000',
  role: 'QHSE_MANAGER',
  status: 'active',
  assignedProjects: [],
  permissions: ['projects.read', 'projects.create', 'projects.update', 'projects.delete'],
  createdAt: '2026-01-01T00:00:00.000Z',
};

beforeEach(() => {
  class Observer { observe() {} unobserve() {} disconnect() {} }
  (window as unknown as { ResizeObserver: unknown }).ResizeObserver = Observer;
  vi.clearAllMocks();
  state.isApiMode.mockReturnValue(true);
  state.listProjects.mockResolvedValue({
    data: [{
      id: 'p1', code: 'PRJ-2026-0002', name: 'Centre logistique Sfax', description: '',
      clientId: 'c1', projectManagerId: 'u1', siteManagerId: 'u2', status: 'active',
      location: 'Sfax', address: '', startDate: '2026-01-01', expectedEndDate: '2027-12-15',
      budget: 7200000, spent: 0, progress: 0, teamIds: [], employeeIds: [], documents: [],
      aiRiskScore: 0, createdAt: '2026-01-01T00:00:00.000Z', updatedAt: '2026-01-01T00:00:00.000Z',
    }],
    total: 1,
  });
  state.getDeletedProjects.mockResolvedValue([]);
  state.getAllClients.mockRejectedValue(new Error('Accès refusé: clients.read requis'));
  useAuthStore.setState({ user: qhseUser, isAuthenticated: true });
});

describe('#QA — tolérance des permissions sur la page Projets', () => {
  it('affiche les projets même quand la lecture des clients est refusée', async () => {
    render(<MemoryRouter><Projects /></MemoryRouter>);
    await waitFor(() => expect(screen.getByText('Centre logistique Sfax')).toBeInTheDocument());
    expect(state.getAllClients).toHaveBeenCalledOnce();
    expect(state.toastError).not.toHaveBeenCalled();
  });
});
