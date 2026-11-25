import { useState, useEffect, useMemo } from 'react';
import {
  ShoppingCart, Plus, CheckCircle, Clock, DollarSign, Truck, FileText, Trash2,
  PackageCheck, Scale, ArrowUpDown, X,
} from 'lucide-react';
import { z } from 'zod';
import DashboardLayout from '@/components/dashboard/DashboardLayout';
import { PageHeader } from '@/components/common/PageHeader';
import { StatCard } from '@/components/common/StatCard';
import { SearchFilter } from '@/components/common/SearchFilter';
import { StatusBadge } from '@/components/common/StatusBadge';
import { DataTable, type Column } from '@/components/common/DataTable';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { ConfirmDialog } from '@/components/common/ConfirmDialog';
import { Field, FieldGrid, FormActions, SelectInput, TextArea, TextInput } from '@/components/common/FormFields';
import { Can } from '@/components/common/PermissionGate';
import { procurementService } from '@/services/procurement.service';
import type { DeliveryWithReceipts } from '@/services/procurement.service';
import { availableStock, materialsService } from '@/services/materials.service';
import { isSupplierEligible, suppliersService } from '@/services/suppliers.service';
import { SupplierProximitySelector } from '@/components/common/SupplierProximitySelector';
import { projectsService } from '@/services/projects.service';
import { isApiMode } from '@/lib/auth-config';
import { useAuthStore } from '@/stores/auth-store';
import type {
  PurchaseOrder, Delivery, MaterialRequest, MaterialRequestStatus, Material, Supplier, Project,
  PurchaseOrderItem, Permission,
} from '@/types';
import { toast } from 'sonner';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from '@/components/ui/dialog';

const PO_STATUS_LABELS: Record<string, string> = {
  DRAFT: 'Brouillon', PENDING_APPROVAL: 'En approbation', APPROVED: 'Approuvé', SENT: 'Envoyé',
  PARTIALLY_DELIVERED: 'Livraison partielle', DELIVERED: 'Livré', CLOSED: 'Clôturé',
  REJECTED: 'Rejeté', CANCELLED: 'Annulé',
};

const EMPTY_STATS = { totalOrders: 0, pendingApproval: 0, totalValue: 0, delivered: 0 };

/** Single "next step" per request status; SUBMITTED is handled explicitly (approve/reject). */
const REQ_NEXT: Partial<Record<MaterialRequestStatus, { status: MaterialRequestStatus; label: string; permission: Permission }>> = {
  DRAFT: { status: 'SUBMITTED', label: 'Soumettre', permission: 'orders.create' },
  PURCHASE_ORDER: { status: 'DELIVERY', label: 'En livraison', permission: 'deliveries.receive' },
  DELIVERY: { status: 'QUALITY_INSPECTION', label: 'Contrôle qualité', permission: 'materials.receive' },
  QUALITY_INSPECTION: { status: 'STOCK_UPDATE', label: 'Mise en stock', permission: 'materials.receive' },
  STOCK_UPDATE: { status: 'ALLOCATED', label: 'Allouer', permission: 'materials.update' },
  ALLOCATED: { status: 'CONSUMED', label: 'Consommer', permission: 'materials.update' },
  CONSUMED: { status: 'CLOSED', label: 'Clôturer', permission: 'orders.create' },
};
const REQ_STATUS_LABELS: Record<string, string> = {
  DRAFT: 'Brouillon', SUBMITTED: 'Soumise', APPROVED: 'Approuvée', REJECTED: 'Rejetée',
  PROCUREMENT: 'En achat', PURCHASE_ORDER: 'Bon de commande', DELIVERY: 'Livraison',
  QUALITY_INSPECTION: 'Contrôle qualité', STOCK_UPDATE: 'Stock', ALLOCATED: 'Allouée',
  CONSUMED: 'Consommée', CLOSED: 'Clôturée',
};

const poSchema = z.object({
  supplierId: z.string().min(1, 'Sélectionnez un fournisseur'),
  projectId: z.string().min(1, 'Sélectionnez un projet'),
  expectedDeliveryDate: z.string().min(1, 'Date de livraison requise'),
  status: z.enum(['DRAFT', 'PENDING_APPROVAL']),
  taxRate: z.coerce.number().min(0, 'TVA ≥ 0').max(100, 'TVA ≤ 100'),
  notes: z.string().optional(),
});

interface LineDraft { materialId: string; quantity: number; unitPrice: number; }
interface PODraft {
  supplierId: string; projectId: string; expectedDeliveryDate: string;
  status: 'DRAFT' | 'PENDING_APPROVAL'; taxRate: number; notes: string; lines: LineDraft[];
  /** Set when the PO is created from an approved material request. */
  requestId?: string;
  /** Demo keeps its direct transition; API mode must first reach PROCUREMENT. */
  requestStatus?: MaterialRequestStatus;
}

const EMPTY_DRAFT: PODraft = {
  supplierId: '', projectId: '', expectedDeliveryDate: '', status: 'DRAFT', taxRate: 19, notes: '',
  lines: [{ materialId: '', quantity: 1, unitPrice: 0 }],
};

