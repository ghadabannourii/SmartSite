// ============================================================
// SmartSite AI – Incidents service facade
// ============================================================
// API mode uses /incidents endpoints exclusively; demo mode keeps the
// localStorage implementation unchanged. Types are re-exported so callers no
// longer need to import the mock service for data access.
// ============================================================
import { isApiMode } from '@/lib/auth-config';
import { incidentsApiService } from './api/incidents.api-service';
import type { IncidentCoords } from '@/mocks/incidents.mock';
import { incidentsMockService } from './mock/incidents.mock-service';

export type { IncidentOverdueAlert, IncidentTransition } from './mock/incidents.mock-service';

type ListParams = Parameters<typeof incidentsMockService.list>[0];
type CreatePayload = Parameters<typeof incidentsMockService.create>[0];
type UpdatePayload = Parameters<typeof incidentsMockService.update>[1];
type Status = Parameters<typeof incidentsMockService.changeStatus>[1];
type ActionPayload = Parameters<typeof incidentsMockService.addCorrectiveAction>[1];
type ActionPatch = Parameters<typeof incidentsMockService.updateCorrectiveAction>[2];

export const incidentsService = {
  list: (params?: ListParams) =>
    isApiMode() ? incidentsApiService.list(params) : incidentsMockService.list(params),
  getById: (id: string) =>
    isApiMode() ? incidentsApiService.getById(id) : incidentsMockService.getById(id),
  getActorById: (id: string) =>
    isApiMode() ? incidentsApiService.getActorById(id) : incidentsMockService.getActorById(id),
  create: (payload: CreatePayload, coords?: IncidentCoords | null) =>
    isApiMode()
      ? incidentsApiService.create(payload, coords)
      : incidentsMockService.create(payload, coords),
  update: (id: string, updates: UpdatePayload) =>
    isApiMode() ? incidentsApiService.update(id, updates) : incidentsMockService.update(id, updates),
  delete: (id: string) =>
    isApiMode() ? incidentsApiService.delete(id) : incidentsMockService.delete(id),
  getCoords: (id: string) =>
    isApiMode() ? incidentsApiService.getCoords(id) : incidentsMockService.getCoords(id),
  setCoords: (id: string, coords: IncidentCoords) =>
    isApiMode() ? incidentsApiService.setCoords(id, coords) : incidentsMockService.setCoords(id, coords),
  listTransitions: (id: string) =>
    isApiMode() ? incidentsApiService.listTransitions(id) : incidentsMockService.listTransitions(id),
  changeStatus: (id: string, to: Status, byId: string, note?: string) =>
    isApiMode()
      ? incidentsApiService.changeStatus(id, to, byId, note)
      : incidentsMockService.changeStatus(id, to, byId, note),
  addCorrectiveAction: (id: string, action: ActionPayload) =>
    isApiMode()
      ? incidentsApiService.addCorrectiveAction(id, action)
      : incidentsMockService.addCorrectiveAction(id, action),
  updateCorrectiveAction: (id: string, actionId: string, patch: ActionPatch) =>
    isApiMode()
      ? incidentsApiService.updateCorrectiveAction(id, actionId, patch)
      : incidentsMockService.updateCorrectiveAction(id, actionId, patch),
  deleteCorrectiveAction: (id: string, actionId: string) =>
    isApiMode()
      ? incidentsApiService.deleteCorrectiveAction(id, actionId)
      : incidentsMockService.deleteCorrectiveAction(id, actionId),
  getOverdueAlerts: () =>
    isApiMode() ? incidentsApiService.getOverdueAlerts() : incidentsMockService.getOverdueAlerts(),
  notifyOverdueAlerts: () =>
    isApiMode()
      ? incidentsApiService.notifyOverdueAlerts()
      : incidentsMockService.notifyOverdueAlerts(),
  getStats: () =>
    isApiMode() ? incidentsApiService.getStats() : incidentsMockService.getStats(),
  resetToDefaults: () => incidentsMockService.resetToDefaults(),
};
