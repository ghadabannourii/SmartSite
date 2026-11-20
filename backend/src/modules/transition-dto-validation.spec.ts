import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { plainToInstance } from 'class-transformer';
import { validate, type ValidationError } from 'class-validator';
import { describe, expect, it } from 'vitest';

import { DeliveryActionDto } from './deliveries/dto/deliveries.dto.js';
import {
  MaterialRequestActionDto,
  MaterialRequestCancelActionDto,
  MaterialRequestRejectActionDto,
} from './material-requests/dto/material-requests.dto.js';
import { PurchaseOrderActionDto } from './purchase-orders/dto/purchase-orders.dto.js';

type DtoClass = new () => object;

/** Mirrors the global ValidationPipe (whitelist + forbidNonWhitelisted). */
async function validatePayload(dto: DtoClass, payload: object): Promise<ValidationError[]> {
  const instance = plainToInstance(dto, payload);
  return validate(instance, { whitelist: true, forbidNonWhitelisted: true });
}

const NOTE_DTOS: Array<[string, DtoClass]> = [
  ['MaterialRequestActionDto', MaterialRequestActionDto],
  ['PurchaseOrderActionDto', PurchaseOrderActionDto],
  ['DeliveryActionDto', DeliveryActionDto],
];

describe('validated DTOs for fixed-status transition routes (#B8)', () => {
  for (const [name, dto] of NOTE_DTOS) {
    describe(name, () => {
      it('accepts an empty body and a short note', async () => {
        expect(await validatePayload(dto, {})).toEqual([]);
        expect(await validatePayload(dto, { note: 'Validé' })).toEqual([]);
      });

      it('rejects a non-string note, an oversized note and an unknown property', async () => {
        expect(await validatePayload(dto, { note: 42 })).toHaveLength(1);
        expect(await validatePayload(dto, { note: 'x'.repeat(1001) })).toHaveLength(1);
        expect(await validatePayload(dto, { status: 'APPROVED' })).toHaveLength(1);
      });
    });
  }

  describe('MaterialRequestRejectActionDto', () => {
    it('requires a rejection reason and keeps note optional', async () => {
      expect(await validatePayload(MaterialRequestRejectActionDto, {})).toHaveLength(1);
      expect(
        await validatePayload(MaterialRequestRejectActionDto, {
          rejectionReason: 'Délai dépassé',
        }),
      ).toEqual([]);
      expect(
        await validatePayload(MaterialRequestRejectActionDto, {
          rejectionReason: 'Délai dépassé',
          note: 'Rappel fournisseur',
        }),
      ).toEqual([]);
    });
  });

  describe('MaterialRequestCancelActionDto', () => {
    it('accepts an optional reason but rejects wrong types', async () => {
      expect(await validatePayload(MaterialRequestCancelActionDto, {})).toEqual([]);
      expect(await validatePayload(MaterialRequestCancelActionDto, { reason: 'Annulé' })).toEqual([]);
      expect(await validatePayload(MaterialRequestCancelActionDto, { reason: 12 })).toHaveLength(1);
    });
  });

  it('leaves no inline @Body() body: { ... } in any controller', () => {
    const root = path.dirname(fileURLToPath(import.meta.url));
    const controllers = [
      'material-requests/material-requests.controller.ts',
      'purchase-orders/purchase-orders.controller.ts',
      'deliveries/deliveries.controller.ts',
    ];
    for (const relative of controllers) {
      const source = readFileSync(path.join(root, relative), 'utf8');
      expect(source, `${relative} contient encore un corps inline`).not.toMatch(
        /@Body\(\)\s+\w+\s*:\s*\{/,
      );
    }
  });
});