// ─── Create / convert Purchase Order dialog ───────────────────
function CreatePODialog({ open, onOpenChange, initial, suppliers, projects, materials, onCreated }: {
  open: boolean;
  onOpenChange: (o: boolean) => void;
  initial: PODraft;
  suppliers: Supplier[];
  projects: Project[];
  materials: Material[];
  onCreated: (po: PurchaseOrder, requestId?: string) => void;
}) {
  const [draft, setDraft] = useState<PODraft>(initial);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [saving, setSaving] = useState(false);

  useEffect(() => { if (open) { setDraft(initial); setErrors({}); } }, [open, initial]);

  const set = <K extends keyof PODraft>(key: K, value: PODraft[K]) => {
    setDraft(d => ({ ...d, [key]: value }));
    setErrors(e => ({ ...e, [key]: undefined }));
  };  const setLine = (i: number, patch: Partial<LineDraft>) => {
    setDraft(d => ({ ...d, lines: d.lines.map((l, idx) => idx === i ? { ...l, ...patch } : l) }));
    setErrors(e => ({ ...e, lines: undefined }));
  };
  const addLine = () => setDraft(d => ({ ...d, lines: [...d.lines, { materialId: '', quantity: 1, unitPrice: 0 }] }));
  const removeLine = (i: number) => setDraft(d => ({ ...d, lines: d.lines.filter((_, idx) => idx !== i) }));

  const totals = useMemo(() => {
    const subtotal = draft.lines.reduce((s, l) => s + l.quantity * l.unitPrice, 0);
    const taxAmount = subtotal * (draft.taxRate / 100);
    return { subtotal, taxAmount, total: subtotal + taxAmount };
  }, [draft.lines, draft.taxRate]);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    const parsed = poSchema.safeParse(draft);
    const mapped: Record<string, string> = {};
    if (!parsed.success) parsed.error.issues.forEach(i => { mapped[String(i.path[0])] = i.message; });
    const validLines = draft.lines.filter(l => l.materialId && l.quantity > 0 && l.unitPrice >= 0);
    if (validLines.length === 0) mapped.lines = 'Ajoutez au moins une ligne (matériau + quantité)';
    if (Object.keys(mapped).length) { setErrors(mapped); toast.error('Corrigez les champs signalés'); return; }

    setSaving(true);
    try {
      // In API mode the backend links/locks the request when it reaches
      // PROCUREMENT, so an APPROVED request needs this explicit first step.
      // Demo keeps its single direct PURCHASE_ORDER transition after creation.
      if (isApiMode() && draft.requestId && draft.requestStatus === 'APPROVED') {
        await materialsService.transitionRequest(draft.requestId, 'PROCUREMENT');
      }
      const items: PurchaseOrderItem[] = validLines.map(l => ({
        materialId: l.materialId, quantity: l.quantity, unitPrice: l.unitPrice,
        totalPrice: l.quantity * l.unitPrice, deliveredQuantity: 0,
      }));
      const subtotal = items.reduce((s, i) => s + i.totalPrice, 0);
      const taxAmount = subtotal * (draft.taxRate / 100);
      // Demo generates the reference locally; the API backend owns it.
      const po = await procurementService.createPO({
        reference: '',
        supplierId: draft.supplierId,
        projectId: draft.projectId,
        status: draft.status,
        items, subtotal, taxRate: draft.taxRate, taxAmount, totalAmount: subtotal + taxAmount,
        expectedDeliveryDate: draft.expectedDeliveryDate,
        notes: draft.notes || undefined,
        materialRequestId: draft.requestId,
      });
      onCreated(po, draft.requestId);
    } catch (error: unknown) {
      toast.error(error instanceof Error ? error.message : 'Création impossible');
    } finally {
      setSaving(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-2xl max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>Créer un bon de commande</DialogTitle>
          <DialogDescription>Fournisseur, projet et lignes de matériaux avec calcul automatique HT/TVA/TTC.</DialogDescription>
        </DialogHeader>
        <form onSubmit={submit} className="space-y-4">
          <FieldGrid>
            <Field label="Fournisseur" required error={errors.supplierId}>
              <SelectInput
                value={draft.supplierId} onChange={e => set('supplierId', e.target.value)} placeholder="Choisir…"
                options={suppliers.filter(isSupplierEligible).map(s => ({ value: s.id, label: s.name.split('–')[0].trim() }))}
                invalid={!!errors.supplierId}
              />
            </Field>
            <Field label="Projet" required error={errors.projectId}>
              <SelectInput
                value={draft.projectId} onChange={e => set('projectId', e.target.value)} placeholder="Choisir…"
                options={projects.map(p => ({ value: p.id, label: p.name }))} invalid={!!errors.projectId}
              />
            </Field>
            <Field label="Livraison prévue" required error={errors.expectedDeliveryDate}>
              <TextInput type="date" value={draft.expectedDeliveryDate} onChange={e => set('expectedDeliveryDate', e.target.value)} invalid={!!errors.expectedDeliveryDate} />
            </Field>
            <Field label="Statut initial" required>
              <SelectInput
                value={draft.status} onChange={e => set('status', e.target.value as 'DRAFT' | 'PENDING_APPROVAL')}
                options={[{ value: 'DRAFT', label: 'Brouillon' }, { value: 'PENDING_APPROVAL', label: 'En approbation' }]}
              />
            </Field>
          </FieldGrid>

          {/* Supplier proximity selector with map */}
          {draft.supplierId && (
            <div className="mt-1">
              <SupplierProximitySelector
                suppliers={suppliers.filter(isSupplierEligible)}
                siteLat={projects.find(p => p.id === draft.projectId)?.latitude}
                siteLng={projects.find(p => p.id === draft.projectId)?.longitude}
                siteName={projects.find(p => p.id === draft.projectId)?.name ?? 'Chantier'}
                selectedSupplierId={draft.supplierId}
                onSelect={supplierId => set('supplierId', supplierId)}
                quantity={draft.lines.reduce((s, l) => s + l.quantity, 0)}
              />
            </div>
          )}

          <div>
            <div className="flex items-center justify-between mb-2">
              <label className="text-xs font-medium text-muted-foreground uppercase tracking-wide">Lignes de commande <span className="text-primary">*</span></label>
              <button type="button" onClick={addLine} className="flex items-center gap-1 text-xs text-primary hover:underline"><Plus className="w-3.5 h-3.5" /> Ajouter</button>
            </div>
            {errors.lines && <p className="text-[11px] text-destructive mb-1">{errors.lines}</p>}
            <div className="space-y-2">
              {draft.lines.map((line, i) => (
                <div key={i} className="grid grid-cols-[1fr_90px_110px_32px] gap-2 items-center">
                  <SelectInput
                    value={line.materialId} placeholder="Matériau…"
                    onChange={e => {
                      const mat = materials.find(m => m.id === e.target.value);
                      setLine(i, { materialId: e.target.value, unitPrice: mat ? mat.unitPrice : line.unitPrice });
                    }}
                    options={materials.map(m => ({ value: m.id, label: `${m.name} (${m.unit})` }))}
                  />
                  <TextInput type="number" min={0} step="any" value={line.quantity} onChange={e => setLine(i, { quantity: Number(e.target.value) })} placeholder="Qté"
                    title={(() => { const mat = materials.find(m => m.id === line.materialId); return mat ? `Stock disponible : ${availableStock(mat)} ${mat.unit}` : ''; })()} />
                  <TextInput type="number" min={0} step="any" value={line.unitPrice} onChange={e => setLine(i, { unitPrice: Number(e.target.value) })} placeholder="PU HT" />
                  <button type="button" onClick={() => removeLine(i)} disabled={draft.lines.length === 1}
                    className="h-9 rounded-xl border border-border flex items-center justify-center text-muted-foreground hover:text-destructive disabled:opacity-40">
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              ))}
            </div>
          </div>

          <FieldGrid>
            <Field label="TVA (%)"><TextInput type="number" min={0} max={100} value={draft.taxRate} onChange={e => set('taxRate', Number(e.target.value))} /></Field>
            <Field label="Notes"><TextInput value={draft.notes} onChange={e => set('notes', e.target.value)} placeholder="Commentaire interne" /></Field>
          </FieldGrid>

          <div className="glass-card p-3 space-y-1 text-sm">
            <div className="flex justify-between"><span className="text-muted-foreground">Total HT</span><span>{totals.subtotal.toLocaleString('fr-FR', { minimumFractionDigits: 2 })} DT</span></div>
            <div className="flex justify-between"><span className="text-muted-foreground">TVA ({draft.taxRate}%)</span><span>{totals.taxAmount.toLocaleString('fr-FR', { minimumFractionDigits: 2 })} DT</span></div>
            <div className="flex justify-between font-bold border-t border-border pt-1"><span>Total TTC</span><span className="text-primary">{totals.total.toLocaleString('fr-FR', { minimumFractionDigits: 2 })} DT</span></div>
          </div>

          <FormActions onCancel={() => onOpenChange(false)} submitting={saving} submitLabel="Créer le bon de commande" />
        </form>
      </DialogContent>
    </Dialog>
  );
}

// ─── Delivery reception dialog ────────────────────────────────
type ReceiveQtyKey = 'received' | 'accepted' | 'rejected' | 'damaged';
interface ReceiveRow {
  materialId: string;
  received: number;
  accepted: number;
  rejected: number;
  damaged: number;
  remaining: number;
}

export function ReceiveDialog({ delivery, materials, onClose, onDone }: {
  delivery: DeliveryWithReceipts | null;
  materials: Material[];
  onClose: () => void;
  onDone: () => void;
}) {
  const userId = useAuthStore(s => s.user?.id ?? 'u5');
  const [rows, setRows] = useState<ReceiveRow[]>([]);
  const [notes, setNotes] = useState('');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!delivery) return;
    setRows(delivery.items.map(i => {
      // API: `deliveredQuantity` is the quantity expected on this delivery,
      // not an already-accepted total. Demo: it is the cumulated receipt.
      const remaining = isApiMode()
        ? Math.max(0, i.deliveredQuantity ?? 0)
        : Math.max(0, i.orderedQuantity - (i.deliveredQuantity ?? 0));
      return { materialId: i.materialId, received: remaining, accepted: remaining, rejected: 0, damaged: 0, remaining };
    }));
    setNotes('');
  }, [delivery]);

  if (!delivery) return null;
  const name = (id: string) => materials.find(m => m.id === id)?.name ?? id;
  const patch = (index: number, key: ReceiveQtyKey, value: number) => {
    setRows(current => current.map((row, i) => (i === index ? { ...row, [key]: Math.max(0, value) } : row)));
  };

  const submit = async () => {
    const invalid = rows.find(r => r.received > r.remaining || r.accepted + r.rejected + r.damaged !== r.received);
    if (invalid) {
      toast.error('Vérifiez les quantités : reçu ≤ restant et reçu = accepté + rejeté + endommagé.');
      return;
    }
    if (!rows.some(r => r.received > 0)) {
      toast.error('Saisissez au moins une quantité reçue.');
      return;
    }
    setSaving(true);
    try {
      // Quantities are incremental for this receipt; the service recomputes cumulated values.
      const items: Delivery['items'] = delivery.items.map((it, idx) => {
        const row = rows[idx];
        return {
          ...it,
          deliveredQuantity: row.received,
          acceptedQuantity: row.accepted,
          rejectedQuantity: row.rejected,
          damagedQuantity: row.damaged,
        };
      });
      const saved = await procurementService.receiveDelivery(delivery.id, userId, items, notes || undefined);
      toast.success(
        `Réception ${saved.status === 'PARTIALLY_DELIVERED' ? 'partielle' : 'complète'} enregistrée pour ${delivery.reference}.`,
      );
      onDone();
      onClose();
    } catch (error: unknown) {
      toast.error(error instanceof Error ? error.message : 'Réception impossible');
    } finally {
      setSaving(false);
    }
  };

  const qtyFields: Array<[ReceiveQtyKey, string]> = [
    ['received', 'Reçu'], ['accepted', 'Accepté'], ['rejected', 'Rejeté'], ['damaged', 'Endommagé'],
  ];

  return (
    <Dialog open={!!delivery} onOpenChange={o => !o && onClose()}>
      <DialogContent className="max-w-2xl max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>Réceptionner la livraison {delivery.reference}</DialogTitle>
          <DialogDescription>
            Saisissez les quantités de cette réception. Seules les quantités acceptées créditent le stock ; les quantités rejetées/endommagées sont tracées.
          </DialogDescription>
        </DialogHeader>
        {/* FormActions renders type="submit": without this form the button is inert. */}
        <form onSubmit={(event) => { event.preventDefault(); void submit(); }} className="space-y-3">
          {(delivery.receipts?.length ?? 0) > 0 && (
            <p className="text-[11px] text-muted-foreground">
              {delivery.receipts?.length} réception(s) déjà enregistrée(s) · reste {rows.reduce((s, r) => s + r.remaining, 0)} unité(s) à recevoir.
            </p>
          )}
          {isApiMode() && (delivery.receipts?.length ?? 0) === 0 && (
            <p className="text-[11px] text-muted-foreground">
              Historique des réceptions indisponible via l’API (aucun endpoint dédié).
            </p>
          )}
          {delivery.items.map((it, idx) => {
            const row = rows[idx];
            const expected = it.deliveredQuantity ?? 0;
            return (
              <div key={it.materialId} className="rounded-xl border border-border p-3 space-y-2">
                <div className="flex items-center justify-between gap-2 flex-wrap">
                  <span className="text-sm font-medium">{name(it.materialId)}</span>
                  <span className="text-xs text-muted-foreground">
                    {isApiMode()
                      ? `À réceptionner : ${row?.remaining ?? 0} · Attendu : ${expected}`
                      : `Commandé : ${it.orderedQuantity} · Déjà reçu : ${expected} · Restant : ${row?.remaining ?? 0}`}
                  </span>
                </div>
                {row && (
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                    {qtyFields.map(([key, label]) => (
                      <label key={key} className="text-[11px] text-muted-foreground space-y-1">
                        {label}
                        <TextInput type="number" min={0} step="any"
                          max={key === 'received' ? row.remaining : row.received}
                          value={row[key]} onChange={e => patch(idx, key, Number(e.target.value))} />
                      </label>
                    ))}
                  </div>
                )}
              </div>
            );
          })}
          <Field label="Notes de réception"><TextArea value={notes} onChange={e => setNotes(e.target.value)} rows={2} placeholder="Observations, réserves…" /></Field>
          <FormActions onCancel={onClose} submitting={saving} submitLabel="Confirmer la réception" />
        </form>
      </DialogContent>
    </Dialog>
  );
}

