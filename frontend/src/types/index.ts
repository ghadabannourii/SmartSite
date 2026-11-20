// ============================================================
// SmartSite AI – Central Type Definitions
// All entity types, enums, and shared interfaces
// ============================================================

// ─── User Roles ────────────────────────────────────────────
export type UserRole =
  | 'SUPER_ADMIN'
  | 'DIRECTOR'
  | 'PROJECT_MANAGER'
  | 'SITE_MANAGER'
  | 'PROCUREMENT_MANAGER'
  | 'QHSE_MANAGER'
  | 'CLIENT';

// ─── Permissions ────────────────────────────────────────────
export type Permission =
  | 'users.read' | 'users.create' | 'users.update' | 'users.delete'
  | 'projects.read' | 'projects.create' | 'projects.update' | 'projects.delete'
  | 'employees.read' | 'employees.create' | 'employees.update' | 'employees.delete'
  | 'clients.read' | 'clients.create' | 'clients.update' | 'clients.delete'
  | 'suppliers.read' | 'suppliers.create' | 'suppliers.update' | 'suppliers.delete'
  | 'materials.read' | 'materials.create' | 'materials.update' | 'materials.delete'
  | 'materials.approve' | 'materials.receive' | 'materials.transfer'
  | 'inventory.read' | 'inventory.adjust'
  | 'orders.read' | 'orders.create' | 'orders.approve' | 'orders.cancel'
  | 'deliveries.read' | 'deliveries.receive'
  | 'tasks.read' | 'tasks.create' | 'tasks.update' | 'tasks.delete'
  | 'incidents.read' | 'incidents.create' | 'incidents.update' | 'incidents.delete'
  | 'reports.read' | 'reports.export'
  | 'audit.read'
  | 'permissions.read' | 'permissions.update'
  | 'settings.read' | 'settings.update'
  | 'ai.read' | 'ai.use'
  | 'notifications.read' | 'notifications.manage';

// ─── Permission Catalog ───────────────────────────────────────
export type PermissionGroupKey =
  | 'users' | 'permissions' | 'projects' | 'employees' | 'clients' | 'suppliers'
  | 'materials' | 'inventory' | 'orders' | 'deliveries' | 'tasks' | 'incidents'
  | 'reports' | 'audit' | 'settings' | 'ai' | 'notifications';

export interface PermissionDefinition {
  key: Permission;
  action: 'read' | 'create' | 'update' | 'delete' | 'approve' | 'receive' | 'transfer' | 'adjust' | 'cancel' | 'export' | 'manage' | 'use' | 'read_only';
  group: PermissionGroupKey;
}

/** Persisted role → permission matrix (editable from the admin Permissions screen). */
export interface RolePermissionConfig {
  role: UserRole;
  permissions: Permission[];
  updatedAt?: string;
  updatedBy?: string;
}

/** Per-user deviation from the role matrix. */
export interface UserPermissionOverride {
  userId: string;
  granted: Permission[];
  revoked: Permission[];
  updatedAt: string;
  updatedBy: string;
}

// ─── User ───────────────────────────────────────────────────
export interface User {
  id: string;
  firstName: string;
  lastName: string;
  email: string;
  phone: string;
  role: UserRole;
  status: 'active' | 'inactive' | 'suspended';
  avatar?: string;
  department?: string;
  assignedProjects: string[];
  permissions: Permission[];
  createdAt: string;
  lastLogin?: string;
  address?: string;
  jobTitle?: string;
  /** Direct client binding for CLIENT accounts (optional: can be derived from assigned projects). */
  clientId?: string;
}

// ─── Project ────────────────────────────────────────────────
export type ProjectStatus = 'planning' | 'active' | 'on-track' | 'at-risk' | 'delayed' | 'completed' | 'archived';

export interface Project {
  id: string;
  code: string;
  name: string;
  description: string;
  clientId: string;
  projectManagerId: string;
  siteManagerId: string;
  status: ProjectStatus;
  location: string;
  address: string;
  latitude?: number;
  longitude?: number;
  startDate: string;
  expectedEndDate: string;
  actualEndDate?: string;
  budget: number;
  spent: number;
  progress: number;
  teamIds: string[];
  employeeIds: string[];
  documents: string[];
  aiRiskScore: number;
  createdAt: string;
  updatedAt: string;
}

