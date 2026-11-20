import type { CorrectiveAction, Employee, Incident, IncidentStatus, PaginatedResult, User } from '@/types';
import { MOCK_INCIDENTS, MOCK_INCIDENT_COORDS, type IncidentCoords } from '@/mocks/incidents.mock';
import { MOCK_EMPLOYEES } from '@/mocks/employees.mock';
import { MOCK_USERS } from '@/mocks/users.mock';
import { MOCK_PROJECTS } from '@/mocks/projects.mock';
import { auditMockService } from './audit.mock-service';
import { currentUserId } from './current-user';
import { notificationsMockService } from './notifications.mock-service';
import { sleep, storageGet, storageSet, generateId } from './storage.service';

const KEY = 'incidents';
const COORD_KEY = 'incident_coords';
const TRANSITIONS_KEY = 'incident_transitions';
const ALERT_KEY = 'incident_overdue_alerts';
const USER_KEY = 'users';
const EMPLOYEE_KEY = 'employees';
const PROJECT_KEY = 'projects';

export interface IncidentTransition {
  from: IncidentStatus | null;
  to: IncidentStatus;
  at: string;
  byId: string;
  note?: string;
}

export interface IncidentOverdueAlert {
  incidentId: string;
  incidentReference: string;
  incidentTitle: string;
  actionId: string;
  description: string;
  dueDate: string;
  assignedToId: string;
  daysLate: number;
}

const ALLOWED_TRANSITIONS: Record<IncidentStatus, IncidentStatus[]> = {
  open: ['investigating'],
  investigating: ['open', 'resolved'],
  resolved: ['investigating', 'closed'],
  closed: ['resolved'],
};

const STATUS_LABELS: Record<IncidentStatus, string> = {
  open: 'Ouvert', investigating: 'En investigation', resolved: 'Résolu', closed: 'Clôturé',
};

function getIncidents(): Incident[] { return storageGet<Incident[]>(KEY, MOCK_INCIDENTS, value => Array.isArray(value)); }
function save(d: Incident[]): void { storageSet(KEY, d); }
function getCoordsMap(): Record<string, IncidentCoords> {
  return storageGet<Record<string, IncidentCoords>>(COORD_KEY, MOCK_INCIDENT_COORDS, value => !!value && typeof value === 'object');
}
function saveCoordsMap(d: Record<string, IncidentCoords>): void { storageSet(COORD_KEY, d); }
function getTransitionsMap(): Record<string, IncidentTransition[]> {
  return storageGet<Record<string, IncidentTransition[]>>(TRANSITIONS_KEY, {}, value => !!value && typeof value === 'object');
}
function saveTransitionsMap(d: Record<string, IncidentTransition[]>): void { storageSet(TRANSITIONS_KEY, d); }
function getUsers(): User[] { return storageGet<User[]>(USER_KEY, MOCK_USERS, value => Array.isArray(value)); }
function getEmployees(): Employee[] {
  return storageGet<Employee[]>(EMPLOYEE_KEY, MOCK_EMPLOYEES, value => Array.isArray(value));
}
function getProjects() { return storageGet<{ id: string }[]>(PROJECT_KEY, MOCK_PROJECTS, value => Array.isArray(value)); }

/** Toutes les interventions sont stockées avec un identifiant utilisateur, jamais un identifiant employé. */
function normalizeActorId(id: string | undefined, label: string): string {
  if (!id) throw new Error(`${label} requis.`);
  const users = getUsers();
  if (users.some(u => u.id === id)) return id;
  const employee = getEmployees().find(e => e.id === id);
  if (employee) {
    const user = users.find(u => u.email.toLowerCase() === employee.email.toLowerCase());
    if (user) return user.id;
  }
  throw new Error(`${label} introuvable.`);
}

export function resolveIncidentActor(id: string): User | null {
  const users = getUsers();
  const direct = users.find(u => u.id === id);
  if (direct) return direct;
  const employee = getEmployees().find(e => e.id === id);
  return employee ? users.find(u => u.email.toLowerCase() === employee.email.toLowerCase()) ?? null : null;
}

function isOverdue(action: CorrectiveAction): boolean {
  return action.status !== 'completed' && new Date(action.dueDate).getTime() < Date.now();
}

function allActionsCompleted(incident: Incident): boolean {
  return incident.correctiveActions.every(a => a.status === 'completed');
}

function logIncident(action: 'CREATE' | 'UPDATE' | 'DELETE' | 'VALIDATE', incident: Incident, description: string,
  severity: 'info' | 'warning' | 'critical' = 'info'): void {
  auditMockService.logSync({
    userId: currentUserId(), action, module: 'QHSE', resourceId: incident.id,
    resourceType: 'incident', description, severity,
  });
}

