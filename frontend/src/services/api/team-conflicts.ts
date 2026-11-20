// ============================================================
// SmartSite AI – Team conflict derivation for API mode
// ============================================================
// The backend has no team-conflict endpoint. These helpers mirror the demo
// rules (unavailable member, overlapping distant assignments) but work only
// on rows already loaded from NestJS: no localStorage, no fake HTTP call.
// If the caller cannot provide those rows, the facade must fail explicitly
// rather than silently reporting "no conflict".
// ============================================================
import type { Employee, Project, Team } from '@/types';

function unique(values: string[]): string[] {
  return Array.from(new Set(values.filter(Boolean)));
}

function fullName(employee: Employee): string {
  return `${employee.firstName} ${employee.lastName}`.trim();
}

function distanceKm(a: Project, b: Project): number | null {
  if (
    typeof a.latitude !== 'number' || typeof a.longitude !== 'number' ||
    typeof b.latitude !== 'number' || typeof b.longitude !== 'number'
  ) return null;
  const toRad = (value: number) => value * Math.PI / 180;
  const dLat = toRad(b.latitude - a.latitude);
  const dLon = toRad(b.longitude - a.longitude);
  const lat1 = toRad(a.latitude);
  const lat2 = toRad(b.latitude);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(lat1) * Math.cos(lat2) * Math.sin(dLon / 2) ** 2;
  return 6371 * 2 * Math.asin(Math.sqrt(h));
}

/** Same overlap rule as the demo service, with the project list passed in. */
function findAssignmentConflicts(employee: Employee, nextProjectIds: string[], projects: Project[]): string[] {
  if (employee.status === 'inactive' || employee.status === 'on-leave') {
    return [`${fullName(employee)} n'est pas disponible pour une nouvelle affectation.`];
  }
  const byId = new Map(projects.map(project => [project.id, project]));
  const targets = nextProjectIds.map(id => byId.get(id)).filter((project): project is Project => !!project);
  const retainedIds = employee.projectIds.filter(id => nextProjectIds.includes(id));
  const conflicts: string[] = [];
  for (const target of targets) {
    for (const retainedId of retainedIds) {
      const other = byId.get(retainedId);
      if (!other || other.id === target.id) continue;
      const overlap = new Date(target.startDate).getTime() <= new Date(other.expectedEndDate).getTime() &&
        new Date(other.startDate).getTime() <= new Date(target.expectedEndDate).getTime();
      if (!overlap) continue;
      const distance = distanceKm(target, other);
      if (distance !== null && distance > 50) {
        conflicts.push(`${fullName(employee)} : chantier éloigné « ${other.name} » (${Math.round(distance)} km) sur la même période.`);
      } else if (distance === null && target.location !== other.location) {
        conflicts.push(`${fullName(employee)} : autre chantier « ${other.name} » sur la même période.`);
      }
    }
  }
  return unique(conflicts);
}

export function deriveTeamConflicts(
  team: Team,
  employees: Employee[],
  projects: Project[],
): string[] {
  if (!Array.isArray(employees) || !Array.isArray(projects)) {
    throw new Error('Le calcul des conflits nécessite les employés et les projets chargés depuis l’API.');
  }
  const byId = new Map(employees.map(employee => [employee.id, employee]));
  const messages: string[] = [];
  for (const memberId of team.memberIds) {
    const employee = byId.get(memberId);
    if (!employee) {
      messages.push(`Membre introuvable (${memberId}).`);
      continue;
    }
    messages.push(...findAssignmentConflicts(
      employee,
      unique([...employee.projectIds, team.projectId]),
      projects,
    ));
  }
  return unique(messages);
}