// ─── Employee ───────────────────────────────────────────────
export type EmployeeStatus = 'available' | 'assigned' | 'on-leave' | 'inactive';

export interface Employee {
  id: string;
  firstName: string;
  lastName: string;
  email: string;
  phone: string;
  position: string;
  department: string;
  skills: string[];
  certifications: string[];
  status: EmployeeStatus;
  availability: boolean;
  projectIds: string[];
  teamId?: string;
  hireDate: string;
  salary?: number;
  avatar?: string;
  address?: string;
  emergencyContact?: string;
  createdAt: string;
}

// ─── Team ───────────────────────────────────────────────────
export interface Team {
  id: string;
  name: string;
  leadId: string;
  projectId: string;
  memberIds: string[];
  specialty: string;
  status: 'active' | 'inactive';
  createdAt: string;
}

// ─── Client ─────────────────────────────────────────────────
export interface Client {
  id: string;
  companyName: string;
  contactPerson: string;
  email: string;
  phone: string;
  address: string;
  city: string;
  country: string;
  taxId: string;
  projectIds: string[];
  status: 'active' | 'inactive';
  notes?: string;
  createdAt: string;
}

// ─── Supplier ───────────────────────────────────────────────
export type SupplierCategory = 'concrete' | 'steel' | 'electrical' | 'plumbing' | 'equipment' | 'finishing' | 'chemicals' | 'general';

export interface Supplier {
  id: string;
  name: string;
  contactPerson: string;
  email: string;
  phone: string;
  address: string;
  city: string;
  country: string;
  taxId: string;
  category: SupplierCategory;
  categories: SupplierCategory[];
  rating: number;
  reliabilityScore: number;
  qualityScore: number;
  deliveryTime: number; // days
  paymentTerms: string;
  certifications: string[];
  status: 'active' | 'inactive' | 'suspended' | 'blacklisted';
  notes?: string;
  /** GPS coordinates for proximity sorting */
  latitude?: number;
  longitude?: number;
  /** UI-only values computed by SupplierProximitySelector (not persisted). */
  distanceKm?: number;
  durationMin?: number;
  createdAt: string;
}

// ─── Material ───────────────────────────────────────────────
export type MaterialUnit = 'kg' | 'ton' | 'm3' | 'm2' | 'm' | 'unit' | 'liter' | 'bag' | 'roll' | 'box';
export type MaterialCategory = 'concrete' | 'steel' | 'wood' | 'electrical' | 'plumbing' | 'finishing' | 'equipment' | 'safety' | 'chemicals';

export interface Material {
  id: string;
  code: string;
  name: string;
  description: string;
  category: MaterialCategory;
  unit: MaterialUnit;
  unitPrice: number;
  currentStock: number;
  reservedStock: number;
  minimumStock: number;
  maximumStock: number;
  supplierId: string;
  warehouseId: string;
  specifications?: string;
  expirationDate?: string;
  createdAt: string;
  updatedAt: string;
}

// ─── Warehouse ──────────────────────────────────────────────
export interface Warehouse {
  id: string;
  name: string;
  location: string;
  address: string;
  latitude?: number;
  longitude?: number;
  capacity: number;
  currentUsage: number;
  projectId?: string;
  managerId?: string;
  status: 'active' | 'inactive' | 'full';
  createdAt: string;
}

// ─── Stock Movement ─────────────────────────────────────────
export type MovementType = 'IN' | 'OUT' | 'TRANSFER' | 'RETURN' | 'DAMAGE' | 'ADJUSTMENT' | 'RESERVE' | 'RELEASE';

export interface StockMovement {
  id: string;
  materialId: string;
  movementType: MovementType;
  quantity: number;
  previousStock: number;
  newStock: number;
  warehouseId: string;
  destinationWarehouseId?: string;
  projectId?: string;
  taskId?: string;
  userId: string;
  reason: string;
  reference?: string;
  createdAt: string;
}

// ─── Material Request ───────────────────────────────────────
export type MaterialRequestStatus =
  | 'DRAFT' | 'SUBMITTED' | 'APPROVED' | 'REJECTED'
  | 'PROCUREMENT' | 'PURCHASE_ORDER' | 'DELIVERY'
  | 'QUALITY_INSPECTION' | 'STOCK_UPDATE' | 'ALLOCATED'
  | 'CONSUMED' | 'CLOSED' | 'CANCELLED';

