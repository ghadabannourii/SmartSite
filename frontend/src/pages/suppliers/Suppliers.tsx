import { useState, useEffect } from 'react';
import {
  Plus, Truck, Star, Clock, Award, Trash2, Eye, BarChart2, Pencil, Sparkles,
} from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import DashboardLayout from '@/components/dashboard/DashboardLayout';
import { PageHeader } from '@/components/common/PageHeader';
import { SearchFilter } from '@/components/common/SearchFilter';
import { StatusBadge } from '@/components/common/StatusBadge';
import { ConfirmDialog } from '@/components/common/ConfirmDialog';
import { EmptyState } from '@/components/common/EmptyState';
import { Can } from '@/components/common/PermissionGate';
import { useModulePermissions } from '@/hooks/usePermission';
import { Slider } from '@/components/ui/slider';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { suppliersMockService } from '@/services/mock/suppliers.mock-service';
import type { SupplierWorkflowStatus } from '@/services/mock/suppliers.mock-service';
import type { SupplierPerformance, SupplierRecommendation } from '@/services/mock/suppliers.mock-service';
import { Field, TextArea } from '@/components/common/FormFields';
import SupplierForm from './SupplierForm';
import type { Supplier } from '@/types';
import { toast } from 'sonner';
import { cn } from '@/lib/utils';

const CATEGORY_LABELS: Record<string, string> = {
  concrete: 'Béton', steel: 'Acier', electrical: 'Électricité', plumbing: 'Plomberie',
  equipment: 'Équipement', finishing: 'Finitions', chemicals: 'Chimie', general: 'Général',
};

const CATEGORY_COLORS: Record<string, string> = {
  concrete: 'bg-gray-500/10 text-gray-400 border-gray-500/20',
  steel: 'bg-blue-500/10 text-blue-400 border-blue-500/20',
  electrical: 'bg-yellow-500/10 text-yellow-400 border-yellow-500/20',
  plumbing: 'bg-cyan-500/10 text-cyan-400 border-cyan-500/20',
  equipment: 'bg-orange-500/10 text-orange-400 border-orange-500/20',
  finishing: 'bg-purple-500/10 text-purple-400 border-purple-400/20',
  chemicals: 'bg-emerald-500/10 text-emerald-400 border-emerald-500/20',
  general: 'bg-muted/50 text-muted-foreground border-border',
};

type SupplierStatusAction = 'suspend' | 'blacklist' | 'reactivate';
interface StatusTarget { supplier: Supplier; action: SupplierStatusAction; }

const STATUS_ACTION_LABELS: Record<SupplierStatusAction, string> = {
  suspend: 'Suspendre', blacklist: 'Blacklister', reactivate: 'Réactiver',
};
const STATUS_ACTION_TARGET: Record<SupplierStatusAction, SupplierWorkflowStatus> = {
  suspend: 'suspended', blacklist: 'blacklisted', reactivate: 'active',
};

function StarRating({ value }: { value: number }) {
  return (
    <div className="flex items-center gap-0.5">
      {Array.from({ length: 5 }).map((_, i) => (
        <Star key={i} className={cn('w-3 h-3', i < Math.floor(value) ? 'fill-yellow-400 text-yellow-400' : 'text-muted')} />
      ))}
      <span className="text-xs text-muted-foreground ml-1">{value.toFixed(1)}</span>
    </div>
  );
}