export default function Procurement() {
  const actor = useAuthStore(s => s.user);
  const userId = actor?.id ?? 'u5';
  const [orders, setOrders] = useState<PurchaseOrder[]>([]);
  const [deliveries, setDeliveries] = useState<DeliveryWithReceipts[]>([]);
  const [requests, setRequests] = useState<MaterialRequest[]>([]);
  const [materials, setMaterials] = useState<Material[]>([]);
  const [suppliers, setSuppliers] = useState<Supplier[]>([]);
  const [projects, setProjects] = useState<Project[]>([]);
  const [stats, setStats] = useState({ totalOrders: 0, pendingApproval: 0, totalValue: 0, delivered: 0 });
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [selectedPO, setSelectedPO] = useState<PurchaseOrder | null>(null);
  const [cancelTarget, setCancelTarget] = useState<PurchaseOrder | null>(null);
  const [approveTarget, setApproveTarget] = useState<PurchaseOrder | null>(null);
  const [rejectTarget, setRejectTarget] = useState<{ type: 'po' | 'request'; id: string; reference: string } | null>(null);
  const [rejectReason, setRejectReason] = useState('');
  const [receiveTarget, setReceiveTarget] = useState<DeliveryWithReceipts | null>(null);
  const [createOpen, setCreateOpen] = useState(false);
  const [draft, setDraft] = useState<PODraft>(EMPTY_DRAFT);

  const load = async () => {
    setLoading(true);
    try {
      const [pos, s, dels, mats, sups, projs, reqs] = await Promise.all([
        procurementService.getAllPOs().catch(() => [] as PurchaseOrder[]),
        procurementService.getPOStats().catch(() => EMPTY_STATS),
        procurementService.listDeliveries({ pageSize: 50 }).catch(() => ({
          data: [] as DeliveryWithReceipts[], total: 0, page: 1, pageSize: 50, totalPages: 0,
        })),
        materialsService.getAll().catch(() => [] as Material[]),
        suppliersService.getAll().catch(() => [] as Supplier[]),
        projectsService.getAll().catch(() => [] as Project[]),
        materialsService.listRequests({ pageSize: 50 }).catch(() => ({
          data: [] as MaterialRequest[], total: 0, page: 1, pageSize: 50, totalPages: 0,
        })),
      ]);
      setOrders(pos); setStats(s); setDeliveries(dels.data); setMaterials(mats);
      setSuppliers(sups); setProjects(projs); setRequests(reqs.data);
    } catch {
      // Defensive only: every request above already has an explicit fallback.
      setOrders([]); setStats(EMPTY_STATS); setDeliveries([]);
      setMaterials([]); setSuppliers([]); setProjects([]); setRequests([]);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => { void load(); }, []);

  const materialName = (id: string) => materials.find(m => m.id === id)?.name ?? id;
  const supplierName = (id: string) => suppliers.find(s => s.id === id)?.name.split('–')[0].trim() ?? '—';
  const projectName = (id?: string) => projects.find(p => p.id === id)?.name ?? '—';

  const openCreate = (preset?: PODraft) => { setDraft(preset ?? EMPTY_DRAFT); setCreateOpen(true); };

  const onPOCreated = async (po: PurchaseOrder, requestId?: string) => {
    try {
      // Demo still owns the post-creation transition. API mode never calls it:
      // POST /purchase-orders already links the request and moves PROCUREMENT → PURCHASE_ORDER.
      if (requestId && !isApiMode()) {
        await materialsService.transitionRequest(requestId, 'PURCHASE_ORDER', { purchaseOrderId: po.id });
      }
      toast.success(`Bon de commande ${po.reference} créé`);
      setCreateOpen(false);
      void load();
    } catch (error: unknown) {
      toast.error(error instanceof Error ? error.message : 'Création impossible');
    }
  };

  const convertRequest = (req: MaterialRequest) => {
    const lines: LineDraft[] = req.items.map(it => {
      const mat = materials.find(m => m.id === it.materialId);
      return { materialId: it.materialId, quantity: it.quantity, unitPrice: mat?.unitPrice ?? 0 };
    });
    const preset: PODraft = {
      ...EMPTY_DRAFT,
      projectId: req.projectId,
      expectedDeliveryDate: req.requiredDate,
      status: 'PENDING_APPROVAL',
      notes: req.justification,
      lines: lines.length ? lines : EMPTY_DRAFT.lines,
      requestId: req.id,
      requestStatus: req.status,
    };
    setDraft(preset);
    setCreateOpen(true);
  };

  const handleApprove = async () => {
    if (!approveTarget) return;
    try {
      const saved = await procurementService.approvePO(approveTarget.id, userId);
      toast.success(`BC ${saved.reference} approuvé`);
      setApproveTarget(null);
      void load();
    } catch (error: unknown) {
      toast.error(error instanceof Error ? error.message : 'Approbation impossible');
    }
  };

  const handleReject = async () => {
    if (!rejectTarget) return;
    const reason = rejectReason.trim();
    if (!reason) {
      toast.error('Le motif du refus est obligatoire.');
      return;
    }
    try {
      if (rejectTarget.type === 'po') {
        const saved = await procurementService.rejectPO(rejectTarget.id, reason, userId);
        toast.success(`BC ${saved.reference} refusé`);
      } else {
        const saved = await materialsService.rejectRequest(rejectTarget.id, userId, reason);
        toast.success(`Demande ${saved.reference} rejetée`);
      }
      setRejectTarget(null);
      setRejectReason('');
      void load();
    } catch (error: unknown) {
      toast.error(error instanceof Error ? error.message : 'Refus impossible');
    }
  };

  const handleCancel = async () => {
    if (!cancelTarget) return;
    try {
      const saved = await procurementService.cancelPO(cancelTarget.id, userId);
      toast.success(`BC ${saved.reference} annulé`);
      setCancelTarget(null);
      void load();
    } catch (error: unknown) {
      toast.error(error instanceof Error ? error.message : 'Annulation impossible');
    }
  };

  const runPOTransition = async (action: () => Promise<PurchaseOrder>, verb: string) => {
    try {
      const saved = await action();
      toast.success(`BC ${saved.reference} : ${verb}`);
      void load();
    } catch (error: unknown) {
      toast.error(error instanceof Error ? error.message : 'Action impossible');
    }
  };

  const runRequestTransition = async (req: MaterialRequest, status: MaterialRequestStatus) => {
    try {
      const saved = await materialsService.transitionRequest(req.id, status, { actorId: userId });
      toast.success(`Demande ${saved.reference} → ${REQ_STATUS_LABELS[status]}`);
      void load();
    } catch (error: unknown) {
      toast.error(error instanceof Error ? error.message : 'Transition impossible');
    }
  };

  const handleRequestApprove = async (req: MaterialRequest) => {
    try {
      const saved = await materialsService.approveRequest(req.id, userId);
      toast.success(`Demande ${saved.reference} approuvée`);
      void load();
    } catch (error: unknown) {
      toast.error(error instanceof Error ? error.message : 'Approbation impossible');
    }
  };

  const filteredOrders = orders.filter(o => {
    if (search && !o.reference.toLowerCase().includes(search.toLowerCase())) return false;
    if (statusFilter && o.status !== statusFilter) return false;
    return true;
  });

  const poColumns: Column<PurchaseOrder>[] = [
    { key: 'ref', label: 'Référence', render: o => <span className="font-mono text-xs">{o.reference}</span> },
    { key: 'supplier', label: 'Fournisseur', render: o => <span className="text-sm truncate max-w-[160px] block">{supplierName(o.supplierId)}</span> },
    { key: 'project', label: 'Projet', render: o => <span className="text-xs text-muted-foreground truncate max-w-[140px] block">{projectName(o.projectId)}</span> },
    { key: 'total', label: 'Montant TTC', render: o => <span className="text-sm font-medium">{o.totalAmount.toLocaleString('fr-FR')} DT</span> },
    { key: 'delivery', label: 'Livraison prévue', render: o => <span className="text-xs text-muted-foreground">{new Date(o.expectedDeliveryDate).toLocaleDateString('fr-FR')}</span> },
    { key: 'status', label: 'Statut', render: o => <StatusBadge status={o.status} /> },
    {
      key: 'actions', label: '',
      render: o => (
        <div className="flex gap-1 flex-wrap">
          <button onClick={() => setSelectedPO(o)} className="p-1.5 rounded hover:bg-muted/50 text-muted-foreground" title="Voir détail"><FileText className="w-3.5 h-3.5" /></button>
          {o.status === 'DRAFT' && (
            <Can permission="orders.create" disabledHint="Soumission requise">
              <button onClick={() => void runPOTransition(() => procurementService.submitPO(o.id), 'soumis')} className="px-2 py-1 rounded bg-primary/10 text-primary text-xs hover:bg-primary/20">Soumettre</button>
            </Can>
          )}
          {o.status === 'PENDING_APPROVAL' && (
            <>
              <Can permission="orders.approve" disabledHint="Approbation requise">
                <button onClick={() => setApproveTarget(o)} className="px-2 py-1 rounded bg-green-500/10 text-green-400 text-xs hover:bg-green-500/20">Approuver</button>
              </Can>
              <Can permission="orders.approve" disabledHint="Approbation requise">
                <button onClick={() => { setRejectReason(''); setRejectTarget({ type: 'po', id: o.id, reference: o.reference }); }} className="px-2 py-1 rounded bg-orange-500/10 text-orange-400 text-xs hover:bg-orange-500/20">Refuser</button>
              </Can>
            </>
          )}
          {o.status === 'APPROVED' && (
            <Can permission="orders.create" disabledHint="Envoi requis">
              <button onClick={() => void runPOTransition(() => procurementService.sendPO(o.id, userId), 'envoyé')} className="px-2 py-1 rounded bg-blue-500/10 text-blue-400 text-xs hover:bg-blue-500/20">Envoyer</button>
            </Can>
          )}
          {o.status === 'DELIVERED' && (
            <Can permission="orders.create" disabledHint="Clôture requise">
              <button onClick={() => void runPOTransition(() => procurementService.closePO(o.id, userId), 'clôturé')} className="px-2 py-1 rounded bg-green-500/10 text-green-400 text-xs hover:bg-green-500/20">Clôturer</button>
            </Can>
          )}
          {['DRAFT', 'PENDING_APPROVAL', 'APPROVED', 'SENT', 'PARTIALLY_DELIVERED'].includes(o.status) && (
            <Can permission="orders.cancel" disabledHint="Annulation requise">
              <button onClick={() => setCancelTarget(o)} className="p-1.5 rounded hover:bg-destructive/10 text-destructive" title="Annuler"><X className="w-3.5 h-3.5" /></button>
            </Can>
          )}
        </div>
      ),
    },
  ];

  // API mode: the backend only receives from INSPECTION_PENDING (the adapter
  // performs dispatch/inspect first); a PARTIALLY_DELIVERED delivery is already
  // closed. Demo mode keeps its incremental-reception behaviour unchanged.
  const receivableStatuses = isApiMode()
    ? ['SCHEDULED', 'IN_TRANSIT', 'INSPECTION_PENDING']
    : ['SCHEDULED', 'IN_TRANSIT', 'PARTIALLY_DELIVERED'];

  const delColumns: Column<Delivery>[] = [
    { key: 'ref', label: 'Référence', render: d => <span className="font-mono text-xs">{d.reference}</span> },
    { key: 'po', label: 'BC associé', render: d => <span className="font-mono text-xs text-muted-foreground">{orders.find(o => o.id === d.purchaseOrderId)?.reference ?? d.purchaseOrderId}</span> },
    { key: 'supplier', label: 'Fournisseur', render: d => <span className="text-sm">{supplierName(d.supplierId)}</span> },
    { key: 'date', label: 'Date', render: d => <span className="text-xs">{new Date(d.deliveryDate).toLocaleDateString('fr-FR')}</span> },
    { key: 'status', label: 'Statut', render: d => <StatusBadge status={d.status} /> },
    { key: 'items', label: 'Articles', render: d => <span className="text-sm">{d.items.length}</span> },
    {
      key: 'actions', label: '',
      render: d => (
        receivableStatuses.includes(d.status) ? (
          <Can permission="deliveries.receive" disabledHint="Réception requise">
            <button onClick={() => setReceiveTarget(d)} className="px-2 py-1 rounded bg-primary/10 text-primary text-xs hover:bg-primary/20 flex items-center gap-1"><PackageCheck className="w-3.5 h-3.5" /> Réceptionner</button>
          </Can>
        ) : <span className="text-xs text-muted-foreground">{isApiMode() && d.status === 'PARTIALLY_DELIVERED' ? 'Réception terminée' : '—'}</span>
      ),
    },
  ];

  const reqColumns: Column<MaterialRequest>[] = [
    { key: 'ref', label: 'Référence', render: r => <span className="font-mono text-xs">{r.reference}</span> },
    { key: 'project', label: 'Projet', render: r => <span className="text-xs text-muted-foreground truncate max-w-[140px] block">{projectName(r.projectId)}</span> },
    { key: 'items', label: 'Articles', render: r => <span className="text-sm">{r.items.length}</span> },
    { key: 'date', label: 'Besoin au', render: r => <span className="text-xs">{new Date(r.requiredDate).toLocaleDateString('fr-FR')}</span> },
    { key: 'status', label: 'Statut', render: r => <StatusBadge status={r.status} /> },
    {
      key: 'actions', label: '',
      render: r => {
        const next = REQ_NEXT[r.status];
        return (
          <div className="flex gap-1 flex-wrap">
            {r.status === 'SUBMITTED' && (
              <>
                <Can permission="materials.approve" disabledHint="Approbation requise">
                  <button onClick={() => void handleRequestApprove(r)} className="px-2 py-1 rounded bg-green-500/10 text-green-400 text-xs hover:bg-green-500/20">Approuver</button>
                </Can>
                <Can permission="materials.approve" disabledHint="Approbation requise">
                  <button onClick={() => { setRejectReason(''); setRejectTarget({ type: 'request', id: r.id, reference: r.reference }); }} className="px-2 py-1 rounded bg-orange-500/10 text-orange-400 text-xs hover:bg-orange-500/20">Rejeter</button>
                </Can>
              </>
            )}
            {(r.status === 'APPROVED' || r.status === 'PROCUREMENT') && !r.purchaseOrderId && (
              <Can permission="orders.create" disabledHint="Création BC requise">
                <button onClick={() => convertRequest(r)} className="px-2 py-1 rounded bg-primary/10 text-primary text-xs hover:bg-primary/20 flex items-center gap-1"><ShoppingCart className="w-3.5 h-3.5" /> Convertir en BC</button>
              </Can>
            )}
            {next && (
              <Can permission={next.permission} disabledHint="Action non autorisée">
                <button onClick={() => void runRequestTransition(r, next.status)} className="px-2 py-1 rounded bg-muted text-foreground text-xs hover:bg-muted/70">{next.label}</button>
              </Can>
            )}
            {!['REJECTED', 'CANCELLED', 'CLOSED'].includes(r.status) && (
              <Can permission="orders.cancel" disabledHint="Annulation requise">
                <button onClick={() => void runRequestTransition(r, 'CANCELLED')} className="p-1.5 rounded hover:bg-destructive/10 text-destructive" title="Annuler"><X className="w-3.5 h-3.5" /></button>
              </Can>
            )}
            {r.purchaseOrderId && <span className="text-[11px] text-muted-foreground self-center">BC lié</span>}
          </div>
        );
      },
    },
  ];

  // ── Comparatif fournisseurs ──
  const supplierCompare = useMemo(() => {
    const map = new Map<string, { cost: number; orders: number }>();
    orders.filter(o => o.status !== 'CANCELLED').forEach(o => {
      const cur = map.get(o.supplierId) ?? { cost: 0, orders: 0 };
      cur.cost += o.totalAmount; cur.orders += 1;
      map.set(o.supplierId, cur);
    });
    return [...map.entries()]
      .map(([id, v]) => ({ id, name: supplierName(id), supplier: suppliers.find(s => s.id === id), ...v }))
      .sort((a, b) => b.cost - a.cost);
  }, [orders, suppliers]);

  const materialCompare = useMemo(() => {
    const map = new Map<string, { cost: number; qty: number }>();
    orders.filter(o => o.status !== 'CANCELLED').forEach(o => {
      o.items.forEach(i => {
        const cur = map.get(i.materialId) ?? { cost: 0, qty: 0 };
        cur.cost += i.totalPrice; cur.qty += i.quantity;
        map.set(i.materialId, cur);
      });
    });
    return [...map.entries()].map(([id, v]) => ({ id, name: materialName(id), ...v })).sort((a, b) => b.cost - a.cost);
  }, [orders, materials]);

  const maxSupplierCost = Math.max(1, ...supplierCompare.map(s => s.cost));

  return (
    <DashboardLayout>
      <PageHeader
        title="Achats & Approvisionnement"
        subtitle="Commandes, demandes d'achat et livraisons"
        icon={<ShoppingCart className="w-5 h-5" />}
        actions={
          <Can permission="orders.create" disabledHint="Création de BC non autorisée">
            <button onClick={() => openCreate()} className="flex items-center gap-2 px-4 py-2 rounded-xl bg-primary text-primary-foreground text-sm font-medium hover:bg-primary/90">
              <Plus className="w-4 h-4" /> Nouveau bon de commande
            </button>
          </Can>
        }
      />

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 mb-6">
        <StatCard title="Total commandes" value={stats.totalOrders} icon={<ShoppingCart className="w-5 h-5" />} color="primary" />
        <StatCard title="En attente approbation" value={stats.pendingApproval} icon={<Clock className="w-5 h-5" />} color="orange" />
        <StatCard title="Valeur totale" value={`${(stats.totalValue / 1000).toFixed(0)} K DT`} icon={<DollarSign className="w-5 h-5" />} color="blue" />
        <StatCard title="Livrées" value={stats.delivered} icon={<CheckCircle className="w-5 h-5" />} color="primary" />
      </div>

      <Tabs defaultValue="orders">
        <TabsList className="glass-card p-1 mb-5">
          <TabsTrigger value="orders" className="text-xs"><ShoppingCart className="w-3.5 h-3.5 mr-1" />Bons de commande ({orders.length})</TabsTrigger>
          <TabsTrigger value="requests" className="text-xs"><FileText className="w-3.5 h-3.5 mr-1" />Demandes d'achat ({requests.length})</TabsTrigger>
          <TabsTrigger value="deliveries" className="text-xs"><Truck className="w-3.5 h-3.5 mr-1" />Livraisons ({deliveries.length})</TabsTrigger>
          <TabsTrigger value="compare" className="text-xs"><Scale className="w-3.5 h-3.5 mr-1" />Comparatif</TabsTrigger>
        </TabsList>

        <TabsContent value="orders">
          <div className="mb-4">
            <SearchFilter
              value={search} onChange={setSearch} placeholder="Rechercher une référence..."
              filters={[{ key: 'status', label: 'Statut', value: statusFilter, onChange: setStatusFilter, options:
                Object.entries(PO_STATUS_LABELS).map(([value, label]) => ({ value, label })) }]}
            />
          </div>
          <DataTable columns={poColumns} data={filteredOrders} loading={loading} rowKey={o => o.id} emptyMessage="Aucun bon de commande" />
        </TabsContent>

        <TabsContent value="requests">
          <DataTable columns={reqColumns} data={requests} loading={loading} rowKey={r => r.id} emptyMessage="Aucune demande d'achat" />
        </TabsContent>

        <TabsContent value="deliveries">
          <DataTable columns={delColumns} data={deliveries} loading={loading} rowKey={d => d.id} emptyMessage="Aucune livraison" />
        </TabsContent>

        <TabsContent value="compare">
          <div className="grid lg:grid-cols-2 gap-5">
            <div className="glass-card p-5">
              <h3 className="font-semibold text-sm mb-4 flex items-center gap-2"><ArrowUpDown className="w-4 h-4 text-primary" /> Coût cumulé par fournisseur</h3>
              <div className="space-y-3">
                {supplierCompare.map(s => (
                  <div key={s.id}>
                    <div className="flex items-center justify-between text-xs mb-1">
                      <span className="font-medium truncate max-w-[220px]">{s.name}</span>
                      <span className="text-muted-foreground">{s.orders} BC · {s.cost.toLocaleString('fr-FR')} DT</span>
                    </div>
                    <div className="h-2 bg-muted rounded-full overflow-hidden">
                      <div className="h-full bg-primary rounded-full" style={{ width: `${(s.cost / maxSupplierCost) * 100}%` }} />
                    </div>
                    {s.supplier && (
                      <div className="flex gap-3 mt-1 text-[10px] text-muted-foreground">
                        <span>⭐ {s.supplier.rating}</span><span>Fiabilité {s.supplier.reliabilityScore}%</span><span>Qualité {s.supplier.qualityScore}%</span><span>{s.supplier.deliveryTime} j</span>
                      </div>
                    )}
                  </div>
                ))}
                {supplierCompare.length === 0 && <p className="text-sm text-muted-foreground">Aucune donnée.</p>}
              </div>
            </div>

            <div className="glass-card p-5">
              <h3 className="font-semibold text-sm mb-4 flex items-center gap-2"><PackageCheck className="w-4 h-4 text-primary" /> Dépense par matériau</h3>
              <div className="space-y-2">
                {materialCompare.slice(0, 12).map(m => (
                  <div key={m.id} className="flex items-center justify-between gap-2 text-sm p-2 rounded-lg bg-muted/20">
                    <span className="truncate max-w-[240px]">{m.name}</span>
                    <span className="text-xs text-muted-foreground">{m.qty.toLocaleString('fr-FR')} u.</span>
                    <span className="font-medium">{m.cost.toLocaleString('fr-FR')} DT</span>
                  </div>
                ))}
                {materialCompare.length === 0 && <p className="text-sm text-muted-foreground">Aucune donnée.</p>}
              </div>
            </div>
          </div>
        </TabsContent>
      </Tabs>

      {/* PO detail */}
      <Dialog open={!!selectedPO} onOpenChange={o => !o && setSelectedPO(null)}>
        <DialogContent className="max-w-lg">
          <DialogHeader><DialogTitle>Détail bon de commande</DialogTitle></DialogHeader>
          {selectedPO && (
            <div className="space-y-4">
              <div className="grid grid-cols-2 gap-3 text-sm">
                {[['Référence', selectedPO.reference], ['Fournisseur', supplierName(selectedPO.supplierId)], ['Projet', projectName(selectedPO.projectId)], ['Statut', PO_STATUS_LABELS[selectedPO.status]], ['Livraison prévue', new Date(selectedPO.expectedDeliveryDate).toLocaleDateString('fr-FR')]].map(([k, v]) => (
                  <div key={k} className="glass-card p-3"><div className="text-xs text-muted-foreground">{k}</div><div className="font-medium text-xs mt-0.5">{v}</div></div>
                ))}
              </div>
              <div className="space-y-1">
                {selectedPO.items.map((item, i) => (
                  <div key={i} className="flex justify-between text-sm p-2 rounded-lg bg-muted/20">
                    <span className="text-muted-foreground truncate max-w-[200px]">{materialName(item.materialId)}</span>
                    <span>{item.quantity} × {item.unitPrice} DT</span>
                    <span className="font-medium">{item.totalPrice.toFixed(2)} DT</span>
                  </div>
                ))}
              </div>
              <div className="glass-card p-4 space-y-1.5 text-sm">
                <div className="flex justify-between"><span className="text-muted-foreground">Sous-total</span><span>{selectedPO.subtotal.toFixed(2)} DT</span></div>
                <div className="flex justify-between"><span className="text-muted-foreground">TVA ({selectedPO.taxRate}%)</span><span>{selectedPO.taxAmount.toFixed(2)} DT</span></div>
                <div className="flex justify-between font-bold border-t border-border pt-1.5"><span>Total TTC</span><span className="text-primary">{selectedPO.totalAmount.toFixed(2)} DT</span></div>
              </div>
            </div>
          )}
        </DialogContent>
      </Dialog>

      <CreatePODialog
        open={createOpen} onOpenChange={setCreateOpen}
        initial={{ ...draft, notes: draft.notes }}
        suppliers={suppliers} projects={projects} materials={materials}
        onCreated={(po, requestId) => void onPOCreated(po, requestId)}
      />
      <ReceiveDialog delivery={receiveTarget} materials={materials} onClose={() => setReceiveTarget(null)} onDone={load} />

      <ConfirmDialog
        open={!!approveTarget} onOpenChange={o => !o && setApproveTarget(null)}
        title="Approuver la commande" description={`Approuver le bon de commande ${approveTarget?.reference} (${approveTarget?.totalAmount.toLocaleString('fr-FR')} DT) ?`}
        confirmLabel="Approuver" onConfirm={handleApprove}
      />
      <Dialog open={!!rejectTarget} onOpenChange={o => { if (!o) { setRejectTarget(null); setRejectReason(''); } }}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>{rejectTarget?.type === 'request' ? 'Rejeter la demande' : 'Refuser la commande'}</DialogTitle>
            <DialogDescription>Le motif du refus est obligatoire et sera conservé dans l’historique.</DialogDescription>
          </DialogHeader>
          <Field label="Motif du refus" required>
            <TextArea value={rejectReason} onChange={e => setRejectReason(e.target.value)} rows={3} placeholder="Expliquez la raison du refus…" />
          </Field>
          <div className="flex gap-2 pt-2">
            <button type="button" onClick={() => { setRejectTarget(null); setRejectReason(''); }}
              className="flex-1 h-9 rounded-xl border border-border text-sm hover:bg-muted/50">Annuler</button>
            <button type="button" onClick={() => void handleReject()}
              className="flex-1 h-9 rounded-xl bg-destructive text-destructive-foreground text-sm font-medium hover:bg-destructive/90">Confirmer le refus</button>
          </div>
        </DialogContent>
      </Dialog>
      <ConfirmDialog
        open={!!cancelTarget} onOpenChange={o => !o && setCancelTarget(null)}
        title="Annuler la commande" description={`Annuler le bon de commande ${cancelTarget?.reference} ?`}
        confirmLabel="Annuler la commande" variant="destructive" onConfirm={handleCancel}
      />
    </DashboardLayout>
  );
}
