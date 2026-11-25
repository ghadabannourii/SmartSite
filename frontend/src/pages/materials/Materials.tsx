// ============================================================
// SmartSite AI – Matériaux & Stock
// Catalogue · Mouvements · Inventaire · Alertes · Analyse
// ============================================================
import { useEffect, useMemo, useState } from 'react';
import { z } from 'zod';
import {
  Package, Plus, AlertTriangle, TrendingDown, DollarSign, Boxes, ArrowRightLeft,
  ShoppingCart, BarChart3, Pencil, Trash2, Warehouse as WarehouseIcon, LineChart as LineChartIcon,
  Loader2,
} from 'lucide-react';
import {
  ResponsiveContainer, BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, Cell,
  LineChart, Line, Legend,
} from 'recharts';
import DashboardLayout from '@/components/dashboard/DashboardLayout';
import { PageHeader } from '@/components/common/PageHeader';
import { StatCard } from '@/components/common/StatCard';
import { SearchFilter } from '@/components/common/SearchFilter';
import { DataTable, type Column } from '@/components/common/DataTable';
import { EmptyState } from '@/components/common/EmptyState';
import { ConfirmDialog } from '@/components/common/ConfirmDialog';
import { MapView } from '@/components/common/MapView';
import { SupplierProximitySelector } from '@/components/common/SupplierProximitySelector';
import { Can } from '@/components/common/PermissionGate';
import { useModulePermissions } from '@/hooks/usePermission';
import { Field, FieldGrid, FormActions, SelectInput, TextArea, TextInput } from '@/components/common/FormFields';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { availableStock, materialsService, type StockAlert } from '@/services/materials.service';
import { projectsService } from '@/services/projects.service';
import { suppliersService } from '@/services/suppliers.service';
import { MOCK_SUPPLIERS } from '@/mocks/suppliers.mock';
import { MOCK_WAREHOUSES } from '@/mocks/warehouses.mock';
import { isApiMode } from '@/lib/auth-config';
import { useAuthStore } from '@/stores/auth-store';
import type {
  Material, MaterialCategory, MaterialUnit, MovementType, Project,
  StockMovement, Supplier, Warehouse,
} from '@/types';
import { toast } from 'sonner';
import { cn } from '@/lib/utils';

const API_MODE = isApiMode();

const CATEGORY_LABELS: Record<MaterialCategory, string> = {
  concrete: 'Béton', steel: 'Acier', wood: 'Bois', electrical: 'Électricité',
  plumbing: 'Plomberie', finishing: 'Finitions', equipment: 'Équipement', safety: 'Sécurité', chemicals: 'Produits chimiques',
};
const UNIT_LABELS: Record<MaterialUnit, string> = {
  kg: 'kg', ton: 'tonne', m3: 'm³', m2: 'm²', m: 'm', unit: 'unité', liter: 'litre', bag: 'sac', roll: 'rouleau', box: 'boîte',
};
const MOVEMENT_TYPES: MovementType[] = ['IN', 'OUT', 'RETURN', 'DAMAGE', 'ADJUSTMENT', 'TRANSFER', 'RESERVE', 'RELEASE'];
const MOVEMENT_LABELS: Record<string, string> = {
  IN: 'Entrée', OUT: 'Sortie', RETURN: 'Retour', DAMAGE: 'Casse', ADJUSTMENT: 'Ajustement', TRANSFER: 'Transfert',
  RESERVE: 'Réservation', RELEASE: 'Libération',
};

const CATEGORY_KEYS = Object.keys(CATEGORY_LABELS) as MaterialCategory[];
const UNIT_KEYS = Object.keys(UNIT_LABELS) as MaterialUnit[];

type StockStatus = 'ok' | 'low' | 'critical' | 'out';
/** Statuses and thresholds always use physical stock minus reservations. */
function stockStatus(m: Material): StockStatus {
  const available = availableStock(m);
  if (m.minimumStock <= 0) return 'ok';
  if (available === 0) return 'out';
  if (available <= m.minimumStock) return 'critical';
  if (available <= m.minimumStock * 1.2) return 'low';
  return 'ok';
}
const STOCK_LABELS: Record<StockStatus, string> = { ok: 'Normal', low: 'Faible', critical: 'Critique', out: 'Rupture' };

function recommendedQty(m: Material): number {
  const target = Math.max(m.minimumStock * 2, m.maximumStock * 0.5, m.minimumStock + 1);
  return Math.max(Math.ceil(target - availableStock(m)), Math.ceil(m.minimumStock / 2), 1);
}

function occupancyPct(w: Warehouse): number {
  return w.capacity > 0 ? Math.round((w.currentUsage / w.capacity) * 100) : 0;
}

/** Demo keeps the static mock references; API mode loads real reference data. */
function useReferenceData() {
  const [suppliers, setSuppliers] = useState<Supplier[]>(API_MODE ? [] : MOCK_SUPPLIERS);
  const [warehouses, setWarehouses] = useState<Warehouse[]>(API_MODE ? [] : MOCK_WAREHOUSES);

  useEffect(() => {
    if (!API_MODE) return;
    let active = true;
    void Promise.all([
      suppliersService.getAll().catch(() => [] as Supplier[]),
      materialsService.listWarehouses().catch(() => [] as Warehouse[]),
    ])
      .then(([nextSuppliers, nextWarehouses]) => {
        if (!active) return;
        setSuppliers(nextSuppliers);
        setWarehouses(nextWarehouses);
      })
      .catch(() => {
        if (!active) return;
        setSuppliers([]);
        setWarehouses([]);
      });
    return () => { active = false; };
  }, []);

  return { suppliers, warehouses };
}

// ─── Catalogue form ────────────────────────────────────────────
const materialSchema = z.object({
  code: z.string().min(3, 'Code trop court'),
  name: z.string().min(3, 'Nom trop court'),
  description: z.string().min(5, 'Description requise'),
  category: z.enum(CATEGORY_KEYS as [MaterialCategory, ...MaterialCategory[]]),
  unit: z.enum(UNIT_KEYS as [MaterialUnit, ...MaterialUnit[]]),
  unitPrice: z.coerce.number().min(0, 'Prix invalide'),
  currentStock: z.coerce.number().min(0, 'Stock ≥ 0'),
  reservedStock: z.coerce.number().min(0, 'Réservé ≥ 0'),
  minimumStock: z.coerce.number().min(0, 'Seuil ≥ 0'),
  maximumStock: z.coerce.number().min(0, 'Max ≥ 0'),
  supplierId: z.string().min(1, 'Fournisseur requis'),
  warehouseId: z.string().min(1, 'Entrepôt requis'),
  specifications: z.string().optional(),
})
  .refine(v => v.maximumStock >= v.minimumStock, { message: 'Le maximum doit suivre le minimum', path: ['maximumStock'] })
  .refine(v => v.reservedStock <= v.currentStock, { message: 'Le réservé ne peut pas dépasser le stock actuel', path: ['reservedStock'] });