export interface MaterialRequestItem {
  materialId: string;
  quantity: number;
  notes?: string;
}

export interface MaterialRequest {
  id: string;
  reference: string;
  projectId: string;
  requestedById: string;
  status: MaterialRequestStatus;
  items: MaterialRequestItem[];
  requiredDate: string;
  justification: string;
  approvedById?: string;
  approvedAt?: string;
  rejectionReason?: string;
  purchaseOrderId?: string;
  createdAt: string;
  updatedAt: string;
}

// ─── Purchase Order ─────────────────────────────────────────
export type PurchaseOrderStatus = 'DRAFT' | 'PENDING_APPROVAL' | 'APPROVED' | 'REJECTED' | 'SENT' | 'PARTIALLY_DELIVERED' | 'DELIVERED' | 'CLOSED' | 'CANCELLED';

export interface PurchaseOrderItem {
  materialId: string;
  quantity: number;
  unitPrice: number;
  totalPrice: number;
  deliveredQuantity: number;
}

export interface PurchaseOrder {
  id: string;
  reference: string;
  supplierId: string;
  materialRequestId?: string;
  projectId?: string;
  status: PurchaseOrderStatus;
  items: PurchaseOrderItem[];
  subtotal: number;
  taxRate: number;
  taxAmount: number;
  totalAmount: number;
  expectedDeliveryDate: string;
  actualDeliveryDate?: string;
  approvedById?: string;
  approvedAt?: string;
  notes?: string;
  createdAt: string;
  updatedAt: string;
}

// ─── Delivery ───────────────────────────────────────────────
export type DeliveryStatus = 'SCHEDULED' | 'IN_TRANSIT' | 'DELIVERED' | 'PARTIALLY_DELIVERED' | 'REJECTED' | 'INSPECTION_PENDING';

export interface DeliveryItem {
  materialId: string;
  orderedQuantity: number;
  deliveredQuantity: number;
  acceptedQuantity: number;
  rejectedQuantity: number;
  damagedQuantity: number;
}

export interface Delivery {
  id: string;
  reference: string;
  purchaseOrderId: string;
  supplierId: string;
  warehouseId: string;
  status: DeliveryStatus;
  items: DeliveryItem[];
  deliveryDate: string;
  receivedById?: string;
  inspectedById?: string;
  notes?: string;
  createdAt: string;
}

// ─── Task ───────────────────────────────────────────────────
export type TaskStatus = 'TODO' | 'IN_PROGRESS' | 'REVIEW' | 'DONE' | 'BLOCKED' | 'CANCELLED';
export type TaskPriority = 'LOW' | 'MEDIUM' | 'HIGH' | 'CRITICAL';

export interface Task {
  id: string;
  title: string;
  description: string;
  projectId: string;
  parentTaskId?: string;
  status: TaskStatus;
  priority: TaskPriority;
  assigneeIds: string[];
  teamId?: string;
  startDate: string;
  dueDate: string;
  completedAt?: string;
  progress: number;
  dependencies: string[];
  tags: string[];
  comments: TaskComment[];
  createdAt: string;
  updatedAt: string;
}

export interface TaskComment {
  id: string;
  taskId: string;
  userId: string;
  content: string;
  createdAt: string;
}

// ─── Incident ───────────────────────────────────────────────
export type IncidentCategory = 'safety' | 'equipment' | 'human' | 'environmental' | 'material';
export type IncidentSeverity = 'low' | 'medium' | 'high' | 'critical';
export type IncidentStatus = 'open' | 'investigating' | 'resolved' | 'closed';

export interface CorrectiveAction {
  id: string;
  description: string;
  assignedToId: string;
  dueDate: string;
  status: 'pending' | 'in_progress' | 'completed';
  completedAt?: string;
}

export interface Incident {
  id: string;
  reference: string;
  title: string;
  description: string;
  category: IncidentCategory;
  severity: IncidentSeverity;
  status: IncidentStatus;
  projectId: string;
  location: string;
  reportedById: string;
  reportedAt: string;
  injuryCount: number;
  damageEstimate?: number;
  correctiveActions: CorrectiveAction[];
  photos: string[];
  createdAt: string;
  updatedAt: string;
}

