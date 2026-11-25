// ============================================================
// SmartSite AI – Delivery Tracking View
// Design: SmartSite dark/light glass-card system
// Truck direction: Site (départ) → Fournisseur (arrivée)
// Chat: Responsable Matériaux ↔ Responsable Achats
// ============================================================
import { useState, useEffect, useRef, useCallback } from 'react';
import { MapContainer, TileLayer, Marker, Polyline, Popup, useMap } from 'react-leaflet';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import {
  ArrowLeft, Truck, MessageCircle, Navigation, Send, Paperclip,
  Mic, Camera, MapPin, X, CreditCard, Wallet, CheckCircle2,
  Phone, Video, AlertCircle, Package, Clock, User,
} from 'lucide-react';
import { deliveryTrackingService, type DeliveryOrder, type ChatMessage, type PaymentMethod } from '@/services/mock/delivery-tracking.service';
import { MOCK_SUPPLIERS } from '@/mocks/suppliers.mock';
import { MOCK_PROJECTS } from '@/mocks/projects.mock';
import { isApiMode } from '@/lib/auth-config';
import { cn } from '@/lib/utils';
import { toast } from 'sonner';

const API_MODE = isApiMode();

// ── Leaflet icons ───────────────────────────────────────────
const mkIcon = (emoji: string, size = 36) => L.divIcon({
  className: '',
  html: `<span style="font-size:${size}px;filter:drop-shadow(0 3px 6px rgba(0,0,0,.6));display:block;line-height:1">${emoji}</span>`,
  iconSize: [size, size],
  iconAnchor: [size / 2, size / 2],
  popupAnchor: [0, -size / 2 - 4],
});

