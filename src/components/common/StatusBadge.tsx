import { cn } from '@/lib/utils';

type StatusVariant =
  | 'active' | 'inactive' | 'suspended'
  | 'on-track' | 'at-risk' | 'delayed' | 'completed' | 'planning' | 'archived'
  | 'available' | 'assigned' | 'on-leave'
  | 'open' | 'investigating' | 'resolved' | 'closed'
  | 'DRAFT' | 'SUBMITTED' | 'APPROVED' | 'REJECTED' | 'PROCUREMENT'
  | 'PURCHASE_ORDER' | 'DELIVERY' | 'QUALITY_INSPECTION' | 'STOCK_UPDATE'
  | 'ALLOCATED' | 'CONSUMED' | 'CLOSED'
  | 'PENDING_APPROVAL' | 'SENT' | 'PARTIALLY_DELIVERED' | 'DELIVERED' | 'CANCELLED'
  | 'SCHEDULED' | 'IN_TRANSIT' | 'INSPECTION_PENDING'
  | 'TODO' | 'IN_PROGRESS' | 'REVIEW' | 'DONE' | 'BLOCKED'
  | 'low' | 'medium' | 'high' | 'critical' | 'urgent'
  | 'UPLOADED' | 'PROCESSING' | 'CHUNKING' | 'EMBEDDING' | 'INDEXED' | 'FAILED'
  | string;

const VARIANT_STYLES: Record<string, string> = {
  // User status
  active: 'bg-green-500/10 text-green-400 border-green-500/20',
  inactive: 'bg-muted/50 text-muted-foreground border-border',
  suspended: 'bg-red-500/10 text-red-400 border-red-500/20',
  // Project status
  'on-track': 'bg-green-500/10 text-green-400 border-green-500/20',
  'at-risk': 'bg-orange-500/10 text-orange-400 border-orange-500/20',
  delayed: 'bg-red-500/10 text-red-400 border-red-500/20',
  completed: 'bg-cyan-500/10 text-cyan-400 border-cyan-500/20',
  planning: 'bg-purple-500/10 text-purple-400 border-purple-500/20',
  archived: 'bg-muted/50 text-muted-foreground border-border',
  // Employee status
  available: 'bg-green-500/10 text-green-400 border-green-500/20',
  assigned: 'bg-blue-500/10 text-blue-400 border-blue-500/20',
  'on-leave': 'bg-yellow-500/10 text-yellow-400 border-yellow-500/20',
  // Incident status
  open: 'bg-red-500/10 text-red-400 border-red-500/20',
  investigating: 'bg-orange-500/10 text-orange-400 border-orange-500/20',
  resolved: 'bg-green-500/10 text-green-400 border-green-500/20',
  closed: 'bg-muted/50 text-muted-foreground border-border',
  // Material request status
  DRAFT: 'bg-muted/50 text-muted-foreground border-border',
  SUBMITTED: 'bg-blue-500/10 text-blue-400 border-blue-500/20',
  APPROVED: 'bg-green-500/10 text-green-400 border-green-500/20',
  REJECTED: 'bg-red-500/10 text-red-400 border-red-500/20',
  PROCUREMENT: 'bg-purple-500/10 text-purple-400 border-purple-500/20',
  PURCHASE_ORDER: 'bg-cyan-500/10 text-cyan-400 border-cyan-500/20',
  DELIVERY: 'bg-orange-500/10 text-orange-400 border-orange-500/20',
  QUALITY_INSPECTION: 'bg-yellow-500/10 text-yellow-400 border-yellow-500/20',
  STOCK_UPDATE: 'bg-teal-500/10 text-teal-400 border-teal-500/20',
  ALLOCATED: 'bg-indigo-500/10 text-indigo-400 border-indigo-500/20',
  CONSUMED: 'bg-muted/50 text-muted-foreground border-border',
  CLOSED: 'bg-muted/50 text-muted-foreground border-border',
  // PO status
  PENDING_APPROVAL: 'bg-yellow-500/10 text-yellow-400 border-yellow-500/20',
  SENT: 'bg-blue-500/10 text-blue-400 border-blue-500/20',
  PARTIALLY_DELIVERED: 'bg-orange-500/10 text-orange-400 border-orange-500/20',
  DELIVERED: 'bg-green-500/10 text-green-400 border-green-500/20',
  CANCELLED: 'bg-red-500/10 text-red-400 border-red-500/20',
  // Delivery status
  SCHEDULED: 'bg-blue-500/10 text-blue-400 border-blue-500/20',
  IN_TRANSIT: 'bg-cyan-500/10 text-cyan-400 border-cyan-500/20',
  INSPECTION_PENDING: 'bg-yellow-500/10 text-yellow-400 border-yellow-500/20',
  // Task status
  TODO: 'bg-muted/50 text-muted-foreground border-border',
  IN_PROGRESS: 'bg-blue-500/10 text-blue-400 border-blue-500/20',
  REVIEW: 'bg-purple-500/10 text-purple-400 border-purple-500/20',
  DONE: 'bg-green-500/10 text-green-400 border-green-500/20',
  BLOCKED: 'bg-red-500/10 text-red-400 border-red-500/20',
  // Severity
  low: 'bg-muted/50 text-muted-foreground border-border',
  medium: 'bg-yellow-500/10 text-yellow-400 border-yellow-500/20',
  high: 'bg-orange-500/10 text-orange-400 border-orange-500/20',
  critical: 'bg-red-500/10 text-red-400 border-red-500/20',
  urgent: 'bg-red-500/15 text-red-300 border-red-500/30',
  // RAG status
  UPLOADED: 'bg-blue-500/10 text-blue-400 border-blue-500/20',
  PROCESSING: 'bg-yellow-500/10 text-yellow-400 border-yellow-500/20',
  CHUNKING: 'bg-orange-500/10 text-orange-400 border-orange-500/20',
  EMBEDDING: 'bg-purple-500/10 text-purple-400 border-purple-500/20',
  INDEXED: 'bg-green-500/10 text-green-400 border-green-500/20',
  FAILED: 'bg-red-500/10 text-red-400 border-red-500/20',
};

