// ============================================================
// SmartSite AI – Materials Management (Enhanced)
// Fully aligned with SmartSite design system (dark/light glass-card)
// Tabs: Materials · Alerts · Expiring · Auto Orders · Consumption
//       Anomalies · Forecast · Flow Log · Smart Score · ML Training
// ============================================================
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Package, Plus, AlertTriangle, TrendingDown, Boxes, Truck, RefreshCw,
  FileText, BarChart3, Eye, Pencil, Trash2, QrCode, Download, Upload,
  Scan, Bot, ShoppingCart, CheckCircle2, Clock, Filter, Brain,
  Activity, Zap, TrendingUp, ArrowDown, ArrowUp, History,
  Cpu, Star, XCircle, Search,
} from 'lucide-react';
import {
  BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer,
  LineChart, Line, Legend, Cell, ReferenceLine,
} from 'recharts';
import DashboardLayout from '@/components/dashboard/DashboardLayout';
import { PageHeader } from '@/components/common/PageHeader';
import { StatCard } from '@/components/common/StatCard';
import { SearchFilter } from '@/components/common/SearchFilter';
import { ConfirmDialog } from '@/components/common/ConfirmDialog';
import { Can } from '@/components/common/PermissionGate';
import { usePermission } from '@/hooks/usePermission';
import { EmptyState } from '@/components/common/EmptyState';
import { StatusBadge } from '@/components/common/StatusBadge';
import { availableStock, materialsService, type StockAlert } from '@/services/materials.service';
import { projectsService } from '@/services/projects.service';
import { suppliersService } from '@/services/suppliers.service';
import { isApiMode } from '@/lib/auth-config';
import { MOCK_SUPPLIERS } from '@/mocks/suppliers.mock';
import { MOCK_WAREHOUSES } from '@/mocks/warehouses.mock';
import { MOCK_PROJECTS } from '@/mocks/projects.mock';
import {
  MOCK_MATERIALS_EXTENDED, MOCK_FLOW_LOG, MOCK_SMART_SCORES, MOCK_ML_HISTORY,
  type FlowLogEntry, type SmartScoreData, type MLDataPoint,
} from '@/mocks/materials-extended.mock';
import type { Material, MaterialCategory, MaterialUnit, Project, StockMovement, Supplier, Warehouse } from '@/types';
import { toast } from 'sonner';
import { cn } from '@/lib/utils';
import { DeliveryTrackingView } from './components/DeliveryTrackingView';
import { DeliveryDashboard } from './components/DeliveryDashboard';
import { NewOrderDialog } from './components/NewOrderDialog';

// ── Constants ──────────────────────────────────────────────
const API_MODE = isApiMode();

const CAT_LABELS: Record<MaterialCategory, string> = {
  concrete: 'Béton', steel: 'Acier', wood: 'Bois', electrical: 'Électricité',
  plumbing: 'Plomberie', finishing: 'Finitions', equipment: 'Équipement',
  safety: 'Sécurité', chemicals: 'Produits chimiques',
};
const UNIT_LABELS: Record<MaterialUnit, string> = {
  kg: 'kg', ton: 'tonne', m3: 'm³', m2: 'm²', m: 'm',
  unit: 'unité', liter: 'litre', bag: 'sac', roll: 'rouleau', box: 'boîte',
};

type StockStatus = 'ok' | 'low' | 'critical' | 'out';
function stockStatus(m: Material): StockStatus {
  if (m.minimumStock <= 0) return 'ok';
  const available = availableStock(m);
  if (available === 0) return 'out';
  if (available <= m.minimumStock) return 'critical';
  if (available <= m.minimumStock * 1.2) return 'low';
  return 'ok';
}
const STATUS_LABEL: Record<StockStatus, string> = { ok: 'In Stock', low: 'Low Stock', critical: 'Critical', out: 'Out of Stock' };
const STATUS_CLS: Record<StockStatus, string> = {
  ok: 'bg-green-500/10 text-green-400 border-green-500/20',
  low: 'bg-yellow-500/10 text-yellow-400 border-yellow-500/20',
  critical: 'bg-orange-500/10 text-orange-400 border-orange-500/20',
  out: 'bg-destructive/10 text-destructive border-destructive/20',
};

/** Demo keeps the static mock references; API mode loads real reference data. */
function useReferenceData() {
  const [suppliers, setSuppliers] = useState<Supplier[]>(API_MODE ? [] : MOCK_SUPPLIERS);
  const [warehouses, setWarehouses] = useState<Warehouse[]>(API_MODE ? [] : MOCK_WAREHOUSES);
  const [projects, setProjects] = useState<Project[]>(API_MODE ? [] : MOCK_PROJECTS);

  useEffect(() => {
    if (!API_MODE) return;
    let active = true;
    void Promise.all([
      suppliersService.getAll().catch(() => [] as Supplier[]),
      materialsService.listWarehouses().catch(() => [] as Warehouse[]),
      projectsService.getAll().catch(() => [] as Project[]),
    ])
      .then(([nextSuppliers, nextWarehouses, nextProjects]) => {
        if (!active) return;
        setSuppliers(nextSuppliers);
        setWarehouses(nextWarehouses);
        setProjects(nextProjects);
      })
      .catch(() => {
        if (!active) return;
        setSuppliers([]);
        setWarehouses([]);
        setProjects([]);
      });
    return () => { active = false; };
  }, []);

  return { suppliers, warehouses, projects };
}

// ── Stock bar ───────────────────────────────────────────────
function StockBar({ current, min, max }: { current: number; min: number; max: number }) {
  if (min === 0) return <span className="text-sm text-muted-foreground">{current}</span>;
  const pct = max > 0 ? Math.min((current / max) * 100, 100) : 100;
  const s = stockStatus({ currentStock: current, reservedStock: 0, minimumStock: min } as Material);
  const barCls = s === 'ok' ? 'bg-primary' : s === 'low' ? 'bg-yellow-400' : 'bg-destructive';
  return (
    <div className="flex items-center gap-2">
      <div className="w-16 h-1.5 bg-muted rounded-full overflow-hidden flex-shrink-0">
        <div className={cn('h-full rounded-full transition-all', barCls)} style={{ width: `${pct}%` }} />
      </div>
      <span className={cn('text-sm font-medium', s !== 'ok' && 'text-destructive')}>{current}</span>
      {s !== 'ok' && <AlertTriangle className="w-3 h-3 text-destructive" />}
    </div>
  );
}

// ── Material badge ──────────────────────────────────────────
function StockBadge({ m }: { m: Material }) {
  const s = stockStatus(m);
  return <span className={cn('text-[10px] px-2 py-0.5 rounded-full border font-semibold', STATUS_CLS[s])}>{STATUS_LABEL[s]}</span>;
}

