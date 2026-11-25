// @vitest-environment jsdom
// Regression: a failed stats/alerts widget must not hide real incident rows.
import type { ReactNode } from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import type { Incident } from '@/types';

const state = vi.hoisted(() => ({
  isApiMode: vi.fn(() => true),
  list: vi.fn(),
  getStats: vi.fn(),
  notify: vi.fn(),
  getProjects: vi.fn(),
  getUsers: vi.fn(),
}));

vi.mock('@/lib/auth-config', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/lib/auth-config')>();
  return { ...actual, isApiMode: state.isApiMode };
});
vi.mock('@/services/incidents.service', () => ({
  incidentsService: {
    list: state.list,
    getStats: state.getStats,
    notifyOverdueAlerts: state.notify,
  },
}));
vi.mock('@/services/projects.service', () => ({
  projectsService: { getAll: state.getProjects },
}));
vi.mock('@/services/users.service', () => ({
  usersService: { list: state.getUsers },
}));
vi.mock('@/services/mock/users.mock-service', () => ({
  usersMockService: { peekAll: () => [] },
}));
vi.mock('@/components/dashboard/DashboardLayout', () => ({
  default: ({ children }: { children: ReactNode }) => <div>{children}</div>,
}));
vi.mock('@/components/3d/LoginScene', () => ({ default: () => null }));

import Incidents from '@/pages/incidents/Incidents';

const incident: Incident = {
  id: '6b072efc28adeb2e87ceafa8', reference: 'INC-2026-0001',
  title: 'Chute de palettes sur la zone B', description: 'Deux palettes de parpaings ont bascule.',
  category: 'safety', severity: 'high', status: 'investigating',
  projectId: '6b072efb28adeb2e87ceaf7d', location: 'Zone B - Lot A',
  reportedById: '6b072ef50de981dae0105aae', reportedAt: '2026-06-11T09:30:00.000Z',
  injuryCount: 0, damageEstimate: 1500, correctiveActions: [], photos: [],
  createdAt: '2026-11-25T18:54:52.442Z', updatedAt: '2026-11-25T18:54:52.471Z',
};

beforeEach(() => {
  class Observer { observe() {} unobserve() {} disconnect() {} }
  (window as unknown as { ResizeObserver: unknown }).ResizeObserver = Observer;
  vi.clearAllMocks();
  state.isApiMode.mockReturnValue(true);
  // The real list succeeds; every derived lookup fails.
  state.list.mockImplementation((params?: { pageSize?: number }) => {
    if (params?.pageSize === 500 || params?.pageSize === 100) {
      return Promise.reject(new Error('derived lookup denied'));
    }
    return Promise.resolve({ data: [incident], total: 1, totalPages: 1, page: 1, pageSize: 10 });
  });
  state.getStats.mockRejectedValue(new Error('incidents.stats refusé'));
  state.notify.mockRejectedValue(new Error('alerts refusées'));
  state.getProjects.mockResolvedValue([]);
  state.getUsers.mockResolvedValue({ data: [], total: 0 });
});

describe('#QA — incidents tolérants aux widgets secondaires en échec', () => {
  it('affiche INC-2026-0001 même si stats et alertes échouent', async () => {
    render(<MemoryRouter><Incidents /></MemoryRouter>);
    await waitFor(() => expect(
      screen.getByText('Chute de palettes sur la zone B'),
    ).toBeInTheDocument());
    expect(screen.getByText('INC-2026-0001')).toBeInTheDocument();
    expect(screen.queryByText(/Réessayer/)).not.toBeInTheDocument();
    expect(state.getStats).toHaveBeenCalledOnce();
    expect(state.notify).toHaveBeenCalledOnce();
  });
});
