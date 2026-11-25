import type { Client, Project } from '@/types';

/**
 * `projects.clientId` is the authoritative link (client scope, reports and
 * backend delete guard all use it). `client.projectIds` is a denormalised
 * legacy field that can be empty even when the client owns projects.
 */
export const projectsForClient = (
  projects: Project[],
  client: Pick<Client, 'id' | 'projectIds'>,
): Project[] =>
  projects.filter(
    (project) => project.clientId === client.id || (client.projectIds ?? []).includes(project.id),
  );