type MaterialForm = z.infer<typeof materialSchema>;
const EMPTY_MATERIAL: MaterialForm = {
  code: '', name: '', description: '', category: 'concrete', unit: 'unit', unitPrice: 0,
  currentStock: 0, reservedStock: 0, minimumStock: 0, maximumStock: 0, supplierId: '', warehouseId: '', specifications: '',
};

function MaterialDialog({ open, onOpenChange, initial, suppliers, warehouses, onSaved }: {
  open: boolean; onOpenChange: (o: boolean) => void; initial: Material | null;
  suppliers: Supplier[]; warehouses: Warehouse[]; onSaved: () => void;
}) {
  const [form, setForm] = useState<MaterialForm>(EMPTY_MATERIAL);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [saving, setSaving] = useState(false);
  const isEdit = Boolean(initial);

  useEffect(() => {
    if (!open) return;
    setErrors({});
    if (initial) {
      setForm({
        code: initial.code, name: initial.name, description: initial.description, category: initial.category,
        unit: initial.unit, unitPrice: initial.unitPrice, currentStock: initial.currentStock, reservedStock: initial.reservedStock,
        minimumStock: initial.minimumStock, maximumStock: initial.maximumStock, supplierId: initial.supplierId,
        warehouseId: initial.warehouseId, specifications: initial.specifications ?? '',
      });
    } else {
      setForm({ ...EMPTY_MATERIAL, supplierId: suppliers[0]?.id ?? '', warehouseId: warehouses[0]?.id ?? '' });
    }
  }, [open, initial, suppliers, warehouses]);

  const set = <K extends keyof MaterialForm>(key: K, value: MaterialForm[K]) => {
    setForm(f => ({ ...f, [key]: value }));
    setErrors(e => ({ ...e, [key]: undefined }));
  };

  const num = (v: string) => (v === '' ? 0 : Number(v));

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    const parsed = materialSchema.safeParse(form);
    if (!parsed.success) {
      const mapped: Record<string, string> = {};
      parsed.error.issues.forEach(i => { mapped[String(i.path[0])] = i.message; });
      setErrors(mapped);
      return;
    }
    setSaving(true);
    try {
      const payload: Omit<Material, 'id' | 'createdAt' | 'updatedAt'> = {
        code: parsed.data.code,
        name: parsed.data.name,
        description: parsed.data.description,
        category: parsed.data.category,
        unit: parsed.data.unit,
        unitPrice: parsed.data.unitPrice,
        currentStock: parsed.data.currentStock,
        reservedStock: parsed.data.reservedStock,
        minimumStock: parsed.data.minimumStock,
        maximumStock: parsed.data.maximumStock,
        supplierId: parsed.data.supplierId,
        warehouseId: parsed.data.warehouseId,
        specifications: parsed.data.specifications || undefined,
      };
      if (isEdit && initial) await materialsService.update(initial.id, payload);
      else await materialsService.create(payload);
      toast.success(isEdit ? 'Matériau mis à jour' : 'Matériau créé');
      onSaved();
      onOpenChange(false);
    } catch (error: unknown) {
      toast.error(error instanceof Error ? error.message : 'Enregistrement impossible');
    } finally {
      setSaving(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[90vh] overflow-y-auto">
        <DialogHeader><DialogTitle>{isEdit ? `Modifier ${initial?.name}` : 'Nouveau matériau'}</DialogTitle></DialogHeader>
        <form onSubmit={submit} className="space-y-3">
          <FieldGrid>
            <Field label="Code" required error={errors.code}>
              <TextInput value={form.code} onChange={e => set('code', e.target.value.toUpperCase())} placeholder="MAT-BET-009" invalid={!!errors.code} />
            </Field>
            <Field label="Désignation" required error={errors.name}>
              <TextInput value={form.name} onChange={e => set('name', e.target.value)} placeholder="Ciment CEM II 32.5" invalid={!!errors.name} />
            </Field>
          </FieldGrid>
          <Field label="Description" required error={errors.description}>
            <TextArea value={form.description} onChange={e => set('description', e.target.value)} rows={2} invalid={!!errors.description} />
          </Field>
          <FieldGrid cols={3}>
            <Field label="Catégorie" required>
              <SelectInput value={form.category} onChange={e => set('category', e.target.value as MaterialCategory)} options={CATEGORY_KEYS.map(c => ({ value: c, label: CATEGORY_LABELS[c] }))} />
            </Field>
            <Field label="Unité" required>
              <SelectInput value={form.unit} onChange={e => set('unit', e.target.value as MaterialUnit)} options={UNIT_KEYS.map(u => ({ value: u, label: UNIT_LABELS[u] }))} />
            </Field>
            <Field label="Prix unitaire (DT)" required error={errors.unitPrice}>
              <TextInput type="number" min={0} step="0.01" value={form.unitPrice} onChange={e => set('unitPrice', num(e.target.value))} invalid={!!errors.unitPrice} />
            </Field>
          </FieldGrid>
          <FieldGrid cols={3}>
            <Field label="Stock actuel" required error={errors.currentStock}>
              <TextInput type="number" min={0} value={form.currentStock} onChange={e => set('currentStock', num(e.target.value))} invalid={!!errors.currentStock} />
            </Field>
            <Field label="Seuil bas" required error={errors.minimumStock}>
              <TextInput type="number" min={0} value={form.minimumStock} onChange={e => set('minimumStock', num(e.target.value))} invalid={!!errors.minimumStock} />
            </Field>
            <Field label="Stock max" required error={errors.maximumStock}>
              <TextInput type="number" min={0} value={form.maximumStock} onChange={e => set('maximumStock', num(e.target.value))} invalid={!!errors.maximumStock} />
            </Field>
          </FieldGrid>
          <Field label="Réservé" error={errors.reservedStock}>
            <TextInput type="number" min={0} value={form.reservedStock} onChange={e => set('reservedStock', num(e.target.value))} invalid={!!errors.reservedStock} />
          </Field>
          <FieldGrid>
            <Field label="Fournisseur" required error={errors.supplierId}>
              <SelectInput value={form.supplierId} onChange={e => set('supplierId', e.target.value)} placeholder="Choisir…" options={suppliers.map(s => ({ value: s.id, label: s.name }))} invalid={!!errors.supplierId} />
            </Field>
            <Field label="Entrepôt" required error={errors.warehouseId}>
              <SelectInput value={form.warehouseId} onChange={e => set('warehouseId', e.target.value)} placeholder="Choisir…" options={warehouses.map(w => ({ value: w.id, label: w.name }))} invalid={!!errors.warehouseId} />
            </Field>
          </FieldGrid>
          <Field label="Spécifications">
            <TextInput value={form.specifications} onChange={e => set('specifications', e.target.value)} placeholder="NF EN 197-1…" />
          </Field>
          <FormActions onCancel={() => onOpenChange(false)} submitting={saving} submitLabel={isEdit ? 'Enregistrer' : 'Créer'} />
        </form>
      </DialogContent>
    </Dialog>
  );
}

// ─── Movement form ─────────────────────────────────────────────
function MovementDialog({ open, onOpenChange, materials, warehouses, defaultMaterialId, defaultWarehouseId, defaultType, onSaved }: {
  open: boolean; onOpenChange: (o: boolean) => void; materials: Material[]; warehouses: Warehouse[];
  defaultMaterialId?: string; defaultWarehouseId?: string; defaultType?: MovementType; onSaved: () => void;
}) {
  const { user } = useAuthStore();
  const [materialId, setMaterialId] = useState('');
  const [movementType, setMovementType] = useState<MovementType>('IN');
  const [quantity, setQuantity] = useState(1);
  const [warehouseId, setWarehouseId] = useState('');
  const [destinationWarehouseId, setDestinationWarehouseId] = useState('');
  const [projectId, setProjectId] = useState('');
  const [reference, setReference] = useState('');
  const [reason, setReason] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [projects, setProjects] = useState<Project[]>([]);

  useEffect(() => {
    let active = true;
    void projectsService.getAll()
      .then(rows => { if (active) setProjects(rows); })
      .catch(() => { if (active) setProjects([]); });
    return () => { active = false; };
  }, []);

  useEffect(() => {
    if (!open) return;
    setError(null);
    setReason('');
    setReference('');
    setProjectId('');
    setDestinationWarehouseId('');
    const mat = materials.find(m => m.id === defaultMaterialId) ?? materials[0];
    setMaterialId(mat?.id ?? '');
    setMovementType(defaultType ?? 'IN');
    setQuantity(1);
    setWarehouseId(defaultWarehouseId ?? mat?.warehouseId ?? warehouses[0]?.id ?? '');
  }, [open, defaultMaterialId, defaultWarehouseId, defaultType, materials, warehouses]);

  const selected = materials.find(m => m.id === materialId);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (!selected) { setError('Sélectionnez un matériau.'); return; }
    if (!reason.trim()) { setError('Le motif est requis.'); return; }
    if (movementType === 'TRANSFER' && !destinationWarehouseId) { setError('Entrepôt de destination requis.'); return; }
    if (movementType !== 'ADJUSTMENT' && quantity <= 0) { setError('Quantité invalide.'); return; }
    if (movementType === 'ADJUSTMENT' && quantity === 0) { setError("L'ajustement doit être non nul."); return; }
    const available = availableStock(selected);
    if (['OUT', 'DAMAGE', 'TRANSFER', 'RESERVE'].includes(movementType) && available < Math.abs(quantity)) {
      setError(`Stock disponible insuffisant (${available} ${UNIT_LABELS[selected.unit]}).`);
      return;
    }
    if (movementType === 'RELEASE' && quantity > selected.reservedStock) {
      setError(`Réservation insuffisante (${selected.reservedStock} ${UNIT_LABELS[selected.unit]}).`);
      return;
    }

    setSaving(true);
    try {
      await materialsService.recordMovement({
        materialId: selected.id,
        movementType,
        quantity: movementType === 'ADJUSTMENT' ? quantity : Math.abs(quantity),
        previousStock: selected.currentStock,
        newStock: selected.currentStock,
        warehouseId,
        destinationWarehouseId: movementType === 'TRANSFER' ? destinationWarehouseId : undefined,
        projectId: projectId || undefined,
        userId: user?.id ?? (API_MODE ? '' : 'u1'),
        reference: reference.trim() || undefined,
        reason: reason.trim(),
      });
      toast.success('Mouvement enregistré');
      onSaved();
      onOpenChange(false);
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : 'Enregistrement impossible';
      setError(message);
      toast.error(message);
    } finally {
      setSaving(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader><DialogTitle>Enregistrer un mouvement</DialogTitle></DialogHeader>
        <form onSubmit={submit} className="space-y-3">
          {selected && (
            <div className="glass-card p-3 flex items-center justify-between gap-3">
              <div className="min-w-0">
                <p className="text-sm font-medium truncate">{selected.name}</p>
                <p className="text-xs text-muted-foreground">
                  Disponible : {availableStock(selected)} {UNIT_LABELS[selected.unit]} · Réservé : {selected.reservedStock} {UNIT_LABELS[selected.unit]}
                </p>
              </div>
              <StatusPill status={stockStatus(selected)} />
            </div>
          )}
          <FieldGrid>
            <Field label="Matériau" required>
              <SelectInput
                value={materialId}
                onChange={e => {
                  setMaterialId(e.target.value);
                  const mat = materials.find(m => m.id === e.target.value);
                  if (mat) setWarehouseId(mat.warehouseId);
                }}
                options={materials.map(m => ({ value: m.id, label: m.name }))}
              />
            </Field>
            <Field label="Type" required>
              <SelectInput value={movementType} onChange={e => setMovementType(e.target.value as MovementType)} options={MOVEMENT_TYPES.map(t => ({ value: t, label: MOVEMENT_LABELS[t] }))} />
            </Field>
          </FieldGrid>
          <FieldGrid>
            <Field label={`Quantité${movementType === 'ADJUSTMENT' ? ' (signed)' : ''}`} required hint={movementType === 'ADJUSTMENT' ? 'Valeur négative = retrait' : undefined}>
              <TextInput type="number" value={quantity} onChange={e => setQuantity(Number(e.target.value))} />
            </Field>
            <Field label="Entrepôt" required>
              <SelectInput value={warehouseId} onChange={e => setWarehouseId(e.target.value)} options={warehouses.map(w => ({ value: w.id, label: w.name }))} />
            </Field>
          </FieldGrid>
          {movementType === 'TRANSFER' && (
            <Field label="Entrepôt de destination" required>
              <SelectInput value={destinationWarehouseId} onChange={e => setDestinationWarehouseId(e.target.value)} placeholder="Choisir…" options={warehouses.filter(w => w.id !== warehouseId).map(w => ({ value: w.id, label: w.name }))} />
            </Field>
          )}
          <Field label="Projet (optionnel)">
            <SelectInput value={projectId} onChange={e => setProjectId(e.target.value)} placeholder="Aucun" options={projects.map(p => ({ value: p.id, label: p.name }))} />
          </Field>
          <Field label="Référence (optionnelle)">
            <TextInput value={reference} onChange={e => setReference(e.target.value)} placeholder="MV-2026-…" />
          </Field>
          <Field label="Motif" required>
            <TextArea value={reason} onChange={e => setReason(e.target.value)} rows={2} invalid={!!error && !reason.trim()} />
          </Field>
          {error && <p className="text-[11px] text-destructive">{error}</p>}
          <FormActions onCancel={() => onOpenChange(false)} submitting={saving} submitLabel="Enregistrer" />
        </form>
      </DialogContent>
    </Dialog>
  );
}

// ─── Order (requisition) form with supplier proximity map ─────
function OrderDialog({ open, onOpenChange, material, suppliers, warehouses, onSaved }: {
  open: boolean; onOpenChange: (o: boolean) => void; material: Material | null;
  suppliers: Supplier[]; warehouses: Warehouse[]; onSaved: () => void;
}) {
  const { user } = useAuthStore();
  const [projects, setProjects] = useState<Project[]>([]);
  const [projectId, setProjectId] = useState('');
  const [selectedSupplierId, setSelectedSupplierId] = useState('');
  const [quantity, setQuantity] = useState(0);
  const [requiredDate, setRequiredDate] = useState('');
  const [justification, setJustification] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    let active = true;
    void projectsService.getAll()
      .then(rows => { if (active) setProjects(rows); })
      .catch(() => { if (active) setProjects([]); });
    return () => { active = false; };
  }, []);

  useEffect(() => {
    if (!open || !material) return;
    setError(null);
    setQuantity(recommendedQty(material));
    const defaultProject = projects[0];
    setProjectId(defaultProject?.id ?? warehouses.find(w => w.id === material.warehouseId)?.projectId ?? '');
    setSelectedSupplierId(material.supplierId);
    setJustification(`Réapprovisionnement – seuil bas (${availableStock(material)} disponible/${material.minimumStock} ${UNIT_LABELS[material.unit]}).`);
    setRequiredDate(new Date(Date.now() + 7 * 86400000).toISOString().slice(0, 10));
  }, [open, material, projects, warehouses]);

  // Get site coordinates from the selected project
  const selectedProject = projects.find(p => p.id === projectId);

  const submit = async () => {
    if (!material) return;
    if (!projectId) { setError('Sélectionnez un projet.'); return; }
    if (quantity <= 0) { setError('Quantité invalide.'); return; }
    setSaving(true);
    try {
      await materialsService.createRequest({
        reference: `MR-${Date.now().toString().slice(-6)}`,
        projectId,
        requestedById: user?.id ?? (API_MODE ? '' : 'u1'),
        status: 'SUBMITTED',
        items: [{ materialId: material.id, quantity }],
        requiredDate,
        justification: justification.trim() || 'Réapprovisionnement stock',
      });
      toast.success('Demande de commande créée');
      onSaved();
      onOpenChange(false);
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : 'Création impossible';
      setError(message);
      toast.error(message);
    } finally {
      setSaving(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-lg max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>Commander — {material?.name}</DialogTitle>
        </DialogHeader>
        {material && (
          <div className="space-y-4">
            {/* Material info */}
            <div className="glass-card p-3 text-xs grid grid-cols-3 gap-2">
              <div><span className="text-muted-foreground block">Disponible</span><span className="font-medium">{availableStock(material)} {UNIT_LABELS[material.unit]}</span></div>
              <div><span className="text-muted-foreground block">Seuil bas</span><span className="font-medium text-orange-400">{material.minimumStock} {UNIT_LABELS[material.unit]}</span></div>
              <div><span className="text-muted-foreground block">Recommandé</span><span className="font-medium text-primary">{recommendedQty(material)} {UNIT_LABELS[material.unit]}</span></div>
            </div>

            {/* Form fields */}
            <FieldGrid>
              <Field label="Projet / Chantier" required>
                <SelectInput value={projectId} onChange={e => setProjectId(e.target.value)} placeholder="Choisir…" options={projects.map(p => ({ value: p.id, label: p.name }))} />
              </Field>
              <Field label={`Quantité (${UNIT_LABELS[material.unit]})`} required>
                <TextInput type="number" min={1} value={quantity} onChange={e => setQuantity(Number(e.target.value))} />
              </Field>
            </FieldGrid>
            <FieldGrid>
              <Field label="Date souhaitée" required>
                <TextInput type="date" value={requiredDate} onChange={e => setRequiredDate(e.target.value)} />
              </Field>
            </FieldGrid>
            <Field label="Justification">
              <TextArea value={justification} onChange={e => setJustification(e.target.value)} rows={2} />
            </Field>

            {/* Supplier proximity selector with map */}
            <SupplierProximitySelector
              suppliers={suppliers.filter(s => s.status === 'active')}
              siteLat={selectedProject?.latitude}
              siteLng={selectedProject?.longitude}
              siteName={selectedProject?.name ?? 'Chantier sélectionné'}
              selectedSupplierId={selectedSupplierId}
              onSelect={setSelectedSupplierId}
              quantity={quantity}
            />

            {error && <p className="text-[11px] text-destructive">{error}</p>}

            <div className="flex gap-3 pt-1">
              <button
                type="button"
                onClick={() => onOpenChange(false)}
                className="flex-1 h-9 rounded-xl border border-border text-sm hover:bg-muted/50"
              >
                Annuler
              </button>
              <button
                type="button"
                onClick={submit}
                disabled={saving}
                className="flex-1 h-9 rounded-xl bg-primary text-primary-foreground text-sm font-medium hover:bg-primary/90 disabled:opacity-60"
              >
                {saving ? 'Création…' : 'Créer commande'}
              </button>
            </div>
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}

function StatusPill({ status }: { status: StockStatus }) {
  const style: Record<StockStatus, string> = {
    ok: 'bg-green-500/10 text-green-400 border-green-500/20',
    low: 'bg-orange-500/10 text-orange-400 border-orange-500/20',
    critical: 'bg-red-500/10 text-red-400 border-red-500/20',
    out: 'bg-red-500/15 text-red-300 border-red-500/30',
  };
  return <span className={cn('text-[10px] px-2 py-0.5 rounded-full border whitespace-nowrap', style[status])}>{STOCK_LABELS[status]}</span>;
}

function StockLevel({ current, reserved, min, max }: { current: number; reserved: number; min: number; max: number }) {
  if (min === 0) return <span className="text-xs text-muted-foreground">{current}</span>;
  const pct = max > 0 ? Math.round((current / max) * 100) : 100;
  const status = current <= min ? 'critical' : current <= min * 1.2 ? 'low' : 'ok';
  return (
    <div className="flex items-center gap-2">
      <div className="w-16 h-1.5 bg-muted rounded-full overflow-hidden">
        <div className={cn('h-full rounded-full', status === 'critical' ? 'bg-destructive' : status === 'low' ? 'bg-orange-400' : 'bg-primary')} style={{ width: `${Math.min(pct, 100)}%` }} />
      </div>
      <span className={cn('text-xs font-medium', status === 'critical' ? 'text-destructive' : status === 'low' ? 'text-orange-400' : '')}>{current}</span>
      {reserved > 0 && <span className="text-[10px] text-muted-foreground">(-{reserved} réservé)</span>}
      {status !== 'ok' && <AlertTriangle className="w-3 h-3 text-destructive" />}
    </div>
  );
}

const movementBadge: Record<string, string> = {
  IN: 'bg-green-500/10 text-green-400 border-green-500/20',
  OUT: 'bg-red-500/10 text-red-400 border-red-500/20',
  DAMAGE: 'bg-orange-500/10 text-orange-400 border-orange-500/20',
  TRANSFER: 'bg-indigo-500/10 text-indigo-400 border-indigo-500/20',
  ADJUSTMENT: 'bg-cyan-500/10 text-cyan-400 border-cyan-500/20',
  RETURN: 'bg-teal-500/10 text-teal-400 border-teal-500/20',
  RESERVE: 'bg-blue-500/10 text-blue-400 border-blue-500/20',
  RELEASE: 'bg-violet-500/10 text-violet-400 border-violet-500/20',
};

export default function Materials() {
  const inventoryPerm = useModulePermissions('inventory');

  const [materials, setMaterials] = useState<Material[]>([]);
  const [movements, setMovements] = useState<StockMovement[]>([]);
  const [stockAlerts, setStockAlerts] = useState<StockAlert[]>([]);
  const [stats, setStats] = useState({ totalItems: 0, totalValue: 0, availableValue: 0, lowStockCount: 0, criticalCount: 0, outOfStockCount: 0 });
  const [loading, setLoading] = useState(true);
  const { suppliers, warehouses } = useReferenceData();

  const [tab, setTab] = useState('catalog');

  // Catalogue filters
  const [search, setSearch] = useState('');
  const [categoryFilter, setCategoryFilter] = useState('');
  const [unitFilter, setUnitFilter] = useState('');
  const [projectFilter, setProjectFilter] = useState('');
  const [stockFilter, setStockFilter] = useState('');
  const [page, setPage] = useState(1);
  const pageSize = 10;

  // Movement filters
  const [mvMaterial, setMvMaterial] = useState('');
  const [mvWarehouse, setMvWarehouse] = useState('');
  const [mvType, setMvType] = useState('');
  const [mvMonth, setMvMonth] = useState('');

  // Dialogs
  const [materialDialog, setMaterialDialog] = useState<{ open: boolean; initial: Material | null }>({ open: false, initial: null });
  const [deleteTarget, setDeleteTarget] = useState<Material | null>(null);
  const [movementDialog, setMovementDialog] = useState<{ open: boolean; materialId?: string; warehouseId?: string; type?: MovementType }>({ open: false });
  const [orderTarget, setOrderTarget] = useState<Material | null>(null);

  const load = async () => {
    setLoading(true);
    try {
      const [mats, movs, st, alerts] = await Promise.all([
        materialsService.getAll(),
        materialsService.getMovements(),
        materialsService.getInventoryStats(),
        materialsService.listAlerts(),
      ]);
      setMaterials(mats);
      setMovements(movs);
      setStats(st);
      setStockAlerts(alerts);
    } catch {
      setMaterials([]);
      setMovements([]);
      setStats({ totalItems: 0, totalValue: 0, availableValue: 0, lowStockCount: 0, criticalCount: 0, outOfStockCount: 0 });
      setStockAlerts([]);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => { void load(); }, []);

  const warehouseById = useMemo(() => new Map(warehouses.map(w => [w.id, w])), [warehouses]);
  const materialById = useMemo(() => new Map(materials.map(m => [m.id, m])), [materials]);

  const filteredMaterials = useMemo(() => materials.filter(m => {
    if (search && !(m.name.toLowerCase().includes(search.toLowerCase()) || m.code.toLowerCase().includes(search.toLowerCase()))) return false;
    if (categoryFilter && m.category !== categoryFilter) return false;
    if (unitFilter && m.unit !== unitFilter) return false;
    if (projectFilter && warehouseById.get(m.warehouseId)?.projectId !== projectFilter) return false;
    if (stockFilter && stockStatus(m) !== stockFilter) return false;
    return true;
  }), [materials, search, categoryFilter, unitFilter, projectFilter, stockFilter, warehouseById]);

  const pagedMaterials = filteredMaterials.slice((page - 1) * pageSize, page * pageSize);
  useEffect(() => { setPage(1); }, [search, categoryFilter, unitFilter, projectFilter, stockFilter]);

  const lowStock = useMemo(() => materials.filter(m => ['low', 'critical', 'out'].includes(stockStatus(m))), [materials]);

  const filteredMovements = useMemo(() => movements.filter(mv => {
    if (mvMaterial && mv.materialId !== mvMaterial) return false;
    if (mvWarehouse && mv.warehouseId !== mvWarehouse) return false;
    if (mvType && mv.movementType !== mvType) return false;
    if (mvMonth && mv.createdAt.slice(0, 7) !== mvMonth) return false;
    return true;
  }), [movements, mvMaterial, mvWarehouse, mvType, mvMonth]);

  const handleDelete = async () => {
    if (!deleteTarget) return;
    try {
      await materialsService.delete(deleteTarget.id);
      toast.success('Matériau supprimé');
      setDeleteTarget(null);
      load();
    } catch (error: unknown) {
      toast.error(error instanceof Error ? error.message : 'Suppression impossible');
    }
  };

  // ── Catalogue columns ──
  const matColumns: Column<Material>[] = [
    { key: 'code', label: 'Code', render: m => <span className="font-mono text-xs">{m.code}</span> },
    {
      key: 'name', label: 'Désignation',
      render: m => (
        <div className="min-w-0">
          <p className="text-sm font-medium truncate">{m.name}</p>
          <span className="text-[10px] px-1.5 py-0.5 rounded bg-muted/50 text-muted-foreground">{CATEGORY_LABELS[m.category]}</span>
        </div>
      ),
    },
    { key: 'stock', label: 'Disponible', render: m => <StockLevel current={availableStock(m)} reserved={m.reservedStock} min={m.minimumStock} max={m.maximumStock} /> },
    { key: 'status', label: 'Statut', render: m => <StatusPill status={stockStatus(m)} /> },
    { key: 'unit', label: 'Unité', render: m => <span className="text-xs text-muted-foreground">{UNIT_LABELS[m.unit]}</span> },
    { key: 'price', label: 'Prix', render: m => <span className="text-sm">{m.unitPrice.toFixed(2)} DT</span> },
    {
      key: 'warehouse', label: 'Entrepôt',
      render: m => <span className="text-xs text-muted-foreground truncate max-w-[130px] block">{warehouseById.get(m.warehouseId)?.name ?? '—'}</span>,
    },
    {
      key: 'actions', label: '',
      render: m => (
        <div className="flex items-center gap-1 justify-end">
          <Can permission="materials.update">
            <button onClick={() => setMovementDialog({ open: true, materialId: m.id })} className="px-2 py-1 rounded-lg bg-primary/10 text-primary text-xs hover:bg-primary/20 whitespace-nowrap">+ Mouvement</button>
          </Can>
          <Can permission="materials.update">
            <button onClick={() => setMaterialDialog({ open: true, initial: m })} className="p-1.5 rounded-lg text-muted-foreground hover:bg-muted/50"><Pencil className="w-3.5 h-3.5" /></button>
          </Can>
          <Can permission="materials.delete">
            <button onClick={() => setDeleteTarget(m)} className="p-1.5 rounded-lg text-destructive hover:bg-destructive/10"><Trash2 className="w-3.5 h-3.5" /></button>
          </Can>
        </div>
      ),
    },
  ];

  const movColumns: Column<StockMovement>[] = [
    { key: 'type', label: 'Type', render: m => <span className={cn('text-xs px-2 py-0.5 rounded-full border whitespace-nowrap', movementBadge[m.movementType] ?? 'bg-muted/50 text-muted-foreground')}>{MOVEMENT_LABELS[m.movementType] ?? m.movementType}</span> },
    { key: 'material', label: 'Matériau', render: m => <span className="text-sm truncate max-w-[150px] block">{materialById.get(m.materialId)?.name ?? m.materialId}</span> },
    { key: 'quantity', label: 'Qté', render: m => <span className="text-sm font-medium">{m.movementType === 'ADJUSTMENT' ? m.quantity : (m.movementType === 'IN' || m.movementType === 'RETURN' ? '+' : '') + Math.abs(m.quantity)}</span> },
    { key: 'stock', label: 'Avant → après', render: m => <span className="text-xs text-muted-foreground">{m.previousStock} → {m.newStock}</span> },
    { key: 'warehouse', label: 'Entrepôt', render: m => <span className="text-xs text-muted-foreground truncate max-w-[130px] block">{warehouseById.get(m.warehouseId)?.name ?? '—'}{m.destinationWarehouseId ? ` → ${warehouseById.get(m.destinationWarehouseId)?.name ?? m.destinationWarehouseId}` : ''}</span> },
    { key: 'reference', label: 'Référence', render: m => <span className="font-mono text-[10px] text-muted-foreground">{m.reference ?? '—'}</span> },
    { key: 'reason', label: 'Motif', render: m => <span className="text-xs text-muted-foreground truncate max-w-[180px] block">{m.reason}</span> },
    { key: 'date', label: 'Date', render: m => <span className="text-xs text-muted-foreground whitespace-nowrap">{new Date(m.createdAt).toLocaleDateString('fr-FR')}</span> },
  ];

  // ── Analysis computations ──
  const consumptionByMaterial = useMemo(() => {
    const acc = new Map<string, number>();
    movements.filter(mv => mv.movementType === 'OUT' || mv.movementType === 'DAMAGE').forEach(mv => {
      const m = materialById.get(mv.materialId);
      if (!m) return;
      acc.set(mv.materialId, (acc.get(mv.materialId) ?? 0) + Math.abs(mv.quantity) * m.unitPrice);
    });
    return [...acc.entries()]
      .map(([id, value]) => ({ name: materialById.get(id)?.name ?? id, valeur: Math.round(value) }))
      .sort((a, b) => b.valeur - a.valeur)
      .slice(0, 8);
  }, [movements, materialById]);

  const consumptionByMonth = useMemo(() => {
    const acc = new Map<string, number>();
    movements.filter(mv => mv.movementType === 'OUT' || mv.movementType === 'DAMAGE').forEach(mv => {
      const m = materialById.get(mv.materialId);
      if (!m) return;
      const key = mv.createdAt.slice(0, 7);
      acc.set(key, (acc.get(key) ?? 0) + Math.abs(mv.quantity) * m.unitPrice);
    });
    return [...acc.entries()]
      .sort((a, b) => a[0].localeCompare(b[0]))
      .map(([month, value]) => ({ month: new Date(month + '-01').toLocaleDateString('fr-FR', { month: 'short', year: '2-digit' }), valeur: Math.round(value) }));
  }, [movements, materialById]);

  const rotation = useMemo(() => {
    const outByMat = new Map<string, number>();
    movements.filter(mv => mv.movementType === 'OUT').forEach(mv => outByMat.set(mv.materialId, (outByMat.get(mv.materialId) ?? 0) + Math.abs(mv.quantity)));
    return materials
      .map(m => ({ name: m.name, rotation: Number(((outByMat.get(m.id) ?? 0) / Math.max(availableStock(m), 1)).toFixed(1)) }))
      .filter(r => r.rotation > 0)
      .sort((a, b) => b.rotation - a.rotation)
      .slice(0, 8);
  }, [movements, materials]);

  return (
    <DashboardLayout>
      <PageHeader
        title="Matériaux & Inventaire"
        subtitle="Gestion complète du stock de matériaux"
        icon={<Package className="w-5 h-5" />}
        actions={
          <Can permission="materials.create">
            <button onClick={() => setMaterialDialog({ open: true, initial: null })} className="flex items-center gap-2 px-4 py-2 rounded-xl bg-primary text-primary-foreground text-sm font-medium hover:bg-primary/90">
              <Plus className="w-4 h-4" /> Nouveau matériau
            </button>
          </Can>
        }
      />

      <div className="grid grid-cols-2 lg:grid-cols-5 gap-4 mb-6">
        <StatCard title="Articles" value={stats.totalItems} icon={<Package className="w-5 h-5" />} color="primary" />
        <StatCard title="Valeur disponible" value={`${Math.round(stats.availableValue / 1000)} K DT`} icon={<DollarSign className="w-5 h-5" />} color="blue" />
        <StatCard title="Stock faible" value={stats.lowStockCount} icon={<AlertTriangle className="w-5 h-5" />} color="orange" />
        <StatCard title="Stock critique" value={stats.criticalCount} icon={<TrendingDown className="w-5 h-5" />} color="red" />
        <StatCard title="En rupture" value={stats.outOfStockCount} icon={<Boxes className="w-5 h-5" />} color="red" />
      </div>

      <Tabs value={tab} onValueChange={setTab}>
        <TabsList className="glass-card p-1 mb-5 flex-wrap h-auto">
          <TabsTrigger value="catalog" className="text-xs"><Package className="w-3.5 h-3.5 mr-1" />Catalogue</TabsTrigger>
          <TabsTrigger value="movements" className="text-xs"><ArrowRightLeft className="w-3.5 h-3.5 mr-1" />Mouvements</TabsTrigger>
          <TabsTrigger value="inventory" className="text-xs"><WarehouseIcon className="w-3.5 h-3.5 mr-1" />Inventaire</TabsTrigger>
          <TabsTrigger value="alerts" className="text-xs"><AlertTriangle className="w-3.5 h-3.5 mr-1" />Alertes</TabsTrigger>
          <TabsTrigger value="analysis" className="text-xs"><BarChart3 className="w-3.5 h-3.5 mr-1" />Analyse</TabsTrigger>
        </TabsList>

        {/* Catalogue */}
        <TabsContent value="catalog" className="space-y-4">
          <SearchFilter
            value={search} onChange={v => setSearch(v)} placeholder="Rechercher un matériau..."
            filters={[
              { key: 'category', label: 'Catégorie', value: categoryFilter, onChange: setCategoryFilter, options: CATEGORY_KEYS.map(c => ({ value: c, label: CATEGORY_LABELS[c] })) },
              { key: 'unit', label: 'Unité', value: unitFilter, onChange: setUnitFilter, options: UNIT_KEYS.map(u => ({ value: u, label: UNIT_LABELS[u] })) },
              { key: 'project', label: 'Projet', value: projectFilter, onChange: setProjectFilter, options: warehouses.filter(w => w.projectId).map(w => ({ value: w.projectId!, label: w.name.replace('Dépôt Chantier – ', '') })) },
              { key: 'stock', label: 'Statut stock', value: stockFilter, onChange: setStockFilter, options: (['ok', 'low', 'critical', 'out'] as StockStatus[]).map(s => ({ value: s, label: STOCK_LABELS[s] })) },
            ]}
          />
          <DataTable
            columns={matColumns} data={pagedMaterials} loading={loading} rowKey={m => m.id}
            page={page} pageSize={pageSize} total={filteredMaterials.length} onPageChange={setPage}
            emptyMessage="Aucun matériau ne correspond aux filtres"
          />
        </TabsContent>

        {/* Mouvements */}
        <TabsContent value="movements" className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2 flex-1 min-w-[240px]">
              <SelectInput value={mvMaterial} onChange={e => setMvMaterial(e.target.value)} className="max-w-[200px]" options={[{ value: '', label: 'Tous les matériaux' }, ...materials.map(m => ({ value: m.id, label: m.name }))]} />
              <SelectInput value={mvWarehouse} onChange={e => setMvWarehouse(e.target.value)} className="max-w-[180px]" options={[{ value: '', label: 'Tous les entrepôts' }, ...warehouses.map(w => ({ value: w.id, label: w.name }))]} />
              <SelectInput value={mvType} onChange={e => setMvType(e.target.value)} className="max-w-[150px]" options={[{ value: '', label: 'Tous les types' }, ...MOVEMENT_TYPES.map(t => ({ value: t, label: MOVEMENT_LABELS[t] }))]} />
              <input type="month" value={mvMonth} onChange={e => setMvMonth(e.target.value)} className="h-9 px-3 rounded-xl bg-muted/40 border border-border text-sm text-muted-foreground focus:outline-none focus:ring-1 focus:ring-primary/40" />
              {(mvMaterial || mvWarehouse || mvType || mvMonth) && (
                <button onClick={() => { setMvMaterial(''); setMvWarehouse(''); setMvType(''); setMvMonth(''); }} className="h-9 px-3 rounded-xl border border-border text-xs text-muted-foreground hover:bg-muted/50">Réinitialiser</button>
              )}
            </div>
            <Can permission="materials.update">
              <button onClick={() => setMovementDialog({ open: true })} className="flex items-center gap-2 px-4 py-2 rounded-xl bg-primary text-primary-foreground text-sm font-medium hover:bg-primary/90 whitespace-nowrap">
                <Plus className="w-4 h-4" /> Enregistrer un mouvement
              </button>
            </Can>
          </div>
          <DataTable columns={movColumns} data={filteredMovements} loading={loading} rowKey={m => m.id} emptyMessage="Aucun mouvement" />
        </TabsContent>

        {/* Inventaire par entrepôt */}
        <TabsContent value="inventory" className="space-y-4">
          {!inventoryPerm.can.read ? (
            <EmptyState icon={<WarehouseIcon className="w-8 h-8" />} title="Accès restreint" description="Vous n'avez pas la permission de consulter l'inventaire." />
          ) : (
            <>
              <MapView
                height="440px"
                points={warehouses.map(w => {
                  const occ = occupancyPct(w);
                  return {
                    id: w.id, name: w.name, latitude: w.latitude, longitude: w.longitude, address: w.address,
                    subtitle: w.location,
                    tone: occ >= 85 ? 'destructive' : occ >= 60 ? 'warning' : 'success',
                    meta: [
                      { label: 'Occupation', value: `${occ}%` },
                      { label: 'Utilisé', value: `${w.currentUsage.toLocaleString('fr-FR')} / ${w.capacity.toLocaleString('fr-FR')}` },
                    ],
                  };
                })}
                radiusOf={p => {
                  const w = warehouses.find(x => x.id === p.id);
                  return w ? Math.max(300, Math.round(w.capacity / 2)) : undefined;
                }}
              />
              <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4">
                {warehouses.map(w => {
                  const occ = occupancyPct(w);
                  const stored = materials.filter(m => m.warehouseId === w.id);
                  return (
                    <div key={w.id} className="glass-card p-5 space-y-3">
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <h3 className="font-semibold text-sm truncate">{w.name}</h3>
                          <p className="text-xs text-muted-foreground truncate">{w.location}</p>
                        </div>
                        <span className={cn('text-[10px] px-2 py-0.5 rounded-full border whitespace-nowrap', occ >= 85 ? 'bg-destructive/10 text-destructive border-destructive/20' : occ >= 60 ? 'bg-orange-500/10 text-orange-400 border-orange-500/20' : 'bg-green-500/10 text-green-400 border-green-500/20')}>{occ}%</span>
                      </div>
                      <div>
                        <div className="flex justify-between text-[10px] text-muted-foreground mb-1">
                          <span>Utilisation</span><span>{w.currentUsage.toLocaleString('fr-FR')} / {w.capacity.toLocaleString('fr-FR')}</span>
                        </div>
                        <div className="h-1.5 bg-muted rounded-full overflow-hidden">
                          <div className={cn('h-full rounded-full', occ >= 85 ? 'bg-destructive' : occ >= 60 ? 'bg-orange-400' : 'bg-primary')} style={{ width: `${Math.min(occ, 100)}%` }} />
                        </div>
                      </div>
                      <div className="text-xs text-muted-foreground">{stored.length} matériau{stored.length > 1 ? 'x' : ''} stocké{stored.length > 1 ? 's' : ''}</div>
                      <div className="flex flex-wrap gap-1">
                        {stored.slice(0, 6).map(m => (
                          <span key={m.id} className="text-[10px] px-1.5 py-0.5 rounded bg-muted/50 text-muted-foreground">{m.name}</span>
                        ))}
                        {stored.length > 6 && <span className="text-[10px] text-muted-foreground">+{stored.length - 6}</span>}
                      </div>
                      <Can permission="inventory.adjust">
                        <button onClick={() => setMovementDialog({ open: true, warehouseId: w.id, type: 'ADJUSTMENT' })} className="w-full h-8 rounded-lg bg-muted/40 text-xs hover:bg-muted/60 flex items-center justify-center gap-1.5">
                          <ArrowRightLeft className="w-3.5 h-3.5" /> Ajuster l&apos;inventaire
                        </button>
                      </Can>
                    </div>
                  );
                })}
              </div>
            </>
          )}
        </TabsContent>

        {/* Alertes / seuils bas */}
        <TabsContent value="alerts" className="space-y-4">
          {stockAlerts.length > 0 && (
            <div className="space-y-2">
              <h3 className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">Alertes générées automatiquement</h3>
              {stockAlerts.map(alert => (
                <div key={alert.id} className="glass-card p-3 flex items-start gap-3 border-l-4 border-orange-400/60">
                  <AlertTriangle className="w-4 h-4 text-orange-400 mt-0.5 flex-shrink-0" />
                  <div className="min-w-0 flex-1">
                    <p className="text-sm font-medium">{alert.materialName}</p>
                    <p className="text-xs text-muted-foreground">{alert.message}</p>
                    <p className="text-[10px] text-muted-foreground/70">{new Date(alert.createdAt).toLocaleString('fr-FR')}</p>
                  </div>
                </div>
              ))}
            </div>
          )}
          {lowStock.length === 0 && stockAlerts.length === 0 ? (
            <EmptyState icon={<Package className="w-8 h-8" />} title="Aucune alerte" description="Tous les matériaux sont au-dessus de leur seuil bas." />
          ) : (
            <div className="space-y-2">
              {lowStock.length > 0 && <h3 className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">Réapprovisionnements suggérés</h3>}
              {lowStock.map(m => (
                <div key={m.id} className="glass-card p-4 flex flex-col sm:flex-row sm:items-center gap-3">
                  <div className={cn('w-9 h-9 rounded-lg flex items-center justify-center flex-shrink-0', stockStatus(m) === 'ok' ? 'bg-green-500/10 text-green-400' : 'bg-destructive/10 text-destructive')}>
                    <AlertTriangle className="w-4 h-4" />
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-2">
                      <p className="text-sm font-medium truncate">{m.name}</p>
                      <StatusPill status={stockStatus(m)} />
                    </div>
                    <p className="text-xs text-muted-foreground">{availableStock(m)} disponible / seuil {m.minimumStock} {UNIT_LABELS[m.unit]} · {m.reservedStock} réservé · {warehouseById.get(m.warehouseId)?.name ?? '—'}</p>
                  </div>
                  <div className="flex items-center gap-3 sm:justify-end">
                    <div className="text-right">
                      <p className="text-[10px] text-muted-foreground uppercase">Commander</p>
                      <p className="text-sm font-medium">{recommendedQty(m)} {UNIT_LABELS[m.unit]}</p>
                    </div>
                    <Can permission="materials.create">
                      <button onClick={() => setOrderTarget(m)} className="h-9 px-3 rounded-xl bg-primary text-primary-foreground text-xs font-medium hover:bg-primary/90 flex items-center gap-1.5 whitespace-nowrap">
                        <ShoppingCart className="w-3.5 h-3.5" /> Commander
                      </button>
                    </Can>
                  </div>
                </div>
              ))}
            </div>
          )}
        </TabsContent>

        {/* Analyse */}
        <TabsContent value="analysis" className="space-y-4">
          <div className="grid lg:grid-cols-2 gap-4">
            <div className="glass-card p-5">
              <h3 className="text-sm font-semibold mb-3 flex items-center gap-2"><BarChart3 className="w-4 h-4 text-primary" /> Top sorties par matériau (DT)</h3>
              {consumptionByMaterial.length === 0 ? <p className="text-xs text-muted-foreground py-8 text-center">Pas de données de consommation.</p> : (
                <div className="h-64">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={consumptionByMaterial} layout="vertical" margin={{ left: 20, right: 20 }}>
                      <CartesianGrid strokeDasharray="3 3" stroke="#334155" />
                      <XAxis type="number" tick={{ fontSize: 11, fill: '#94a3b8' }} />
                      <YAxis type="category" dataKey="name" width={120} tick={{ fontSize: 10, fill: '#94a3b8' }} />
                      <Tooltip contentStyle={{ background: '#0b1120', border: '1px solid #1e293b', borderRadius: 8, fontSize: 12 }} formatter={(v: number) => [`${v.toLocaleString('fr-FR')} DT`, 'Sorties']} />
                      <Bar dataKey="valeur" fill="#10b981" radius={[0, 4, 4, 0]} />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              )}
            </div>
            <div className="glass-card p-5">
              <h3 className="text-sm font-semibold mb-3 flex items-center gap-2"><LineChartIcon className="w-4 h-4 text-primary" /> Consommation par période (DT)</h3>
              {consumptionByMonth.length === 0 ? <p className="text-xs text-muted-foreground py-8 text-center">Pas de données de consommation.</p> : (
                <div className="h-64">
                  <ResponsiveContainer width="100%" height="100%">
                    <LineChart data={consumptionByMonth} margin={{ left: 10, right: 20, top: 10 }}>
                      <CartesianGrid strokeDasharray="3 3" stroke="#334155" />
                      <XAxis dataKey="month" tick={{ fontSize: 11, fill: '#94a3b8' }} />
                      <YAxis tick={{ fontSize: 11, fill: '#94a3b8' }} />
                      <Tooltip contentStyle={{ background: '#0b1120', border: '1px solid #1e293b', borderRadius: 8, fontSize: 12 }} formatter={(v: number) => [`${v.toLocaleString('fr-FR')} DT`, 'Consommé']} />
                      <Legend wrapperStyle={{ fontSize: 11 }} />
                      <Line type="monotone" dataKey="valeur" name="Consommation" stroke="#3b82f6" strokeWidth={2} dot={{ r: 3 }} />
                    </LineChart>
                  </ResponsiveContainer>
                </div>
              )}
            </div>
          </div>
          <div className="glass-card p-5">
            <h3 className="text-sm font-semibold mb-3 flex items-center gap-2"><TrendingDown className="w-4 h-4 text-primary" /> Rotation de stock (sorties / stock actuel)</h3>
            {rotation.length === 0 ? <p className="text-xs text-muted-foreground py-8 text-center">Pas de données.</p> : (
              <div className="h-64">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={rotation} margin={{ left: 10, right: 20 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#334155" />
                    <XAxis dataKey="name" tick={{ fontSize: 10, fill: '#94a3b8' }} interval={0} angle={-15} textAnchor="end" height={60} />
                    <YAxis tick={{ fontSize: 11, fill: '#94a3b8' }} />
                    <Tooltip contentStyle={{ background: '#0b1120', border: '1px solid #1e293b', borderRadius: 8, fontSize: 12 }} formatter={(v: number) => [`${v}×`, 'Rotation']} />
                    <Bar dataKey="rotation" radius={[4, 4, 0, 0]}>
                      {rotation.map((_, i) => <Cell key={i} fill={i < 3 ? '#f59e0b' : '#10b981'} />)}
                    </Bar>
                  </BarChart>
                </ResponsiveContainer>
              </div>
            )}
          </div>
        </TabsContent>
      </Tabs>

      <MaterialDialog
        open={materialDialog.open} initial={materialDialog.initial}
        suppliers={suppliers} warehouses={warehouses}
        onOpenChange={o => !o && setMaterialDialog({ open: false, initial: null })} onSaved={load}
      />
      <MovementDialog
        open={movementDialog.open} onOpenChange={o => !o && setMovementDialog({ open: false })}
        materials={materials} warehouses={warehouses}
        defaultMaterialId={movementDialog.materialId} defaultWarehouseId={movementDialog.warehouseId} defaultType={movementDialog.type} onSaved={load}
      />
      <OrderDialog
        open={!!orderTarget} material={orderTarget} suppliers={suppliers} warehouses={warehouses}
        onOpenChange={o => !o && setOrderTarget(null)} onSaved={load}
      />

      <ConfirmDialog
        open={!!deleteTarget} onOpenChange={o => !o && setDeleteTarget(null)}
        title="Supprimer le matériau"
        description={`Supprimer "${deleteTarget?.name}" ? Les mouvements déjà enregistrés sont conservés.`}
        confirmLabel="Supprimer" variant="destructive" onConfirm={handleDelete}
      />
    </DashboardLayout>
  );
}
