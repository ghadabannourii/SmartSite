// ============================================================
// SmartSite AI – Delivery Tracking Service
// Simulates real-time truck movement between supplier and site
// ============================================================
import { storageGet, storageSet, generateId } from './storage.service';
import { MOCK_SUPPLIERS } from '@/mocks/suppliers.mock';
import { MOCK_PROJECTS } from '@/mocks/projects.mock';
import { supplierBlockReason, type StoredSupplier } from './suppliers.mock-service';

export type OrderStatus = 'pending' | 'in_transit' | 'delivered' | 'cancelled';
export type PaymentStatus = 'unpaid' | 'paid';
export type PaymentMethod = 'cash' | 'card';

export interface DeliveryOrder {
  id: string;
  reference: string;
  materialId: string;
  materialName: string;
  materialCode: string;
  supplierId: string;
  siteId: string;  // project id
  quantity: number;
  unit: string;
  totalAmount: number;
  status: OrderStatus;
  paymentStatus: PaymentStatus;
  paymentMethod?: PaymentMethod;
  // GPS
  supplierLat: number;
  supplierLng: number;
  siteLat: number;
  siteLng: number;
  distanceKm: number;
  durationMin: number;
  // Timeline
  createdAt: string;
  departedAt?: string;
  estimatedArrival?: string;
  deliveredAt?: string;
  // Live truck position (progress 0-1)
  progress: number;
  truckLat?: number;
  truckLng?: number;
  // Chat messages
  messages: ChatMessage[];
}

export interface ChatMessage {
  id: string;
  sender: 'system' | 'supplier' | 'site';
  senderName: string;
  content: string;
  type: 'text' | 'location' | 'voice' | 'file';
  timestamp: string;
  read: boolean;
}

const KEY = 'delivery_orders';

function getOrders(): DeliveryOrder[] { return storageGet<DeliveryOrder[]>(KEY, []); }
function saveOrders(d: DeliveryOrder[]): void { storageSet(KEY, d); }

function getStoredSupplier(id: string): StoredSupplier | undefined {
  const list = storageGet<StoredSupplier[]>('suppliers', MOCK_SUPPLIERS, (value): value is StoredSupplier[] => Array.isArray(value));
  return list.find(s => s.id === id);
}