const LABEL_MAP: Record<string, string> = {
  'on-track': 'En cours',
  'at-risk': 'À risque',
  delayed: 'En retard',
  completed: 'Terminé',
  planning: 'Planification',
  archived: 'Archivé',
  active: 'Actif',
  inactive: 'Inactif',
  suspended: 'Suspendu',
  available: 'Disponible',
  assigned: 'Assigné',
  'on-leave': 'En congé',
  open: 'Ouvert',
  investigating: 'Investigation',
  resolved: 'Résolu',
  closed: 'Clôturé',
  DRAFT: 'Brouillon',
  SUBMITTED: 'Soumis',
  APPROVED: 'Approuvé',
  REJECTED: 'Rejeté',
  PROCUREMENT: 'Achats',
  PURCHASE_ORDER: 'Bon commande',
  DELIVERY: 'Livraison',
  QUALITY_INSPECTION: 'Inspection',
  STOCK_UPDATE: 'Stock MàJ',
  ALLOCATED: 'Alloué',
  CONSUMED: 'Consommé',
  CLOSED: 'Clôturé',
  PENDING_APPROVAL: 'En approbation',
  SENT: 'Envoyé',
  PARTIALLY_DELIVERED: 'Livraison partielle',
  DELIVERED: 'Livré',
  CANCELLED: 'Annulé',
  SCHEDULED: 'Planifiée',
  IN_TRANSIT: 'En transit',
  INSPECTION_PENDING: 'Inspection en attente',
  TODO: 'À faire',
  IN_PROGRESS: 'En cours',
  REVIEW: 'En revue',
  DONE: 'Terminé',
  BLOCKED: 'Bloqué',
  low: 'Faible',
  medium: 'Moyen',
  high: 'Élevé',
  critical: 'Critique',
  urgent: 'Urgent',
  UPLOADED: 'Téléchargé',
  PROCESSING: 'Traitement',
  CHUNKING: 'Découpage',
  EMBEDDING: 'Vectorisation',
  INDEXED: 'Indexé',
  FAILED: 'Échoué',
};

interface StatusBadgeProps {
  status: StatusVariant;
  label?: string;
  size?: 'sm' | 'md';
  className?: string;
}

export function StatusBadge({ status, label, size = 'md', className }: StatusBadgeProps) {
  const style = VARIANT_STYLES[status] ?? 'bg-muted/50 text-muted-foreground border-border';
  const displayLabel = label ?? LABEL_MAP[status] ?? status;

  return (
    <span className={cn(
      'inline-flex items-center rounded-full border font-medium',
      size === 'sm' ? 'px-1.5 py-0.5 text-[10px]' : 'px-2.5 py-0.5 text-xs',
      style,
      className
    )}>
      {displayLabel}
    </span>
  );
}
