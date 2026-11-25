// ============================================================
// SmartSite AI – Delivery Dashboard
// Full SmartSite design system: glass-card, CSS vars, dark/light
// Truck direction: Site → Fournisseur
// ============================================================
import { useState, useEffect, useRef } from 'react';
import { MapContainer, TileLayer, Marker, Polyline, Popup, useMap } from 'react-leaflet';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import {
  X, RefreshCw, Navigation, Eye, Truck, Package,
  MapPin, Clock, BarChart3, List, Building2,
} from 'lucide-react';
import { deliveryTrackingService, type DeliveryOrder } from '@/services/mock/delivery-tracking.service';
import { MOCK_SUPPLIERS } from '@/mocks/suppliers.mock';
import { MOCK_PROJECTS } from '@/mocks/projects.mock';
import { isApiMode } from '@/lib/auth-config';
import { cn } from '@/lib/utils';

const API_MODE = isApiMode();
const EMPTY_STATS = {
  total: 0, pending: 0, inTransit: 0, delivered: 0, delayed: 0,
  totalDistanceKm: 0, avgDurationMin: 0, activeSites: 0,
};

// ── Leaflet icons ─────────────────────────────────────────
const mkIcon = (emoji: string, size = 30) => L.divIcon({
  className: '',
  html: `<span style="font-size:${size}px;filter:drop-shadow(0 2px 5px rgba(0,0,0,.5));display:block;line-height:1">${emoji}</span>`,
  iconSize: [size, size],
  iconAnchor: [size / 2, size / 2],
  popupAnchor: [0, -size / 2 - 4],
});