// ══════════════════════════════════════════════════════════════
// DETAIL MODAL
// ══════════════════════════════════════════════════════════════
function MaterialDetailModal({ m, suppliers, warehouses, projects, onClose, onOrder }: {
  m: Material; suppliers: Supplier[]; warehouses: Warehouse[]; projects: Project[];
  onClose: () => void; onOrder: () => void;
}) {
  const supplier = suppliers.find(s => s.id === m.supplierId);
  const warehouse = warehouses.find(w => w.id === m.warehouseId);
  const project = projects.find(p => p.id === warehouse?.projectId);
  const s = stockStatus(m);
  const [aiLoading, setAiLoading] = useState(!API_MODE);
  const [weatherLoading, setWeatherLoading] = useState(!API_MODE);

  useEffect(() => {
    if (API_MODE) return;
    const weatherTimer = setTimeout(() => setWeatherLoading(false), 900);
    const aiTimer = setTimeout(() => setAiLoading(false), 1500);
    return () => { clearTimeout(weatherTimer); clearTimeout(aiTimer); };
  }, []);

  const daysLeft = s !== 'ok'
    ? Math.max(0, Math.round(availableStock(m) / Math.max(1, m.minimumStock / 7)))
    : null;
  const aiStatus = s === 'ok' ? 'SÉCURISÉ' : s === 'low' ? 'ATTENTION' : 'CRITIQUE';
  const aiCls = s === 'ok' ? 'bg-primary/10 text-primary border-primary/20' : s === 'low' ? 'bg-yellow-500/10 text-yellow-400 border-yellow-500/20' : 'bg-destructive/10 text-destructive border-destructive/20';

  return (
    <div className="fixed inset-0 z-[800] flex items-end sm:items-center justify-center bg-black/60 p-2 sm:p-4">
      <div className="glass-card w-full max-w-md max-h-[90vh] overflow-y-auto border border-border shadow-2xl">
        <div className="flex items-center justify-between px-5 pt-5 pb-3 border-b border-border">
          <div className="flex items-center gap-2">
            <Package className="w-5 h-5 text-primary" />
            <h2 className="font-bold text-foreground">{m.name}</h2>
            <span className="text-xs text-muted-foreground font-mono">({m.code})</span>
          </div>
          <button onClick={onClose} className="text-muted-foreground hover:text-foreground text-xl leading-none">×</button>
        </div>
        <div className="px-5 pb-5 pt-4 space-y-3">
          <div className="grid grid-cols-2 gap-3">
            <div className="bg-muted/20 rounded-xl p-3 border border-border">
              <p className="text-[10px] text-muted-foreground mb-0.5">Code</p>
              <p className="font-bold text-foreground text-sm">{m.code}</p>
            </div>
            <div className="bg-muted/20 rounded-xl p-3 border border-border">
              <p className="text-[10px] text-muted-foreground mb-0.5">Catégorie</p>
              <p className="font-bold text-foreground text-sm">{CAT_LABELS[m.category]}</p>
            </div>
            <div className="bg-muted/20 rounded-xl p-3 border border-border">
              <p className="text-[10px] text-muted-foreground mb-0.5">Quantité</p>
              <p className="font-bold text-foreground text-sm">{availableStock(m)} {UNIT_LABELS[m.unit]}</p>
              <StockBadge m={m} />
            </div>
            <div className="bg-muted/20 rounded-xl p-3 border border-border">
              <p className="text-[10px] text-muted-foreground mb-0.5">Site assigné</p>
              <p className="font-bold text-foreground text-sm">{project?.name.split('–')[0].trim() ?? warehouse?.name ?? '—'}</p>
              <p className="text-[10px] text-muted-foreground">{project?.location ?? warehouse?.location ?? ''}</p>
              {project?.latitude && (
                <div className="mt-1 px-2 py-1 rounded-lg border border-blue-500/30 bg-blue-500/10">
                  <p className="text-[10px] font-semibold text-blue-400 flex items-center gap-0.5">📍 GPS Coordinates:</p>
                  <p className="text-[10px] font-mono text-red-400">{project.latitude.toFixed(6)}, {project.longitude?.toFixed(6)}</p>
                </div>
              )}
            </div>
          </div>

          {/* Stock levels */}
          <div className="bg-muted/20 rounded-xl p-3 border border-border space-y-2 text-sm">
            <p className="text-xs font-semibold text-muted-foreground uppercase tracking-wide">Niveaux de stock</p>
            {[
              ['Actuel (physique)', m.currentStock, ''],
              ['Réservé', m.reservedStock, 'text-blue-400'],
              ['Disponible', availableStock(m), 'text-primary'],
              ['Minimum', m.minimumStock, 'text-yellow-400'],
              ['Maximum', m.maximumStock, ''],
            ].map(([l, v, c]) => (
              <div key={String(l)} className="flex justify-between">
                <span className="text-muted-foreground">{l}</span>
                <span className={cn('font-semibold', String(c))}>{v} {UNIT_LABELS[m.unit]}</span>
              </div>
            ))}
          </div>

          {/* Weather */}
          <div className="bg-muted/20 rounded-xl p-4 border border-border">
            <div className="flex items-center justify-between mb-2">
              <p className="text-sm font-semibold text-foreground">⛅ Météo – {project?.location?.split(',')[0] ?? 'Chantier'}</p>
              <button className="text-muted-foreground hover:text-foreground"><RefreshCw className="w-3.5 h-3.5" /></button>
            </div>
            {API_MODE ? (
              <p className="text-xs text-muted-foreground">Données météo simulées indisponibles en mode API.</p>
            ) : weatherLoading ? (
              <div className="flex items-center gap-2 text-muted-foreground text-xs">
                <div className="w-4 h-4 border-2 border-primary border-t-transparent rounded-full animate-spin" />
                Chargement météo…
              </div>
            ) : (
              <div className="flex items-center gap-3">
                <span className="text-3xl">⛅</span>
                <div>
                  <p className="text-2xl font-bold text-foreground">29°C</p>
                  <p className="text-xs text-muted-foreground">Partiellement nuageux</p>
                </div>
                <div className="ml-auto text-right text-xs text-muted-foreground space-y-0.5">
                  <p>Ressenti: 28°C</p>
                  <p>Humidité: 31%</p>
                  <p>Vent: 24 km/h</p>
                </div>
              </div>
            )}
          </div>

          {/* AI Prediction */}
          <div className="bg-muted/20 rounded-xl p-4 border border-border">
            <div className="flex items-center justify-between mb-2">
              <p className="text-sm font-semibold text-foreground flex items-center gap-1.5">
                <Brain className="w-4 h-4 text-purple-400" /> Prédiction AI
              </p>
              <button className="text-muted-foreground hover:text-foreground"><RefreshCw className="w-3.5 h-3.5" /></button>
            </div>
            {API_MODE ? (
              <p className="text-xs text-muted-foreground">Prédiction IA simulée indisponible en mode API.</p>
            ) : aiLoading ? (
              <div className="flex items-center gap-2 text-muted-foreground text-xs">
                <div className="w-4 h-4 border-2 border-purple-400 border-t-transparent rounded-full animate-spin" />
                Génération de prédiction…
              </div>
            ) : (
              <div className="space-y-2 text-sm">
                <div className="flex justify-between">
                  <span className="text-muted-foreground">Statut:</span>
                  <span className={cn('px-2 py-0.5 rounded-full border text-xs font-bold', aiCls)}>{aiStatus}</span>
                </div>
                {daysLeft !== null && (
                  <div className="flex justify-between">
                    <span className="text-muted-foreground">Rupture dans:</span>
                    <span className="text-destructive font-semibold">~{daysLeft}j</span>
                  </div>
                )}
                <div className="flex justify-between">
                  <span className="text-muted-foreground">Consommation/j:</span>
                  <span className="font-medium">{(Math.max(1, availableStock(m) / Math.max(1, m.minimumStock))).toFixed(1)} {UNIT_LABELS[m.unit]}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-muted-foreground">À commander:</span>
                  <span className="font-bold text-primary">{Math.max(0, m.minimumStock * 2 - availableStock(m))} {UNIT_LABELS[m.unit]}</span>
                </div>
              </div>
            )}
          </div>

          {supplier && (
            <div className="bg-muted/20 rounded-xl p-3 border border-border text-sm">
              <p className="text-[10px] text-muted-foreground mb-1">Fournisseur principal</p>
              <p className="font-semibold text-foreground">{supplier.name.split('–')[0].trim()}</p>
              <p className="text-xs text-muted-foreground">Délai: {supplier.deliveryTime}j · ⭐{supplier.rating.toFixed(1)}</p>
            </div>
          )}

          <div className="flex gap-2 pt-1">
            <Can permission="orders.create" disabledHint="Création de commande non autorisée">
              <button onClick={onOrder} className="flex-1 h-10 rounded-xl bg-primary text-primary-foreground text-sm font-semibold hover:bg-primary/90 flex items-center justify-center gap-1.5">
                <ShoppingCart className="w-4 h-4" /> Commander
              </button>
            </Can>
            <button onClick={onClose} className="px-4 h-10 rounded-xl border border-border text-sm text-muted-foreground hover:bg-muted/50">Fermer</button>
          </div>
        </div>
      </div>
    </div>
  );
}

