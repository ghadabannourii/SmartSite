// ============================================================
// SmartSite AI – New Order Dialog (SmartSite design system)
// Step 1: Delivery Site · Step 2: Quantity (AI rec)
// Step 3: Supplier sorted by proximity
// Direction: Site (départ) → Fournisseur (arrivée matériaux)
// ============================================================
import { useState, useMemo, useEffect } from 'react';
import { X, Bot, Navigation, CheckCircle2, MapPin, Clock, Star, Package, Truck } from 'lucide-react';
import { deliveryTrackingService } from '@/services/mock/delivery-tracking.service';
import { isSupplierEligible, supplierBlockReason, suppliersService } from '@/services/suppliers.service';
import { availableStock } from '@/services/materials.service';
import { projectsService } from '@/services/projects.service';
import { isApiMode } from '@/lib/auth-config';
import { MOCK_PROJECTS } from '@/mocks/projects.mock';
import type { Material, Project, Supplier } from '@/types';
import { cn } from '@/lib/utils';
import { toast } from 'sonner';

// ── Haversine ─────────────────────────────────────────────
function haversine(lat1: number, lon1: number, lat2: number, lon2: number): number {
  const R = 6371;
  const dLat = ((lat2 - lat1) * Math.PI) / 180;
  const dLon = ((lon2 - lon1) * Math.PI) / 180;
  const a = Math.sin(dLat / 2) ** 2 + Math.cos((lat1 * Math.PI) / 180) * Math.cos((lat2 * Math.PI) / 180) * Math.sin(dLon / 2) ** 2;
  return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

const UNIT_LABELS: Record<string, string> = {
  kg: 'kg', ton: 'tonne', m3: 'm³', m2: 'm²', m: 'm',
  unit: 'unité', liter: 'litre', bag: 'sac', roll: 'rouleau', box: 'boîte',
};

const API_MODE = isApiMode();

interface Props {
  material: Material;
  onClose: () => void;
  onOrderCreated: (orderId: string) => void;
}

export function NewOrderDialog({ material, onClose, onOrderCreated }: Props) {
  const [siteId, setSiteId] = useState('');
  const [supplierId, setSupplierId] = useState('');
  const [quantity, setQuantity] = useState(0);
  const [creating, setCreating] = useState(false);
  const [suppliers, setSuppliers] = useState<Supplier[]>([]);
  const [projects, setProjects] = useState<Project[]>(API_MODE ? [] : MOCK_PROJECTS);

  useEffect(() => { void suppliersService.getAll().then(setSuppliers).catch(() => setSuppliers([])); }, []);
  useEffect(() => {
    if (!API_MODE) return;
    let active = true;
    void projectsService.getAll()
      .then(rows => { if (active) setProjects(rows); })
      .catch(() => { if (active) setProjects([]); });
    return () => { active = false; };
  }, []);

  const site = projects.find(p => p.id === siteId);

  // AI-recommended quantity
  const aiQty = useMemo(() => {
    const target = Math.max(material.minimumStock * 2, material.maximumStock * 0.5);
    return Math.max(Math.ceil(target - availableStock(material)), material.minimumStock, 1);
  }, [material]);

  useEffect(() => { setQuantity(aiQty); }, [aiQty]);

  // Suppliers sorted by proximity from site
  const sortedSuppliers = useMemo(() => {
    if (!site?.latitude || !site?.longitude) return suppliers.filter(isSupplierEligible);
    return suppliers
      .filter(isSupplierEligible)
      .map(s => ({
        ...s,
        distanceKm: (s.latitude && s.longitude)
          ? Math.round(haversine(site.latitude!, site.longitude!, s.latitude, s.longitude) * 10) / 10
          : Infinity,
        durationMin: (s.latitude && s.longitude)
          ? Math.round((haversine(site.latitude!, site.longitude!, s.latitude, s.longitude) / 60) * 60)
          : 0,
      }))
      .sort((a, b) => a.distanceKm - b.distanceKm);
  }, [site, suppliers]);

  const nearest = sortedSuppliers.find(s => s.distanceKm !== Infinity);
  const selectedSupplier = sortedSuppliers.find(s => s.id === supplierId) ?? nearest;

  const handleCreate = async () => {
    if (API_MODE) { toast.error('Commande de suivi simulée indisponible en mode API.'); return; }
    if (!siteId) { toast.error('Sélectionnez un site de départ'); return; }
    if (quantity <= 0) { toast.error('Quantité invalide'); return; }
    const sup = suppliers.find(s => s.id === (supplierId || nearest?.id));
    const blockReason = sup ? supplierBlockReason(sup) : 'Fournisseur introuvable';
    if (blockReason) {
      toast.error(`${blockReason} Utilisez un fournisseur actif.`);
      return;
    }
    if (!sup?.latitude || !site?.latitude) {
      toast.error('Fournisseur ou chantier sans coordonnées GPS'); return;
    }
    setCreating(true);
    try {
      const order = deliveryTrackingService.createOrder({
        materialId: material.id,
        materialName: material.name,
        materialCode: material.code,
        supplierId: sup.id,
        siteId,
        quantity,
        unit: material.unit,
        unitPrice: material.unitPrice,
      });
      toast.success(`Commande ${order.reference} créée — Camion en route vers ${sup.name.split('–')[0].trim()}`);
      onOrderCreated(order.id);
      onClose();
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : 'Erreur création commande');
    } finally {
      setCreating(false);
    }
  };

  if (API_MODE) {
    return (
      <div className="fixed inset-0 z-[900] flex items-center justify-center bg-black/70 p-4">
        <div className="glass-card w-full max-w-md p-6 text-center space-y-3 border border-border shadow-2xl">
          <Truck className="w-10 h-10 mx-auto text-muted-foreground" />
          <h2 className="font-bold text-foreground">Commande de livraison simulée indisponible en mode API</h2>
          <p className="text-sm text-muted-foreground">
            Le suivi temps réel et le paiement ne sont pas exposés par le backend. Créez une demande d’achat depuis la page Matériaux &amp; Inventaire ou un bon de commande depuis la page Achats.
          </p>
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 rounded-xl bg-primary text-primary-foreground text-sm font-medium"
          >
            Fermer
          </button>
        </div>
      </div>
    );
  }

  const unitLabel = UNIT_LABELS[material.unit] ?? material.unit;

  return (
    <div className="fixed inset-0 z-[900] flex items-center justify-center bg-black/70 p-4">
      <div className="glass-card w-full max-w-lg overflow-hidden border border-border shadow-2xl">

        {/* Header */}
        <div className="flex items-center justify-between px-5 py-4 border-b border-border"
          style={{ background: 'linear-gradient(135deg, hsl(var(--sidebar-background)), hsl(var(--card)))' }}>
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-xl bg-primary/10 border border-primary/20 flex items-center justify-center glow-green">
              <Truck className="w-5 h-5 text-primary" />
            </div>
            <div>
              <h2 className="font-bold text-foreground text-sm">Nouvelle commande</h2>
              <p className="text-[11px] text-muted-foreground">{material.name} · {material.code}</p>
            </div>
          </div>
          <button onClick={onClose} className="text-muted-foreground hover:text-foreground transition-colors">
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-5 max-h-[70vh] overflow-y-auto space-y-5">

          {/* ── Step 1: Site de départ ── */}
          <div>
            <StepLabel n={1} label="Site de départ (chantier)" />
            {siteId && site ? (
              <div className="glass-card p-3 border-2 border-primary/40 bg-primary/5">
                <div className="flex items-center gap-2">
                  <span className="text-xl">🏗️</span>
                  <div className="min-w-0">
                    <p className="font-semibold text-foreground text-sm">{site.name.split('–')[0].trim()}</p>
                    <p className="text-xs text-muted-foreground">{site.location}</p>
                    {site.latitude && (
                      <p className="text-[10px] text-red-400 flex items-center gap-0.5 mt-0.5">
                        <MapPin className="w-2.5 h-2.5" />
                        {site.latitude.toFixed(4)}, {site.longitude?.toFixed(4)}
                      </p>
                    )}
                  </div>
                  <CheckCircle2 className="w-5 h-5 text-primary flex-shrink-0 ml-auto" />
                </div>
                <button onClick={() => setSiteId('')} className="mt-2 text-xs text-primary hover:underline">Changer →</button>
              </div>
            ) : (
              <div className="space-y-1.5 max-h-48 overflow-y-auto pr-0.5">
                {projects.filter(p => p.latitude && p.longitude && ['active', 'on-track', 'at-risk'].includes(p.status)).map(p => (
                  <button
                    key={p.id}
                    onClick={() => setSiteId(p.id)}
                    className="w-full text-left glass-card p-3 border border-border hover:border-primary/40 hover:bg-primary/5 transition-all"
                  >
                    <p className="font-medium text-foreground text-sm">{p.name.split('–')[0].trim()}</p>
                    <p className="text-[10px] text-muted-foreground">{p.location}</p>
                    {p.latitude && (
                      <p className="text-[10px] text-red-400 flex items-center gap-0.5 mt-0.5">
                        <MapPin className="w-2.5 h-2.5" />{p.latitude.toFixed(4)}, {p.longitude?.toFixed(4)}
                      </p>
                    )}
                  </button>
                ))}
              </div>
            )}
          </div>

          {/* ── Step 2: Quantité + IA ── */}
          <div>
            <StepLabel n={2} label="Quantité à commander" />
            <div className="p-3 rounded-xl border border-blue-500/20 bg-blue-500/5 mb-3">
              <div className="flex items-center gap-2">
                <Bot className="w-4 h-4 text-blue-400" />
                <span className="font-bold text-blue-400 text-sm">IA recommande : {aiQty} {unitLabel}</span>
              </div>
              <p className="text-[11px] text-muted-foreground mt-0.5">
                ⚠ Quantité minimale calculée selon la consommation et le stock de sécurité.
                Stock disponible : {availableStock(material)} {unitLabel} (physique {material.currentStock}, réservé {material.reservedStock}).
              </p>
            </div>
            <div className="flex items-center gap-3">
              <input
                type="number"
                min={1}
                value={quantity}
                onChange={e => setQuantity(Number(e.target.value))}
                className="flex-1 h-10 px-3 rounded-xl bg-muted/40 border border-border text-sm focus:outline-none focus:ring-2 focus:ring-primary/30 focus:border-primary/50 transition-colors text-foreground"
              />
              <span className="text-sm text-muted-foreground font-medium">{unitLabel}</span>
            </div>
          </div>

          {/* ── Step 3: Fournisseur (arrivée) ── */}
          <div>
            <StepLabel n={3} label="Fournisseur de destination" />
            <p className="text-[11px] text-muted-foreground flex items-center gap-1 mb-2">
              <Navigation className="w-3 h-3" />
              Triés par proximité géographique du chantier
            </p>
            <div className="max-h-52 overflow-y-auto rounded-xl border border-border divide-y divide-border">
              {sortedSuppliers.map((s, idx) => {
                const isSelected = supplierId === s.id || (!supplierId && idx === 0);
                const isNearest = s.id === nearest?.id;
                return (
                  <button
                    key={s.id}
                    type="button"
                    onClick={() => setSupplierId(s.id)}
                    className={cn(
                      'w-full flex items-start justify-between gap-3 px-4 py-3 text-left transition-colors',
                      isSelected ? 'bg-primary/10 border-l-2 border-l-primary' : 'hover:bg-muted/30'
                    )}
                  >
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="text-sm font-semibold text-foreground truncate">
                          {s.name.split('–')[0].trim()}
                        </span>
                        {isNearest && (
                          <span className="text-[9px] px-1.5 py-0.5 rounded-full bg-yellow-500/10 text-yellow-400 border border-yellow-500/20 font-bold flex items-center gap-0.5 flex-shrink-0">
                            <Star className="w-2.5 h-2.5" /> Plus proche
                          </span>
                        )}
                      </div>
                      <p className="text-[11px] text-muted-foreground">{s.city.toLowerCase()}</p>
                      {isSelected && (
                        <p className="text-[10px] text-primary flex items-center gap-0.5 mt-0.5">
                          <CheckCircle2 className="w-3 h-3" /> Sélectionné
                        </p>
                      )}
                    </div>
                    <div className="text-right flex-shrink-0">
                      {s.distanceKm !== Infinity ? (
                        <>
                          <p className="text-sm font-bold text-primary">{s.distanceKm === 0 ? '0 m' : `${s.distanceKm} km`}</p>
                          <p className="text-[10px] text-muted-foreground flex items-center gap-0.5 justify-end">
                            <Clock className="w-2.5 h-2.5" />~{s.durationMin} min
                          </p>
                        </>
                      ) : (
                        <p className="text-xs text-muted-foreground">Non géolocalisé</p>
                      )}
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          {/* ── Récapitulatif ── */}
          {(supplierId || nearest) && siteId && (
            <div className="p-4 rounded-xl bg-primary/5 border border-primary/20 space-y-2">
              <p className="font-bold text-foreground text-sm flex items-center gap-1.5">
                <Navigation className="w-4 h-4 text-primary" /> Récapitulatif
              </p>
              <div className="space-y-1.5 text-sm">
                {[
                  ['🏗️ Site de départ', site?.name?.split('–')[0].trim() ?? '—'],
                  ['🏭 Fournisseur', suppliers.find(s => s.id === (supplierId || nearest?.id))?.name.split('–')[0].trim() ?? '—'],
                  ...(selectedSupplier?.distanceKm !== Infinity
                    ? [
                        ['📍 Distance', `${selectedSupplier?.distanceKm} km`],
                        ['⏱️ Durée estimée', `${selectedSupplier?.durationMin} min`],
                      ]
                    : []),
                  ['📦 Quantité', `${quantity} ${unitLabel}`],
                ].map(([k, v]) => (
                  <div key={String(k)} className="flex justify-between">
                    <span className="text-muted-foreground">{k}</span>
                    <span className="font-medium text-foreground">{v}</span>
                  </div>
                ))}
                <div className="flex justify-between font-bold pt-1.5 border-t border-primary/20">
                  <span className="text-foreground">💰 Montant total</span>
                  <span className="text-primary">{(quantity * material.unitPrice).toFixed(2)} DT</span>
                </div>
              </div>
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="flex gap-3 px-5 py-4 border-t border-border bg-background/50">
          <button
            type="button"
            onClick={onClose}
            className="flex-1 h-10 rounded-xl border border-border text-sm font-medium text-muted-foreground hover:bg-muted/50 transition-colors"
          >
            Annuler
          </button>
          <button
            type="button"
            onClick={handleCreate}
            disabled={creating || !siteId || quantity <= 0}
            className="flex-1 h-10 rounded-xl bg-primary text-primary-foreground text-sm font-semibold hover:bg-primary/90 disabled:opacity-50 transition-colors flex items-center justify-center gap-2 shadow-lg shadow-primary/20"
          >
            {creating ? (
              <div className="w-4 h-4 border-2 border-primary-foreground border-t-transparent rounded-full animate-spin" />
            ) : (
              <Truck className="w-4 h-4" />
            )}
            Créer la commande
          </button>
        </div>
      </div>
    </div>
  );
}

// ── Step label component ──────────────────────────────────
function StepLabel({ n, label }: { n: number; label: string }) {
  return (
    <div className="flex items-center gap-2 mb-3">
      <div className="w-6 h-6 rounded-full bg-primary text-primary-foreground text-xs font-bold flex items-center justify-center flex-shrink-0">
        {n}
      </div>
      <span className="font-semibold text-foreground text-sm">{label}</span>
    </div>
  );
}