function AutoFitAll({ orders }: { orders: DeliveryOrder[] }) {
  const map = useMap();
  useEffect(() => {
    const pts: [number, number][] = orders.flatMap(o =>
      [[o.siteLat, o.siteLng], [o.supplierLat, o.supplierLng]] as [number, number][]
    );
    if (pts.length >= 2) map.fitBounds(L.latLngBounds(pts).pad(0.25), { animate: false, maxZoom: 11 });
    else map.setView([36.8065, 10.1815], 7);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  return null;
}

// ── Order detail modal ────────────────────────────────────
function OrderDetailModal({ order, onOpenTracking, onClose }: {
  order: DeliveryOrder;
  onOpenTracking: () => void;
  onClose: () => void;
}) {
  const supplier = MOCK_SUPPLIERS.find(s => s.id === order.supplierId);
  const site = MOCK_PROJECTS.find(p => p.id === order.siteId);
  const pct = Math.round(order.progress * 100);

  const statusCls: Record<string, string> = {
    pending: 'bg-yellow-500/10 text-yellow-400 border-yellow-500/20',
    in_transit: 'bg-blue-500/10 text-blue-400 border-blue-500/20',
    delivered: 'bg-primary/10 text-primary border-primary/20',
    cancelled: 'bg-muted/50 text-muted-foreground border-border',
  };
  const statusLabel: Record<string, string> = {
    pending: 'En attente', in_transit: 'En transit', delivered: 'Livré', cancelled: 'Annulé',
  };

  return (
    <div className="fixed inset-0 z-[1500] flex items-center justify-center bg-black/70 p-4">
      <div className="glass-card w-full max-w-md overflow-hidden border border-border shadow-2xl">
        {/* Header */}
        <div className="flex items-center justify-between px-5 py-4 border-b border-border">
          <div className="space-y-0.5">
            <p className="text-xs font-mono text-muted-foreground">{order.reference}</p>
            <span className={cn('text-[10px] font-bold px-2 py-0.5 rounded-full border', statusCls[order.status])}>
              {statusLabel[order.status] ?? order.status}
            </span>
          </div>
          <button onClick={onClose} className="text-muted-foreground hover:text-foreground transition-colors">
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-5 space-y-4">
          {/* Material */}
          <div className="bg-muted/20 rounded-xl p-3 border border-border">
            <p className="text-[10px] font-semibold text-muted-foreground uppercase tracking-wide mb-1.5 flex items-center gap-1">
              <Package className="w-3 h-3" /> Matériau
            </p>
            <p className="font-semibold text-foreground text-sm">{order.materialName}</p>
            <p className="text-xs text-muted-foreground">Code: {order.materialCode} · Quantité: {order.quantity} {order.unit}</p>
          </div>

          {/* Route */}
          <div className="bg-muted/20 rounded-xl p-3 border border-border">
            <p className="text-[10px] font-semibold text-muted-foreground uppercase tracking-wide mb-1.5 flex items-center gap-1">
              <Navigation className="w-3 h-3" /> Trajet (Site → Fournisseur)
            </p>
            <div className="flex items-center gap-2 text-sm">
              <span>🏗️</span>
              <span className="font-medium text-foreground">{site?.name?.split('–')[0].trim() ?? order.siteId}</span>
              <span className="text-muted-foreground mx-1">→</span>
              <span>🏭</span>
              <span className="font-medium text-foreground">{supplier?.name.split('–')[0].trim() ?? order.supplierId}</span>
            </div>
            <p className="text-xs text-muted-foreground mt-1">Distance : {order.distanceKm} km · Durée : {order.durationMin} min</p>
          </div>

          {/* Progress */}
          <div className="space-y-1.5">
            <div className="flex items-center justify-between text-xs text-muted-foreground">
              <span>Progression</span>
              <span className={cn('font-bold', pct >= 100 ? 'text-primary' : 'text-blue-400')}>{pct}%</span>
            </div>
            <div className="h-2.5 bg-muted rounded-full overflow-hidden border border-border/50">
              <div
                className="h-full rounded-full transition-all duration-500"
                style={{
                  width: `${pct}%`,
                  background: pct >= 100 ? 'hsl(var(--primary))' : 'hsl(var(--accent))',
                }}
              />
            </div>
          </div>

          {/* Dates */}
          <div className="grid grid-cols-2 gap-2 text-xs">
            <div className="bg-muted/20 rounded-xl p-2.5 border border-border">
              <p className="text-muted-foreground mb-0.5">Créée</p>
              <p className="font-medium text-foreground">{new Date(order.createdAt).toLocaleString('fr-FR', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' })}</p>
            </div>
            <div className="bg-muted/20 rounded-xl p-2.5 border border-border">
              <p className="text-muted-foreground mb-0.5">Paiement</p>
              <p className={cn('font-semibold', order.paymentStatus === 'paid' ? 'text-primary' : 'text-muted-foreground')}>
                {order.paymentStatus === 'paid' ? '✅ Payé' : '⏳ En attente'}
              </p>
            </div>
          </div>

          {/* Actions */}
          <div className="flex gap-2 pt-1">
            <button
              onClick={() => { onOpenTracking(); onClose(); }}
              className="flex-1 h-10 rounded-xl bg-primary text-primary-foreground text-sm font-semibold hover:bg-primary/90 transition-colors flex items-center justify-center gap-2"
            >
              <Truck className="w-4 h-4" /> Ouvrir le suivi
            </button>
            <button
              onClick={onClose}
              className="px-4 h-10 rounded-xl border border-border text-sm text-muted-foreground hover:bg-muted/50 transition-colors"
            >
              Fermer
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

// ── Main Dashboard ────────────────────────────────────────
interface Props {
  onClose: () => void;
  onOpenOrder: (orderId: string) => void;
}

export function DeliveryDashboard({ onClose, onOpenOrder }: Props) {
  const [orders, setOrders] = useState<DeliveryOrder[]>([]);
  const [stats, setStats] = useState(API_MODE ? EMPTY_STATS : deliveryTrackingService.getStats());
  const [tab, setTab] = useState<'map' | 'list' | 'sites'>('map');
  const [selectedOrder, setSelectedOrder] = useState<DeliveryOrder | null>(null);
  const refreshRef = useRef<ReturnType<typeof setInterval> | null>(null);

  const load = () => {
    if (API_MODE) return;
    setOrders(deliveryTrackingService.getAll());
    setStats(deliveryTrackingService.getStats());
  };

  useEffect(() => {
    if (API_MODE) return;
    load();
    refreshRef.current = setInterval(load, 1200);
    return () => { if (refreshRef.current) clearInterval(refreshRef.current); };
  }, []);

  // Status helpers
  const statusCls = (s: string) => ({
    pending: 'bg-yellow-500/10 text-yellow-400 border-yellow-500/20',
    in_transit: 'bg-blue-500/10 text-blue-400 border-blue-500/20',
    delivered: 'bg-primary/10 text-primary border-primary/20',
    cancelled: 'bg-muted/50 text-muted-foreground border-border',
  }[s] ?? 'bg-muted/50 text-muted-foreground border-border');

  const statusLabel = (s: string) => ({
    pending: 'En attente', in_transit: 'En transit', delivered: 'Livré', cancelled: 'Annulé',
  }[s] ?? s);

  // Group for Sites & Suppliers tab
  const siteMap = new Map<string, number>();
  const supMap = new Map<string, number>();
  orders.filter(o => o.status !== 'cancelled').forEach(o => {
    siteMap.set(o.siteId, (siteMap.get(o.siteId) ?? 0) + 1);
    supMap.set(o.supplierId, (supMap.get(o.supplierId) ?? 0) + 1);
  });

  // KPI stat items
  const statItems = [
    { label: 'Total', value: stats.total, color: 'text-foreground' },
    { label: 'En attente', value: stats.pending, color: 'text-yellow-400' },
    { label: 'En transit', value: stats.inTransit, color: 'text-blue-400' },
    { label: 'Livrés', value: stats.delivered, color: 'text-primary' },
    { label: 'Retardées', value: stats.delayed, color: 'text-orange-400' },
    { label: `${stats.totalDistanceKm} km`, value: null, label2: 'Distance', color: 'text-purple-400' },
    { label: `${stats.avgDurationMin} min`, value: null, label2: 'Temps moy.', color: 'text-cyan-400' },
    { label: String(stats.activeSites), value: null, label2: 'Sites actifs', color: 'text-orange-400' },
  ];

  const TABS = [
    { id: 'map', label: 'Carte globale', icon: <Navigation className="w-4 h-4" /> },
    { id: 'list', label: 'Liste des commandes', icon: <List className="w-4 h-4" /> },
    { id: 'sites', label: 'Sites & Fournisseurs', icon: <Building2 className="w-4 h-4" /> },
  ] as const;

  if (API_MODE) {
    return (
      <div className="fixed inset-0 z-[1000] bg-background flex items-center justify-center p-6">
        <div className="glass-card max-w-md w-full p-6 text-center space-y-3">
          <Truck className="w-10 h-10 mx-auto text-muted-foreground" />
          <h2 className="font-bold text-lg">Suivi de livraison indisponible en mode API</h2>
          <p className="text-sm text-muted-foreground">
            Le suivi temps réel, la position des camions et le paiement sont simulés localement. Le backend expose les livraisons et leur réception, mais pas ce suivi. Consultez la page Achats pour les livraisons réelles.
          </p>
          <button onClick={onClose} className="px-4 py-2 rounded-xl bg-primary text-primary-foreground text-sm font-medium">
            Fermer
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="fixed inset-0 z-[1000] bg-background flex flex-col overflow-hidden">

      {/* ── Header ───────────────────────────── */}
      <div className="flex items-center justify-between px-5 py-4 border-b border-primary/20 flex-shrink-0"
        style={{ background: 'linear-gradient(135deg, hsl(var(--sidebar-background)), hsl(var(--card)))' }}>
        <div>
          <h2 className="font-bold text-lg text-foreground flex items-center gap-2">
            <Truck className="w-5 h-5 text-primary" /> Tableau de bord des livraisons
          </h2>
          <p className="text-xs text-muted-foreground">Suivi en temps réel de toutes les commandes et camions</p>
        </div>
        <div className="flex items-center gap-2">
          <button onClick={load} className="p-2 rounded-xl hover:bg-muted/50 transition-colors text-muted-foreground hover:text-foreground">
            <RefreshCw className="w-4 h-4" />
          </button>
          <button onClick={onClose} className="p-2 rounded-xl hover:bg-muted/50 transition-colors text-muted-foreground hover:text-foreground">
            <X className="w-5 h-5" />
          </button>
        </div>
      </div>

      {/* ── KPI row ──────────────────────────── */}
      <div className="grid grid-cols-4 lg:grid-cols-8 border-b border-border divide-x divide-border flex-shrink-0 bg-card/50">
        {statItems.map((s, i) => (
          <div key={i} className="px-3 py-3 text-center">
            <div className={cn('text-xl font-black', s.color)}>
              {s.value !== null ? s.value : s.label}
            </div>
            <div className="text-[10px] text-muted-foreground mt-0.5">
              {s.value !== null ? s.label : s.label2}
            </div>
          </div>
        ))}
      </div>

      {/* ── Tab bar ──────────────────────────── */}
      <div className="flex border-b border-border flex-shrink-0 bg-card/30">
        {TABS.map(t => (
          <button
            key={t.id}
            onClick={() => setTab(t.id)}
            className={cn(
              'flex-1 flex items-center justify-center gap-2 py-3 text-sm font-medium transition-colors',
              tab === t.id
                ? 'border-b-2 border-primary text-primary bg-primary/5'
                : 'text-muted-foreground hover:text-foreground hover:bg-muted/30'
            )}
          >
            {t.icon}
            <span className="hidden sm:inline">{t.label}</span>
          </button>
        ))}
      </div>

      {/* ── Content ──────────────────────────── */}
      <div className="flex-1 min-h-0 overflow-hidden">

        {/* ═══ MAP TAB ═══ */}
        {tab === 'map' && (
          <div className="h-full flex flex-col">
            <p className="px-4 py-2 text-sm font-semibold text-foreground border-b border-border bg-card/20 flex-shrink-0">
              <MapPin className="w-4 h-4 inline mr-1.5 text-primary" />Vue d'ensemble des livraisons
            </p>
            <div className="flex-1 min-h-0">
              <MapContainer center={[36.8065, 10.1815]} zoom={7} className="h-full w-full">
                <TileLayer
                  url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
                  attribution='&copy; OpenStreetMap'
                />
                {orders.length > 0 && <AutoFitAll orders={orders} />}

                {/* Route lines — primary (green) for active, accent (blue) for delivered */}
                {orders.filter(o => o.status !== 'cancelled').map(o => (
                  <Polyline
                    key={`route-${o.id}`}
                    positions={[[o.siteLat, o.siteLng], [o.supplierLat, o.supplierLng]]}
                    pathOptions={{
                      color: o.status === 'delivered' ? 'hsl(122,39%,49%)' : 'hsl(210,79%,51%)',
                      weight: 2.5,
                      dashArray: '8 5',
                      opacity: 0.7,
                    }}
                  />
                ))}

                {/* Site markers (departure) */}
                {orders.filter(o => o.status !== 'cancelled').map(o => (
                  <Marker key={`site-${o.id}`} position={[o.siteLat, o.siteLng]} icon={mkIcon('🏗️', 28)}>
                    <Popup>
                      <div style={{ minWidth: 170 }}>
                        <p style={{ fontSize: 10, fontFamily: 'monospace', opacity: 0.7, marginBottom: 2 }}>{o.reference}</p>
                        <p style={{ fontSize: 14, fontWeight: 700, marginBottom: 4 }}>{o.materialName}</p>
                        <div style={{ width: '100%', height: 6, background: 'hsl(var(--muted))', borderRadius: 9999, overflow: 'hidden', marginBottom: 4 }}>
                          <div style={{ width: `${Math.round(o.progress * 100)}%`, height: '100%', background: 'hsl(var(--primary))', borderRadius: 9999, transition: 'width 0.5s' }} />
                        </div>
                        <p style={{ fontSize: 11, opacity: 0.7, marginBottom: 6 }}>
                          {MOCK_PROJECTS.find(p => p.id === o.siteId)?.name?.split('–')[0].trim()} — {Math.round(o.progress * 100)}% — {Math.max(0, Math.round((1 - o.progress) * o.durationMin))} min restant
                        </p>
                        <button
                          onClick={() => setSelectedOrder(o)}
                          style={{ width: '100%', padding: '4px 0', borderRadius: 8, background: 'hsl(var(--primary))', color: 'hsl(var(--primary-foreground))', fontSize: 12, fontWeight: 600, border: 'none', cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 4 }}
                        >
                          <Eye className="w-3 h-3" /> Détails
                        </button>
                      </div>
                    </Popup>
                  </Marker>
                ))}

                {/* Supplier markers (arrival) */}
                {orders.filter(o => o.status !== 'cancelled').map(o => (
                  <Marker key={`sup-${o.id}`} position={[o.supplierLat, o.supplierLng]} icon={mkIcon('🏭', 26)}>
                    <Popup>
                      <p style={{ fontSize: 14, fontWeight: 700, marginBottom: 2 }}>{MOCK_SUPPLIERS.find(s => s.id === o.supplierId)?.name.split('–')[0].trim()}</p>
                      <p style={{ fontSize: 11, opacity: 0.7 }}>Destination – récupération matériaux</p>
                    </Popup>
                  </Marker>
                ))}

                {/* Moving truck markers */}
                {orders
                  .filter(o => o.status === 'in_transit' && o.truckLat != null && o.truckLng != null)
                  .map(o => (
                    <Marker key={`truck-${o.id}`} position={[o.truckLat!, o.truckLng!]} icon={mkIcon('🚛', 34)}>
                      <Popup>
                        <p style={{ fontSize: 14, fontWeight: 700, marginBottom: 2 }}>{o.materialName}</p>
                        <p style={{ fontSize: 11, opacity: 0.7 }}>{Math.round(o.progress * 100)}% — Site → Fournisseur</p>
                        <div style={{ width: '100%', height: 5, background: 'hsl(var(--muted))', borderRadius: 9999, overflow: 'hidden', marginTop: 6 }}>
                          <div style={{ width: `${Math.round(o.progress * 100)}%`, height: '100%', background: 'hsl(var(--primary))', borderRadius: 9999 }} />
                        </div>
                      </Popup>
                    </Marker>
                  ))}
              </MapContainer>
            </div>
          </div>
        )}

        {/* ═══ LIST TAB ═══ */}
        {tab === 'list' && (
          <div className="h-full overflow-y-auto p-4 space-y-2">
            <p className="font-semibold text-foreground mb-3">
              Toutes les commandes ({orders.length})
            </p>
            {orders.length === 0 ? (
              <div className="text-center py-16 text-muted-foreground">
                <Truck className="w-12 h-12 mx-auto mb-3 opacity-20" />
                <p>Aucune commande pour le moment</p>
                <p className="text-xs mt-1">Créez une commande depuis la liste des matériaux</p>
              </div>
            ) : (
              orders.map(o => {
                const supplier = MOCK_SUPPLIERS.find(s => s.id === o.supplierId);
                const site = MOCK_PROJECTS.find(p => p.id === o.siteId);
                const pct = Math.round(o.progress * 100);
                const remMin = Math.max(0, Math.round((1 - o.progress) * o.durationMin));
                return (
                  <div
                    key={o.id}
                    className="glass-card p-4 border border-border hover:border-primary/30 hover:shadow-md transition-all cursor-pointer"
                    onClick={() => setSelectedOrder(o)}
                  >
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0 flex-1">
                        {/* Reference + status */}
                        <div className="flex items-center gap-2 mb-1.5">
                          <span className="font-mono text-xs text-muted-foreground">{o.reference}</span>
                          <span className={cn('text-[10px] font-bold px-1.5 py-0.5 rounded-full border', statusCls(o.status))}>
                            {statusLabel(o.status)}
                          </span>
                        </div>

                        {/* Material */}
                        <p className="font-semibold text-foreground text-sm">{o.materialName}</p>

                        {/* Route */}
                        <p className="text-xs text-muted-foreground flex items-center gap-1 mt-0.5">
                          <span>🏗️</span>
                          <span>{site?.name?.split('–')[0].trim() ?? '—'}</span>
                          <span className="text-muted-foreground/50 mx-0.5">→</span>
                          <span>🏭</span>
                          <span>{supplier?.name.split('–')[0].trim() ?? '—'}</span>
                        </p>

                        {/* Progress bar (in_transit) */}
                        {o.status === 'in_transit' && (
                          <div className="mt-2 space-y-1">
                            <div className="h-1.5 bg-muted rounded-full overflow-hidden border border-border/50">
                              <div
                                className="h-full bg-primary rounded-full transition-all duration-500"
                                style={{ width: `${pct}%` }}
                              />
                            </div>
                            <p className="text-[10px] text-muted-foreground">
                              {pct}% – {(o.distanceKm * o.progress).toFixed(1)} / {o.distanceKm} km —{' '}
                              {remMin > 0 ? `${remMin} min restant` : 'Arrivé'}
                            </p>
                          </div>
                        )}
                      </div>

                      {/* Right side */}
                      <div className="text-right flex-shrink-0 space-y-1">
                        <p className="text-[10px] text-muted-foreground">
                          {new Date(o.createdAt).toLocaleDateString('fr-FR')}
                        </p>
                        {o.status === 'in_transit' && (
                          <p className="text-xs text-blue-400 font-semibold">
                            <Clock className="w-3 h-3 inline mr-0.5" />{remMin} min
                          </p>
                        )}
                        <button
                          onClick={e => { e.stopPropagation(); onOpenOrder(o.id); }}
                          className="text-[10px] px-2 py-0.5 rounded-lg bg-primary/10 text-primary border border-primary/20 hover:bg-primary/20 transition-colors"
                        >
                          Ouvrir
                        </button>
                      </div>
                    </div>
                  </div>
                );
              })
            )}
          </div>
        )}

        {/* ═══ SITES & SUPPLIERS TAB ═══ */}
        {tab === 'sites' && (
          <div className="h-full overflow-y-auto p-4">
            <div className="grid md:grid-cols-2 gap-4">
              {/* Sites */}
              <div>
                <h3 className="font-semibold text-foreground mb-3 flex items-center gap-2">
                  <Building2 className="w-4 h-4 text-primary" />
                  Sites actifs ({siteMap.size})
                </h3>
                <div className="space-y-2">
                  {siteMap.size === 0 ? (
                    <p className="text-sm text-muted-foreground py-4 text-center">Aucun site actif</p>
                  ) : (
                    [...siteMap.entries()].map(([siteId, count]) => {
                      const site = MOCK_PROJECTS.find(p => p.id === siteId);
                      return (
                        <div key={siteId} className="glass-card p-3 border border-border flex items-center justify-between hover:border-primary/30 transition-colors">
                          <div>
                            <p className="font-medium text-foreground text-sm">
                              {site?.name?.split('–')[0].trim() ?? siteId}
                            </p>
                            {site?.latitude && (
                              <p className="text-[10px] text-red-400 flex items-center gap-0.5 mt-0.5">
                                <MapPin className="w-2.5 h-2.5" />
                                {site.latitude.toFixed(4)}, {site.longitude?.toFixed(4)}
                              </p>
                            )}
                          </div>
                          <div className="text-right">
                            <span className="text-sm font-bold text-primary">{count}</span>
                            <p className="text-[10px] text-muted-foreground">commande{count > 1 ? 's' : ''}</p>
                          </div>
                        </div>
                      );
                    })
                  )}
                </div>
              </div>

              {/* Suppliers */}
              <div>
                <h3 className="font-semibold text-foreground mb-3 flex items-center gap-2">
                  <BarChart3 className="w-4 h-4 text-orange-400" />
                  Fournisseurs actifs ({supMap.size})
                </h3>
                <div className="space-y-2">
                  {supMap.size === 0 ? (
                    <p className="text-sm text-muted-foreground py-4 text-center">Aucun fournisseur actif</p>
                  ) : (
                    [...supMap.entries()].map(([supId, count]) => {
                      const sup = MOCK_SUPPLIERS.find(s => s.id === supId);
                      return (
                        <div key={supId} className="glass-card p-3 border border-border flex items-center justify-between hover:border-orange-500/30 transition-colors">
                          <div>
                            <p className="font-medium text-foreground text-sm">
                              {sup?.name.split('–')[0].trim() ?? supId}
                            </p>
                            {sup?.latitude && (
                              <p className="text-[10px] text-red-400 flex items-center gap-0.5 mt-0.5">
                                <MapPin className="w-2.5 h-2.5" />
                                {sup.latitude.toFixed(4)}, {sup.longitude?.toFixed(4)}
                              </p>
                            )}
                          </div>
                          <div className="text-right">
                            <span className="text-sm font-bold text-orange-400">{count}</span>
                            <p className="text-[10px] text-muted-foreground">commande{count > 1 ? 's' : ''}</p>
                          </div>
                        </div>
                      );
                    })
                  )}
                </div>
              </div>
            </div>
          </div>
        )}
      </div>

      {/* Order detail modal */}
      {selectedOrder && (
        <OrderDetailModal
          order={selectedOrder}
          onOpenTracking={() => onOpenOrder(selectedOrder.id)}
          onClose={() => setSelectedOrder(null)}
        />
      )}
    </div>
  );
}
