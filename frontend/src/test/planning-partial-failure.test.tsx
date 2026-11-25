// @vitest-environment jsdom
// Regression: a failed secondary lookup (projects or employees) must not hide
// the tasks successfully returned by the API.
import type { ReactNode } from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import type { Employee, Project, User } from '@/types';

const state = vi.hoisted(() => ({
  isApiMode: vi.fn(() => true),
  getTasks: vi.fn(),
  getStats: vi.fn(),
  getProjects: vi.fn(),
  getEmployees: vi.fn(),
}));

vi.mock('@/lib/auth-config', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/lib/auth-config')>();
  return { ...actual, isApiMode: state.isApiMode };
});
vi.mock('@/services/planning.service', () => ({
  planningService: { getAll: state.getTasks, getStats: state.getStats },
}));
vi.mock('@/services/projects.service', () => ({
  projectsService: { getAll: state.getProjects },
}));
vi.mock('@/services/employees.service', () => ({
  employeesService: { getAll: state.getEmployees },
}));
vi.mock('@/components/dashboard/DashboardLayout', () => ({
  default: ({ children }: { children: ReactNode }) => <div>{children}</div>,
}));
vi.mock('@/components/3d/LoginScene', () => ({ default: () => null }));

import Planning from '@/pages/planning/Planning';
import { useAuthStore } from '@/stores/auth-store';

const user: User = {
  id: 'u-karim', firstName: 'Karim', lastName: 'Ben Ammar',
  email: 'karim.benammar@smartsite.tn', phone: '+216 94 331 702',
  role: 'SITE_MANAGER', status: 'active', assignedProjects: [],
  permissions: ['tasks.read', 'tasks.create', 'tasks.update', 'tasks.delete'],
  createdAt: '2026-01-01T00:00:00.000Z',
};

const project: Project = {
  id: '6b072efb28adeb2e87ceaf7d', code: 'PRJ-2026-0001',
  name: 'Residence Jardins d’El Menzah', description: '', clientId: 'c1',
  projectManagerId: 'u1', siteManagerId: 'u2', status: 'on-track', location: 'Tunis',
  address: '', startDate: '2026-01-15', expectedEndDate: '2027-06-30',
  budget: 4850000, spent: 0, progress: 70, teamIds: [], employeeIds: [],
  documents: [], aiRiskScore: 0,
  createdAt: '2026-01-01T00:00:00.000Z', updatedAt: '2026-01-01T00:00:00.000Z',
};

const employee: Employee = {
  id: '6b072efb28adeb2e87ceaf83', firstName: 'Mohamed', lastName: 'Ayachi',
  email: 'mohamed.ayachi@smartsite.tn', phone: '+216 71 112 204',
  position: 'Chef de chantier senior', department: 'Chantiers', skills: [],
  certifications: [], status: 'assigned', availability: true,
  projectIds: [project.id], hireDate: '2024-03-01',
  createdAt: '2026-01-01T00:00:00.000Z',
};

beforeEach(() => {
  class Observer { observe() {} unobserve() {} disconnect() {} }
  (window as unknown as { ResizeObserver: unknown }).ResizeObserver = Observer;
  vi.clearAllMocks();
  state.isApiMode.mockReturnValue(true);
  state.getTasks.mockResolvedValue([{
    id: '6b072efc28adeb2e87ceaf99', title: 'Couler le dallage du lot A - phase 1',
    description: 'Dallage du rez-de-chaussee', projectId: project.id,
    status: 'IN_PROGRESS', priority: 'CRITICAL', assigneeIds: [employee.id],
    startDate: '2026-06-01', dueDate: '2026-06-20', progress: 70,
    dependencies: [], tags: [], comments: [],
    createdAt: '2026-01-01T00:00:00.000Z', updatedAt: '2026-01-01T00:00:00.000Z',
  }]);
  state.getStats.mockResolvedValue({
    total: 1, todo: 0, inProgress: 1, done: 0, blocked: 0, overdue: 1, late: 1,
  });
  state.getProjects.mockResolvedValue([project]);
  state.getEmployees.mockRejectedValue(new Error('employees.read refusé'));
  useAuthStore.setState({ user, isAuthenticated: true });
});

describe('#QA — planning tolérant aux erreurs complémentaires', () => {
  it('affiche la tâche API même si la liste des employés échoue', async () => {
    render(<MemoryRouter><Planning /></MemoryRouter>);
    await waitFor(() => expect(
      screen.getByText('Couler le dallage du lot A - phase 1'),
    ).toBeInTheDocument());
    expect(screen.getByText('1 tâches au total')).toBeInTheDocument();
    expect(state.getTasks).toHaveBeenCalledOnce();
    expect(state.getEmployees).toHaveBeenCalledOnce();
  });
});
