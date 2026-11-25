import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { procurementApiService } from './procurement.api-service';

const BASE = 'https://api.example.test/api/v1';
const SUPPLIER = '6b072efc28adeb2e87ceaf89';
const MATERIAL = '6b072efc28adeb2e87ceaf8d';
const PROJECT = '6b072efb28adeb2e87ceaf7f';

function ok(data: unknown): Response {
  return new Response(JSON.stringify({ success: true, message: 'ok', data, meta: null }), {
    status: 200,
    headers: { 'Content-Type': 'application/json' },
  });
}

beforeEach(() => {
  vi.stubEnv('VITE_API_BASE_URL', BASE);
});

afterEach(() => {
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
});

describe('API purchase order adapter', () => {
  it('sends only writable item fields (the backend computes totals)', async () => {
    const fetchMock = vi.fn().mockResolvedValue(ok({
      id: '6b0741674959db7c0cb6cb099',
      reference: 'PO-2026-0004',
      supplierId: SUPPLIER,
      projectId: PROJECT,
      status: 'DRAFT',
      items: [{ materialId: MATERIAL, quantity: 20, unitPrice: 145, totalPrice: 2900, deliveredQuantity: 0 }],
      subtotal: 2900,
      taxRate: 19,
      taxAmount: 551,
      totalAmount: 3451,
      expectedDeliveryDate: '2026-12-15',
      createdAt: '2026-11-25T20:00:00.000Z',
      updatedAt: '2026-11-25T20:00:00.000Z',
    }));
    vi.stubGlobal('fetch', fetchMock);

    await procurementApiService.createPO({
      supplierId: SUPPLIER,
      projectId: PROJECT,
      expectedDeliveryDate: '2026-12-15',
      taxRate: 19,
      notes: 'Commande QA',
      items: [{
        materialId: MATERIAL, quantity: 20, unitPrice: 145,
        totalPrice: 2900, deliveredQuantity: 0,
      }],
    } as never);

    const [, init] = fetchMock.mock.calls[0];
    const body = JSON.parse(init.body as string);
    expect(body.items).toEqual([{ materialId: MATERIAL, quantity: 20, unitPrice: 145 }]);
    expect(body.items[0]).not.toHaveProperty('totalPrice');
    expect(body.items[0]).not.toHaveProperty('deliveredQuantity');
  });

  it('prépare la réception via dispatch/inspect avant /receive', async () => {
    const id = '6b072efc28adeb2e87ceafb8';
    const delivery = (status: string) => ({
      id, reference: 'DL-2026-0001',
      purchaseOrderId: '6b072efc28adeb2e87ceafb1',
      supplierId: SUPPLIER, warehouseId: '6b072efc28adeb2e87ceaf8b',
      status, items: [{
        materialId: MATERIAL, orderedQuantity: 20, deliveredQuantity: 20,
        acceptedQuantity: 0, rejectedQuantity: 0, damagedQuantity: 0,
      }],
      deliveryDate: '2026-11-25T00:00:00.000Z',
      createdAt: '2026-11-25T00:00:00.000Z',
    });
    const fetchMock = vi.fn()
      .mockResolvedValueOnce(ok(delivery('SCHEDULED')))
      .mockResolvedValueOnce(ok(delivery('IN_TRANSIT')))
      .mockResolvedValueOnce(ok(delivery('INSPECTION_PENDING')))
      .mockResolvedValueOnce(ok(delivery('DELIVERED')));
    vi.stubGlobal('fetch', fetchMock);

    await procurementApiService.receiveDelivery(id, '6b072ef50de981dae0105aae', [{
      materialId: MATERIAL, orderedQuantity: 20, deliveredQuantity: 20,
      acceptedQuantity: 20, rejectedQuantity: 0, damagedQuantity: 0,
    }], 'Réception QA');

    expect(fetchMock.mock.calls.map(([url, init]) => [
      String(url).replace(BASE, ''), init?.method ?? 'GET',
    ])).toEqual([
      [`/deliveries/${id}`, 'GET'],
      [`/deliveries/${id}/dispatch`, 'POST'],
      [`/deliveries/${id}/inspect`, 'POST'],
      [`/deliveries/${id}/receive`, 'POST'],
    ]);
    const body = JSON.parse(fetchMock.mock.calls[3][1].body as string);
    expect(body.items).toEqual([{ materialId: MATERIAL, acceptedQuantity: 20 }]);
    expect(body.notes).toBe('Réception QA');
    expect(body).not.toHaveProperty('note');
  });

  it('refuse une livraison déjà réceptionnée sans appeler /receive', async () => {
    const id = '6b072efc28adeb2e87ceafb8';
    const fetchMock = vi.fn().mockResolvedValue(ok({
      id, reference: 'DL-2026-0001', status: 'PARTIALLY_DELIVERED',
      items: [], createdAt: '2026-11-25T00:00:00.000Z',
    }));
    vi.stubGlobal('fetch', fetchMock);

    await expect(procurementApiService.receiveDelivery(id, 'u1', [{
      materialId: MATERIAL, orderedQuantity: 20, deliveredQuantity: 20,
      acceptedQuantity: 20, rejectedQuantity: 0, damagedQuantity: 0,
    }])).rejects.toThrow(/déjà réceptionnée/);
    expect(fetchMock).toHaveBeenCalledOnce();
    expect(String(fetchMock.mock.calls[0][0])).toContain(`/deliveries/${id}`);
  });
});
