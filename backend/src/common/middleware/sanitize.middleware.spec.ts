import type { NextFunction, Request, Response } from 'express';
import { describe, expect, it, vi } from 'vitest';

import { SanitizeMiddleware } from './sanitize.middleware.js';

function run(body: unknown, query: Record<string, unknown> = {}) {
  const req = { body, query } as unknown as Request;
  const next = vi.fn() as unknown as NextFunction;
  new SanitizeMiddleware().use(req, {} as Response, next);
  expect(next).toHaveBeenCalledOnce();
  return { body: req.body, query: req.query };
}

describe('SanitizeMiddleware', () => {
  it('conserve les valeurs primitives dans les tableaux', () => {
    const id = '507f1f77bcf86cd799439011';
    const { body } = run({
      memberIds: [id],
      tags: ['gros-oeuvre', 'urgent'],
      items: [{ materialId: id, quantity: 3 }],
    });

    expect(body).toEqual({
      memberIds: [id],
      tags: ['gros-oeuvre', 'urgent'],
      items: [{ materialId: id, quantity: 3 }],
    });
  });

  it('supprime les cles dangereuses meme imbriquees dans un tableau', () => {
    const { body } = run({
      filter: [{ $ne: null, safe: 'ok', nested: { $where: 'x' } }],
    });

    expect(body).toEqual({ filter: [{ safe: 'ok', nested: {} }] });
  });

  it('nettoie les tableaux de la query sans toucher aux valeurs', () => {
    const query = {
      ids: ['507f1f77bcf86cd799439011'],
      filter: [{ $ne: null, status: 'active' }],
    };
    const { query: cleaned } = run(undefined, query);

    expect(cleaned).toEqual({
      ids: ['507f1f77bcf86cd799439011'],
      filter: [{ status: 'active' }],
    });
  });
});
