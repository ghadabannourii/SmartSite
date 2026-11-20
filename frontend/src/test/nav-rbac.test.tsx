// @vitest-environment jsdom
import { afterEach, describe, it, expect, beforeAll } from 'vitest';
import { render, waitFor, screen, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import DashboardLayout from '@/components/dashboard/DashboardLayout';
import Unauthorized from '@/pages/Unauthorized';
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

afterEach(() => {
  useAuthStore.setState({ user: null, isAuthenticated: false });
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

  it('masque les écrans IA quand ai.read est absent', async () => {
    const { container } = renderLayout(asRole('SITE_MANAGER'));
    const sidebar = container.querySelector('aside');
    expect(sidebar).not.toBeNull();
    await waitFor(() => expect(within(sidebar!).getByText('Matériaux & Stock')).toBeInTheDocument());
    expect(within(sidebar!).queryByText('AI Copilot')).not.toBeInTheDocument();
    expect(within(sidebar!).queryByText('Prédictions ML')).not.toBeInTheDocument();
    expect(within(sidebar!).queryByText('Exécution d\'Outils IA')).not.toBeInTheDocument();
  });

  it('masque l\'exécution d\'outils quand seul ai.read est détenu', async () => {
    const { container } = renderLayout(asRole('QHSE_MANAGER'));
    const sidebar = container.querySelector('aside');
    expect(sidebar).not.toBeNull();
    await waitFor(() => expect(within(sidebar!).getByText('AI Copilot')).toBeInTheDocument());
    expect(within(sidebar!).queryByText('Exécution d\'Outils IA')).not.toBeInTheDocument();
  });
});

describe('/unauthorized — retour sûr (#F2)', () => {
  const cases: Array<{ role: Parameters<typeof asRole>[0] | null; label: string; href: string }> = [
    { role: 'CLIENT', label: 'Retour à mon portail', href: '/client/overview' },
    { role: 'SUPER_ADMIN', label: 'Retour au tableau de bord', href: '/dashboard' },
    { role: null, label: 'Retour à la connexion', href: '/login' },
  ];

  it.each(cases)('renvoie $role vers $href sans boucle', ({ role, label, href }) => {
    useAuthStore.setState({
      user: role ? asRole(role) : null,
      isAuthenticated: Boolean(role),
    });
    render(
      <MemoryRouter initialEntries={['/unauthorized']}>
        <Unauthorized />
      </MemoryRouter>,
    );

    const link = screen.getByRole('link', { name: label });
    expect(link).toHaveAttribute('href', href);
  });
});
