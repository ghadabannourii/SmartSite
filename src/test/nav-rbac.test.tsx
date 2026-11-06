// @vitest-environment jsdom
import { describe, it, expect, beforeAll } from 'vitest';
import { render, waitFor, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import DashboardLayout from '@/components/dashboard/DashboardLayout';
import { useAuthStore } from '@/stores/auth-store';
import { permissionsMockService } from '@/services/mock/permissions.mock-service';
import type { User, UserRole } from '@/types';

function asRole(role: UserRole): User {
  return {
    id: `u-${role}`, firstName: 'Test', lastName: role, email: `${role}@smartsite.tn`,
    phone: '+216 00 000 000', role, status: 'active', assignedProjects: [],
    permissions: permissionsMockService.effective(role, `u-${role}`).permissions,
    createdAt: '2024-01-01T08:00:00Z',
  };
}

function renderLayout(user: User) {
  useAuthStore.setState({ user, isAuthenticated: true });
  return render(
    <MemoryRouter initialEntries={['/dashboard']}>
      <DashboardLayout>
        <div>contenu de test</div>
      </DashboardLayout>
    </MemoryRouter>,
  );
}

beforeAll(() => {
  class Observer { observe() {} unobserve() {} disconnect() {} }
  (window as unknown as { ResizeObserver: unknown }).ResizeObserver = Observer;
});

describe('navigation pilotée par les permissions', () => {
  it('expose l\'administration des permissions au SUPER_ADMIN', async () => {
    renderLayout(asRole('SUPER_ADMIN'));
    await waitFor(() => expect(screen.getByText('Permissions')).toBeInTheDocument());
    expect(screen.getByText('Journal d\'Audit')).toBeInTheDocument();
  });

  it('retire l\'administration et l\'audit à un rôle qui ne les détient pas', async () => {
    renderLayout(asRole('SITE_MANAGER'));
    await waitFor(() => expect(screen.getByText('Matériaux & Stock')).toBeInTheDocument());
    expect(screen.queryByText('Permissions')).not.toBeInTheDocument();
    expect(screen.queryByText('Journal d\'Audit')).not.toBeInTheDocument();
  });

  it('reserve la sidebar au client à son portail', async () => {
    renderLayout(asRole('CLIENT'));
    await waitFor(() => expect(screen.getByText('Vue d\'ensemble')).toBeInTheDocument());
    expect(screen.queryByText('Projets & Chantiers')).not.toBeInTheDocument();
  });
});