// ══════════════════════════════════════════════════════════════
// AUTO ORDERS TAB
// ══════════════════════════════════════════════════════════════
function AutoOrdersTab({ materials, suppliers, onOrder }: {
  materials: Material[]; suppliers: Supplier[]; onOrder: (m: Material) => void;
}) {
  const urgent = materials.filter(m => ['out', 'critical'].includes(stockStatus(m)));
  const monitor = materials.filter(m => stockStatus(m) === 'low');

  const getRateStr = () => '1.35/h';
  const getStockoutStr = (m: Material) => {
    const h = availableStock(m) === 0 ? 0 : Math.max(1, Math.round(availableStock(m) / 1.35));
    return h === 0 ? 'Rupture maintenant' : `dans ${h}h`;
  };
  const getRecommendedQty = (m: Material) => Math.max(m.minimumStock * 2, 50);

  return (
    <div className="space-y-5">
      {urgent.length > 0 && (
        <div>
          <div className="flex items-center gap-2 mb-3 p-3 rounded-xl bg-destructive/10 border border-destructive/20">
            <AlertTriangle className="w-5 h-5 text-destructive" />
            <span className="font-bold text-destructive">Urgent – Imminent stockout ({urgent.length})</span>
          </div>
          <div className="space-y-2">
            {urgent.map(m => {
              const qty = getRecommendedQty(m);
              return (
                <div key={m.id} className="glass-card p-4 border-l-4 border-destructive">
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center gap-2 flex-wrap mb-1">
                        <span className="font-bold text-foreground">{m.name}</span>
                        <span className="text-xs text-muted-foreground font-mono">({m.code})</span>
                        <span className="text-[10px] px-1.5 py-0.5 rounded-full bg-destructive/10 text-destructive border border-destructive/20 font-bold">Imminent stockout!</span>
                      </div>
                      <p className="text-xs text-muted-foreground">Stock: {availableStock(m)} {UNIT_LABELS[m.unit]} · Consommation: {getRateStr()}</p>
                      <p className="text-[11px] text-destructive">Stock critique: {m.minimumStock} {UNIT_LABELS[m.unit]} restants</p>
                    </div>
                    <div className="flex items-center gap-2 flex-shrink-0">
                      <span className="text-xs text-orange-400">Stockout {getStockoutStr(m)}</span>
                      <Can permission="orders.create" disabledHint="Création de commande non autorisée">
                        <button onClick={() => onOrder(m)} className="flex items-center gap-1 px-3 py-1.5 rounded-xl bg-orange-500 text-white text-xs font-bold hover:bg-orange-600">
                          <Truck className="w-3 h-3" /> Order ({qty})
                        </button>
                      </Can>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {monitor.length > 0 && (
        <div>
          <div className="flex items-center gap-2 mb-3 p-3 rounded-xl bg-yellow-500/10 border border-yellow-500/20">
            <Clock className="w-5 h-5 text-yellow-400" />
            <span className="font-bold text-yellow-400">Monitor – Low stock ({monitor.length})</span>
          </div>
          <div className="space-y-2">
            {monitor.map(m => {
              const qty = getRecommendedQty(m);
              const supplier = suppliers.find(s => s.id === m.supplierId);
              return (
                <div key={m.id} className="glass-card p-4 border-l-4 border-yellow-400">
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center gap-2 mb-1">
                        <span className="font-bold text-foreground">{m.name}</span>
                        <span className="text-xs text-muted-foreground font-mono">({m.code})</span>
                      </div>
                      <p className="text-xs text-muted-foreground">
                        Stock: {availableStock(m)} {UNIT_LABELS[m.unit]} · Seuil: {qty} recommandé · Délai: {supplier?.deliveryTime ?? 7}j
                      </p>
                    </div>
                    <div className="flex items-center gap-2 flex-shrink-0">
                      <span className="text-xs text-yellow-400">37h restant</span>
                      <Can permission="orders.create" disabledHint="Création de commande non autorisée">
                        <button onClick={() => onOrder(m)} className="flex items-center gap-1 px-3 py-1.5 rounded-xl bg-yellow-500 text-white text-xs font-bold hover:bg-yellow-600">
                          <Truck className="w-3 h-3" /> Orders ({qty})
                        </button>
                      </Can>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {urgent.length === 0 && monitor.length === 0 && (
        <EmptyState icon={<CheckCircle2 className="w-8 h-8 text-primary" />} title="Tout est en ordre" description="Aucune alerte de stock détectée." />
      )}
    </div>
  );
}

// ══════════════════════════════════════════════════════════════
// CONSUMPTION TAB
// ══════════════════════════════════════════════════════════════
function ConsumptionTab({ materials, movements, warehouses, projects }: {
  materials: Material[]; movements: StockMovement[]; warehouses: Warehouse[]; projects: Project[];
}) {
  const [siteFilter, setSiteFilter] = useState('');
  const [subTab, setSubTab] = useState<'consumption' | 'history'>('consumption');

  const siteMaterials = useMemo(() => {
    const whIds = new Set(
      warehouses.filter(w => !siteFilter || w.projectId === siteFilter).map(w => w.id)
    );
    return materials.filter(m => whIds.has(m.warehouseId));
  }, [materials, siteFilter, warehouses]);

  const outMovements = movements.filter(mv => mv.movementType === 'OUT' || mv.movementType === 'DAMAGE');
  const totalConsumed = outMovements.reduce((s, mv) => s + Math.abs(mv.quantity), 0);
  const totalPlanned = siteMaterials.reduce((s, m) => s + m.maximumStock, 0);
  const remaining = Math.max(0, totalPlanned - totalConsumed);
  const pctStr = totalPlanned > 0 ? (totalConsumed / totalPlanned * 100).toFixed(1) : '0.0';

  // Flow log augmented with extended data
  const flowEntries: FlowLogEntry[] = useMemo(() => {
    const fromMovements: FlowLogEntry[] = movements.map(mv => ({
      id: mv.id,
      materialId: mv.materialId,
      type: mv.movementType === 'IN' || mv.movementType === 'RETURN' ? 'IN' as const : 'OUT' as const,
      quantity: mv.quantity,
      previousStock: mv.previousStock,
      newStock: mv.newStock,
      projectId: mv.projectId,
      userId: mv.userId,
      reason: mv.reason,
      reference: mv.reference,
      date: mv.createdAt,
    }));
    const extra = API_MODE ? [] as FlowLogEntry[] : MOCK_FLOW_LOG;
    return [...extra, ...fromMovements].sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime());
  }, [movements]);

  const totalIn = flowEntries.filter(e => e.type === 'IN').reduce((s, e) => s + Math.abs(e.quantity), 0);
  const totalOut = flowEntries.filter(e => e.type === 'OUT').reduce((s, e) => s + Math.abs(e.quantity), 0);
  const anomalies = flowEntries.filter(e => e.type === 'ANOMALY').length;

  return (
    <div className="space-y-4">
      {/* Header */}
      <div className="flex items-center justify-between flex-wrap gap-3 glass-card p-4 border border-primary/20">
        <div>
          <h3 className="font-bold text-foreground flex items-center gap-2"><BarChart3 className="w-5 h-5 text-primary" /> Site Consumption Tracking</h3>
          <p className="text-xs text-muted-foreground">Gestion intelligente des matériaux par site</p>
        </div>
        <div className="flex items-center gap-2 flex-wrap">
          <select
            value={siteFilter}
            onChange={e => setSiteFilter(e.target.value)}
            className="h-8 px-2 rounded-xl border border-border bg-muted/40 text-sm focus:outline-none focus:ring-1 focus:ring-primary/40"
          >
            <option value="">Tous les sites</option>
            {projects.filter(p => p.latitude).map(p => <option key={p.id} value={p.id}>{p.name.split('–')[0].trim()}</option>)}
          </select>
          <button disabled={API_MODE} title={API_MODE ? 'Simulation indisponible en mode API' : undefined} className="h-8 px-2.5 rounded-xl border border-border text-xs hover:bg-muted/50 flex items-center gap-1 disabled:opacity-50"><RefreshCw className="w-3 h-3" />Refresh</button>
          <button disabled={API_MODE} title={API_MODE ? 'Rapport IA simulé indisponible en mode API' : undefined} className="h-8 px-2.5 rounded-xl bg-purple-500/10 border border-purple-500/20 text-purple-400 text-xs flex items-center gap-1 disabled:opacity-50"><Bot className="w-3 h-3" />AI Report</button>
          <button disabled={API_MODE} title={API_MODE ? 'Formulaire simulé indisponible en mode API' : undefined} className="h-8 px-2.5 rounded-xl bg-primary text-primary-foreground text-xs flex items-center gap-1 disabled:opacity-50"><Plus className="w-3 h-3" />Add Material</button>
        </div>
      </div>

      {/* KPIs */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        {[
          { label: 'Total Quantity', value: totalPlanned.toLocaleString('fr-FR'), sub: 'planifié', color: '' },
          { label: 'Consumed', value: totalConsumed.toLocaleString('fr-FR'), sub: `${pctStr}%`, color: 'text-green-400' },
          { label: 'Remaining', value: remaining.toLocaleString('fr-FR'), sub: 'à consommer', color: 'text-yellow-400' },
          { label: 'Overall Progress', value: `${pctStr}%`, sub: `${siteMaterials.length} matériaux`, color: '' },
        ].map(s => (
          <div key={s.label} className="glass-card p-4 border border-border">
            <p className="text-xs text-muted-foreground">{s.label}</p>
            <p className={cn('text-2xl font-bold mt-0.5', s.color || 'text-foreground')}>{s.value}</p>
            <p className="text-xs text-muted-foreground">{s.sub}</p>
          </div>
        ))}
      </div>

      {/* Sub-tabs */}
      <div className="flex gap-1 glass-card p-1 rounded-xl w-fit">
        {(['consumption', 'history'] as const).map(t => (
          <button key={t} onClick={() => setSubTab(t)} className={cn('px-4 py-1.5 rounded-lg text-xs font-medium transition-colors', subTab === t ? 'bg-primary text-primary-foreground' : 'text-muted-foreground hover:text-foreground')}>
            {t === 'consumption' ? <><Package className="w-3.5 h-3.5 inline mr-1" />Consumption</> : <><History className="w-3.5 h-3.5 inline mr-1" />History</>}
          </button>
        ))}
      </div>

      {subTab === 'consumption' && (
        <div className="glass-card overflow-hidden border border-border">
          <div className="px-4 py-3 border-b border-border flex items-center gap-2">
            <Package className="w-4 h-4 text-primary" />
            <span className="font-semibold text-sm">Site Materials {siteFilter ? `– ${projects.find(p => p.id === siteFilter)?.name.split('–')[0].trim()}` : '– All'}</span>
          </div>
          <div className="divide-y divide-border/50">
            {siteMaterials.length === 0
              ? <p className="p-6 text-sm text-muted-foreground text-center">Aucun matériau pour ce site</p>
              : siteMaterials.map(m => {
                const consumed = movements.filter(mv => mv.materialId === m.id && (mv.movementType === 'OUT' || mv.movementType === 'DAMAGE')).reduce((s, mv) => s + Math.abs(mv.quantity), 0);
                const planned = m.maximumStock;
                const pct = planned > 0 ? Math.min((consumed / planned) * 100, 100) : 0;
                return (
                  <div key={m.id} className="px-4 py-3 flex items-center gap-3 hover:bg-muted/20 transition-colors">
                    <CheckCircle2 className={cn('w-4 h-4 flex-shrink-0', pct > 50 ? 'text-primary' : 'text-muted-foreground/40')} />
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center gap-2 mb-1">
                        <p className="text-sm font-medium text-foreground">{m.name}</p>
                        <span className="text-[10px] text-muted-foreground">{m.code} · {CAT_LABELS[m.category]}</span>
                      </div>
                      <div className="flex items-center gap-2">
                        <div className="flex-1 h-1.5 bg-muted rounded-full overflow-hidden">
                          <div className="h-full bg-primary rounded-full transition-all" style={{ width: `${pct}%` }} />
                        </div>
                        <span className="text-xs font-medium text-muted-foreground w-12 text-right">{pct.toFixed(1)}%</span>
                      </div>
                      <p className="text-[10px] text-muted-foreground">Consommé: {consumed} / Planifié: {planned} {UNIT_LABELS[m.unit]}</p>
                    </div>
                    <div className="flex gap-1">
                      <button className="p-1.5 hover:bg-muted/50 rounded-lg"><Pencil className="w-3.5 h-3.5 text-muted-foreground" /></button>
                      <button className="p-1.5 hover:bg-destructive/10 rounded-lg"><Trash2 className="w-3.5 h-3.5 text-destructive" /></button>
                    </div>
                  </div>
                );
              })
            }
          </div>
        </div>
      )}

      {subTab === 'history' && (
        <div className="glass-card border border-border overflow-hidden">
          <div className="px-4 py-3 border-b border-border flex items-center justify-between flex-wrap gap-2">
            <div className="flex gap-4 text-sm">
              <span className="text-green-400 font-semibold">↑ Total Entrées: +{totalIn.toFixed(0)}</span>
              <span className="text-destructive font-semibold">↓ Total Sorties: -{totalOut.toFixed(0)}</span>
              {anomalies > 0 && <span className="text-yellow-400 font-semibold">⚠ Anomalies: {anomalies}</span>}
            </div>
            <div className="flex gap-1.5">
              <button className="h-7 px-2 rounded-lg border border-border text-xs hover:bg-muted/50 flex items-center gap-1"><Filter className="w-3 h-3" />Filters</button>
              <button className="h-7 px-2 rounded-lg border border-border text-xs hover:bg-muted/50 flex items-center gap-1"><Upload className="w-3 h-3" />Upload</button>
              <button className="h-7 px-2 rounded-lg border border-border text-xs hover:bg-muted/50 flex items-center gap-1"><Download className="w-3 h-3" />Export</button>
              <button className="h-7 px-2 rounded-lg border border-border text-xs hover:bg-muted/50 flex items-center gap-1"><RefreshCw className="w-3 h-3" />Refresh</button>
            </div>
          </div>
          <div className="divide-y divide-border/50 max-h-80 overflow-y-auto">
            {flowEntries.slice(0, 20).map(entry => {
              const mat = materials.find(m => m.id === entry.materialId);
              const isIn = entry.type === 'IN';
              const isAnomaly = entry.type === 'ANOMALY';
              return (
                <div key={entry.id} className={cn('px-4 py-3 flex items-center gap-3 hover:bg-muted/20 transition-colors', isAnomaly && 'bg-yellow-500/5')}>
                  <div className={cn('w-6 h-6 rounded-full flex items-center justify-center flex-shrink-0', isAnomaly ? 'bg-yellow-500/20 text-yellow-400' : isIn ? 'bg-primary/20 text-primary' : 'bg-destructive/20 text-destructive')}>
                    {isAnomaly ? <AlertTriangle className="w-3 h-3" /> : isIn ? <ArrowUp className="w-3 h-3" /> : <ArrowDown className="w-3 h-3" />}
                  </div>
                  <div className="flex-1 min-w-0">
                    <p className="text-sm font-medium text-foreground truncate">{mat?.name ?? entry.materialId}</p>
                    <p className="text-xs text-muted-foreground truncate">{entry.reason}</p>
                  </div>
                  <div className="text-right flex-shrink-0">
                    <p className={cn('text-sm font-bold', isIn ? 'text-primary' : isAnomaly ? 'text-yellow-400' : 'text-destructive')}>
                      {isIn ? '+' : '-'}{Math.abs(entry.quantity)} {mat ? UNIT_LABELS[mat.unit] : ''}
                    </p>
                    <p className="text-[10px] text-muted-foreground">{entry.previousStock} → {entry.newStock}</p>
                    <p className="text-[10px] text-muted-foreground">{new Date(entry.date).toLocaleDateString('fr-FR')}</p>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}

// ══════════════════════════════════════════════════════════════
// ANOMALIES TAB
// ══════════════════════════════════════════════════════════════
function AnomaliesTab({ materials, movements }: { materials: Material[]; movements: StockMovement[] }) {
  const overstock = materials.filter(m => availableStock(m) > m.maximumStock && m.maximumStock > 0);
  const overReserved = materials.filter(m => m.reservedStock > m.currentStock);
  const unusualRate: FlowLogEntry[] = API_MODE
    ? movements
        .filter(mv => mv.movementType === 'DAMAGE')
        .map(mv => ({
          id: mv.id,
          materialId: mv.materialId,
          type: 'OUT' as const,
          quantity: mv.quantity,
          previousStock: mv.previousStock,
          newStock: mv.newStock,
          projectId: mv.projectId,
          userId: mv.userId,
          reason: mv.reason,
          reference: mv.reference,
          date: mv.createdAt,
        }))
    : MOCK_FLOW_LOG.filter(e => e.type === 'ANOMALY');

  const criticalCount = unusualRate.length + overstock.length;
  const warnCount = overReserved.length;

  return (
    <div className="space-y-4">
      {/* Summary cards */}
      <div className="grid grid-cols-3 gap-3">
        <div className="glass-card p-4 border border-destructive/20 text-center">
          <p className="text-2xl font-bold text-destructive">{criticalCount}</p>
          <p className="text-xs text-muted-foreground">Critical alerts</p>
        </div>
        <div className="glass-card p-4 border border-yellow-500/20 text-center">
          <p className="text-2xl font-bold text-yellow-400">{warnCount}</p>
          <p className="text-xs text-muted-foreground">Warnings</p>
        </div>
        <div className="glass-card p-4 border border-primary/20 text-center">
          <p className="text-2xl font-bold text-primary">{Math.max(0, materials.length - criticalCount - warnCount)}</p>
          <p className="text-xs text-muted-foreground">Normal consumption</p>
        </div>
      </div>

      {criticalCount === 0 && warnCount === 0 ? (
        <EmptyState icon={<CheckCircle2 className="w-8 h-8 text-primary" />} title="No anomalies detected" description="All materials within normal consumption parameters." />
      ) : (
        <div className="space-y-2">
          {unusualRate.map(e => {
            const mat = materials.find(m => m.id === e.materialId);
            return (
              <div key={e.id} className="glass-card p-4 border-l-4 border-destructive">
                <div className="flex items-center gap-2 mb-0.5">
                  <AlertTriangle className="w-4 h-4 text-destructive" />
                  <span className="font-semibold text-foreground">{mat?.name ?? e.materialId}</span>
                  <span className="text-[10px] bg-destructive/10 text-destructive border border-destructive/20 px-1.5 py-0.5 rounded-full">Taux anormal</span>
                </div>
                <p className="text-xs text-muted-foreground">{e.reason}</p>
                <p className="text-xs text-muted-foreground">{new Date(e.date).toLocaleDateString('fr-FR')} · Stock: {e.previousStock} → {e.newStock}</p>
              </div>
            );
          })}
          {overstock.map(m => (
            <div key={m.id} className="glass-card p-4 border-l-4 border-yellow-400">
              <div className="flex items-center gap-2 mb-0.5">
                <TrendingUp className="w-4 h-4 text-yellow-400" />
                <span className="font-semibold text-foreground">{m.name}</span>
                <span className="text-[10px] bg-yellow-500/10 text-yellow-400 border border-yellow-500/20 px-1.5 py-0.5 rounded-full">Sur-stock</span>
              </div>
              <p className="text-xs text-muted-foreground">Stock disponible ({availableStock(m)}) dépasse le maximum ({m.maximumStock})</p>
            </div>
          ))}
          {overReserved.map(m => (
            <div key={`r-${m.id}`} className="glass-card p-4 border-l-4 border-orange-400">
              <div className="flex items-center gap-2 mb-0.5">
                <Zap className="w-4 h-4 text-orange-400" />
                <span className="font-semibold text-foreground">{m.name}</span>
                <span className="text-[10px] bg-orange-500/10 text-orange-400 border border-orange-500/20 px-1.5 py-0.5 rounded-full">Réservation &gt; Disponible</span>
              </div>
              <p className="text-xs text-muted-foreground">Réservé ({m.reservedStock}) dépasse le stock disponible ({availableStock(m)})</p>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

// ══════════════════════════════════════════════════════════════
// FORECAST TAB
// ══════════════════════════════════════════════════════════════
function ForecastTab({ materials, movements }: { materials: Material[]; movements: StockMovement[] }) {
  const chartData = useMemo(() => {
    if (API_MODE) {
      const acc = new Map<string, number>();
      movements
        .filter(mv => mv.movementType === 'OUT' || mv.movementType === 'DAMAGE')
        .forEach(mv => {
          const key = mv.createdAt.slice(0, 7);
          acc.set(key, (acc.get(key) ?? 0) + Math.abs(mv.quantity));
        });
      return [...acc.entries()]
        .sort((a, b) => a[0].localeCompare(b[0]))
        .slice(-6)
        .map(([month, quantity]) => ({
          month: new Date(`${month}-01`).toLocaleDateString('fr-FR', { month: 'short' }),
          prévu: null,
          réel: quantity,
        }));
    }
    return ['Jan', 'Fév', 'Mar', 'Avr', 'Mai', 'Jun'].map((month, i) => ({
      month,
      prévu: Math.round(20000 + Math.sin(i * 0.8) * 8000 + i * 2000),
      réel: i < 3 ? Math.round(18000 + Math.sin(i * 0.8) * 7000 + i * 2200) : null,
    }));
  }, [movements]);

  const predictions = materials.filter(m => stockStatus(m) !== 'ok').slice(0, 6);

  return (
    <div className="space-y-5">
      <div className="glass-card p-5 border border-border">
        <h3 className="font-semibold text-sm mb-4 flex items-center gap-2 text-foreground"><BarChart3 className="w-4 h-4 text-primary" /> Prévision consommation 6 mois (DT)</h3>
        {API_MODE && chartData.length === 0 ? (
          <p className="text-sm text-muted-foreground text-center py-12">Aucune consommation réelle disponible.</p>
        ) : (
          <ResponsiveContainer width="100%" height={200}>
            <BarChart data={chartData} margin={{ left: -20 }}>
              <CartesianGrid strokeDasharray="3 3" stroke="hsl(220,30%,18%)" vertical={false} />
              <XAxis dataKey="month" tick={{ fontSize: 10, fill: 'hsl(215,20%,55%)' }} axisLine={false} tickLine={false} />
              <YAxis tick={{ fontSize: 10, fill: 'hsl(215,20%,55%)' }} axisLine={false} tickLine={false} />
              <Tooltip contentStyle={{ background: 'hsl(220,40%,10%)', border: '1px solid hsl(220,30%,18%)', borderRadius: 10, fontSize: 11 }} />
              <Bar dataKey="prévu" fill="hsl(122,39%,49%)" radius={[4, 4, 0, 0]} name="Prévu" opacity={0.3} />
              <Bar dataKey="réel" fill="hsl(122,39%,49%)" radius={[4, 4, 0, 0]} name="Réel" />
            </BarChart>
          </ResponsiveContainer>
        )}
        <div className="flex gap-4 mt-2">
          <div className="flex items-center gap-1.5 text-xs text-muted-foreground"><span className="w-3 h-0.5 rounded bg-primary/30 inline-block" />Prévu</div>
          <div className="flex items-center gap-1.5 text-xs text-muted-foreground"><span className="w-3 h-0.5 rounded bg-primary inline-block" />Réel</div>
        </div>
      </div>

      <div className="glass-card p-5 border border-border">
        <h3 className="font-semibold text-sm mb-3 flex items-center gap-2 text-foreground"><Bot className="w-4 h-4 text-purple-400" /> AI Stock Predictions</h3>
        {predictions.length === 0
          ? <p className="text-sm text-muted-foreground text-center py-4">Tous les stocks sont corrects ✅</p>
          : <div className="space-y-2">
            {predictions.map(m => {
              const s = stockStatus(m);
              const daysLeft = Math.max(0, Math.round(availableStock(m) / Math.max(1, m.minimumStock / 7)));
              return (
                <div key={m.id} className="flex items-center gap-3 p-3 rounded-xl bg-muted/20 border border-border">
                  <AlertTriangle className={cn('w-4 h-4 flex-shrink-0', s === 'out' ? 'text-destructive' : 'text-orange-400')} />
                  <div className="flex-1 min-w-0">
                    <p className="text-sm font-medium text-foreground">{m.name}</p>
                    <p className="text-xs text-muted-foreground">Rupture dans ~{daysLeft}j · Stock: {availableStock(m)} {UNIT_LABELS[m.unit]}</p>
                  </div>
                  <StockBadge m={m} />
                </div>
              );
            })}
          </div>
        }
      </div>
    </div>
  );
}

// ══════════════════════════════════════════════════════════════
// FLOW LOG TAB (journal de flux complet)
// ══════════════════════════════════════════════════════════════
function FlowLogTab({ materials, movements }: { materials: Material[]; movements: StockMovement[] }) {
  const [filter, setFilter] = useState<'all' | 'IN' | 'OUT' | 'ANOMALY'>('all');
  const [search, setSearch] = useState('');

  const allEntries: FlowLogEntry[] = useMemo(() => {
    const fromMov: FlowLogEntry[] = movements.map(mv => ({
      id: mv.id,
      materialId: mv.materialId,
      type: (mv.movementType === 'IN' || mv.movementType === 'RETURN') ? 'IN' as const : 'OUT' as const,
      quantity: mv.quantity,
      previousStock: mv.previousStock,
      newStock: mv.newStock,
      projectId: mv.projectId,
      userId: mv.userId,
      reason: mv.reason,
      reference: mv.reference,
      date: mv.createdAt,
    }));
    const extra = API_MODE ? [] as FlowLogEntry[] : MOCK_FLOW_LOG;
    return [...extra, ...fromMov].sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime());
  }, [movements]);

  const filtered = allEntries.filter(e => {
    if (filter !== 'all' && e.type !== filter) return false;
    if (search) {
      const mat = materials.find(m => m.id === e.materialId);
      if (!mat?.name.toLowerCase().includes(search.toLowerCase()) && !e.reason.toLowerCase().includes(search.toLowerCase())) return false;
    }
    return true;
  });

  const totalIn = allEntries.filter(e => e.type === 'IN').reduce((s, e) => s + Math.abs(e.quantity), 0);
  const totalOut = allEntries.filter(e => e.type === 'OUT').reduce((s, e) => s + Math.abs(e.quantity), 0);
  const anomalyCount = allEntries.filter(e => e.type === 'ANOMALY').length;

  return (
    <div className="space-y-4">
      {/* Header stats */}
      <div className="grid grid-cols-3 gap-3">
        <div className="glass-card p-4 border border-primary/20 text-center">
          <p className="text-xl font-bold text-primary">+{totalIn.toFixed(0)}</p>
          <p className="text-xs text-muted-foreground">Total Entrées</p>
        </div>
        <div className="glass-card p-4 border border-destructive/20 text-center">
          <p className="text-xl font-bold text-destructive">-{totalOut.toFixed(0)}</p>
          <p className="text-xs text-muted-foreground">Total Sorties</p>
        </div>
        <div className="glass-card p-4 border border-yellow-500/20 text-center">
          <p className="text-xl font-bold text-yellow-400">{anomalyCount}</p>
          <p className="text-xs text-muted-foreground">Anomalies</p>
        </div>
      </div>

      {/* Filters + search */}
      <div className="flex flex-wrap items-center gap-2">
        <div className="relative flex-1 min-w-[200px]">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-muted-foreground" />
          <input value={search} onChange={e => setSearch(e.target.value)} placeholder="Rechercher…" className="w-full h-8 pl-8 pr-3 rounded-xl bg-muted/40 border border-border text-sm focus:outline-none focus:ring-1 focus:ring-primary/40" />
        </div>
        {(['all', 'IN', 'OUT', 'ANOMALY'] as const).map(f => (
          <button key={f} onClick={() => setFilter(f)} className={cn('px-3 py-1.5 rounded-xl text-xs font-medium border transition-colors', filter === f ? 'bg-primary text-primary-foreground border-primary' : 'border-border text-muted-foreground hover:border-primary/30')}>
            {f === 'all' ? 'All' : f === 'IN' ? '↑ Entries' : f === 'OUT' ? '↓ Exits' : '⚠ Anomalies'}
          </button>
        ))}
      </div>

      {/* Table */}
      <div className="glass-card border border-border overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-border">
                <th className="text-left px-4 py-3 text-xs text-muted-foreground font-semibold uppercase">Type</th>
                <th className="text-left px-4 py-3 text-xs text-muted-foreground font-semibold uppercase">Matériau</th>
                <th className="text-left px-4 py-3 text-xs text-muted-foreground font-semibold uppercase">Qté</th>
                <th className="text-left px-4 py-3 text-xs text-muted-foreground font-semibold uppercase">Avant → Après</th>
                <th className="text-left px-4 py-3 text-xs text-muted-foreground font-semibold uppercase">Motif</th>
                <th className="text-left px-4 py-3 text-xs text-muted-foreground font-semibold uppercase">Date</th>
              </tr>
            </thead>
            <tbody>
              {filtered.slice(0, 25).map(entry => {
                const mat = materials.find(m => m.id === entry.materialId);
                const isIn = entry.type === 'IN';
                const isAnomaly = entry.type === 'ANOMALY';
                return (
                  <tr key={entry.id} className={cn('border-b border-border/50 hover:bg-muted/20 transition-colors', isAnomaly && 'bg-yellow-500/5')}>
                    <td className="px-4 py-3">
                      <span className={cn('flex items-center gap-1.5 text-xs font-semibold w-fit px-2 py-0.5 rounded-full border',
                        isAnomaly ? 'bg-yellow-500/10 text-yellow-400 border-yellow-500/20' :
                        isIn ? 'bg-primary/10 text-primary border-primary/20' : 'bg-destructive/10 text-destructive border-destructive/20'
                      )}>
                        {isAnomaly ? <AlertTriangle className="w-2.5 h-2.5" /> : isIn ? <ArrowUp className="w-2.5 h-2.5" /> : <ArrowDown className="w-2.5 h-2.5" />}
                        {entry.type}
                      </span>
                    </td>
                    <td className="px-4 py-3 font-medium text-foreground">{mat?.name ?? entry.materialId}</td>
                    <td className="px-4 py-3">
                      <span className={cn('font-bold', isIn ? 'text-primary' : isAnomaly ? 'text-yellow-400' : 'text-destructive')}>
                        {isIn ? '+' : '-'}{Math.abs(entry.quantity)}
                      </span>
                    </td>
                    <td className="px-4 py-3 text-xs text-muted-foreground">{entry.previousStock} → {entry.newStock}</td>
                    <td className="px-4 py-3 text-xs text-muted-foreground max-w-[200px] truncate">{entry.reason}</td>
                    <td className="px-4 py-3 text-xs text-muted-foreground whitespace-nowrap">{new Date(entry.date).toLocaleString('fr-FR', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' })}</td>
                  </tr>
                );
              })}
              {filtered.length === 0 && (
                <tr><td colSpan={6} className="px-4 py-8 text-center text-muted-foreground">Aucun mouvement trouvé</td></tr>
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}

// ══════════════════════════════════════════════════════════════
// SMART SCORE TAB
// ══════════════════════════════════════════════════════════════
function SmartScoreTab({ materials }: { materials: Material[] }) {
  const scores = API_MODE ? [] as SmartScoreData[] : MOCK_SMART_SCORES;

  const radarData = (score: SmartScoreData) => [
    { name: 'Efficacité', value: score.efficiency },
    { name: 'Stock', value: Math.max(0, 100 - score.wasteRate * 5) },
    { name: 'Rotation', value: Math.min(100, score.stockRotation * 16) },
    { name: 'Fournisseur', value: score.supplierScore },
    { name: 'Global', value: score.score },
  ];

  const scoreColor = (s: number) => s >= 70 ? 'text-primary' : s >= 40 ? 'text-yellow-400' : 'text-destructive';
  const scoreBg = (s: number) => s >= 70 ? 'border-primary/30 bg-primary/5' : s >= 40 ? 'border-yellow-500/30 bg-yellow-500/5' : 'border-destructive/30 bg-destructive/5';

  return (
    <div className="space-y-4">
      <div className="glass-card p-4 border border-border">
        <div className="flex items-center gap-2 mb-1">
          <Star className="w-5 h-5 text-yellow-400" />
          <h3 className="font-bold text-foreground">Smart Score – Performance Matériaux</h3>
        </div>
        <p className="text-xs text-muted-foreground">Score composite basé sur efficacité, rotation de stock, gaspillage et performance fournisseur.</p>
      </div>

      {scores.length === 0 ? (
        <EmptyState icon={<Star className="w-8 h-8" />} title="Scores indisponibles en mode API" description="Aucune donnée de score simulée n'est utilisée avec le backend réel." />
      ) : null}

      <div className="grid sm:grid-cols-2 gap-3">
        {scores.map(score => {
          const mat = materials.find(m => m.id === score.materialId);
          if (!mat) return null;
          const trend = score.trend === 'up' ? <TrendingUp className="w-3.5 h-3.5 text-primary" /> : score.trend === 'down' ? <TrendingDown className="w-3.5 h-3.5 text-destructive" /> : <Activity className="w-3.5 h-3.5 text-muted-foreground" />;
          return (
            <div key={score.materialId} className={cn('glass-card p-4 border', scoreBg(score.score))}>
              <div className="flex items-start justify-between gap-2 mb-3">
                <div>
                  <p className="font-semibold text-foreground text-sm">{mat.name}</p>
                  <p className="text-[10px] text-muted-foreground font-mono">{mat.code}</p>
                </div>
                <div className="text-right">
                  <div className="flex items-center gap-1">
                    {trend}
                    <span className={cn('text-2xl font-black', scoreColor(score.score))}>{score.score}</span>
                    <span className="text-xs text-muted-foreground">/100</span>
                  </div>
                </div>
              </div>
              {/* Score sub-metrics */}
              <div className="space-y-1.5">
                {[
                  { l: 'Efficacité', v: score.efficiency, max: 100 },
                  { l: 'Gaspillage', v: Math.max(0, 100 - score.wasteRate * 5), max: 100 },
                  { l: 'Rotation', v: Math.min(100, Math.round(score.stockRotation * 16)), max: 100 },
                  { l: 'Fournisseur', v: score.supplierScore, max: 100 },
                ].map(({ l, v }) => (
                  <div key={l} className="flex items-center gap-2">
                    <span className="text-[10px] text-muted-foreground w-20 flex-shrink-0">{l}</span>
                    <div className="flex-1 h-1 bg-muted rounded-full overflow-hidden">
                      <div className={cn('h-full rounded-full', v >= 70 ? 'bg-primary' : v >= 40 ? 'bg-yellow-400' : 'bg-destructive')} style={{ width: `${v}%` }} />
                    </div>
                    <span className="text-[10px] font-medium text-muted-foreground w-8 text-right">{v}%</span>
                  </div>
                ))}
              </div>
              <p className="text-[11px] text-muted-foreground mt-2 pt-2 border-t border-border/50 italic">{score.recommendation}</p>
            </div>
          );
        })}
      </div>
    </div>
  );
}

// ══════════════════════════════════════════════════════════════
// ML TRAINING TAB (TensorFlow.js simulation)
// ══════════════════════════════════════════════════════════════
function MLTrainingTab(props: { materials: Material[] }) {
  return API_MODE ? (
    <EmptyState
      icon={<Cpu className="w-8 h-8" />}
      title="Entraînement ML indisponible en mode API"
      description="Le jeu de données et la simulation TensorFlow.js ne sont pas utilisés avec le backend réel."
    />
  ) : <DemoMLTrainingTab {...props} />;
}

function DemoMLTrainingTab({ materials }: { materials: Material[] }) {
  const [selectedMat, setSelectedMat] = useState(materials.find(m => m.id === 'm6')?.id ?? materials[0]?.id ?? '');
  const [phase, setPhase] = useState<'idle' | 'loading' | 'training' | 'done'>('idle');
  const [progress, setProgress] = useState(0);
  const [epochs, setEpochs] = useState(0);
  const [prediction, setPrediction] = useState<{ stockIn24h: number; rate: number; status: string } | null>(null);
  const intervalRef = useRef<ReturnType<typeof setInterval> | null>(null);

  const mat = materials.find(m => m.id === selectedMat);
  const history: MLDataPoint[] = MOCK_ML_HISTORY[selectedMat] ?? MOCK_ML_HISTORY['m6'] ?? [];
  const recordCount = history.length;

  const runPhase = (newPhase: 'loading' | 'training') => {
    if (intervalRef.current) clearInterval(intervalRef.current);
    setPhase(newPhase);
    setProgress(0);
    const target = newPhase === 'loading' ? 100 : 100;
    const step = newPhase === 'loading' ? 8 : 3;
    let current = 0;
    let ep = 0;
    intervalRef.current = setInterval(() => {
      current = Math.min(current + step + Math.random() * 5, target);
      setProgress(Math.round(current));
      if (newPhase === 'training') {
        ep = Math.round((current / 100) * 50);
        setEpochs(ep);
      }
      if (current >= target) {
        clearInterval(intervalRef.current!);
        if (newPhase === 'loading') {
          setPhase('idle');
        } else {
          setPhase('done');
          // Compute prediction
          const avgRate = history.reduce((s, d) => s + d.consumption, 0) / Math.max(1, history.length);
          const lastStock = history[history.length - 1]?.stock ?? (mat ? availableStock(mat) : 0);
          const predicted = Math.max(0, lastStock - avgRate * 24);
          const status = predicted <= (mat?.minimumStock ?? 10)
            ? `⚠️ Imminent stockout!`
            : `Stock suffisant (${predicted.toFixed(0)} ${mat ? UNIT_LABELS[mat.unit] : ''})`;
          setPrediction({ stockIn24h: predicted, rate: avgRate, status });
        }
      }
    }, 80);
  };

  useEffect(() => () => { if (intervalRef.current) clearInterval(intervalRef.current); }, []);

  const chartData = history.map(d => ({ date: d.date.slice(5), consumption: d.consumption, stock: d.stock, predicted: d.predictedConsumption }));

  return (
    <div className="space-y-4">
      {/* Header */}
      <div className="glass-card p-4 border border-purple-500/20 flex items-center gap-3">
        <div className="w-10 h-10 rounded-xl bg-purple-500/10 border border-purple-500/20 flex items-center justify-center">
          <Cpu className="w-5 h-5 text-purple-400" />
        </div>
        <div>
          <h3 className="font-bold text-foreground">ML Training (TensorFlow.js)</h3>
          <p className="text-xs text-muted-foreground">Modèle LSTM – Prédiction de consommation et rupture de stock</p>
        </div>
        <span className="ml-auto text-[10px] px-2 py-0.5 rounded-full bg-purple-500/10 text-purple-400 border border-purple-500/20">DÉMO</span>
      </div>

      {/* Material selector */}
      <div className="glass-card p-4 border border-border">
        <label className="text-xs font-semibold text-muted-foreground uppercase tracking-wide mb-2 block">Choisir un matériau</label>
        <select
          value={selectedMat}
          onChange={e => { setSelectedMat(e.target.value); setPhase('idle'); setPrediction(null); setProgress(0); setEpochs(0); }}
          className="w-full h-9 px-3 rounded-xl bg-muted/40 border border-border text-sm focus:outline-none focus:ring-1 focus:ring-primary/40"
        >
          {materials.map(m => <option key={m.id} value={m.id}>{m.name} ({m.code})</option>)}
        </select>
      </div>

      {/* Action buttons */}
      <div className="flex gap-2 flex-wrap">
        <button
          onClick={() => runPhase('loading')}
          disabled={phase === 'loading' || phase === 'training'}
          className="flex items-center gap-2 px-4 py-2 rounded-xl bg-muted/50 border border-border text-sm hover:bg-muted/80 disabled:opacity-50"
        >
          <Download className="w-4 h-4" /> History ({recordCount} records)
        </button>
        <button
          onClick={() => runPhase('training')}
          disabled={phase === 'loading' || phase === 'training'}
          className="flex items-center gap-2 px-4 py-2 rounded-xl bg-purple-500/10 border border-purple-500/20 text-purple-400 text-sm hover:bg-purple-500/20 disabled:opacity-50"
        >
          {phase === 'training' ? <><div className="w-4 h-4 border-2 border-purple-400 border-t-transparent rounded-full animate-spin" />Training… {epochs} ep</> : <><Cpu className="w-4 h-4" />Train</>}
        </button>
        <button
          onClick={() => { if (phase === 'done') setPrediction({ stockIn24h: mat ? Math.max(0, availableStock(mat) - 24 * 2.8) : 0, rate: 2.8, status: mat && (availableStock(mat) - 24 * 2.8) <= (mat.minimumStock ?? 10) ? '⚠️ Imminent stockout!' : 'Stock OK' }); }}
          disabled={phase !== 'done'}
          className="flex items-center gap-2 px-4 py-2 rounded-xl bg-primary/10 border border-primary/20 text-primary text-sm hover:bg-primary/20 disabled:opacity-50"
        >
          <Brain className="w-4 h-4" /> Predict
        </button>
      </div>

      {/* Progress bar */}
      {(phase === 'loading' || phase === 'training') && (
        <div className="glass-card p-4 border border-border">
          <div className="flex justify-between text-xs text-muted-foreground mb-2">
            <span>{phase === 'loading' ? 'Chargement données historiques…' : `Entraînement LSTM – Époque ${epochs}/50`}</span>
            <span>{progress}%</span>
          </div>
          <div className="h-2 bg-muted rounded-full overflow-hidden">
            <div className="h-full bg-purple-500 rounded-full transition-all duration-100" style={{ width: `${progress}%` }} />
          </div>
        </div>
      )}

      {/* Chart */}
      {history.length > 0 && (
        <div className="glass-card p-5 border border-border">
          <h4 className="text-sm font-semibold text-foreground mb-3">Historique de consommation – {mat?.name}</h4>
          <ResponsiveContainer width="100%" height={180}>
            <LineChart data={chartData} margin={{ left: -20, right: 10 }}>
              <CartesianGrid strokeDasharray="3 3" stroke="hsl(220,30%,18%)" vertical={false} />
              <XAxis dataKey="date" tick={{ fontSize: 9, fill: 'hsl(215,20%,55%)' }} axisLine={false} tickLine={false} />
              <YAxis tick={{ fontSize: 9, fill: 'hsl(215,20%,55%)' }} axisLine={false} tickLine={false} />
              <Tooltip contentStyle={{ background: 'hsl(220,40%,10%)', border: '1px solid hsl(220,30%,18%)', borderRadius: 10, fontSize: 11 }} />
              <Line type="monotone" dataKey="consumption" stroke="hsl(122,39%,49%)" strokeWidth={2} dot={{ r: 2 }} name="Consommation" />
              <Line type="monotone" dataKey="stock" stroke="hsl(210,79%,51%)" strokeWidth={1.5} dot={false} strokeDasharray="4 4" name="Stock" />
            </LineChart>
          </ResponsiveContainer>
        </div>
      )}

      {/* Prediction result */}
      {prediction && (
        <div className={cn('glass-card p-5 border', prediction.status.includes('stockout') ? 'border-destructive/40 bg-destructive/5' : 'border-primary/30 bg-primary/5')}>
          <h4 className="text-sm font-bold text-foreground mb-3 flex items-center gap-2"><Brain className="w-4 h-4 text-purple-400" /> Résultats de la Prédiction</h4>
          <div className="grid grid-cols-2 gap-3 text-sm">
            <div className="bg-muted/30 rounded-xl p-3">
              <p className="text-xs text-muted-foreground">Stock prédit à 24h</p>
              <p className="text-xl font-bold text-foreground">{prediction.stockIn24h.toFixed(1)} <span className="text-sm font-normal text-muted-foreground">{mat ? UNIT_LABELS[mat.unit] : ''}</span></p>
            </div>
            <div className="bg-muted/30 rounded-xl p-3">
              <p className="text-xs text-muted-foreground">Taux consommation/h</p>
              <p className="text-xl font-bold text-foreground">{prediction.rate.toFixed(2)} <span className="text-sm font-normal text-muted-foreground">/h</span></p>
            </div>
          </div>
          <div className={cn('mt-3 p-3 rounded-xl border text-sm font-semibold', prediction.status.includes('stockout') ? 'bg-destructive/10 text-destructive border-destructive/20' : 'bg-primary/10 text-primary border-primary/20')}>
            {prediction.status}
          </div>
          {prediction.status.includes('stockout') && (
            <p className="text-xs text-muted-foreground mt-2">→ Commander au moins {Math.max(mat?.minimumStock ?? 0, 50)} {mat ? UNIT_LABELS[mat.unit] : ''} immédiatement.</p>
          )}
        </div>
      )}
    </div>
  );
}

// ══════════════════════════════════════════════════════════════
// MAIN PAGE
// ══════════════════════════════════════════════════════════════
export default function MaterialsEnhanced() {
  const canDelete = usePermission('materials.delete');
  // Service data is authoritative; the extended mock only enriches demo-only fields.
  const [materials, setMaterials] = useState<Material[]>([]);
  const [movements, setMovements] = useState<StockMovement[]>([]);
  const [alerts, setAlerts] = useState<StockAlert[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [activeTab, setActiveTab] = useState('materials');
  const [deleteTarget, setDeleteTarget] = useState<Material | null>(null);
  const [detailMat, setDetailMat] = useState<Material | null>(null);
  const [orderMat, setOrderMat] = useState<Material | null>(null);
  const [activeOrderId, setActiveOrderId] = useState<string | null>(null);
  const [showDashboard, setShowDashboard] = useState(false);
  const [apiOrderNotice, setApiOrderNotice] = useState<string | null>(null);
  const { suppliers, warehouses, projects } = useReferenceData();

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const [serviceMats, movs, stockAlerts] = await Promise.all([
        materialsService.getAll(),
        materialsService.getMovements(),
        materialsService.listAlerts(),
      ]);
      // Demo-only extended fields must never leak into API rows.
      const extendedById = API_MODE
        ? new Map<string, Material>()
        : new Map(MOCK_MATERIALS_EXTENDED.map(m => [m.id, m]));
      // Service wins on every canonical field (stock, reservations, prices…).
      const merged = serviceMats.map(srv => ({ ...(extendedById.get(srv.id) ?? {}), ...srv }));
      // The mock catalogue only enriches service records: a deleted material must stay deleted.
      setMaterials(merged);
      setMovements(movs);
      setAlerts(stockAlerts);
    } catch {
      setMaterials([]);
      setMovements([]);
      setAlerts([]);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { void load(); }, [load]);

  const filtered = useMemo(() => {
    if (!search) return materials;
    const q = search.toLowerCase();
    return materials.filter(m => m.name.toLowerCase().includes(q) || m.code.toLowerCase().includes(q));
  }, [materials, search]);

  // Derived stats
  const totalQty = materials.reduce((s, m) => s + availableStock(m), 0);
  const lowCount = materials.filter(m => stockStatus(m) === 'low').length;
  const outCount = materials.filter(m => stockStatus(m) === 'out').length;
  const criticalCount = materials.filter(m => stockStatus(m) === 'critical').length;
  const alertCount = Math.max(alerts.length, lowCount + outCount + criticalCount);
  const expiringCount = materials.filter(m => m.expirationDate && new Date(m.expirationDate) < new Date(Date.now() + 30 * 86400000)).length;
  const categories = new Set(materials.map(m => m.category)).size;

  const handleDelete = async () => {
    if (!deleteTarget) return;
    if (!canDelete) { toast.error('Suppression de matériau non autorisée'); return; }
    try {
      await materialsService.delete(deleteTarget.id);
      toast.success('Matériau supprimé');
      setDeleteTarget(null);
      void load();
    } catch {
      toast.error('Suppression impossible');
    }
  };

  const TABS = [
    { id: 'materials', label: 'Materials', icon: '🔵', badge: 0 },
    { id: 'alerts', label: 'Alerts', icon: '🔴', badge: alertCount },
    { id: 'expiring', label: 'Expiring', icon: '🟠', badge: expiringCount },
    { id: 'autoOrders', label: 'Auto Orders', icon: '🚛', badge: 0 },
    { id: 'consumption', label: 'Consumption', icon: '📊', badge: 0 },
    { id: 'anomalies', label: 'Anomalies', icon: '⚠️', badge: 0 },
    { id: 'forecast', label: 'Forecast', icon: '📈', badge: 0 },
    { id: 'flowLog', label: 'Flow Log', icon: '📋', badge: 0 },
    { id: 'smartScore', label: 'Smart Score', icon: '⭐', badge: 0 },
    { id: 'mlTraining', label: 'ML Training', icon: '🧠', badge: 0 },
  ];

  // Full-screen tracking or order dialog (simulation is demo-only)
  if (activeOrderId) {
    return (
      <DashboardLayout>
        {API_MODE ? (
          <EmptyState
            icon={<Truck className="w-8 h-8" />}
            title="Suivi de livraison indisponible en mode API"
            description="Le suivi simulé n'est pas utilisé avec le backend réel."
          />
        ) : (
          <div style={{ height: 'calc(100vh - 6.5rem)' }}>
            <DeliveryTrackingView orderId={activeOrderId} onBack={() => setActiveOrderId(null)} />
          </div>
        )}
      </DashboardLayout>
    );
  }

  return (
    <DashboardLayout>
      {/* ── Page header ───────────────────────────────── */}
      <div className="mb-5">
        <div className="flex items-start justify-between gap-3 flex-wrap">
          <div>
            <h1 className="text-xl font-bold text-foreground">Materials Management</h1>
            <p className="text-sm text-muted-foreground">Real-time tracking, management and AI prediction</p>
          </div>
          <div className="flex items-center gap-2 flex-wrap">
            <button
              onClick={() => setShowDashboard(true)} disabled={API_MODE}
              title={API_MODE ? 'Suivi de livraison simulé indisponible en mode API' : undefined}
              className="flex items-center gap-1.5 px-3 py-2 rounded-xl border border-border hover:bg-muted/50 text-sm text-muted-foreground hover:text-foreground transition-colors disabled:opacity-50"
            >
              <BarChart3 className="w-4 h-4" /> Suivi des livraisons
            </button>
            <button
              onClick={() => toast.info('Rapport IA – simulé')} disabled={API_MODE}
              title={API_MODE ? 'Rapport IA simulé indisponible en mode API' : undefined}
              className="flex items-center gap-1.5 px-3 py-2 rounded-xl bg-purple-500/10 border border-purple-500/20 text-purple-400 text-sm font-medium hover:bg-purple-500/20 transition-colors disabled:opacity-50"
            >
              <Bot className="w-4 h-4" /> Generate AI Report
            </button>
            {[
              { label: 'Import', icon: <Upload className="w-3.5 h-3.5" /> },
              { label: 'Excel', icon: <Download className="w-3.5 h-3.5" /> },
              { label: 'PDF', icon: <FileText className="w-3.5 h-3.5" /> },
              { label: 'Scan', icon: <Scan className="w-3.5 h-3.5" /> },
              { label: 'Refresh', icon: <RefreshCw className="w-3.5 h-3.5" /> },
            ].map(btn => (
              <button
                key={btn.label} onClick={() => toast.info(`${btn.label} – simulé`)} disabled={API_MODE}
                title={API_MODE ? `${btn.label} simulé indisponible en mode API` : undefined}
                className="flex items-center gap-1.5 px-3 py-2 rounded-xl border border-border hover:bg-muted/50 text-sm text-muted-foreground transition-colors disabled:opacity-50"
              >
                {btn.icon} {btn.label}
              </button>
            ))}
            <Can permission="materials.create" disabledHint="Création de matériau non autorisée">
              <button
                onClick={() => toast.info('Formulaire nouveau matériau (simulation)')} disabled={API_MODE}
                title={API_MODE ? 'Formulaire simulé indisponible en mode API' : undefined}
                className="flex items-center gap-1.5 px-4 py-2 rounded-xl bg-primary text-primary-foreground text-sm font-bold hover:bg-primary/90 transition-colors shadow-lg shadow-primary/20 disabled:opacity-50"
              >
                <Plus className="w-4 h-4" /> Add
              </button>
            </Can>
          </div>
        </div>
      </div>

      {apiOrderNotice && (
        <div className="mb-4 flex items-start justify-between gap-3 p-3 rounded-xl border border-primary/20 bg-primary/5">
          <p className="text-xs text-foreground">{apiOrderNotice}</p>
          <button onClick={() => setApiOrderNotice(null)} className="text-muted-foreground hover:text-foreground text-lg leading-none">×</button>
        </div>
      )}

      {/* ── KPI Cards ─────────────────────────────────── */}
      <div className="grid grid-cols-2 lg:grid-cols-5 gap-3 mb-5">
        {[
          { label: 'Total Materials', value: String(materials.length), icon: <Package className="w-6 h-6 text-blue-400" />, border: 'border-blue-500/20' },
          { label: 'Total Quantity', value: totalQty.toLocaleString('fr-FR'), icon: <Boxes className="w-6 h-6 text-green-400" />, border: 'border-green-500/20' },
          { label: 'Low Stock', value: String(lowCount), icon: <TrendingDown className="w-6 h-6 text-yellow-400" />, border: 'border-yellow-500/20' },
          { label: 'Out of Stock', value: String(outCount), icon: <AlertTriangle className="w-6 h-6 text-destructive" />, border: 'border-destructive/20' },
          { label: 'Categories', value: String(categories), icon: <Filter className="w-6 h-6 text-purple-400" />, border: 'border-purple-500/20' },
        ].map(card => (
          <div key={card.label} className={cn('glass-card p-4 flex items-center justify-between border', card.border)}>
            <div>
              <p className="text-xs text-muted-foreground">{card.label}</p>
              <p className="text-2xl font-black text-foreground mt-0.5">{card.value}</p>
            </div>
            {card.icon}
          </div>
        ))}
      </div>

      {/* ── Tabs ──────────────────────────────────────── */}
      <div className="flex gap-1 bg-muted/30 border border-border rounded-xl p-1 mb-5 overflow-x-auto">
        {TABS.map(tab => (
          <button
            key={tab.id}
            onClick={() => setActiveTab(tab.id)}
            className={cn(
              'flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-medium whitespace-nowrap transition-all',
              activeTab === tab.id
                ? 'bg-card shadow-sm text-foreground border border-border'
                : 'text-muted-foreground hover:text-foreground'
            )}
          >
            {tab.icon} {tab.label}
            {tab.badge > 0 && (
              <span className="w-4 h-4 rounded-full bg-destructive text-destructive-foreground text-[9px] font-bold flex items-center justify-center">{tab.badge}</span>
            )}
          </button>
        ))}
      </div>

      {/* ── Tab Content ───────────────────────────────── */}
      {activeTab === 'materials' && (
        <div>
          <div className="flex items-center justify-between mb-3 gap-3 flex-wrap">
            <h3 className="font-semibold text-foreground">Materials List</h3>
            <SearchFilter value={search} onChange={setSearch} placeholder="Search materials..." />
          </div>

          {loading ? (
            <div className="space-y-2">
              {Array.from({ length: 5 }).map((_, i) => <div key={i} className="glass-card h-16 animate-pulse" />)}
            </div>
          ) : filtered.length === 0 ? (
            <EmptyState icon={<Package className="w-8 h-8" />} title="Aucun matériau" />
          ) : (
            <div className="space-y-2">
              {filtered.map(m => {
                const s = stockStatus(m);
                const supplier = suppliers.find(sup => sup.id === m.supplierId);
                const warehouse = warehouses.find(w => w.id === m.warehouseId);
                const project = projects.find(p => p.id === warehouse?.projectId);
                const daysLeft = s !== 'ok'
                  ? Math.max(0, Math.round(availableStock(m) / Math.max(1, m.minimumStock / 7)))
                  : null;
                const outageDate = daysLeft !== null
                  ? new Date(Date.now() + daysLeft * 86400000).toLocaleString('fr-FR', { weekday: 'short', day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' })
                  : null;

                return (
                  <div key={m.id} className="glass-card p-4 hover:shadow-lg transition-all border border-border/50 hover:border-border">
                    <div className="flex items-center gap-3 flex-wrap">
                      <div className="flex-1 min-w-0">
                        <div className="flex items-center gap-2 flex-wrap mb-1">
                          <span className="font-bold text-foreground">{m.name}</span>
                          <span className="text-xs text-muted-foreground font-mono">({m.code})</span>
                          <StockBadge m={m} />
                        </div>
                        <div className="flex items-center gap-4 text-xs text-muted-foreground flex-wrap">
                          <span>Qty: <strong className="text-foreground">{availableStock(m)} {UNIT_LABELS[m.unit]}</strong></span>
                          <span>Min: <strong className="text-foreground">{m.minimumStock}</strong></span>
                          <span>Max: <strong className="text-foreground">{m.maximumStock}</strong></span>
                          {project && (
                            <span className="flex items-center gap-1">
                              Site: <strong className="text-primary">{project.name.split('–')[0].trim()}</strong>
                              {project.latitude && (
                                <span className="text-red-400 text-[10px] ml-1">
                                  📍 {project.latitude.toFixed(4)}, {project.longitude?.toFixed(4)}
                                </span>
                              )}
                            </span>
                          )}
                        </div>
                      </div>

                      {/* Expected outage */}
                      {outageDate && (
                        <div className="text-right hidden sm:block flex-shrink-0">
                          <p className="text-[10px] text-muted-foreground">Expected outage:</p>
                          <span className={cn('text-[10px] px-2 py-0.5 rounded-lg border font-medium', s === 'out' ? 'bg-destructive/10 text-destructive border-destructive/20' : 'bg-orange-500/10 text-orange-400 border-orange-500/20')}>
                            ⚠ {outageDate}
                          </span>
                          {daysLeft !== null && <p className="text-[9px] text-muted-foreground mt-0.5">in {daysLeft}d</p>}
                        </div>
                      )}

                      {/* Actions */}
                      <div className="flex items-center gap-1 flex-shrink-0">
                        <button onClick={() => setDetailMat(m)} className="p-2 rounded-lg hover:bg-muted/50 text-muted-foreground hover:text-foreground transition-colors" title="Détail"><Eye className="w-4 h-4" /></button>
                        <Can permission="materials.update" fallback={null}>
                          <button onClick={() => toast.info('Modifier matériau (simulation)')} disabled={API_MODE} title={API_MODE ? 'Modification simulée indisponible en mode API' : 'Modifier'} className="p-2 rounded-lg hover:bg-muted/50 text-muted-foreground transition-colors disabled:opacity-50"><Pencil className="w-4 h-4" /></button>
                        </Can>
                        <Can permission="materials.delete" fallback={null}>
                          <button onClick={() => setDeleteTarget(m)} className="p-2 rounded-lg hover:bg-destructive/10 text-destructive transition-colors" title="Supprimer"><Trash2 className="w-4 h-4" /></button>
                        </Can>
                        <button onClick={() => toast.info('QR Code (simulation)')} disabled={API_MODE} title={API_MODE ? 'QR Code simulé indisponible en mode API' : 'QR Code'} className="p-2 rounded-lg hover:bg-muted/50 text-muted-foreground transition-colors disabled:opacity-50"><QrCode className="w-4 h-4" /></button>
                        <Can permission="orders.create" fallback={null}>
                          {s === 'out' && (
                            <button onClick={() => setOrderMat(m)} className="flex items-center gap-1 px-3 py-1.5 rounded-xl bg-destructive text-destructive-foreground text-xs font-bold hover:bg-destructive/90 transition-colors">
                              <AlertTriangle className="w-3.5 h-3.5" /> Urgent
                            </button>
                          )}
                          {(s === 'low' || s === 'critical') && (
                            <button onClick={() => setOrderMat(m)} className="flex items-center gap-1 px-3 py-1.5 rounded-xl bg-orange-500 text-white text-xs font-bold hover:bg-orange-600 transition-colors">
                              <ShoppingCart className="w-3.5 h-3.5" /> Order
                            </button>
                          )}
                        </Can>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {activeTab === 'alerts' && (
        <div className="space-y-4">
          <div className="glass-card p-4">
            <h3 className="font-semibold text-foreground mb-3">🔴 Alertes de stock générées par les mouvements ({alerts.length})</h3>
            {alerts.length === 0 ? (
              <p className="text-xs text-muted-foreground">Aucune alerte persistée pour le moment. Les mouvements (IN/OUT/TRANSFER…) génèrent automatiquement les alertes de rupture, de stock faible et de dépassement du maximum.</p>
            ) : (
              <div className="space-y-2">
                {alerts.map(a => (
                  <div key={a.id} className="flex items-start justify-between gap-3 p-3 rounded-xl border border-border bg-muted/20">
                    <div>
                      <p className="text-sm font-medium text-foreground">{a.materialName} · {a.type.replace('_', ' ')}</p>
                      <p className="text-xs text-muted-foreground">{a.message}</p>
                    </div>
                    <StatusBadge status={a.severity} size="sm" />
                  </div>
                ))}
              </div>
            )}
          </div>
          <AutoOrdersTab materials={materials} suppliers={suppliers} onOrder={setOrderMat} />
        </div>
      )}

      {activeTab === 'expiring' && (
        <div>
          <h3 className="font-semibold text-foreground mb-3">🟠 Matériaux expirant dans 30 jours ({expiringCount})</h3>
          {expiringCount === 0
            ? <EmptyState icon={<CheckCircle2 className="w-8 h-8 text-primary" />} title="Aucune expiration imminente" />
            : <div className="space-y-2">
              {materials.filter(m => m.expirationDate && new Date(m.expirationDate) < new Date(Date.now() + 30 * 86400000)).map(m => (
                <div key={m.id} className="glass-card p-4 border-l-4 border-orange-400">
                  <div className="flex justify-between gap-3">
                    <div>
                      <p className="font-bold text-foreground">{m.name} <span className="font-normal text-xs text-muted-foreground">({m.code})</span></p>
                      <p className="text-xs text-muted-foreground">Stock: {availableStock(m)} {UNIT_LABELS[m.unit]}</p>
                    </div>
                    <p className="text-xs text-orange-400 font-semibold">Expire: {m.expirationDate ? new Date(m.expirationDate).toLocaleDateString('fr-FR') : '—'}</p>
                  </div>
                </div>
              ))}
            </div>
          }
        </div>
      )}

      {activeTab === 'autoOrders' && <AutoOrdersTab materials={materials} suppliers={suppliers} onOrder={setOrderMat} />}
      {activeTab === 'consumption' && <ConsumptionTab materials={materials} movements={movements} warehouses={warehouses} projects={projects} />}
      {activeTab === 'anomalies' && <AnomaliesTab materials={materials} movements={movements} />}
      {activeTab === 'forecast' && <ForecastTab materials={materials} movements={movements} />}
      {activeTab === 'flowLog' && <FlowLogTab materials={materials} movements={movements} />}
      {activeTab === 'smartScore' && <SmartScoreTab materials={materials} />}
      {activeTab === 'mlTraining' && <MLTrainingTab materials={materials} />}

      {/* ── Modals ────────────────────────────────────── */}
      {detailMat && (
        <MaterialDetailModal
          m={detailMat}
          suppliers={suppliers}
          warehouses={warehouses}
          projects={projects}
          onClose={() => setDetailMat(null)}
          onOrder={() => { setOrderMat(detailMat); setDetailMat(null); }}
        />
      )}

      {orderMat && (
        <NewOrderDialog
          material={orderMat}
          onClose={() => setOrderMat(null)}
          onOrderCreated={id => {
            setOrderMat(null);
            if (API_MODE) {
              setApiOrderNotice('Commande créée via l’API. Le suivi de livraison simulé est indisponible en mode API.');
            } else {
              setActiveOrderId(id);
            }
          }}
        />
      )}

      <ConfirmDialog
        open={!!deleteTarget}
        onOpenChange={o => !o && setDeleteTarget(null)}
        title="Supprimer le matériau"
        description={`Supprimer "${deleteTarget?.name}" ? Les mouvements seront conservés.`}
        confirmLabel="Supprimer"
        variant="destructive"
        onConfirm={handleDelete}
      />

      {/* ── Delivery Dashboard overlay ────────────────── */}
      {showDashboard && (API_MODE ? (
        <EmptyState
          icon={<Truck className="w-8 h-8" />}
          title="Tableau de bord de livraison indisponible en mode API"
          description="Les livraisons simulées ne sont pas utilisées avec le backend réel."
        />
      ) : (
        <DeliveryDashboard
          onClose={() => setShowDashboard(false)}
          onOpenOrder={id => { setShowDashboard(false); setActiveOrderId(id); }}
        />
      ))}
    </DashboardLayout>
  );
}
