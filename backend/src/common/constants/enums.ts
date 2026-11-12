/**
 * Business enums. The values are the exact strings used by the React frontend;
 * additive backend-only values are documented in `docs/PHASE-0-AUDIT.md`.
 */

export const PROJECT_STATUSES = [
  'planning',
  'active',
  'on-track',
  'at-risk',
  'delayed',
  'completed',
  'archived',
] as const;
export type ProjectStatus = (typeof PROJECT_STATUSES)[number];

export const EMPLOYEE_STATUSES = ['available', 'assigned', 'on-leave', 'inactive'] as const;
export type EmployeeStatus = (typeof EMPLOYEE_STATUSES)[number];

export const SUPPLIER_CATEGORIES = [
  'concrete',
  'steel',
  'electrical',
  'plumbing',
  'equipment',
  'finishing',
  'chemicals',
  'general',
] as const;
export type SupplierCategory = (typeof SUPPLIER_CATEGORIES)[number];

export const SUPPLIER_STATUSES = ['active', 'inactive', 'blacklisted'] as const;

export const MATERIAL_UNITS = [
  'kg',
  'ton',
  'm3',
  'm2',
  'm',
  'unit',
  'liter',
  'bag',
  'roll',
  'box',
] as const;
export type MaterialUnit = (typeof MATERIAL_UNITS)[number];

export const MATERIAL_CATEGORIES = [
  'concrete',
  'steel',
  'wood',
  'electrical',
  'plumbing',
  'finishing',
  'equipment',
  'safety',
  'chemicals',
] as const;
export type MaterialCategory = (typeof MATERIAL_CATEGORIES)[number];

/**
 * Frontend `MovementType` = IN | OUT | TRANSFER | RETURN | DAMAGE | ADJUSTMENT |
 * RESERVE | RELEASE. The backend accepts the superset and normalises
 * RELEASE_RESERVATION -> RELEASE and CONSUMPTION -> OUT in API responses.
 */
export const STOCK_MOVEMENT_TYPES = [
  'IN',
  'OUT',
  'TRANSFER',
  'RETURN',
  'DAMAGE',
  'ADJUSTMENT',
  'RESERVE',
  'RELEASE',
  'RELEASE_RESERVATION',
  'CONSUMPTION',
] as const;
export type StockMovementType = (typeof STOCK_MOVEMENT_TYPES)[number];

export const MATERIAL_REQUEST_STATUSES = [
  'DRAFT',
  'SUBMITTED',
  'APPROVED',
  'REJECTED',
  'PROCUREMENT',
  'PURCHASE_ORDER',
  'DELIVERY',
  'QUALITY_INSPECTION',
  'STOCK_UPDATE',
  'ALLOCATED',
  'CONSUMED',
  'CLOSED',
  'CANCELLED',
] as const;
export type MaterialRequestStatus = (typeof MATERIAL_REQUEST_STATUSES)[number];

export const MATERIAL_REQUEST_TRANSITIONS: Record<MaterialRequestStatus, MaterialRequestStatus[]> = {
  DRAFT: ['SUBMITTED', 'CANCELLED'],
  SUBMITTED: ['APPROVED', 'REJECTED', 'CANCELLED'],
  APPROVED: ['PROCUREMENT', 'CANCELLED'],
  REJECTED: ['DRAFT'],
  PROCUREMENT: ['PURCHASE_ORDER', 'CANCELLED'],
  PURCHASE_ORDER: ['DELIVERY', 'CANCELLED'],
  DELIVERY: ['QUALITY_INSPECTION'],
  QUALITY_INSPECTION: ['STOCK_UPDATE'],
  STOCK_UPDATE: ['ALLOCATED'],
  ALLOCATED: ['CONSUMED', 'CLOSED'],
  CONSUMED: ['CLOSED'],
  CLOSED: [],
  CANCELLED: [],
};

export const PURCHASE_ORDER_STATUSES = [
  'DRAFT',
  'PENDING_APPROVAL',
  'APPROVED',
  'SENT',
  'PARTIALLY_DELIVERED',
  'DELIVERED',
  'CLOSED',
  'REJECTED',
  'CANCELLED',
] as const;
export type PurchaseOrderStatus = (typeof PURCHASE_ORDER_STATUSES)[number];

export const PURCHASE_ORDER_TRANSITIONS: Record<PurchaseOrderStatus, PurchaseOrderStatus[]> = {
  DRAFT: ['PENDING_APPROVAL', 'CANCELLED'],
  PENDING_APPROVAL: ['APPROVED', 'REJECTED', 'CANCELLED'],
  APPROVED: ['SENT', 'CANCELLED'],
  SENT: ['PARTIALLY_DELIVERED', 'DELIVERED', 'CLOSED'],
  PARTIALLY_DELIVERED: ['DELIVERED', 'CLOSED'],
  DELIVERED: ['CLOSED'],
  CLOSED: [],
  REJECTED: ['DRAFT'],
  CANCELLED: [],
};

export const DELIVERY_STATUSES = [
  'SCHEDULED',
  'IN_TRANSIT',
  'DELIVERED',
  'PARTIALLY_DELIVERED',
  'REJECTED',
  'INSPECTION_PENDING',
] as const;
export type DeliveryStatus = (typeof DELIVERY_STATUSES)[number];

export const TASK_STATUSES = ['TODO', 'IN_PROGRESS', 'REVIEW', 'DONE', 'BLOCKED', 'CANCELLED'] as const;
export const TASK_PRIORITIES = ['LOW', 'MEDIUM', 'HIGH', 'CRITICAL'] as const;
export type TaskStatus = (typeof TASK_STATUSES)[number];
export type TaskPriority = (typeof TASK_PRIORITIES)[number];

export const INCIDENT_CATEGORIES = ['safety', 'equipment', 'human', 'environmental', 'material'] as const;
export const INCIDENT_SEVERITIES = ['low', 'medium', 'high', 'critical'] as const;
export const INCIDENT_STATUSES = ['open', 'investigating', 'resolved', 'closed'] as const;
export type IncidentCategory = (typeof INCIDENT_CATEGORIES)[number];
export type IncidentSeverity = (typeof INCIDENT_SEVERITIES)[number];
export type IncidentStatus = (typeof INCIDENT_STATUSES)[number];
export const INCIDENT_TRANSITIONS: Record<string, string[]> = {
  open: ['investigating', 'resolved'],
  investigating: ['resolved', 'open'],
  resolved: ['closed', 'investigating'],
  closed: [],
};

export const NOTIFICATION_CATEGORIES = [
  'project',
  'material',
  'procurement',
  'incident',
  'task',
  'system',
  'ai',
] as const;
export type NotificationCategory = (typeof NOTIFICATION_CATEGORIES)[number];
export const NOTIFICATION_PRIORITIES = ['low', 'medium', 'high', 'urgent'] as const;

export const AUDIT_ACTIONS = [
  'CREATE',
  'READ',
  'UPDATE',
  'DELETE',
  'LOGIN',
  'LOGOUT',
  'APPROVE',
  'REJECT',
  'EXPORT',
] as const;
export const AUDIT_SEVERITIES = ['info', 'warning', 'critical'] as const;
