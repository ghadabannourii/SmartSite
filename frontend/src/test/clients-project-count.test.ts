import { describe, expect, it } from 'vitest';
import type { Project } from '@/types';
import { projectsForClient } from '@/utils/client-projects';

const project = (id: string, clientId: string): Project => ({
  id,
  code: `PRJ-${id}`,
  name: `Projet ${id}`,
  description: '',
  clientId,
  projectManagerId: 'pm',
  siteManagerId: 'site',
  status: 'active',
  location: 'Tunis',
  address: '',
  startDate: '2026-01-01',
  expectedEndDate: '2027-01-01',
  budget: 1000,
  spent: 0,
  progress: 0,
  teamIds: [],
  employeeIds: [],
  documents: [],
  aiRiskScore: 0,
  createdAt: '2026-01-01T00:00:00Z',
  updatedAt: '2026-01-01T00:00:00Z',
});

describe('projectsForClient', () => {
  it('utilise projects.clientId même quand client.projectIds est vide', () => {
    const projects = [project('p1', 'atlas'), project('p2', 'sti'), project('p3', 'atlas')];
    const client = { id: 'atlas', projectIds: [] };

    expect(projectsForClient(projects, client).map((p) => p.id)).toEqual(['p1', 'p3']);
  });

  it('conserve la compatibilité avec un client dont seul projectIds est renseigné', () => {
    const projects = [project('p1', ''), project('p2', '')];
    const client = { id: 'legacy', projectIds: ['p2'] };

    expect(projectsForClient(projects, client).map((p) => p.id)).toEqual(['p2']);
  });
});
