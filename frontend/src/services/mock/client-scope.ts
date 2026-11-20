// ============================================================
// SmartSite AI – Client tenant resolution (mock demo)
// A CLIENT account can only ever see its own clientId. There is
// deliberately NO fallback to the first demo client.
// ============================================================
import type { Project, User } from '@/types';
import { currentUser } from './current-user';
import { projectsMockService } from './projects.mock-service';

export async function resolveClientIdForUser(user: User | null = currentUser()): Promise<string | null> {
  if (!user || user.role !== 'CLIENT') return null;
  if (user.clientId) return user.clientId;
  const projects = await projectsMockService.getAll();
  const assigned = projects.filter(p =>
    user.assignedProjects.includes(p.id) ||
    (p.teamIds ?? []).includes(user.id) ||
    (p.employeeIds ?? []).includes(user.id)
  );
  const ids = new Set<string>(
    assigned.map(p => p.clientId).filter((id): id is string => typeof id === 'string' && id.length > 0)
  );
  // A user linked to several clients is ambiguous: refuse rather than leak data.
  return ids.size === 1 ? Array.from(ids)[0] : null;
}

export function isProjectVisibleToClient(project: Project, clientId: string | null, user: User | null = currentUser()): boolean {
  if (!clientId || !user || user.role !== 'CLIENT') return false;
  if (project.clientId !== clientId) return false;
  return user.assignedProjects.length === 0 || user.assignedProjects.includes(project.id);
}

export async function clientProjects(clientId: string | null, user: User | null = currentUser()): Promise<Project[]> {
  if (!clientId || !user || user.role !== 'CLIENT') return [];
  const all = await projectsMockService.getAll();
  return all.filter(p => isProjectVisibleToClient(p, clientId, user));
}
