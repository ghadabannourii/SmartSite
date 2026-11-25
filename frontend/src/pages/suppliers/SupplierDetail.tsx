import { useState, useEffect } from 'react';
import { useParams, Link } from 'react-router-dom';
import {
  ArrowLeft, Truck, Star, Clock, Award, Mail, Phone, MapPin, Pencil,
  ShoppingCart, Contact2, BarChart3,
} from 'lucide-react';
import DashboardLayout from '@/components/dashboard/DashboardLayout';
import { StatusBadge } from '@/components/common/StatusBadge';
import { PageSkeleton } from '@/components/common/LoadingSkeleton';
import { Can } from '@/components/common/PermissionGate';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { isSupplierEligible, supplierBlockReason, suppliersService } from '@/services/suppliers.service';
import type { SupplierPerformance, SupplierWorkflowStatus } from '@/services/suppliers.service';
import { procurementService } from '@/services/procurement.service';
import { Field, TextArea } from '@/components/common/FormFields';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import SupplierForm from './SupplierForm';
import type { Supplier, PurchaseOrder } from '@/types';
import { cn } from '@/lib/utils';
import { toast } from 'sonner';

const CATEGORY_LABELS: Record<string, string> = {
  concrete: 'Béton', steel: 'Acier', electrical: 'Électricité', plumbing: 'Plomberie',
  equipment: 'Équipement', finishing: 'Finitions', chemicals: 'Chimie', general: 'Général',
};

type StatusAction = 'suspend' | 'blacklist' | 'reactivate';
const STATUS_TARGET: Record<StatusAction, SupplierWorkflowStatus> = {
  suspend: 'suspended', blacklist: 'blacklisted', reactivate: 'active',
};
const STATUS_LABEL: Record<StatusAction, string> = {
  suspend: 'Suspendre', blacklist: 'Blacklister', reactivate: 'Réactiver',
};

function ScoreBar({ label, value, color = 'bg-primary' }: { label: string; value: number; color?: string }) {
  return (
    <div>
      <div className="flex justify-between text-xs mb-1"><span className="text-muted-foreground">{label}</span><span className="font-medium">{value}%</span></div>
      <div className="h-2 bg-muted rounded-full overflow-hidden">
        <div className={cn('h-full rounded-full', color)} style={{ width: `${Math.min(100, Math.max(0, value))}%` }} />
      </div>
    </div>
  );
}

