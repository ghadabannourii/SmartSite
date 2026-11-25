import { describe, expect, it } from 'vitest';

import { toPaginated } from './pagination';

describe('toPaginated', () => {
  it('rebuilds a PaginatedResult from the API envelope', () => {
    expect(
      toPaginated(
        {
          data: [{ id: 'n1' }],
          meta: { page: 2, limit: 100, pageSize: 100, total: 145, totalPages: 2 },
        },
        100,
      ),
    ).toEqual({
      data: [{ id: 'n1' }],
      total: 145,
      page: 2,
      pageSize: 100,
      totalPages: 2,
    });
  });

  it('tolerates a bare array response instead of throwing', () => {
    expect(toPaginated([{ id: 'n1' }])).toEqual({
      data: [{ id: 'n1' }],
      total: 1,
      page: 1,
      pageSize: 20,
      totalPages: 1,
    });
    expect(toPaginated(null).data).toEqual([]);
  });
});