function AutoFit({ positions }: { positions: [number, number][] }) {
  const map = useMap();
  useEffect(() => {
    if (positions.length < 2) return;
    map.fitBounds(L.latLngBounds(positions).pad(0.35), { animate: false });
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  return null;
}

// ── Payment Modal (SmartSite design) ───────────────────────
function PaymentModal({ order, onClose, onPaid }: {
  order: DeliveryOrder;
  onClose: () => void;
  onPaid: (method: PaymentMethod) => void;
}) {
  const [step, setStep] = useState<'choose' | 'cash' | 'card'>('choose');
  const [generateInvoice, setGenerateInvoice] = useState(true);
  const supplier = MOCK_SUPPLIERS.find(s => s.id === order.supplierId);
  const site = MOCK_PROJECTS.find(p => p.id === order.siteId);

  return (
    <div className="fixed inset-0 z-[2000] flex items-center justify-center bg-black/70 p-4">
      <div className="glass-card w-full max-w-md overflow-hidden border border-border shadow-2xl">
        {/* Header */}
        <div className="flex items-center justify-between px-5 py-4 border-b border-border">
          <div className="flex items-center gap-2">
            <span className="text-xl">🔔</span>
            <div>
              <h2 className="font-bold text-foreground text-sm">
                {step === 'choose' ? 'Paiement requis' : step === 'cash' ? 'Cash Payment' : 'Card Payment'}
              </h2>
              <p className="text-xs text-muted-foreground">
                {step === 'choose'
                  ? `Arrivée chez ${supplier?.name.split('–')[0].trim() ?? 'fournisseur'}. Procéder au paiement.`
                  : 'Confirmer le paiement de la commande.'}
              </p>
            </div>
          </div>
          <button onClick={onClose} className="text-muted-foreground hover:text-foreground transition-colors">
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-5">
          {step === 'choose' && (
            <>
              {/* Alert banner */}
              <div className="flex items-center gap-2 p-3 rounded-xl bg-orange-500/10 border border-orange-500/20 mb-4">
                <span>🔔</span>
                <span className="text-sm font-semibold text-orange-400">💰 Vous devez payer {order.totalAmount.toFixed(2)} DT</span>
              </div>
              {/* Summary */}
              <div className="bg-muted/20 rounded-xl p-4 mb-5 space-y-2 text-sm border border-border">
                {[
                  ['Commande', order.reference],
                  ['Matériau', order.materialName],
                  ['Fournisseur', supplier?.name.split('–')[0].trim() ?? '—'],
                ].map(([k, v]) => (
                  <div key={k} className="flex justify-between">
                    <span className="text-muted-foreground">{k}:</span>
                    <span className="font-medium text-foreground font-mono text-xs">{v}</span>
                  </div>
                ))}
                <div className="flex justify-between pt-1.5 border-t border-border">
                  <span className="font-bold text-foreground">Montant total:</span>
                  <span className="font-black text-primary text-base">{order.totalAmount.toFixed(2)} DT</span>
                </div>
              </div>
              <p className="text-sm font-medium text-foreground mb-3">Choisissez votre mode de paiement :</p>
              <div className="space-y-2">
                <button
                  onClick={() => setStep('cash')}
                  className="w-full flex items-center justify-between p-4 rounded-xl border border-border hover:border-primary/50 hover:bg-primary/5 transition-all group"
                >
                  <div className="flex items-center gap-3">
                    <div className="w-10 h-10 rounded-xl bg-green-500/10 flex items-center justify-center border border-green-500/20">
                      <Wallet className="w-5 h-5 text-green-400" />
                    </div>
                    <div className="text-left">
                      <p className="font-semibold text-foreground">Espèces</p>
                      <p className="text-xs text-muted-foreground">Paiement en espèces à la livraison</p>
                    </div>
                  </div>
                  <ArrowLeft className="w-4 h-4 text-muted-foreground rotate-180 group-hover:text-primary transition-colors" />
                </button>
                <button
                  onClick={() => setStep('card')}
                  className="w-full flex items-center justify-between p-4 rounded-xl border border-border hover:border-blue-500/50 hover:bg-blue-500/5 transition-all group"
                >
                  <div className="flex items-center gap-3">
                    <div className="w-10 h-10 rounded-xl bg-blue-500/10 flex items-center justify-center border border-blue-500/20">
                      <CreditCard className="w-5 h-5 text-blue-400" />
                    </div>
                    <div className="text-left">
                      <p className="font-semibold text-foreground">Carte Bancaire</p>
                      <p className="text-xs text-muted-foreground">Paiement sécurisé par Stripe</p>
                    </div>
                  </div>
                  <ArrowLeft className="w-4 h-4 text-muted-foreground rotate-180 group-hover:text-blue-400 transition-colors" />
                </button>
              </div>
              <button onClick={onClose} className="mt-3 w-full py-2 text-sm text-muted-foreground hover:text-foreground transition-colors">Annuler</button>
            </>
          )}

          {step === 'cash' && (
            <>
              <div className="bg-yellow-500/10 rounded-xl p-4 mb-4 space-y-2 text-sm border border-yellow-500/20">
                {[
                  ['Order', order.reference],
                  ['Material', order.materialName],
                  ['Supplier', supplier?.name.split('–')[0].trim() ?? '—'],
                  ['Construction Site', site?.name ?? '—'],
                ].map(([k, v]) => (
                  <div key={k} className="flex justify-between">
                    <span className="text-muted-foreground">{k}:</span>
                    <span className="font-medium text-foreground">{v}</span>
                  </div>
                ))}
                <div className="flex justify-between pt-1.5 border-t border-border">
                  <span className="font-bold text-foreground">Amount to collect:</span>
                  <span className="font-black text-primary text-base">{order.totalAmount.toFixed(2)} DT</span>
                </div>
              </div>
              <label className="flex items-center gap-2 mb-4 cursor-pointer">
                <input
                  type="checkbox"
                  checked={generateInvoice}
                  onChange={e => setGenerateInvoice(e.target.checked)}
                  className="rounded border-border"
                />
                <span className="text-sm text-muted-foreground">📄 Generate invoice after payment</span>
              </label>
              <div className="bg-blue-500/10 rounded-xl p-3 mb-4 border border-blue-500/20">
                <div className="flex items-start gap-2 text-sm text-blue-400">
                  <AlertCircle className="w-4 h-4 mt-0.5 flex-shrink-0" />
                  <div>
                    <p className="font-semibold">Confirmation required:</p>
                    <p className="text-xs opacity-80">By confirming, you certify that you have received the cash payment of {order.totalAmount.toFixed(2)} DT.</p>
                  </div>
                </div>
              </div>
              <div className="flex gap-3">
                <button onClick={() => setStep('choose')} className="flex-1 h-10 rounded-xl border border-border text-sm font-medium text-muted-foreground hover:bg-muted/50 transition-colors">Cancel</button>
                <button onClick={() => onPaid('cash')} className="flex-1 h-10 rounded-xl bg-primary text-primary-foreground text-sm font-semibold hover:bg-primary/90 transition-colors flex items-center justify-center gap-2">
                  <CheckCircle2 className="w-4 h-4" /> Confirm Payment
                </button>
              </div>
            </>
          )}

          {step === 'card' && (
            <>
              <div className="text-center p-6">
                <div className="w-16 h-16 rounded-2xl bg-blue-500/10 border border-blue-500/20 flex items-center justify-center mx-auto mb-3">
                  <CreditCard className="w-8 h-8 text-blue-400" />
                </div>
                <p className="font-bold text-foreground mb-1">Paiement par carte</p>
                <p className="text-sm text-muted-foreground mb-4">Montant : <strong className="text-primary">{order.totalAmount.toFixed(2)} DT</strong></p>
                <div className="bg-blue-500/10 rounded-xl p-3 text-sm text-blue-400 border border-blue-500/20">
                  Mode démo – intégration Stripe en production.
                </div>
              </div>
              <div className="flex gap-3">
                <button onClick={() => setStep('choose')} className="flex-1 h-10 rounded-xl border border-border text-sm text-muted-foreground hover:bg-muted/50 transition-colors">Annuler</button>
                <button onClick={() => onPaid('card')} className="flex-1 h-10 rounded-xl bg-blue-500 text-white text-sm font-semibold hover:bg-blue-600 transition-colors flex items-center justify-center gap-2">
                  <CheckCircle2 className="w-4 h-4" /> Confirmer
                </button>
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
}

// ── Chat message bubble (SmartSite design) ──────────────────
function MessageBubble({ msg }: { msg: ChatMessage }) {
  const isSystem = msg.sender === 'system';
  const isMaterials = msg.sender === 'site';      // Responsable Matériaux
  const isProcurement = msg.sender === 'supplier'; // Responsable Achats
  const time = new Date(msg.timestamp).toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' });

  if (isSystem) {
    return (
      <div className="flex flex-col items-center mb-3 px-2">
        <div className="bg-muted/30 rounded-2xl px-4 py-2.5 max-w-sm text-center border border-border/50">
          <p className="text-xs font-semibold text-muted-foreground mb-0.5">⚙ Système</p>
          <p className="text-sm text-foreground">{msg.content}</p>
          <p className="text-[10px] text-muted-foreground/60 mt-1">{time}</p>
        </div>
      </div>
    );
  }

  return (
    <div className={cn('flex mb-3 px-2', isMaterials ? 'justify-end' : 'justify-start')}>
      {/* Avatar – Responsable Achats (left) */}
      {isProcurement && (
        <div className="w-8 h-8 rounded-full bg-orange-500/20 border border-orange-500/30 flex items-center justify-center text-xs font-bold text-orange-400 flex-shrink-0 mr-2 mt-0.5">
          RA
        </div>
      )}

      <div className={cn('max-w-[72%] flex flex-col', isMaterials ? 'items-end' : 'items-start')}>
        {/* Sender label */}
        <p className="text-[10px] text-muted-foreground mb-0.5 px-1">
          {isMaterials ? 'Resp. Matériaux' : isProcurement ? 'Resp. Achats' : 'Système'}
        </p>

        <div className={cn(
          'rounded-2xl px-3.5 py-2.5',
          isMaterials
            ? 'bg-primary text-primary-foreground rounded-br-sm'
            : 'bg-muted/40 border border-border text-foreground rounded-bl-sm'
        )}>
          {msg.type === 'voice' ? (
            <div className="flex items-center gap-2 text-sm">
              <Mic className="w-4 h-4" />
              <span className="text-xs">🎤 Message vocal (3s)</span>
              <div className={cn('w-12 h-1 rounded-full', isMaterials ? 'bg-primary-foreground/30' : 'bg-muted')} />
              <span className="text-xs">3s</span>
            </div>
          ) : msg.type === 'location' ? (
            <div className="flex items-center gap-2 text-sm">
              <MapPin className="w-4 h-4" />
              <span className="text-xs">{msg.content}</span>
            </div>
          ) : (
            <p className="text-sm leading-relaxed">{msg.content}</p>
          )}
        </div>
        <p className="text-[10px] text-muted-foreground mt-0.5 px-1">{time}</p>
      </div>

      {/* Avatar – Responsable Matériaux (right) */}
      {isMaterials && (
        <div className="w-8 h-8 rounded-full bg-primary/20 border border-primary/30 flex items-center justify-center text-xs font-bold text-primary flex-shrink-0 ml-2 mt-0.5">
          RM
        </div>
      )}
    </div>
  );
}

// ── Countdown timer hook ────────────────────────────────────
function useCountdown(targetMs: number | null) {
  const [remaining, setRemaining] = useState<number>(0);
  useEffect(() => {
    if (!targetMs) return;
    const tick = () => setRemaining(Math.max(0, targetMs - Date.now()));
    tick();
    const id = setInterval(tick, 1000);
    return () => clearInterval(id);
  }, [targetMs]);
  return remaining;
}

// ── Main DeliveryTrackingView ───────────────────────────────
interface Props {
  orderId: string;
  onBack: () => void;
}

export function DeliveryTrackingView({ orderId, onBack }: Props) {
  const [order, setOrder] = useState<DeliveryOrder | null>(
    API_MODE ? null : deliveryTrackingService.getById(orderId),
  );
  const [activeTab, setActiveTab] = useState<'map' | 'chat'>('map');
  const [message, setMessage] = useState('');
  const [showPayment, setShowPayment] = useState(false);
  const [simulationStarted, setSimulationStarted] = useState(false);
  const chatEndRef = useRef<HTMLDivElement>(null);
  const progressRef = useRef<ReturnType<typeof setInterval> | null>(null);

  const supplier = order ? MOCK_SUPPLIERS.find(s => s.id === order.supplierId) : null;
  const site = order ? MOCK_PROJECTS.find(p => p.id === order.siteId) : null;

  // Arrival ETA countdown
  const eta = order?.estimatedArrival ? new Date(order.estimatedArrival).getTime() : null;
  const msRemaining = useCountdown(eta);
  const minRemaining = Math.max(0, Math.ceil(msRemaining / 60000));

  // Auto-scroll chat
  useEffect(() => {
    chatEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [order?.messages.length]);

  // ── Simulation: Site → Fournisseur ──
  // Truck starts at SITE position and moves toward SUPPLIER
  const startSimulation = useCallback(() => {
    if (API_MODE || !order || simulationStarted) return;
    setSimulationStarted(true);

    const started = deliveryTrackingService.startDelivery(order.id);
    setOrder(started);

    // Auto-message from Responsable Achats
    setTimeout(() => {
      const withMsg = deliveryTrackingService.sendMessage(
        order.id,
        `Camion parti du chantier "${site?.name?.split('–')[0].trim() ?? 'site'}". ETA : ${started.durationMin} min. En route vers votre entrepôt.`,
        'supplier',
        'Resp. Achats'
      );
      if (withMsg) setOrder({ ...withMsg });
    }, 2000);

    const STEPS = 80; // steps to reach 100%
    let step = 0;
    progressRef.current = setInterval(() => {
      step++;
      const progress = step / STEPS;
      const updated = deliveryTrackingService.updateProgress(orderId, progress);
      if (updated) {
        setOrder({ ...updated });

        // Progress milestones — chat auto-messages
        if (step === Math.round(STEPS * 0.25)) {
          deliveryTrackingService.sendMessage(order.id, `📍 Progression 25% – ${((updated.distanceKm ?? 0) * 0.25).toFixed(1)} km parcourus.`, 'system', 'Système');
        }
        if (step === Math.round(STEPS * 0.5)) {
          deliveryTrackingService.sendMessage(order.id, `📍 Mi-parcours – ${(updated.distanceKm * 0.5).toFixed(1)} km / ${updated.distanceKm} km.`, 'system', 'Système');
          const mid = deliveryTrackingService.getById(orderId);
          if (mid) setOrder({ ...mid });
        }

        if (progress >= 1 && progressRef.current) {
          clearInterval(progressRef.current);
          setTimeout(() => {
            const final = deliveryTrackingService.getById(orderId);
            if (final) setOrder({ ...final });
            setShowPayment(true);
          }, 800);
        }
      }
    }, 400);
  }, [order, simulationStarted, orderId, site]);

  useEffect(() => {
    if (order?.status === 'pending') {
      const t = setTimeout(() => startSimulation(), 1200);
      return () => clearTimeout(t);
    }
    return () => { if (progressRef.current) clearInterval(progressRef.current); };
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handleSend = () => {
    if (API_MODE || !message.trim() || !order) return;
    const updated = deliveryTrackingService.sendMessage(order.id, message.trim(), 'site', 'Resp. Matériaux');
    if (updated) setOrder({ ...updated });
    setMessage('');

    // Simulated reply from Responsable Achats
    setTimeout(() => {
      const reply = deliveryTrackingService.sendMessage(
        order.id,
        `Bien reçu. Nos équipes se préparent pour la réception. ${order.progress < 1 ? `ETA : ~${minRemaining} min.` : 'Nous sommes prêts.'}`,
        'supplier',
        'Resp. Achats'
      );
      if (reply) setOrder({ ...reply });
    }, 1500 + Math.random() * 1500);
  };

  const handlePaid = (method: PaymentMethod) => {
    if (API_MODE || !order) return;
    const updated = deliveryTrackingService.completePayment(order.id, method);
    if (updated) setOrder({ ...updated });
    setShowPayment(false);
    toast.success(`Paiement de ${order.totalAmount.toFixed(2)} DT confirmé`);
  };

  if (API_MODE) {
    return (
      <div className="h-full flex items-center justify-center p-6">
        <div className="glass-card max-w-md w-full p-6 text-center space-y-3">
          <Truck className="w-10 h-10 mx-auto text-muted-foreground" />
          <h2 className="font-bold text-lg">Suivi de livraison indisponible en mode API</h2>
          <p className="text-sm text-muted-foreground">
            La simulation du trajet, le chat interne et le paiement ne sont pas exposés par le backend. Les livraisons réelles et leur réception sont gérées dans la page Achats.
          </p>
          <button onClick={onBack} className="px-4 py-2 rounded-xl bg-primary text-primary-foreground text-sm font-medium">
            Retour
          </button>
        </div>
      </div>
    );
  }

  if (!order) {
    return (
      <div className="glass-card h-full flex items-center justify-center text-muted-foreground">
        Commande introuvable.
      </div>
    );
  }

  const progressPct = Math.round(order.progress * 100);
  const travelledKm = Math.round(order.progress * order.distanceKm * 10) / 10;

  const statusBg = order.status === 'delivered'
    ? 'bg-primary/10 text-primary border-primary/30'
    : order.status === 'in_transit'
    ? 'bg-accent/10 text-accent border-accent/30'
    : 'bg-yellow-500/10 text-yellow-400 border-yellow-500/30';
  const statusLabel = order.status === 'delivered' ? 'Livré' : order.status === 'in_transit' ? 'En transit' : 'En attente';
  const unread = order.messages.filter(m => !m.read && m.sender !== 'site').length;

  // Truck position: starts at SITE, moves toward SUPPLIER
  // (In the tracking service, progress 0 = site, progress 1 = supplier)
  const truckPos = order.truckLat != null && order.truckLng != null
    ? [order.truckLat, order.truckLng] as [number, number]
    : null;

  return (
    <div className="flex flex-col h-full min-h-0 glass-card border border-border overflow-hidden shadow-2xl">

      {/* ── Header ──────────────────────────────── */}
      <div className="flex items-center justify-between px-4 py-3 border-b border-border flex-shrink-0"
        style={{ background: 'linear-gradient(135deg, hsl(var(--sidebar-background)), hsl(var(--card)))' }}>
        <div className="flex items-center gap-3">
          <button onClick={onBack} className="p-1.5 rounded-xl hover:bg-muted/50 transition-colors text-muted-foreground hover:text-foreground">
            <ArrowLeft className="w-5 h-5" />
          </button>
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-primary/10 border border-primary/20 flex items-center justify-center glow-green">
              <Truck className="w-5 h-5 text-primary" />
            </div>
            <div>
              <p className="font-bold text-foreground text-sm leading-tight">{order.materialName}</p>
              <div className="flex items-center gap-1 text-[11px] text-muted-foreground">
                <span>🏗️</span>
                <span>{site?.name?.split('–')[0].trim() ?? order.siteId}</span>
                <span className="mx-0.5">→</span>
                <span>🏭</span>
                <span>{supplier?.name.split('–')[0].trim() ?? order.supplierId}</span>
              </div>
            </div>
          </div>
        </div>
        <div className="flex items-center gap-2">
          <button className="p-2 rounded-xl hover:bg-muted/50 transition-colors text-muted-foreground hover:text-foreground">
            <Phone className="w-4 h-4" />
          </button>
          <button className="p-2 rounded-xl hover:bg-muted/50 transition-colors text-muted-foreground hover:text-foreground">
            <Video className="w-4 h-4" />
          </button>
          <span className={cn('px-3 py-1 rounded-full text-xs font-bold border', statusBg)}>
            {statusLabel}
          </span>
        </div>
      </div>

      {/* ── Tab bar ─────────────────────────────── */}
      <div className="flex border-b border-border flex-shrink-0">
        <button
          onClick={() => setActiveTab('chat')}
          className={cn(
            'flex-1 flex items-center justify-center gap-2 py-2.5 text-sm font-medium transition-colors',
            activeTab === 'chat'
              ? 'border-b-2 border-primary text-primary bg-primary/5'
              : 'text-muted-foreground hover:text-foreground'
          )}
        >
          <MessageCircle className="w-4 h-4" />
          Chat Interne
          {unread > 0 && (
            <span className="w-5 h-5 rounded-full bg-destructive text-destructive-foreground text-[9px] font-bold flex items-center justify-center">{unread}</span>
          )}
        </button>
        <button
          onClick={() => setActiveTab('map')}
          className={cn(
            'flex-1 flex items-center justify-center gap-2 py-2.5 text-sm font-medium transition-colors',
            activeTab === 'map'
              ? 'border-b-2 border-primary text-primary bg-primary/5'
              : 'text-muted-foreground hover:text-foreground'
          )}
        >
          <Navigation className="w-4 h-4" />
          Suivi livraison
          {order.status === 'in_transit' && (
            <span className="w-2 h-2 rounded-full bg-primary animate-pulse" />
          )}
        </button>
      </div>

      {/* ── Content ─────────────────────────────── */}
      <div className="flex-1 min-h-0 flex flex-col overflow-hidden">

        {/* ══════ MAP TAB ══════ */}
        {activeTab === 'map' && (
          <>
            {/* Leaflet map */}
            <div className="flex-1 min-h-0" style={{ minHeight: 280 }}>
              <MapContainer
                center={[order.siteLat, order.siteLng]}
                zoom={9}
                className="h-full w-full"
                style={{ minHeight: 280 }}
              >
                <TileLayer
                  url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
                  attribution='&copy; OpenStreetMap'
                />
                <AutoFit positions={[[order.siteLat, order.siteLng], [order.supplierLat, order.supplierLng]]} />

                {/* Dashed route line: site → supplier — SmartSite accent blue */}
                <Polyline
                  positions={[[order.siteLat, order.siteLng], [order.supplierLat, order.supplierLng]]}
                  pathOptions={{ color: 'hsl(210,79%,51%)', weight: 3, dashArray: '10 6', opacity: 0.75 }}
                />

                {/* DEPARTURE: Site (chantier) */}
                <Marker position={[order.siteLat, order.siteLng]} icon={mkIcon('🏗️', 32)}>
                  <Popup>
                    <div style={{ minWidth: 150 }}>
                      <p style={{ fontSize: 14, fontWeight: 700, marginBottom: 2 }}>🏗️ {site?.name?.split('–')[0].trim() ?? 'Chantier'}</p>
                      <p style={{ fontSize: 11, opacity: 0.7, marginBottom: 4 }}>Point de départ du camion</p>
                      {order.siteLat && <p style={{ fontSize: 10, fontFamily: 'monospace', color: '#f87171' }}>{order.siteLat.toFixed(4)}, {order.siteLng.toFixed(4)}</p>}
                    </div>
                  </Popup>
                </Marker>

                {/* ARRIVAL: Supplier (fournisseur) */}
                <Marker position={[order.supplierLat, order.supplierLng]} icon={mkIcon('🏭', 32)}>
                  <Popup>
                    <div style={{ minWidth: 150 }}>
                      <p style={{ fontSize: 14, fontWeight: 700, marginBottom: 2 }}>🏭 {supplier?.name.split('–')[0].trim() ?? 'Fournisseur'}</p>
                      <p style={{ fontSize: 11, opacity: 0.7, marginBottom: 4 }}>Destination – récupération matériaux</p>
                      {order.supplierLat && <p style={{ fontSize: 10, fontFamily: 'monospace', color: '#f87171' }}>{order.supplierLat.toFixed(4)}, {order.supplierLng.toFixed(4)}</p>}
                    </div>
                  </Popup>
                </Marker>

                {/* Animated truck – moves site → supplier */}
                {truckPos && (
                  <Marker position={truckPos} icon={mkIcon('🚛', 36)}>
                    <Popup>
                      <p style={{ fontSize: 14, fontWeight: 700, marginBottom: 2 }}>🚛 {order.materialName}</p>
                      <p style={{ fontSize: 11, opacity: 0.7 }}>Progression : {progressPct}%</p>
                      <p style={{ fontSize: 11, opacity: 0.7 }}>{travelledKm} / {order.distanceKm} km</p>
                      <div style={{ width: '100%', height: 5, background: 'hsl(var(--muted))', borderRadius: 9999, overflow: 'hidden', marginTop: 6 }}>
                        <div style={{ width: `${progressPct}%`, height: '100%', background: 'hsl(var(--primary))', borderRadius: 9999 }} />
                      </div>
                    </Popup>
                  </Marker>
                )}
              </MapContainer>
            </div>

            {/* ── Progress section ─── */}
            <div className="border-t border-border px-4 py-3 bg-background/90 backdrop-blur space-y-2 flex-shrink-0">

              {/* Direction + percentage */}
              <div className="flex items-center justify-between text-xs">
                <div className="flex items-center gap-1.5 text-muted-foreground">
                  <Navigation className="w-3.5 h-3.5" />
                  <span className="font-medium">Site → Fournisseur</span>
                </div>
                <span className={cn('font-black text-lg', progressPct >= 100 ? 'text-primary' : 'text-blue-400')}>
                  {progressPct}%
                </span>
              </div>

              {/* Progress bar */}
              <div className="h-3 bg-muted rounded-full overflow-hidden border border-border/50">
                <div
                  className="h-full rounded-full transition-all duration-500"
                  style={{
                    width: `${progressPct}%`,
                    background: progressPct >= 100
                      ? 'hsl(var(--primary))'
                      : 'hsl(var(--accent))',
                  }}
                />
              </div>

              {/* From / distance / To */}
              <div className="flex items-center justify-between text-xs text-muted-foreground">
                <div className="flex items-center gap-1.5">
                  <span>🏗️</span>
                  <span className="font-medium text-foreground">{site?.name?.split('–')[0].trim() ?? 'Site'}</span>
                </div>
                <div className="flex items-center gap-1.5">
                  <Package className="w-3 h-3 text-primary" />
                  <span className="text-primary font-semibold">{travelledKm} / {order.distanceKm} km</span>
                </div>
                <div className="flex items-center gap-1.5">
                  <span>🏭</span>
                  <span className="font-medium text-foreground">{supplier?.name.split('–')[0].trim() ?? 'Fournisseur'}</span>
                </div>
              </div>

              {/* Countdown timer */}
              <div className="flex items-center justify-between text-xs text-muted-foreground">
                <div className="flex items-center gap-1.5">
                  <Clock className="w-3.5 h-3.5" />
                  <span>Temps restant :</span>
                </div>
                <span className={cn('font-bold', progressPct >= 100 ? 'text-primary' : 'text-blue-400 text-sm')}>
                  {progressPct >= 100
                    ? '✅ Arrivé au fournisseur'
                    : minRemaining > 0
                    ? `${minRemaining} min`
                    : `${Math.max(0, Math.round((1 - order.progress) * order.durationMin))} min`}
                </span>
              </div>

              {/* Status messages */}
              {progressPct > 0 && progressPct < 100 && (
                <div className="flex items-center gap-2 text-xs text-blue-400 bg-blue-500/10 border border-blue-500/20 rounded-xl px-3 py-2">
                  <div className="w-3 h-3 rounded-full border-2 border-blue-400 border-t-transparent animate-spin flex-shrink-0" />
                  Camion en route vers le fournisseur… {progressPct}%
                </div>
              )}
              {progressPct >= 100 && order.paymentStatus === 'unpaid' && (
                <div className="flex items-center gap-2 text-xs text-primary bg-primary/10 border border-primary/20 rounded-xl px-3 py-2">
                  <CheckCircle2 className="w-4 h-4 flex-shrink-0" />
                  Camion arrivé chez le fournisseur. En attente de paiement.
                </div>
              )}
              {order.paymentStatus === 'paid' && (
                <div className="flex items-center gap-2 text-xs text-primary bg-primary/10 border border-primary/20 rounded-xl px-3 py-2 font-semibold">
                  <CheckCircle2 className="w-4 h-4 flex-shrink-0" />
                  ✅ Livraison complétée et payée !
                </div>
              )}
            </div>

            {/* Pay button */}
            {order.status === 'delivered' && order.paymentStatus === 'unpaid' && (
              <div className="px-4 pb-3 pt-1 flex-shrink-0">
                <button
                  onClick={() => setShowPayment(true)}
                  className="w-full h-12 rounded-xl font-bold text-white flex items-center justify-center gap-2 shadow-lg shadow-orange-500/20 bg-gradient-to-r from-orange-500 to-amber-500 hover:from-orange-600 hover:to-amber-600 transition-all active:scale-[0.98]"
                >
                  📋 💰 Payer {order.totalAmount.toFixed(0)} DT
                </button>
              </div>
            )}
          </>
        )}

        {/* ══════ CHAT TAB ══════ */}
        {activeTab === 'chat' && (
          <>
            {/* Role indicator */}
            <div className="flex items-center justify-between px-4 py-2 border-b border-border bg-muted/10 flex-shrink-0">
              <div className="flex items-center gap-4 text-xs text-muted-foreground">
                <div className="flex items-center gap-1.5">
                  <div className="w-6 h-6 rounded-full bg-primary/20 border border-primary/30 flex items-center justify-center text-[9px] font-bold text-primary">RM</div>
                  <span>Resp. Matériaux</span>
                </div>
                <div className="text-muted-foreground/40">↔</div>
                <div className="flex items-center gap-1.5">
                  <div className="w-6 h-6 rounded-full bg-orange-500/20 border border-orange-500/30 flex items-center justify-center text-[9px] font-bold text-orange-400">RA</div>
                  <span>Resp. Achats</span>
                </div>
              </div>
              {order.status === 'in_transit' && (
                <div className="flex items-center gap-1.5 text-[10px] text-primary">
                  <div className="w-1.5 h-1.5 rounded-full bg-primary animate-pulse" />
                  En direct
                </div>
              )}
            </div>

            {/* Messages */}
            <div className="flex-1 overflow-y-auto py-3 space-y-1 bg-background/50">
              {order.messages.length === 0 ? (
                <div className="flex flex-col items-center justify-center h-full gap-3 text-muted-foreground">
                  <MessageCircle className="w-10 h-10 opacity-20" />
                  <p className="text-sm">Aucun message pour le moment</p>
                </div>
              ) : (
                order.messages.map(msg => <MessageBubble key={msg.id} msg={msg} />)
              )}
              <div ref={chatEndRef} />
            </div>

            {/* Input */}
            <div className="border-t border-border px-3 pt-2 pb-3 bg-background/90 flex-shrink-0">
              {/* Quick actions */}
              <div className="flex items-center gap-1 mb-2">
                <button
                  onClick={() => {
                    const updated = deliveryTrackingService.sendMessage(
                      order.id,
                      `📍 Position camion – Progression: ${progressPct}% – Temps restant: ${Math.max(0, Math.round((1 - order.progress) * order.durationMin))} min`,
                      'site', 'Resp. Matériaux', 'location'
                    );
                    if (updated) setOrder({ ...updated });
                  }}
                  className="flex items-center gap-1 px-2 py-1 rounded-lg bg-muted/40 hover:bg-muted/70 text-xs text-muted-foreground transition-colors"
                  title="Partager la position"
                >
                  <MapPin className="w-3.5 h-3.5" />
                </button>
                <button
                  onClick={() => {
                    const updated = deliveryTrackingService.sendMessage(order.id, '🎤 Message vocal (3s)', 'site', 'Resp. Matériaux', 'voice');
                    if (updated) setOrder({ ...updated });
                  }}
                  className="flex items-center gap-1 px-2 py-1 rounded-lg bg-muted/40 hover:bg-muted/70 text-xs text-muted-foreground transition-colors"
                  title="Message vocal"
                >
                  <Mic className="w-3.5 h-3.5" />
                </button>
                <button className="flex items-center gap-1 px-2 py-1 rounded-lg bg-muted/40 hover:bg-muted/70 text-xs text-muted-foreground transition-colors">
                  <Paperclip className="w-3.5 h-3.5" />
                </button>
                <button className="flex items-center gap-1 px-2 py-1 rounded-lg bg-muted/40 hover:bg-muted/70 text-xs text-muted-foreground transition-colors">
                  <Camera className="w-3.5 h-3.5" />
                </button>
                {order.paymentStatus === 'paid' && (
                  <div className="flex items-center gap-1 text-xs font-semibold text-primary bg-primary/10 border border-primary/20 px-2 py-1 rounded-full ml-auto">
                    <CheckCircle2 className="w-3 h-3" /> Payé
                  </div>
                )}
                {/* Sender indicator */}
                <div className="flex items-center gap-1.5 ml-auto text-[10px] text-muted-foreground">
                  <User className="w-3 h-3" />
                  <span>Resp. Matériaux</span>
                </div>
              </div>

              {/* Text input */}
              <div className="flex gap-2">
                <input
                  value={message}
                  onChange={e => setMessage(e.target.value)}
                  onKeyDown={e => e.key === 'Enter' && !e.shiftKey && handleSend()}
                  placeholder="Écrire un message… (Resp. Matériaux)"
                  className="flex-1 h-9 px-3 rounded-xl bg-muted/40 border border-border text-sm placeholder:text-muted-foreground focus:outline-none focus:ring-1 focus:ring-primary/40 focus:border-primary/40 transition-colors"
                />
                <button
                  onClick={handleSend}
                  disabled={!message.trim()}
                  className="w-9 h-9 rounded-xl bg-primary text-primary-foreground flex items-center justify-center hover:bg-primary/90 disabled:opacity-40 transition-all active:scale-95"
                >
                  <Send className="w-4 h-4" />
                </button>
              </div>
            </div>
          </>
        )}
      </div>

      {/* Payment modal */}
      {showPayment && (
        <PaymentModal order={order} onClose={() => setShowPayment(false)} onPaid={handlePaid} />
      )}
    </div>
  );
}
