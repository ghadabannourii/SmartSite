import { Types } from 'mongoose';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import type { AuthenticatedUser } from '../../common/interfaces/authenticated-user.interface.js';
import { ReportsService } from './reports.service.js';

const CLIENT_ID = '507f1f77bcf86cd799439011';
const OWN_PROJECT = new Types.ObjectId('507f1f77bcf86cd799439012');
const OTHER_PROJECT = new Types.ObjectId('507f1f77bcf86cd799439013');

function makeUser(role: AuthenticatedUser['role'], clientId?: string): AuthenticatedUser {
  return {
    id: 'u1',
    email: 'test@smartsite.tn',
    firstName: 'Test',
    lastName: 'User',
    role,
    permissions: ['reports.read'],
    sessionId: 'session-1',
    ...(clientId ? { clientId } : {}),
    mustChangePassword: false,
    emailVerified: true,
  };
}

function createService(accessibleProjectIds: Types.ObjectId[] | null = null) {
  const poAggregate = vi.fn().mockResolvedValue([]);
  const projectAggregate = vi.fn().mockResolvedValue([]);
  const materialChain = {
    select: vi.fn().mockReturnThis(),
    lean: vi.fn().mockResolvedValue([]),
  };
  const materialFind = vi.fn().mockReturnValue(materialChain);

  const service = new ReportsService(
    { aggregate: projectAggregate } as never,
    { aggregate: vi.fn(), countDocuments: vi.fn() } as never,
    { aggregate: vi.fn() } as never,
    { find: materialFind } as never,
    { aggregate: vi.fn() } as never,
    { aggregate: poAggregate } as never,
    { aggregate: vi.fn() } as never,
    { accessibleProjectIds: vi.fn().mockResolvedValue(accessibleProjectIds) } as never,
  );

  return { service, poAggregate, projectAggregate, materialFind };
}

function procurementMatch(poAggregate: ReturnType<typeof vi.fn>): Record<string, unknown> {
  const pipeline = poAggregate.mock.calls[0]?.[0] as Array<{ $match: Record<string, unknown> }>;
  return pipeline[0].$match;
}

function scopedIds(match: Record<string, unknown>): string[] {
  const projectId = match.projectId as { $in: Types.ObjectId[] };
  return projectId.$in.map((id) => id.toString());
}

describe('CLIENT isolation in report aggregations', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('scopes procurement totals to the CLIENT own projects', async () => {
    const { service, poAggregate } = createService([OWN_PROJECT]);

    await service.procurementByMonth({}, makeUser('CLIENT', CLIENT_ID));

    expect(scopedIds(procurementMatch(poAggregate))).toEqual([OWN_PROJECT.toString()]);
  });

  it('returns no procurement data when the CLIENT owns no project', async () => {
    const { service, poAggregate } = createService([]);

    await service.procurementByMonth({}, makeUser('CLIENT', CLIENT_ID));

    expect(scopedIds(procurementMatch(poAggregate))).toEqual([]);
  });

  it('refuses an explicit foreign project id for a CLIENT', async () => {
    const { service, poAggregate } = createService([OWN_PROJECT]);

    await service.procurementByMonth(
      { projectId: OTHER_PROJECT.toString() },
      makeUser('CLIENT', CLIENT_ID),
    );

    expect(scopedIds(procurementMatch(poAggregate))).toEqual([]);
  });

  it('keeps procurement unrestricted for an internal role without a project filter', async () => {
    const { service, poAggregate } = createService();

    await service.procurementByMonth({}, makeUser('DIRECTOR'));

    expect(procurementMatch(poAggregate)).not.toHaveProperty('projectId');
  });

  it('still filters procurement for an internal role that requests a project', async () => {
    const { service, poAggregate } = createService();

    await service.procurementByMonth(
      { projectId: OWN_PROJECT.toString() },
      makeUser('DIRECTOR'),
    );

    expect(scopedIds(procurementMatch(poAggregate))).toEqual([OWN_PROJECT.toString()]);
  });

  it('never exposes global stock alerts to a CLIENT', async () => {
    const { service, materialFind } = createService();

    const result = await service.stockAlerts(makeUser('CLIENT', CLIENT_ID));

    expect(result).toEqual([]);
    expect(materialFind).not.toHaveBeenCalled();
  });

  it('preserves stock alerts for internal roles', async () => {
    const { service, materialFind } = createService();

    await service.stockAlerts(makeUser('SITE_MANAGER'));

    expect(materialFind).toHaveBeenCalledTimes(1);
    expect(materialFind.mock.calls[0][0]).toMatchObject({ deletedAt: null });
  });
});

function createdAtRange(projectAggregate: ReturnType<typeof vi.fn>) {
  const pipeline = projectAggregate.mock.calls[0]?.[0] as Array<{
    $match?: { createdAt?: { $gte: Date; $lte: Date } };
  }>;
  return pipeline[0].$match?.createdAt;
}

describe('report date ranges', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('includes records created later on an inclusive date-only upper bound', async () => {
    const { service, projectAggregate } = createService();

    await service.projectProgressTimeSeries(
      { from: '2026-11-01', to: '2026-11-25' },
      makeUser('DIRECTOR'),
    );

    expect(createdAtRange(projectAggregate)).toEqual({
      $gte: new Date('2026-11-01T00:00:00.000Z'),
      $lte: new Date('2026-11-25T23:59:59.999Z'),
    });
  });

  it('keeps an explicit ISO timestamp upper bound exact', async () => {
    const { service, projectAggregate } = createService();

    await service.projectProgressTimeSeries(
      { from: '2026-11-01', to: '2026-11-25T12:34:56.000Z' },
      makeUser('DIRECTOR'),
    );

    expect(createdAtRange(projectAggregate)?.$lte.toISOString()).toBe('2026-11-25T12:34:56.000Z');
  });
});
