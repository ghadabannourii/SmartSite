// @vitest-environment jsdom
import { act, fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';

import { CommandPalette } from '@/components/dashboard/CommandPalette';
import { projectsService } from '@/services/projects.service';
import { permissionsMockService } from '@/services/mock/permissions.mock-service';
import { useAuthStore } from '@/stores/auth-store';
import type { User, UserRole } from '@/types';

function asRole(role: UserRole): User {
  return {
    id: `u-${role}`,
    firstName: 'Test',
    lastName: role,
    email: `${role}@smartsite.tn`,
    phone: '+216 00 000 000',
    role,
    status: 'active',
    assignedProjects: [],
    permissions: permissionsMockService.effective(role, `u-${role}`).permissions,
    createdAt: '2024-01-01T08:00:00Z',
    ...(role === 'CLIENT' ? { clientId: 'cl1' } : {}),
  };
}

function renderPalette() {
  return render(
    <MemoryRouter>
      <CommandPalette open onOpenChange={vi.fn()} />
    </MemoryRouter>,
  );
}

async function typeQuery(term: string): Promise<void> {
  const input = screen.getByPlaceholderText(/Rechercher une page/);
  await act(async () => {
    fireEvent.change(input, { target: { value: term } });
    await new Promise(resolve => setTimeout(resolve, 350));
  });
}

beforeAll(() => {
  class Observer {
    observe() {}
    unobserve() {}
    disconnect() {}
  }
  (window as unknown as { ResizeObserver: unknown }).ResizeObserver = Observer;
  Element.prototype.scrollIntoView = vi.fn();
});

afterEach(() => {
  vi.restoreAllMocks();
  useAuthStore.setState({ user: null, isAuthenticated: false });
});

describe('CommandPalette — isolation CLIENT (#F6)', () => {
  it('ne lance aucune recherche portefeuille pour un CLIENT', async () => {
    const list = vi.spyOn(projectsService, 'list').mockResolvedValue({ data: [] } as never);
    useAuthStore.setState({ user: asRole('CLIENT'), isAuthenticated: true });

    renderPalette();
    await typeQuery('chantier');

    expect(list).not.toHaveBeenCalled();
  });

  it('conserve la recherche projet pour un rôle interne', async () => {
    const list = vi.spyOn(projectsService, 'list').mockResolvedValue({ data: [] } as never);
    useAuthStore.setState({ user: asRole('SUPER_ADMIN'), isAuthenticated: true });

    renderPalette();
    await typeQuery('chantier');

    expect(list).toHaveBeenCalled();
  });
});