// ─── Notification ────────────────────────────────────────────
export type NotificationPriority = 'low' | 'medium' | 'high' | 'urgent';
export type NotificationCategory = 'project' | 'material' | 'procurement' | 'incident' | 'task' | 'system' | 'ai' | 'quality' | 'security' | 'stock';

export interface Notification {
  id: string;
  title: string;
  message: string;
  category: NotificationCategory;
  priority: NotificationPriority;
  read: boolean;
  userId: string;
  link?: string;
  createdAt: string;
}

// ─── Audit Log ──────────────────────────────────────────────
export type AuditAction = 'CREATE' | 'READ' | 'UPDATE' | 'DELETE' | 'LOGIN' | 'LOGOUT' | 'APPROVE'
  | 'REJECT' | 'EXPORT' | 'RECEIVE' | 'TRANSFER' | 'ADJUST' | 'CANCEL' | 'ASSIGN' | 'VALIDATE';

export interface AuditLog {
  id: string;
  userId: string;
  action: AuditAction;
  module: string;
  resourceId?: string;
  resourceType?: string;
  description: string;
  /** Optional at call sites: the audit service fills in the demo source. */
  ipAddress?: string;
  before?: Record<string, unknown>;
  after?: Record<string, unknown>;
  severity: 'info' | 'warning' | 'critical';
  createdAt: string;
}

// ─── AI Conversation ─────────────────────────────────────────
export type MessageRole = 'user' | 'assistant' | 'system';
export type ToolCallStatus = 'pending' | 'running' | 'success' | 'error';

export interface ToolCall {
  id: string;
  name: string;
  parameters: Record<string, unknown>;
  status: ToolCallStatus;
  result?: unknown;
  executionTime?: number;
}

export interface Message {
  id: string;
  role: MessageRole;
  content: string;
  toolCalls?: ToolCall[];
  sources?: { title: string; url: string; relevance: number }[];
  createdAt: string;
}

export interface Conversation {
  id: string;
  title: string;
  messages: Message[];
  userId: string;
  createdAt: string;
  updatedAt: string;
}

// ─── RAG Document ─────────────────────────────────────────────
export type DocumentStatus = 'UPLOADED' | 'PROCESSING' | 'CHUNKING' | 'EMBEDDING' | 'INDEXED' | 'FAILED';

export interface RagDocument {
  id: string;
  name: string;
  type: string;
  size: number;
  status: DocumentStatus;
  chunks?: number;
  tokens?: number;
  projectId?: string;
  uploadedById: string;
  uploadedAt: string;
  indexedAt?: string;
  error?: string;
}

// ─── AI Prediction ─────────────────────────────────────────────
export type PredictionType = 'stockout' | 'delay' | 'budget_overrun' | 'material_forecast' | 'supplier_performance' | 'risk_score' | 'anomaly';

export interface AIPrediction {
  id: string;
  type: PredictionType;
  title: string;
  description: string;
  confidence: number;
  prediction: string;
  factors: string[];
  recommendation: string;
  resourceId?: string;
  resourceType?: string;
  predictedAt: string;
  modelVersion: string;
  trend: 'up' | 'down' | 'stable';
}

// ─── Computer Vision ─────────────────────────────────────────
export type CVAnalysisStatus = 'pending' | 'processing' | 'completed' | 'failed';

export interface CVDetection {
  label: string;
  confidence: number;
  bbox?: [number, number, number, number];
}

export interface CVAnalysis {
  id: string;
  imageUrl: string;
  imageName: string;
  projectId?: string;
  status: CVAnalysisStatus;
  detections: CVDetection[];
  safetyScore: number;
  analysisType: 'ppe' | 'site_safety' | 'progress' | 'defect';
  uploadedById: string;
  uploadedAt: string;
  analyzedAt?: string;
  notes?: string;
}

// ─── Progress Update ─────────────────────────────────────────
export interface ProgressUpdate {
  id: string;
  projectId: string;
  taskId?: string;
  reportedById: string;
  progressPercent: number;
  description: string;
  photos: string[];
  reportDate: string;
  validated: boolean;
  validatedById?: string;
  createdAt: string;
}

// ─── Pagination / API helpers ────────────────────────────────
export interface PaginatedResult<T> {
  data: T[];
  total: number;
  page: number;
  pageSize: number;
  totalPages: number;
}

export interface ApiResponse<T> {
  data: T;
  success: boolean;
  message?: string;
}