export default function SupplierDetail() {
  const { id } = useParams();
  const [supplier, setSupplier] = useState<Supplier | null>(null);
  const [perf, setPerf] = useState<SupplierPerformance | null>(null);
  const [orders, setOrders] = useState<PurchaseOrder[]>([]);
  const [loading, setLoading] = useState(true);
  const [editOpen, setEditOpen] = useState(false);
  const [reloadKey, setReloadKey] = useState(0);
  const [statusAction, setStatusAction] = useState<StatusAction | null>(null);
  const [statusReason, setStatusReason] = useState('');

  useEffect(() => {
    if (!id) return;
    let active = true;
    setLoading(true);
    void suppliersService.getById(id).then(async s => {
      if (!active) return;
      setSupplier(s);
      if (!s) { setLoading(false); return; }
      const [perfRows, poResult] = await Promise.all([
        suppliersService.performance([s.id]).catch(() => [] as SupplierPerformance[]),
        procurementService.listPOs({ supplierId: s.id, pageSize: 50 }).catch(() => ({
          data: [] as PurchaseOrder[], total: 0, page: 1, pageSize: 50, totalPages: 0,
        })),
      ]);
      if (!active) return;
      setPerf(perfRows[0] ?? null);
      setOrders(poResult.data);
      setLoading(false);
    }).catch(() => {
      if (!active) return;
      setSupplier(null);
      setPerf(null);
      setOrders([]);
      setLoading(false);
    });
    return () => { active = false; };
  }, [id, reloadKey]);

  const applyStatusAction = async () => {
    if (!statusAction || !supplier) return;
    if (statusAction !== 'reactivate' && !statusReason.trim()) {
      toast.error('Le motif est obligatoire.');
      return;
    }
    try {
      const saved = await suppliersService.setStatus(supplier.id, STATUS_TARGET[statusAction], statusReason.trim() || undefined);
      toast.success(`${saved.name} : ${STATUS_LABEL[statusAction].toLowerCase()} enregistré`);
      setStatusAction(null);
      setStatusReason('');
      setReloadKey(k => k + 1);
    } catch (error: unknown) {
      toast.error(error instanceof Error ? error.message : 'Changement de statut impossible');
    }
  };

  if (loading) return <DashboardLayout><PageSkeleton /></DashboardLayout>;
  if (!supplier) return <DashboardLayout><div className="text-muted-foreground">Fournisseur introuvable</div></DashboardLayout>;

  const totalValue = orders.filter(o => o.status !== 'CANCELLED').reduce((s, o) => s + o.totalAmount, 0);

  return (
    <DashboardLayout>
      <Link to="/suppliers" className="inline-flex items-center gap-1.5 text-sm text-muted-foreground hover:text-foreground mb-4">
        <ArrowLeft className="w-4 h-4" /> Retour aux fournisseurs
      </Link>

      <div className="grid lg:grid-cols-3 gap-6">
        <div className="lg:col-span-2 space-y-4">
          <div className="glass-card p-6">
            <div className="flex items-start gap-4">
              <div className="w-14 h-14 rounded-xl bg-orange-500/10 border border-orange-500/20 flex items-center justify-center">
                <Truck className="w-7 h-7 text-orange-400" />
              </div>
              <div className="flex-1">
                <div className="flex items-center gap-3 mb-1">
                  <h1 className="text-xl font-bold leading-tight">{supplier.name}</h1>
                  <StatusBadge status={supplier.status} />
                </div>
                <p className="text-sm text-muted-foreground">{supplier.contactPerson}</p>
                <div className="flex flex-wrap gap-1 mt-2 mb-2">
                  {supplier.categories.map(cat => (
                    <span key={cat} className="text-[10px] px-2 py-0.5 rounded-full border border-border text-muted-foreground">{CATEGORY_LABELS[cat]}</span>
                  ))}
                </div>
                <div className="flex flex-wrap gap-4 text-sm text-muted-foreground">
                  <span className="flex items-center gap-1"><Mail className="w-3.5 h-3.5" />{supplier.email}</span>
                  <span className="flex items-center gap-1"><Phone className="w-3.5 h-3.5" />{supplier.phone}</span>
                  <span className="flex items-center gap-1"><MapPin className="w-3.5 h-3.5" />{supplier.city}, {supplier.country}</span>
                </div>
              </div>
              <Can permission="suppliers.update">
                <div className="flex flex-col items-end gap-2">
                  <button onClick={() => setEditOpen(true)} className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-primary/10 text-primary text-xs hover:bg-primary/20">
                    <Pencil className="w-3.5 h-3.5" /> Modifier
                  </button>
                  <div className="flex gap-1.5 flex-wrap justify-end">
                    {isSupplierEligible(supplier) ? (
                      <>
                        <button onClick={() => { setStatusReason(''); setStatusAction('suspend'); }} className="px-2 py-1 rounded-lg bg-orange-500/10 text-orange-400 text-[11px] hover:bg-orange-500/20">Suspendre</button>
                        <button onClick={() => { setStatusReason(''); setStatusAction('blacklist'); }} className="px-2 py-1 rounded-lg bg-red-500/10 text-red-400 text-[11px] hover:bg-red-500/20">Blacklister</button>
                      </>
                    ) : (
                      <button onClick={() => { setStatusReason(''); setStatusAction('reactivate'); }} className="px-2 py-1 rounded-lg bg-green-500/10 text-green-400 text-[11px] hover:bg-green-500/20">Réactiver (explicite)</button>
                    )}
                  </div>
                  {!isSupplierEligible(supplier) && (
                    <p className="text-[11px] text-orange-400 max-w-[220px] text-right">{supplierBlockReason(supplier)} Nouvelles commandes bloquées.</p>
                  )}
                </div>
              </Can>
            </div>
          </div>

          <Tabs defaultValue="orders">
            <TabsList className="glass-card p-1 mb-4">
              <TabsTrigger value="orders" className="text-xs"><ShoppingCart className="w-3.5 h-3.5 mr-1 inline" />Commandes ({orders.length})</TabsTrigger>
              <TabsTrigger value="perf" className="text-xs"><BarChart3 className="w-3.5 h-3.5 mr-1 inline" />Performance</TabsTrigger>
              <TabsTrigger value="contacts" className="text-xs"><Contact2 className="w-3.5 h-3.5 mr-1 inline" />Contacts</TabsTrigger>
            </TabsList>

            <TabsContent value="orders">
              <div className="glass-card overflow-hidden">
                <div className="overflow-x-auto">
                  <table className="w-full text-sm">
                    <thead>
                      <tr className="border-b border-border">
                        {['Référence', 'Montant TTC', 'Statut', 'Livraison prévue', 'Livraison réelle'].map(h => (
                          <th key={h} className="text-left px-4 py-3 text-xs font-semibold text-muted-foreground uppercase tracking-wide whitespace-nowrap">{h}</th>
                        ))}
                      </tr>
                    </thead>
                    <tbody>
                      {orders.map(o => (
                        <tr key={o.id} className="border-b border-border/50 hover:bg-muted/20">
                          <td className="px-4 py-3 font-mono text-xs">{o.reference}</td>
                          <td className="px-4 py-3">{o.totalAmount.toLocaleString('fr-FR')} DT</td>
                          <td className="px-4 py-3"><StatusBadge status={o.status} size="sm" /></td>
                          <td className="px-4 py-3 text-muted-foreground text-xs">{new Date(o.expectedDeliveryDate).toLocaleDateString('fr-FR')}</td>
                          <td className="px-4 py-3 text-muted-foreground text-xs">{o.actualDeliveryDate ? new Date(o.actualDeliveryDate).toLocaleDateString('fr-FR') : '—'}</td>
                        </tr>
                      ))}
                      {orders.length === 0 && (
                        <tr><td colSpan={5} className="px-4 py-12 text-center text-muted-foreground text-sm">Aucune commande pour ce fournisseur</td></tr>
                      )}
                    </tbody>
                  </table>
                </div>
              </div>
            </TabsContent>

            <TabsContent value="perf">
              <div className="glass-card p-5 space-y-4">
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-center">
                  {[
                    ['Commandes', perf?.ordersCount ?? 0, ''],
                    ['Volume livré', (perf?.deliveredVolume ?? 0).toLocaleString('fr-FR'), 'u'],
                    ['Conformité', `${perf?.conformityRate ?? supplier.qualityScore}%`, ''],
                    ['À l\'heure', `${perf?.onTimeRate ?? 100}%`, ''],
                  ].map(([label, value, suffix]) => (
                    <div key={String(label)} className="bg-muted/20 rounded-lg p-3">
                      <p className="text-lg font-bold">{String(value)}{String(suffix)}</p>
                      <p className="text-[10px] text-muted-foreground">{String(label)}</p>
                    </div>
                  ))}
                </div>
                <ScoreBar label="Fiabilité" value={supplier.reliabilityScore} color={supplier.reliabilityScore > 80 ? 'bg-green-500' : supplier.reliabilityScore > 60 ? 'bg-yellow-500' : 'bg-red-500'} />
                <ScoreBar label="Qualité" value={supplier.qualityScore} color={supplier.qualityScore > 80 ? 'bg-primary' : supplier.qualityScore > 60 ? 'bg-yellow-500' : 'bg-red-500'} />
                <div className="flex items-center justify-between">
                  <span className="text-xs text-muted-foreground">Note globale</span>
                  <div className="flex items-center gap-1">
                    {Array.from({ length: 5 }).map((_, i) => (
                      <Star key={i} className={cn('w-3.5 h-3.5', i < Math.floor(supplier.rating) ? 'fill-yellow-400 text-yellow-400' : 'text-muted')} />
                    ))}
                    <span className="text-sm font-bold ml-1">{supplier.rating}/5</span>
                  </div>
                </div>
              </div>
            </TabsContent>

            <TabsContent value="contacts">
              <div className="glass-card p-4 flex items-center gap-3">
                <div className="w-11 h-11 rounded-full bg-orange-500/10 flex items-center justify-center text-sm font-bold text-orange-400">
                  {supplier.contactPerson.split(' ').map(n => n[0]).join('').slice(0, 2)}
                </div>
                <div className="flex-1 min-w-0">
                  <p className="font-medium text-sm">{supplier.contactPerson}</p>
                  <p className="text-xs text-muted-foreground truncate">Interlocuteur principal · {supplier.email}</p>
                </div>
                <a href={`tel:${supplier.phone}`} className="text-xs text-muted-foreground hover:text-foreground flex items-center gap-1"><Phone className="w-3 h-3" />{supplier.phone}</a>
              </div>
            </TabsContent>
          </Tabs>
        </div>

        <div className="space-y-4">
          <div className="glass-card p-5 space-y-3">
            <h3 className="font-semibold text-sm">Informations</h3>
            {[
              ['ICE / Matricule', supplier.taxId],
              ['Délai livraison', `${supplier.deliveryTime} jours`],
              ['Conditions paiement', supplier.paymentTerms],
              ['Volume commandes', `${totalValue.toLocaleString('fr-FR')} DT`],
              ['Créé le', new Date(supplier.createdAt).toLocaleDateString('fr-FR')],
            ].map(([k, v]) => (
              <div key={k} className="flex justify-between text-sm">
                <span className="text-muted-foreground">{k}</span>
                <span className="font-medium text-right">{String(v)}</span>
              </div>
            ))}
          </div>
          {supplier.certifications.length > 0 && (
            <div className="glass-card p-5">
              <h3 className="font-semibold text-sm mb-3">Certifications</h3>
              <div className="space-y-1.5">
                {supplier.certifications.map(c => (
                  <div key={c} className="flex items-center gap-2 text-xs">
                    <Award className="w-3 h-3 text-yellow-400" />
                    <span>{c}</span>
                  </div>
                ))}
              </div>
            </div>
          )}
          {supplier.notes && (
            <div className="glass-card p-5">
              <h3 className="font-semibold text-sm mb-2">Notes</h3>
              <p className="text-xs text-muted-foreground">{supplier.notes}</p>
            </div>
          )}
          <div className="glass-card p-5">
            <div className="flex items-center gap-2 text-sm">
              <Clock className="w-4 h-4 text-primary" />
              <span className="text-muted-foreground">Retard moyen constaté</span>
              <span className="ml-auto font-medium">{perf?.avgDelayDays ?? 0} j</span>
            </div>
          </div>
        </div>
      </div>

      <Dialog open={!!statusAction} onOpenChange={o => { if (!o) { setStatusAction(null); setStatusReason(''); } }}>
        <DialogContent className="max-w-md">
          <DialogHeader><DialogTitle>{statusAction ? STATUS_LABEL[statusAction] : ''} · {supplier.name}</DialogTitle></DialogHeader>
          {statusAction !== 'reactivate' ? (
            <Field label="Motif" required>
              <TextArea rows={3} value={statusReason} onChange={e => setStatusReason(e.target.value)} placeholder="Motif de la suspension / du blacklistage…" />
            </Field>
          ) : (
            <p className="text-xs text-muted-foreground">La réactivation est volontaire et tracée ; elle n’est pas une simple bascule.</p>
          )}
          <div className="flex gap-2 pt-2">
            <button type="button" onClick={() => { setStatusAction(null); setStatusReason(''); }}
              className="flex-1 h-9 rounded-xl border border-border text-sm hover:bg-muted/50">Annuler</button>
            <button type="button" onClick={() => void applyStatusAction()}
              className="flex-1 h-9 rounded-xl bg-primary text-primary-foreground text-sm font-medium hover:bg-primary/90">Confirmer</button>
          </div>
        </DialogContent>
      </Dialog>

      <SupplierForm
        open={editOpen}
        onOpenChange={setEditOpen}
        supplier={supplier}
        onSaved={() => setReloadKey(k => k + 1)}
      />
    </DashboardLayout>
  );
}
