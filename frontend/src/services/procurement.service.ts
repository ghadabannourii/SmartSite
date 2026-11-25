// ============================================================
// SmartSite AI – Procurement service facade
// ============================================================
// Demo mode keeps the full localStorage PO/delivery workflow. API mode calls
// the real NestJS endpoints and never falls back to mock orders/deliveries.
// ============================================================
import { isApiMode } from '@/lib/auth-config';
import { procurementApiService } from '@/services/api/procurement.api-service';
import { procurementMockService } from '@/services/mock/procurement.mock-service';

export type {
  PurchaseOrderWorkflowStatus,
  PurchaseOrderUpdate,
  PurchaseOrderHistoryEntry,
  StoredPurchaseOrder,
  DeliveryReceipt,
  DeliveryWithReceipts,
} from '@/services/mock/procurement.mock-service';

type CreatePO = Parameters<typeof procurementMockService.createPO>[0];
type UpdatePO = Parameters<typeof procurementMockService.updatePO>[1];
type UpdateOptions = Parameters<typeof procurementMockService.updatePO>[2];
type ListPOs = Parameters<typeof procurementMockService.listPOs>[0];
type ListDeliveries = Parameters<typeof procurementMockService.listDeliveries>[0];
type CreateDelivery = Parameters<typeof procurementMockService.createDelivery>[0];

export const procurementService = {
  listPOs: (params?: ListPOs) =>
    isApiMode() ? procurementApiService.listPOs(params) : procurementMockService.listPOs(params),
  getAllPOs: () =>
    isApiMode() ? procurementApiService.getAllPOs() : procurementMockService.getAllPOs(),
  getPOById: (id: string) =>
    isApiMode() ? procurementApiService.getPOById(id) : procurementMockService.getPOById(id),
  createPO: (payload: CreatePO) =>
    isApiMode() ? procurementApiService.createPO(payload) : procurementMockService.createPO(payload),
  updatePO: (id: string, updates: UpdatePO, options?: UpdateOptions) =>
    isApiMode()
      ? procurementApiService.updatePO(id, updates, options)
      : procurementMockService.updatePO(id, updates, options),
  submitPO: (id: string) =>
    isApiMode() ? procurementApiService.submitPO(id) : procurementMockService.submitPO(id),
  approvePO: (id: string, approverId: string) =>
    isApiMode()
      ? procurementApiService.approvePO(id, approverId)
      : procurementMockService.approvePO(id, approverId),
  rejectPO: (id: string, reason: string, actorId?: string) =>
    isApiMode()
      ? procurementApiService.rejectPO(id, reason, actorId)
      : procurementMockService.rejectPO(id, reason, actorId),
  sendPO: (id: string, actorId?: string) =>
    isApiMode()
      ? procurementApiService.sendPO(id, actorId)
      : procurementMockService.sendPO(id, actorId),
  cancelPO: (id: string, actorId?: string) =>
    isApiMode()
      ? procurementApiService.cancelPO(id, actorId)
      : procurementMockService.cancelPO(id, actorId),
  closePO: (id: string, actorId?: string) =>
    isApiMode()
      ? procurementApiService.closePO(id, actorId)
      : procurementMockService.closePO(id, actorId),
  getPOStats: () =>
    isApiMode() ? procurementApiService.getPOStats() : procurementMockService.getPOStats(),
  listDeliveries: (params?: ListDeliveries) =>
    isApiMode()
      ? procurementApiService.listDeliveries(params)
      : procurementMockService.listDeliveries(params),
  getDeliveryById: (id: string) =>
    isApiMode()
      ? procurementApiService.getDeliveryById(id)
      : procurementMockService.getDeliveryById(id),
  createDelivery: (payload: CreateDelivery) =>
    isApiMode()
      ? procurementApiService.createDelivery(payload)
      : procurementMockService.createDelivery(payload),
  receiveDelivery: (
    id: string,
    receivedById: string,
    items: Parameters<typeof procurementMockService.receiveDelivery>[2],
    notes?: string,
  ) =>
    isApiMode()
      ? procurementApiService.receiveDelivery(id, receivedById, items, notes)
      : procurementMockService.receiveDelivery(id, receivedById, items, notes),
  inspectDelivery: (
    id: string,
    inspectorId: string,
    items: Parameters<typeof procurementMockService.inspectDelivery>[2],
  ) =>
    isApiMode()
      ? procurementApiService.inspectDelivery(id, inspectorId, items)
      : procurementMockService.inspectDelivery(id, inspectorId, items),
  resetToDefaults: () =>
    isApiMode() ? procurementApiService.resetToDefaults() : procurementMockService.resetToDefaults(),
};