// ── Haversine distance ──────────────────────────────────────
function haversine(lat1: number, lon1: number, lat2: number, lon2: number): number {
  const R = 6371;
  const dLat = ((lat2 - lat1) * Math.PI) / 180;
  const dLon = ((lon2 - lon1) * Math.PI) / 180;
  const a = Math.sin(dLat / 2) ** 2 + Math.cos((lat1 * Math.PI) / 180) * Math.cos((lat2 * Math.PI) / 180) * Math.sin(dLon / 2) ** 2;
  return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

// ── Interpolate position along a route ──────────────────────
export function interpolate(lat1: number, lng1: number, lat2: number, lng2: number, t: number): [number, number] {
  return [lat1 + (lat2 - lat1) * t, lng1 + (lng2 - lng1) * t];
}

// ── Create a new delivery order ─────────────────────────────
export interface CreateOrderInput {
  materialId: string;
  materialName: string;
  materialCode: string;
  supplierId: string;
  siteId: string;
  quantity: number;
  unit: string;
  unitPrice: number;
}

export const deliveryTrackingService = {
  createOrder(input: CreateOrderInput): DeliveryOrder {
    const supplier = getStoredSupplier(input.supplierId);
    const site = MOCK_PROJECTS.find(p => p.id === input.siteId);

    const blockReason = supplier ? supplierBlockReason(supplier) : 'Fournisseur introuvable.';
    if (blockReason) throw new Error(`${blockReason} Impossible de créer une commande.`);
    if (!supplier?.latitude || !supplier?.longitude) throw new Error('Fournisseur sans coordonnées GPS.');
    if (!site?.latitude || !site?.longitude) throw new Error('Chantier sans coordonnées GPS.');
    if (!Number.isFinite(input.quantity) || input.quantity <= 0) throw new Error('Quantité invalide.');

    const distanceKm = Math.round(haversine(site.latitude, site.longitude, supplier.latitude, supplier.longitude) * 10) / 10;
    const durationMin = Math.round((distanceKm / 60) * 60); // ~60 km/h

    const now = new Date().toISOString();
    const order: DeliveryOrder = {
      id: generateId('ord'),
      reference: `ORD-${Date.now()}-${Math.floor(Math.random() * 100)}`,
      materialId: input.materialId,
      materialName: input.materialName,
      materialCode: input.materialCode,
      supplierId: input.supplierId,
      siteId: input.siteId,
      quantity: input.quantity,
      unit: input.unit,
      totalAmount: input.quantity * input.unitPrice,
      status: 'pending',
      paymentStatus: 'unpaid',
      supplierLat: supplier.latitude,
      supplierLng: supplier.longitude,
      siteLat: site.latitude,
      siteLng: site.longitude,
      distanceKm,
      durationMin,
      createdAt: now,
      progress: 0,
      // Truck starts at SITE position
      truckLat: site.latitude,
      truckLng: site.longitude,
      messages: [
        {
          id: generateId('msg'),
          sender: 'system',
          senderName: 'Système',
          content: `✅ Commande créée. ${input.materialName} (${input.quantity} ${input.unit}) — Destination: ${supplier.name.split('–')[0].trim()} — Distance: ${distanceKm} km`,
          type: 'text',
          timestamp: now,
          read: true,
        },
      ],
    };

    saveOrders([...getOrders(), order]);
    return order;
  },

  startDelivery(orderId: string): DeliveryOrder {
    const orders = getOrders();
    const idx = orders.findIndex(o => o.id === orderId);
    if (idx === -1) throw new Error('Commande introuvable.');
    const now = new Date().toISOString();
    const estimated = new Date(Date.now() + orders[idx].durationMin * 60 * 1000).toISOString();
    const systemMsg: ChatMessage = {
      id: generateId('msg'),
      sender: 'system',
      senderName: 'Système',
      content: `🚚 Camion parti du chantier. Distance: ${orders[idx].distanceKm} km, Durée estimée: ${orders[idx].durationMin} min`,
      type: 'text',
      timestamp: now,
      read: false,
    };
    // Truck starts at SITE position (progress=0 → site coords)
    orders[idx] = {
      ...orders[idx],
      status: 'in_transit',
      departedAt: now,
      estimatedArrival: estimated,
      progress: 0,
      truckLat: orders[idx].siteLat,
      truckLng: orders[idx].siteLng,
      messages: [...orders[idx].messages, systemMsg],
    };
    saveOrders(orders);
    return orders[idx];
  },

  updateProgress(orderId: string, progress: number): DeliveryOrder | null {
    const orders = getOrders();
    const idx = orders.findIndex(o => o.id === orderId);
    if (idx === -1) return null;

    const order = orders[idx];
    const clampedProgress = Math.min(1, Math.max(0, progress));

    // Truck moves from SITE (start) → SUPPLIER (end)
    const [truckLat, truckLng] = interpolate(
      order.siteLat, order.siteLng,       // departure: site
      order.supplierLat, order.supplierLng, // arrival: supplier
      clampedProgress
    );

    const arrived = clampedProgress >= 1;
    const updatedOrder: DeliveryOrder = {
      ...order,
      progress: clampedProgress,
      truckLat,
      truckLng,
      status: arrived ? 'delivered' : 'in_transit',
      deliveredAt: arrived && !order.deliveredAt ? new Date().toISOString() : order.deliveredAt,
    };

    if (arrived && order.status !== 'delivered') {
      const supplierName = getStoredSupplier(order.supplierId)?.name.split('–')[0].trim() ?? 'fournisseur';
      const msg: ChatMessage = {
        id: generateId('msg'),
        sender: 'system',
        senderName: 'Système',
        content: `✅ Camion arrivé chez ${supplierName}. Distance: ${order.distanceKm} km, Durée: ${order.durationMin} min. Récupération des matériaux en cours.`,
        type: 'text',
        timestamp: new Date().toISOString(),
        read: false,
      };
      updatedOrder.messages = [...updatedOrder.messages, msg];
    }

    orders[idx] = updatedOrder;
    saveOrders(orders);
    return updatedOrder;
  },

  completePayment(orderId: string, method: PaymentMethod): DeliveryOrder | null {
    const orders = getOrders();
    const idx = orders.findIndex(o => o.id === orderId);
    if (idx === -1) return null;

    const order = orders[idx];
    const methodLabel = method === 'cash' ? 'espèces' : 'carte bancaire';
    const payMsg: ChatMessage = {
      id: generateId('msg'),
      sender: 'system',
      senderName: 'Système',
      content: `💰 Paiement de ${order.totalAmount.toFixed(2)} DT effectué par ${methodLabel} pour la commande ${order.reference}. Livraison clôturée.`,
      type: 'text',
      timestamp: new Date().toISOString(),
      read: false,
    };
    orders[idx] = {
      ...order,
      paymentStatus: 'paid',
      paymentMethod: method,
      messages: [...order.messages, payMsg],
    };
    saveOrders(orders);
    return orders[idx];
  },

  sendMessage(orderId: string, content: string, sender: ChatMessage['sender'], senderName: string, type: ChatMessage['type'] = 'text'): DeliveryOrder | null {
    const orders = getOrders();
    const idx = orders.findIndex(o => o.id === orderId);
    if (idx === -1) return null;

    const msg: ChatMessage = {
      id: generateId('msg'),
      sender,
      senderName,
      content,
      type,
      timestamp: new Date().toISOString(),
      read: false,
    };
    orders[idx] = { ...orders[idx], messages: [...orders[idx].messages, msg] };
    saveOrders(orders);
    return orders[idx];
  },

  getById(id: string): DeliveryOrder | null {
    return getOrders().find(o => o.id === id) ?? null;
  },

  getAll(): DeliveryOrder[] {
    return getOrders().sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
  },

  deleteOrder(id: string): void {
    saveOrders(getOrders().filter(o => o.id !== id));
  },

  getStats() {
    const orders = getOrders();
    const inTransit = orders.filter(o => o.status === 'in_transit');
    const delivered = orders.filter(o => o.status === 'delivered');
    const pending = orders.filter(o => o.status === 'pending');
    const totalDist = orders.filter(o => o.distanceKm).reduce((s, o) => s + o.distanceKm, 0);
    const avgDur = inTransit.length > 0
      ? Math.round(inTransit.reduce((s, o) => s + o.durationMin, 0) / inTransit.length)
      : 0;
    const activeSites = new Set(orders.filter(o => o.status !== 'cancelled').map(o => o.siteId)).size;
    const now = Date.now();
    const delayed = orders.filter(o => {
      if (o.status === 'cancelled' || !o.estimatedArrival) return false;
      const eta = new Date(o.estimatedArrival).getTime();
      if (!Number.isFinite(eta)) return false;
      if (o.status === 'delivered') {
        return !!o.deliveredAt && new Date(o.deliveredAt).getTime() > eta;
      }
      return eta < now;
    }).length;
    return {
      total: orders.length,
      pending: pending.length,
      inTransit: inTransit.length,
      delivered: delivered.length,
      delayed,
      totalDistanceKm: Math.round(totalDist * 10) / 10,
      avgDurationMin: avgDur,
      activeSites,
    };
  },
};