async function notifyQhse(title: string, message: string, incidentId: string, priority: 'medium' | 'high' | 'urgent'): Promise<void> {
  await notificationsMockService.pushForRoles(['QHSE_MANAGER'], {
    title, message, category: 'incident', priority, link: `/incidents/${incidentId}`,
  });
}

function addTransition(id: string, from: IncidentStatus | null, to: IncidentStatus, byId: string, note?: string): void {
  const map = getTransitionsMap();
  map[id] = [...(map[id] ?? []), {
    from, to, at: new Date().toISOString(), byId: normalizeActorId(byId, 'Intervenant'), note,
  }];
  saveTransitionsMap(map);
}

function writeIncident(id: string, updates: Partial<Incident>): Incident {
  const incidents = getIncidents();
  const idx = incidents.findIndex(i => i.id === id);
  if (idx === -1) throw new Error('Incident introuvable.');
  const updated: Incident = { ...incidents[idx], ...updates, id, updatedAt: new Date().toISOString() };
  incidents[idx] = updated;
  save(incidents);
  return updated;
}

export const incidentsMockService = {
  async list(params?: {
    page?: number; pageSize?: number; search?: string; projectId?: string;
    category?: string; severity?: string; status?: string; overdueOnly?: boolean;
  }): Promise<PaginatedResult<Incident>> {
    await sleep();
    let data = getIncidents();
    if (params?.search) {
      const q = params.search.toLowerCase();
      data = data.filter(i => i.title.toLowerCase().includes(q) || i.reference.toLowerCase().includes(q));
    }
    if (params?.projectId) data = data.filter(i => i.projectId === params.projectId);
    if (params?.category) data = data.filter(i => i.category === params.category);
    if (params?.severity) data = data.filter(i => i.severity === params.severity);
    if (params?.status) data = data.filter(i => i.status === params.status);
    if (params?.overdueOnly) data = data.filter(i => i.correctiveActions.some(isOverdue));
    data = data.sort((a, b) => new Date(b.reportedAt).getTime() - new Date(a.reportedAt).getTime());
    const page = params?.page ?? 1;
    const pageSize = params?.pageSize ?? 10;
    const total = data.length;
    return { data: data.slice((page - 1) * pageSize, page * pageSize), total, page, pageSize, totalPages: Math.ceil(total / pageSize) };
  },

  async getById(id: string): Promise<Incident | null> {
    await sleep();
    return getIncidents().find(i => i.id === id) ?? null;
  },

  async getActorById(id: string): Promise<User | null> {
    await sleep(80);
    return resolveIncidentActor(id);
  },

  async create(payload: Omit<Incident, 'id' | 'createdAt' | 'updatedAt'>, coords?: IncidentCoords | null): Promise<Incident> {
    await sleep(500);
    if (!payload.title?.trim() || !payload.reference?.trim()) throw new Error('Le titre et la référence de l\'incident sont requis.');
    if (getIncidents().some(i => i.reference.toLowerCase() === payload.reference.trim().toLowerCase())) {
      throw new Error('Cette référence d\'incident existe déjà.');
    }
    if (!payload.projectId || !getProjects().some(p => p.id === payload.projectId)) {
      throw new Error('Le projet de l\'incident est requis et doit exister.');
    }
    const now = new Date().toISOString();
    const incident: Incident = {
      ...payload,
      id: generateId('inc'),
      reference: payload.reference.trim().toUpperCase(),
      reportedById: normalizeActorId(payload.reportedById, 'Déclarant'),
      status: 'open',
      correctiveActions: (payload.correctiveActions ?? []).map((action, index) => ({
        ...action,
        id: action.id || generateId(`ca${index}`),
        assignedToId: normalizeActorId(action.assignedToId, 'Responsable d\'action'),
      })),
      createdAt: now,
      updatedAt: now,
    };
    save([...getIncidents(), incident]);
    if (coords) {
      const map = getCoordsMap();
      map[incident.id] = coords;
      saveCoordsMap(map);
    }
    addTransition(incident.id, null, 'open', incident.reportedById, 'Déclaration');
    logIncident('CREATE', incident, `Déclaration de l'incident ${incident.reference} – ${incident.title}`,
      incident.severity === 'critical' ? 'critical' : 'warning');
    await notifyQhse(`Nouvel incident ${incident.reference}`, incident.title, incident.id,
      incident.severity === 'critical' ? 'urgent' : 'high');
    return incident;
  },

  async update(id: string, updates: Partial<Incident>): Promise<Incident> {
    await sleep(400);
    const current = getIncidents().find(i => i.id === id);
    if (!current) throw new Error('Incident introuvable.');
    if (updates.status && updates.status !== current.status) {
      return this.changeStatus(id, updates.status, currentUserId(), 'Changement de statut via la fiche');
    }
    const clean: Partial<Incident> = { ...updates };
    if (clean.reportedById) clean.reportedById = normalizeActorId(clean.reportedById, 'Déclarant');
    if (clean.correctiveActions) {
      clean.correctiveActions = clean.correctiveActions.map(action => ({
        ...action,
        assignedToId: normalizeActorId(action.assignedToId, 'Responsable d\'action'),
        ...(action.status === 'completed' ? { completedAt: action.completedAt ?? new Date().toISOString() } : {}),
      }));
    }
    const updated = writeIncident(id, clean);
    logIncident('UPDATE', updated, `Mise à jour de l'incident ${updated.reference}`);
    return updated;
  },

  async delete(id: string): Promise<void> {
    await sleep(400);
    const incident = getIncidents().find(i => i.id === id);
    if (!incident) throw new Error('Incident introuvable.');
    if (incident.status === 'closed') throw new Error('Un incident clôturé ne peut pas être supprimé.');
    save(getIncidents().filter(i => i.id !== id));
    const coords = getCoordsMap();
    if (coords[id]) { delete coords[id]; saveCoordsMap(coords); }
    const transitions = getTransitionsMap();
    if (transitions[id]) { delete transitions[id]; saveTransitionsMap(transitions); }
    logIncident('DELETE', incident, `Suppression de l'incident ${incident.reference}`, 'warning');
  },

  async getCoords(id: string): Promise<IncidentCoords | null> {
    await sleep(120);
    return getCoordsMap()[id] ?? null;
  },

  async setCoords(id: string, coords: IncidentCoords): Promise<void> {
    await sleep(120);
    const map = getCoordsMap();
    map[id] = coords;
    saveCoordsMap(map);
  },

  async listTransitions(id: string): Promise<IncidentTransition[]> {
    await sleep(120);
    return getTransitionsMap()[id] ?? [];
  },

  async changeStatus(id: string, to: IncidentStatus, byId: string, note?: string): Promise<Incident> {
    await sleep(400);
    const incident = getIncidents().find(i => i.id === id);
    if (!incident) throw new Error('Incident introuvable.');
    if (incident.status === to) return incident;
    if (!ALLOWED_TRANSITIONS[incident.status].includes(to)) {
      throw new Error(`Transition interdite : ${STATUS_LABELS[incident.status]} → ${STATUS_LABELS[to]}.`);
    }
    if (to === 'resolved' && !allActionsCompleted(incident)) {
      throw new Error('Toutes les actions correctives doivent être terminées avant de résoudre l\'incident.');
    }
    const actorId = normalizeActorId(byId || currentUserId(), 'Intervenant');
    const updated = writeIncident(id, { status: to });
    addTransition(id, incident.status, to, actorId, note);
    logIncident(to === 'closed' ? 'VALIDATE' : 'UPDATE', updated,
      `Incident ${updated.reference} : ${STATUS_LABELS[incident.status]} → ${STATUS_LABELS[to]}`,
      to === 'resolved' || to === 'closed' ? 'warning' : 'info');
    await notifyQhse(`Incident ${updated.reference} – ${STATUS_LABELS[to]}`, updated.title, updated.id,
      to === 'closed' ? 'medium' : 'high');
    return updated;
  },

  async addCorrectiveAction(id: string, action: Omit<CorrectiveAction, 'id'>): Promise<Incident> {
    await sleep(300);
    const incident = getIncidents().find(i => i.id === id);
    if (!incident) throw new Error('Incident introuvable.');
    if (incident.status === 'closed') throw new Error('Impossible d\'ajouter une action sur un incident clôturé.');
    if (!action.description?.trim()) throw new Error('La description de l\'action corrective est requise.');
    if (!action.dueDate) throw new Error('L\'échéance de l\'action corrective est requise.');
    const next: CorrectiveAction[] = [...incident.correctiveActions, {
      ...action,
      id: generateId('ca'),
      assignedToId: normalizeActorId(action.assignedToId, 'Responsable d\'action'),
      status: 'pending',
      completedAt: undefined,
    }];
    const updated = writeIncident(id, { correctiveActions: next });
    logIncident('UPDATE', updated, `Action corrective ajoutée à l'incident ${updated.reference}`);
    return updated;
  },

  async updateCorrectiveAction(id: string, actionId: string, patch: Partial<CorrectiveAction>): Promise<Incident> {
    await sleep(300);
    const incident = getIncidents().find(i => i.id === id);
    if (!incident) throw new Error('Incident introuvable.');
    if (incident.status === 'closed') throw new Error('Impossible de modifier une action sur un incident clôturé.');
    const existing = incident.correctiveActions.find(a => a.id === actionId);
    if (!existing) throw new Error('Action corrective introuvable.');
    const next = incident.correctiveActions.map(action => {
      if (action.id !== actionId) return action;
      const merged: CorrectiveAction = { ...action, ...patch, id: actionId };
      merged.assignedToId = normalizeActorId(merged.assignedToId, 'Responsable d\'action');
      merged.completedAt = merged.status === 'completed' ? (merged.completedAt ?? new Date().toISOString()) : undefined;
      return merged;
    });
    const updated = writeIncident(id, { correctiveActions: next });
    logIncident('UPDATE', updated, `Action corrective mise à jour sur l'incident ${updated.reference}`);
    return updated;
  },

  async deleteCorrectiveAction(id: string, actionId: string): Promise<Incident> {
    await sleep(300);
    const incident = getIncidents().find(i => i.id === id);
    if (!incident) throw new Error('Incident introuvable.');
    if (incident.status === 'resolved' || incident.status === 'closed') {
      throw new Error('Impossible de supprimer une action corrective sur un incident résolu ou clôturé.');
    }
    const updated = writeIncident(id, { correctiveActions: incident.correctiveActions.filter(a => a.id !== actionId) });
    logIncident('UPDATE', updated, `Action corrective supprimée de l'incident ${updated.reference}`, 'warning');
    return updated;
  },

  async getOverdueAlerts(): Promise<IncidentOverdueAlert[]> {
    await sleep(200);
    const now = Date.now();
    return getIncidents().flatMap(incident =>
      incident.correctiveActions.filter(isOverdue).map(action => ({
        incidentId: incident.id,
        incidentReference: incident.reference,
        incidentTitle: incident.title,
        actionId: action.id,
        description: action.description,
        dueDate: action.dueDate,
        assignedToId: action.assignedToId,
        daysLate: Math.max(1, Math.ceil((now - new Date(action.dueDate).getTime()) / 86_400_000)),
      }))
    ).sort((a, b) => new Date(a.dueDate).getTime() - new Date(b.dueDate).getTime());
  },

  /** Notifie une seule fois chaque action corrective en retard. */
  async notifyOverdueAlerts(): Promise<IncidentOverdueAlert[]> {
    const alerts = await this.getOverdueAlerts();
    const alreadySent = storageGet<string[]>(ALERT_KEY, [], value => Array.isArray(value));
    const fresh = alerts.filter(alert => !alreadySent.includes(alert.actionId));
    if (fresh.length === 0) return alerts;
    await Promise.all(fresh.map(alert => notificationsMockService.pushForRoles(['QHSE_MANAGER'], {
      title: `Action corrective en retard – ${alert.incidentReference}`,
      message: `${alert.description} (${alert.daysLate} jour(s) de retard)`,
      category: 'incident',
      priority: 'urgent',
      link: `/incidents/${alert.incidentId}`,
    })));
    storageSet(ALERT_KEY, uniqueAlerts([...alreadySent, ...fresh.map(a => a.actionId)]));
    return alerts;
  },

  async getStats(): Promise<{
    total: number; open: number; critical: number; investigating: number; resolved: number;
    totalInjuries: number; overdue: number;
  }> {
    await sleep(200);
    const incidents = getIncidents();
    return {
      total: incidents.length,
      open: incidents.filter(i => i.status === 'open').length,
      critical: incidents.filter(i => i.severity === 'critical').length,
      investigating: incidents.filter(i => i.status === 'investigating').length,
      resolved: incidents.filter(i => i.status === 'resolved' || i.status === 'closed').length,
      totalInjuries: incidents.reduce((s, i) => s + i.injuryCount, 0),
      overdue: incidents.reduce((sum, i) => sum + i.correctiveActions.filter(isOverdue).length, 0),
    };
  },

  resetToDefaults(): void {
    storageSet(KEY, MOCK_INCIDENTS);
    storageSet(COORD_KEY, MOCK_INCIDENT_COORDS);
    storageSet(TRANSITIONS_KEY, {});
    storageSet(ALERT_KEY, []);
  },
};

function uniqueAlerts(values: string[]): string[] { return Array.from(new Set(values)); }