export default function Suppliers() {
  const navigate = useNavigate();
  const { can } = useModulePermissions('suppliers');
  const [suppliers, setSuppliers] = useState<Supplier[]>([]);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [categoryFilter, setCategoryFilter] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [deleteTarget, setDeleteTarget] = useState<Supplier | null>(null);
  const [statusTarget, setStatusTarget] = useState<StatusTarget | null>(null);
  const [statusReason, setStatusReason] = useState('');
  const [compareIds, setCompareIds] = useState<string[]>([]);
  const [formOpen, setFormOpen] = useState(false);
  const [editTarget, setEditTarget] = useState<Supplier | null>(null);

  // Comparison state
  const [compareOpen, setCompareOpen] = useState(false);
  const [perf, setPerf] = useState<SupplierPerformance[]>([]);
  const [rec, setRec] = useState<SupplierRecommendation[] | null>(null);
  const [weights, setWeights] = useState({ cost: 40, delay: 30, quality: 30 });
  const [loadingCompare, setLoadingCompare] = useState(false);

  const load = () => {
    setLoading(true);
    suppliersMockService.list({ pageSize: 50, search, category: categoryFilter || undefined, status: statusFilter || undefined })
      .then(r => { setSuppliers(r.data); setTotal(r.total); })
      .finally(() => setLoading(false));
  };

  useEffect(() => { load(); }, [search, categoryFilter, statusFilter]);

  const handleDelete = async () => {
    if (!deleteTarget) return;
    try {
      await suppliersMockService.delete(deleteTarget.id);
      toast.success('Fournisseur supprimé');
    } catch {
      toast.error('Suppression impossible');
    }
    setDeleteTarget(null);
    load();
  };

  const handleStatusAction = async () => {
    if (!statusTarget) return;
    if (statusTarget.action !== 'reactivate' && !statusReason.trim()) {
      toast.error('Le motif est obligatoire pour cette action.');
      return;
    }
    try {
      const saved = await suppliersMockService.setStatus(
        statusTarget.supplier.id,
        STATUS_ACTION_TARGET[statusTarget.action],
        statusReason.trim() || undefined,
      );
      toast.success(`${saved.name} : ${STATUS_ACTION_LABELS[statusTarget.action].toLowerCase()} enregistré`);
      setStatusTarget(null);
      setStatusReason('');
      load();
    } catch (error: unknown) {
      toast.error(error instanceof Error ? error.message : 'Changement de statut impossible');
    }
  };

  const toggleCompare = (id: string) => {
    setRec(null);
    setCompareIds(prev => prev.includes(id) ? prev.filter(x => x !== id) : prev.length < 4 ? [...prev, id] : prev);
  };

  const openCompare = () => {
    setCompareOpen(true);
    setRec(null);
    setLoadingCompare(true);
    suppliersMockService.performance(compareIds).then(rows => { setPerf(rows); setLoadingCompare(false); });
  };

  const runRecommend = async () => {
    setLoadingCompare(true);
    const rows = await suppliersMockService.recommend(compareIds, weights);
    setRec(rows);
    setLoadingCompare(false);
  };

  const best = rec?.[0];

  return (
    <DashboardLayout>
      <PageHeader
        title="Fournisseurs"
        subtitle={`${total} fournisseurs`}
        icon={<Truck className="w-5 h-5" />}
        actions={
          <div className="flex gap-2">
            {compareIds.length >= 2 && (
              <button onClick={openCompare} className="flex items-center gap-2 px-4 py-2 rounded-xl bg-blue-500/10 border border-blue-500/20 text-blue-400 text-sm font-medium hover:bg-blue-500/20">
                <BarChart2 className="w-4 h-4" /> Comparer ({compareIds.length})
              </button>
            )}
            <Can permission="suppliers.create" disabledHint="Droit suppliers.create requis">
              <button onClick={() => { setEditTarget(null); setFormOpen(true); }} className="flex items-center gap-2 px-4 py-2 rounded-xl bg-primary text-primary-foreground text-sm font-medium hover:bg-primary/90">
                <Plus className="w-4 h-4" /> Nouveau fournisseur
              </button>
            </Can>
          </div>
        }
      />
      <div className="mb-5">
        <SearchFilter value={search} onChange={setSearch} placeholder="Rechercher un fournisseur..."
          filters={[
            { key: 'category', label: 'Catégorie', value: categoryFilter, onChange: setCategoryFilter, options: Object.entries(CATEGORY_LABELS).map(([v, l]) => ({ value: v, label: l })) },
            { key: 'status', label: 'Statut', value: statusFilter, onChange: setStatusFilter, options: [
              { value: 'active', label: 'Actif' }, { value: 'inactive', label: 'Inactif' },
              { value: 'suspended', label: 'Suspendu' }, { value: 'blacklisted', label: 'Blacklisté' },
            ] },
          ]}
        />
      </div>

      {compareIds.length > 0 && (
        <div className="mb-4 p-3 glass-card border-primary/20 flex items-center gap-2 text-sm">
          <span className="text-muted-foreground">Sélection comparaison (2 à 4) :</span>
          {compareIds.map(id => {
            const s = suppliers.find(sup => sup.id === id);
            return <span key={id} className="px-2 py-0.5 rounded-full bg-primary/10 text-primary text-xs">{s?.name.slice(0, 20)}</span>;
          })}
          <button onClick={() => setCompareIds([])} className="ml-auto text-xs text-muted-foreground hover:text-foreground">Effacer</button>
        </div>
      )}

      {loading ? (
        <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {Array.from({ length: 6 }).map((_, i) => <div key={i} className="glass-card p-5 h-48 animate-pulse" />)}
        </div>
      ) : suppliers.length === 0 ? (
        <EmptyState icon={<Truck className="w-8 h-8" />} title="Aucun fournisseur trouvé" />
      ) : (
        <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {suppliers.map(sup => (
            <div key={sup.id} className={cn('glass-card p-5 hover:shadow-lg transition-all group', compareIds.includes(sup.id) && 'border-primary/40 ring-1 ring-primary/20')}>
              <div className="flex items-start justify-between mb-2">
                <div className="min-w-0 flex-1">
                  <h3 className="font-semibold text-sm leading-tight mb-1">{sup.name}</h3>
                  <div className="flex flex-wrap gap-1 mb-1">
                    {sup.categories.map(cat => (
                      <span key={cat} className={cn('text-[9px] px-1.5 py-0.5 rounded-full border', CATEGORY_COLORS[cat])}>{CATEGORY_LABELS[cat]}</span>
                    ))}
                  </div>
                </div>
                <StatusBadge status={sup.status} size="sm" className="flex-shrink-0 ml-2" />
              </div>
              <p className="text-xs text-muted-foreground mb-1">{sup.contactPerson}</p>
              <p className="text-xs text-muted-foreground mb-3">{sup.city}, {sup.country}</p>

              <div className="grid grid-cols-3 gap-2 mb-3 text-center">
                <div className="bg-muted/20 rounded-lg p-2">
                  <div className="text-sm font-bold">{sup.reliabilityScore}%</div>
                  <div className="text-[9px] text-muted-foreground">Fiabilité</div>
                </div>
                <div className="bg-muted/20 rounded-lg p-2">
                  <div className="text-sm font-bold">{sup.qualityScore}%</div>
                  <div className="text-[9px] text-muted-foreground">Qualité</div>
                </div>
                <div className="bg-muted/20 rounded-lg p-2">
                  <div className="text-sm font-bold flex items-center justify-center gap-0.5"><Clock className="w-3 h-3" />{sup.deliveryTime}j</div>
                  <div className="text-[9px] text-muted-foreground">Délai</div>
                </div>
              </div>
              <StarRating value={sup.rating} />
              <div className="flex gap-2 mt-3 opacity-0 group-hover:opacity-100 transition-opacity">
                <button onClick={() => navigate(`/suppliers/${sup.id}`)} className="flex-1 flex items-center justify-center gap-1 py-1.5 rounded-lg bg-primary/10 text-primary text-xs hover:bg-primary/20"><Eye className="w-3 h-3" />Voir</button>
                {can.update && (
                  <button onClick={() => { setEditTarget(sup); setFormOpen(true); }} className="flex-1 flex items-center justify-center gap-1 py-1.5 rounded-lg bg-muted/50 text-xs hover:bg-muted"><Pencil className="w-3 h-3" />Modifier</button>
                )}
                <button onClick={() => toggleCompare(sup.id)} className={cn('flex-1 flex items-center justify-center gap-1 py-1.5 rounded-lg text-xs transition-colors', compareIds.includes(sup.id) ? 'bg-primary/20 text-primary' : 'bg-muted/50 text-muted-foreground hover:bg-muted')}>
                  <BarChart2 className="w-3 h-3" />{compareIds.includes(sup.id) ? 'Sélectionné' : 'Comparer'}
                </button>
                {can.delete && (
                  <button onClick={() => setDeleteTarget(sup)} className="py-1.5 px-2.5 rounded-lg bg-destructive/10 text-destructive text-xs hover:bg-destructive/20"><Trash2 className="w-3 h-3" /></button>
                )}
              </div>
              {can.update && (
                <div className="flex gap-2 mt-2 flex-wrap">
                  {sup.status !== 'suspended' && sup.status !== 'blacklisted' ? (
                    <>
                      <button onClick={() => { setStatusReason(''); setStatusTarget({ supplier: sup, action: 'suspend' }); }} className="px-2 py-1 rounded-lg bg-orange-500/10 text-orange-400 text-[11px] hover:bg-orange-500/20">Suspendre</button>
                      <button onClick={() => { setStatusReason(''); setStatusTarget({ supplier: sup, action: 'blacklist' }); }} className="px-2 py-1 rounded-lg bg-red-500/10 text-red-400 text-[11px] hover:bg-red-500/20">Blacklister</button>
                    </>
                  ) : (
                    <button onClick={() => { setStatusReason(''); setStatusTarget({ supplier: sup, action: 'reactivate' }); }} className="px-2 py-1 rounded-lg bg-green-500/10 text-green-400 text-[11px] hover:bg-green-500/20">Réactiver (explicite)</button>
                  )}
                </div>
              )}
            </div>
          ))}
        </div>
      )}

      <SupplierForm open={formOpen} onOpenChange={setFormOpen} supplier={editTarget} onSaved={load} />

      {/* Comparison dialog */}
      <Dialog open={compareOpen} onOpenChange={setCompareOpen}>
        <DialogContent className="max-w-4xl max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2"><BarChart2 className="w-4 h-4 text-primary" /> Comparatif fournisseurs</DialogTitle>
          </DialogHeader>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 mb-4 text-xs">
            {perf.map(row => (
              <div key={row.supplier.id} className="rounded-lg border border-border bg-muted/20 p-2 flex flex-wrap gap-1">
                {row.supplier.categories.map(cat => (
                  <span key={cat} className={cn('text-[9px] px-1.5 py-0.5 rounded-full border', CATEGORY_COLORS[cat])}>{CATEGORY_LABELS[cat]}</span>
                ))}
              </div>
            ))}
          </div>

          {loadingCompare && perf.length === 0 ? (
            <div className="h-40 animate-pulse glass-card" />
          ) : (
            <div className="overflow-x-auto glass-card mb-5">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b border-border">
                    {['Fournisseur', 'Prix moyen', 'Délai moyen', 'Conformité', 'Fiabilité', 'Volume livré', 'Commandes'].map(h => (
                      <th key={h} className="text-left px-3 py-2.5 text-[11px] font-semibold text-muted-foreground uppercase tracking-wide whitespace-nowrap">{h}</th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {perf.map(row => (
                    <tr key={row.supplier.id} className="border-b border-border/50">
                      <td className="px-3 py-2.5 font-medium max-w-[180px] truncate">{row.supplier.name}</td>
                      <td className="px-3 py-2.5">{row.avgUnitPrice > 0 ? `${row.avgUnitPrice.toLocaleString('fr-FR')} DT/u` : '—'}</td>
                      <td className="px-3 py-2.5">{row.avgDelayDays} j ({row.onTimeRate}% à l'heure)</td>
                      <td className="px-3 py-2.5">{row.conformityRate}%</td>
                      <td className="px-3 py-2.5">{row.supplier.reliabilityScore}%</td>
                      <td className="px-3 py-2.5">{row.deliveredVolume.toLocaleString('fr-FR')}</td>
                      <td className="px-3 py-2.5 text-muted-foreground">{row.ordersCount}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

          <div className="glass-card p-4 mb-4">
            <h4 className="text-xs font-semibold uppercase tracking-wide text-muted-foreground mb-3 flex items-center gap-2"><Sparkles className="w-3.5 h-3.5 text-primary" /> Pondérations du score</h4>
            <div className="space-y-3">
              {([
                ['cost', 'Coût'],
                ['delay', 'Délai'],
                ['quality', 'Qualité'],
              ] as const).map(([key, label]) => (
                <div key={key} className="flex items-center gap-3">
                  <span className="text-xs w-16 text-muted-foreground">{label}</span>
                  <Slider
                    value={[weights[key]]}
                    min={0} max={100} step={5}
                    onValueChange={([v]) => { setWeights(w => ({ ...w, [key]: v })); setRec(null); }}
                    className="flex-1"
                  />
                  <span className="text-xs font-mono w-8 text-right">{weights[key]}</span>
                </div>
              ))}
            </div>
            <div className="flex items-center justify-between mt-4 gap-3">
              <p className="text-[11px] text-muted-foreground/70 flex-1">
                Recommandation = calcul déterministe (coût/délai/qualité à partir des commandes et livraisons). Les fournisseurs suspendus, blacklistés ou inactifs sont exclus. Aucun appel IA réel.
              </p>
              <button onClick={runRecommend} disabled={loadingCompare} className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-primary text-primary-foreground text-xs font-medium hover:bg-primary/90 disabled:opacity-60">
                <Sparkles className="w-3.5 h-3.5" /> Recommander
              </button>
            </div>
          </div>

          {rec && (
            <div className="space-y-2">
              {best && (
                <div className="rounded-xl border border-primary/30 bg-primary/5 p-3 text-sm">
                  <p className="font-semibold flex items-center gap-1.5"><Award className="w-4 h-4 text-primary" /> Recommandé : {best.supplier.name}</p>
                  <p className="text-xs text-muted-foreground mt-1">
                    Score global {best.score}/100 (coût {best.costScore}, délai {best.delayScore}, qualité {best.qualityScore})
                    {best.performance.avgUnitPrice > 0 && ` · prix moyen ${best.performance.avgUnitPrice.toLocaleString('fr-FR')} DT/u`}
                    {best.performance.deliveredVolume > 0 && ` · ${best.performance.deliveredVolume.toLocaleString('fr-FR')} unités livrées`}.
                  </p>
                </div>
              )}
              <div className="overflow-x-auto glass-card">
                <table className="w-full text-sm">
                  <thead>
                    <tr className="border-b border-border">
                      {['Rang', 'Fournisseur', 'Score', 'Coût', 'Délai', 'Qualité'].map(h => (
                        <th key={h} className="text-left px-3 py-2 text-[11px] font-semibold text-muted-foreground uppercase tracking-wide">{h}</th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {rec.map((r, i) => (
                      <tr key={r.supplier.id} className={cn('border-b border-border/50', i === 0 && 'bg-primary/5')}>
                        <td className="px-3 py-2 font-mono text-xs">{i + 1}</td>
                        <td className="px-3 py-2 font-medium max-w-[180px] truncate">{r.supplier.name}</td>
                        <td className="px-3 py-2 font-bold">{r.score}</td>
                        <td className="px-3 py-2 text-muted-foreground">{r.costScore}</td>
                        <td className="px-3 py-2 text-muted-foreground">{r.delayScore}</td>
                        <td className="px-3 py-2 text-muted-foreground">{r.qualityScore}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </DialogContent>
      </Dialog>

      <Dialog open={!!statusTarget} onOpenChange={o => { if (!o) { setStatusTarget(null); setStatusReason(''); } }}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>{statusTarget ? STATUS_ACTION_LABELS[statusTarget.action] : ''} · {statusTarget?.supplier.name}</DialogTitle>
          </DialogHeader>
          {statusTarget?.action !== 'reactivate' && (
            <Field label="Motif" required>
              <TextArea rows={3} value={statusReason} onChange={e => setStatusReason(e.target.value)} placeholder="Motif de la suspension / du blacklistage…" />
            </Field>
          )}
          {statusTarget?.action === 'reactivate' && (
            <p className="text-xs text-muted-foreground">
              La réactivation est une action explicite : elle ne peut pas résulter d’une simple bascule de statut.
            </p>
          )}
          <div className="flex gap-2 pt-2">
            <button type="button" onClick={() => { setStatusTarget(null); setStatusReason(''); }}
              className="flex-1 h-9 rounded-xl border border-border text-sm hover:bg-muted/50">Annuler</button>
            <button type="button" onClick={() => void handleStatusAction()}
              className="flex-1 h-9 rounded-xl bg-primary text-primary-foreground text-sm font-medium hover:bg-primary/90">Confirmer</button>
          </div>
        </DialogContent>
      </Dialog>

      <ConfirmDialog
        open={!!deleteTarget} onOpenChange={o => !o && setDeleteTarget(null)}
        title="Supprimer le fournisseur"
        description={`Supprimer ${deleteTarget?.name} ? Cette action est irréversible.`}
        confirmLabel="Supprimer" variant="destructive" onConfirm={handleDelete}
      />
    </DashboardLayout>
  );
}
