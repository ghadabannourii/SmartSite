// @vitest-environment jsdom
// Regression: "Confirmer la réception" uses FormActions' type="submit" button.
// The reception dialog must be a <form>, otherwise the click is inert.
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import type { User } from '@/types';

const state = vi.hoisted(() => ({ receiveDelivery: vi.fn() }));

vi.mock('@/services/procurement.service', () => ({
  procurementService: { receiveDelivery: state.receiveDelivery },
}));
vi.mock('@/lib/auth-config', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/lib/auth-config')>();
  return { ...actual, isApiMode: () => true };
});
vi.mock('@/components/3d/LoginScene', () => ({ default: () => null }));

import { ReceiveDialog } from '@/pages/procurement/Procurement';
import { useAuthStore } from '@/stores/auth-store';

const user: User = {
  id: '6b072ef50de981dae0105aae', firstName: 'Leila', lastName: 'Benali',
  email: 'leila.benali@smartsite.tn', phone: '+216 70 000 000',
  role: 'SUPER_ADMIN', status: 'active', assignedProjects: [],
  permissions: [], createdAt: '2026-01-01T00:00:00.000Z',
};

const delivery = {
  id: '6b072efc28adeb2e87ceafb8', reference: 'DL-2026-0001',
  purchaseOrderId: '6b072efc28adeb2e87ceafb1', supplierId: '6b072efc28adeb2e87ceaf89',
  warehouseId: '6b072efc28adeb2e87ceaf8b', projectId: '6b072efb28adeb2e87ceaf7d',
  status: 'SCHEDULED' as const,
  items: [{
    materialId: '6b072efc28adeb2e87ceaf8d', orderedQuantity: 20,
    deliveredQuantity: 20, acceptedQuantity: 0, rejectedQuantity: 0, damagedQuantity: 0,
  }],
  deliveryDate: '2026-06-24T00:00:00.000Z',
  receipts: [],
  createdAt: '2026-06-24T00:00:00.000Z',
};

beforeEach(() => {
  vi.clearAllMocks();
  state.receiveDelivery.mockResolvedValue({ ...delivery, status: 'DELIVERED' });
  useAuthStore.setState({ user, isAuthenticated: true });
});

describe('#QA — réception de livraison', () => {
  it('appelle receiveDelivery quand on clique sur Confirmer la réception', async () => {
    const onDone = vi.fn();
    render(
      <ReceiveDialog
        delivery={delivery}
        materials={[{
          id: '6b072efc28adeb2e87ceaf8d', code: 'MAT-CIM-001',
          name: 'Ciment Portland CEM I 42.5 R', unit: 'bag',
          description: 'Ciment Portland', category: 'concrete',
          currentStock: 1735, reservedStock: 0, minimumStock: 250, maximumStock: 6000,
          unitPrice: 24, supplierId: 's1', warehouseId: 'w1',
          createdAt: '2026-01-01T00:00:00.000Z', updatedAt: '2026-01-01T00:00:00.000Z',
        }]}
        onClose={vi.fn()}
        onDone={onDone}
      />,
    );
    expect(screen.getByText('Réceptionner la livraison DL-2026-0001')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Confirmer la réception' }));
    await waitFor(() => expect(state.receiveDelivery).toHaveBeenCalledOnce());
    expect(state.receiveDelivery.mock.calls[0][0]).toBe(delivery.id);
    expect(state.receiveDelivery.mock.calls[0][2][0]).toMatchObject({
      deliveredQuantity: 20, acceptedQuantity: 20,
    });
    await waitFor(() => expect(onDone).toHaveBeenCalledOnce());
  });
});
