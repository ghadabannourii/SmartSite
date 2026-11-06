// @vitest-environment jsdom
import { describe, it, expect, beforeAll } from 'vitest';
import type { ReactNode } from 'react';
import { render, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { Toaster } from 'sonner';
import Projects from '@/pages/projects/Projects';
import Materials from '@/pages/materials/Materials';
import Permissions from '@/pages/admin/Permissions';
import ToolCalling from '@/pages/ai/ToolCalling';
import Planning from '@/pages/planning/Planning';
import Procurement from '@/pages/procurement/Procurement';
import Incidents from '@/pages/incidents/Incidents';
import AuditLogs from '@/pages/audit/AuditLogs';
import { useAuthStore } from '@/stores/auth-store';
import { permissionsMockService } from '@/services/mock/permissions.mock-service';
import type { User } from '@/types';

beforeAll(() => {
  class Observer { observe() {} unobserve() {} disconnect() {} }
  (window as unknown as { ResizeObserver: unknown }).ResizeObserver = Observer;

  const admin: User = {
    id: 'u1', firstName: 'Mohamed', lastName: 'Ben Salah', email: 'admin@smartsite.tn',
    phone: '+216 71 000 000', role: 'SUPER_ADMIN', status: 'active',
    assignedProjects: [], permissions: permissionsMockService.rolePermissions('SUPER_ADMIN'),
    createdAt: '2024-01-01T08:00:00Z',
  };
  useAuthStore.setState({ user: admin, isAuthenticated: true });
});

const screens: Array<[string, ReactNode]> = [
  ['Chantiers', <Projects key="p" />],
  ['Matériaux & Stock', <Materials key="m" />],
  ['Permissions', <Permissions key="a" />],
  ['Exécution d\'outils IA', <ToolCalling key="t" />],
  ['Planning', <Planning key="l" />],
  ['Achats', <Procurement key="o" />],
  ['Incidents', <Incidents key="i" />],
  ['Journal d\'audit', <AuditLogs key="g" />],
];

describe('écrans livrés', () => {
  screens.forEach(([name, node]) => {
    it(`${name} rend du contenu métier`, async () => {
      const { baseElement } = render(<MemoryRouter>{node}<Toaster /></MemoryRouter>);
      await waitFor(() => {
        expect(baseElement.querySelectorAll('svg, table, [role="tablist"], [role="dialog"]').length).toBeGreaterThan(3);
      }, { timeout: 8000 });
      expect((baseElement.textContent ?? '').length).toBeGreaterThan(200);
    });
  });
});
