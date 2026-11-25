import { ForbiddenException } from '@nestjs/common';
import { Types } from 'mongoose';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import type { AuthenticatedUser } from '../common/interfaces/authenticated-user.interface.js';
import { BusinessException } from '../common/exceptions/business.exception.js';
import { ClientsController } from './clients/clients.controller.js';
import { DeliveriesService } from './deliveries/deliveries.service.js';
import { FilesService } from './files/files.service.js';
import { IncidentsService } from './incidents/incidents.service.js';
import { ProgressService } from './progress/progress.service.js';
import { PurchaseOrdersService } from './purchase-orders/purchase-orders.service.js';
import { ReportsService } from './reports/reports.service.js';
import { WarehousesService } from './warehouses/warehouses.service.js';

const CLIENT_ID = '507f1f77bcf86cd799439011';
const UPLOADER_ID = '507f1f77bcf86cd799439099';
const CLIENT_USER_ID = '507f1f77bcf86cd799439015';
const OWN_PROJECT = new Types.ObjectId('507f1f77bcf86cd799439012');
const OTHER_PROJECT = new Types.ObjectId('507f1f77bcf86cd799439013');

function actor(role: AuthenticatedUser['role'], clientId?: string): AuthenticatedUser {
  return {
    id: role === 'CLIENT' ? CLIENT_USER_ID : UPLOADER_ID,
    email: 'test@smartsite.tn',
    firstName: 'Test',
    lastName: 'User',
    role,
    permissions: [],
    sessionId: 'session-1',
    ...(clientId ? { clientId } : {}),
    mustChangePassword: false,
    emailVerified: true,
  };
}

// ─── Dashboard : un CLIENT sans projet ne doit jamais voir les tâches globales ──

function makeReports(projectIds: Types.ObjectId[]) {
  const projectChain = {
    select: vi.fn().mockReturnThis(),
    lean: vi.fn().mockResolvedValue(projectIds.map((_id) => ({ _id }))),
  };
  const projectModel = {
    find: vi.fn().mockReturnValue(projectChain),
    aggregate: vi.fn().mockResolvedValue([]),
  };
  const taskModel = {
    aggregate: vi.fn().mockResolvedValue([]),
    countDocuments: vi.fn().mockResolvedValue(0),
  };
  const service = new ReportsService(
    projectModel as never,
    taskModel as never,
    { aggregate: vi.fn().mockResolvedValue([]) } as never,
    { find: vi.fn() } as never,
    { aggregate: vi.fn().mockResolvedValue([]) } as never,
    { aggregate: vi.fn().mockResolvedValue([]) } as never,
    { aggregate: vi.fn().mockResolvedValue([]) } as never,
    { accessibleProjectIds: vi.fn().mockResolvedValue(projectIds) } as never,
  );
  return { service, projectModel, taskModel };
}

function firstMatch(aggregate: ReturnType<typeof vi.fn>): Record<string, unknown> {
  const pipeline = aggregate.mock.calls[0]?.[0] as Array<{ $match: Record<string, unknown> }>;
  return pipeline[0].$match;
}

describe('#B6 suite — dashboard CLIENT', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('returns zero task totals when the CLIENT owns no project', async () => {
    const { service, taskModel } = makeReports([]);

    const result = await service.dashboard({}, actor('CLIENT', CLIENT_ID));

    expect(firstMatch(taskModel.aggregate).projectId).toEqual({ $in: [] });
    expect(taskModel.countDocuments.mock.calls[0]?.[0]).toMatchObject({ projectId: { $in: [] } });
    expect(result.tasks).toMatchObject({ total: 0 });
  });

  it('still scopes task totals to the CLIENT own projects', async () => {
    const { service, taskModel } = makeReports([OWN_PROJECT]);

    await service.dashboard({}, actor('CLIENT', CLIENT_ID));

    expect(firstMatch(taskModel.aggregate).projectId).toEqual({ $in: [OWN_PROJECT] });
  });

  it('does not query tasks at all for a CLIENT without clientId', async () => {
    const { service, taskModel } = makeReports([]);

    const result = await service.dashboard({}, actor('CLIENT'));

    expect(taskModel.aggregate).not.toHaveBeenCalled();
    expect(taskModel.countDocuments).not.toHaveBeenCalled();
    expect(result.tasks).toMatchObject({ total: 0 });
  });
});

// ─── Fichiers publics : isPublic ne lève pas l'anti-IDOR CLIENT ────────────────

function makeFiles(file: Record<string, unknown>, accessAllowed: boolean) {
  const lean = vi.fn().mockResolvedValue(file);
  const findOne = vi.fn().mockReturnValue({ lean });
  const projects = {
    assertProjectAccess: vi.fn().mockImplementation(async () => {
      if (!accessAllowed) throw new ForbiddenException("Vous n'avez pas accès à ce projet.");
      return {};
    }),
    accessibleProjectIds: vi.fn().mockResolvedValue(null),
  };
  const service = new FilesService(
    { findOne, find: vi.fn(), updateOne: vi.fn(), create: vi.fn() } as never,
    { get: vi.fn().mockReturnValue('var/uploads') } as never,
    projects as never,
  );
  return { service, findOne, projects };
}

function publicFile(projectId?: Types.ObjectId): Record<string, unknown> {
  return {
    _id: new Types.ObjectId(),
    uploadedById: new Types.ObjectId(UPLOADER_ID),
    ...(projectId ? { projectId } : {}),
    isPublic: true,
    deletedAt: null,
  };
}

const FILE_ID = '507f1f77bcf86cd799439014';

describe("#B6 suite — fichiers isPublic", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('refuses a CLIENT reading a public file from another client project', async () => {
    const { service, projects } = makeFiles(publicFile(OTHER_PROJECT), false);

    await expect(service.findOne(FILE_ID, actor('CLIENT', CLIENT_ID))).rejects.toBeInstanceOf(
      ForbiddenException,
    );
    expect(projects.assertProjectAccess).toHaveBeenCalledWith(
      actor('CLIENT', CLIENT_ID),
      OTHER_PROJECT.toString(),
    );
  });

  it('allows a CLIENT reading a public file from its own project', async () => {
    const { service } = makeFiles(publicFile(OWN_PROJECT), true);

    await expect(service.findOne(FILE_ID, actor('CLIENT', CLIENT_ID))).resolves.toBeDefined();
  });

  it('still refuses a public file with no project for a CLIENT (fail closed)', async () => {
    const { service, projects } = makeFiles(publicFile(), false);

    await expect(service.findOne(FILE_ID, actor('CLIENT', CLIENT_ID))).rejects.toBeInstanceOf(
      ForbiddenException,
    );
    expect(projects.assertProjectAccess).not.toHaveBeenCalled();
  });

  it('keeps public files readable by internal roles without a project check', async () => {
    const { service, projects } = makeFiles(publicFile(OTHER_PROJECT), false);

    await expect(service.findOne(FILE_ID, actor('DIRECTOR'))).resolves.toBeDefined();
    expect(projects.assertProjectAccess).not.toHaveBeenCalled();
  });
});

// ─── Progression : un projectId arbitraire ne doit pas écraser le scope ────────

function makeProgress(accessible: Types.ObjectId[] | null) {
  const chain = {
    sort: vi.fn().mockReturnThis(),
    skip: vi.fn().mockReturnThis(),
    limit: vi.fn().mockReturnThis(),
    lean: vi.fn().mockReturnValue({ exec: vi.fn().mockResolvedValue([]) }),
  };
  const progressModel = {
    find: vi.fn().mockReturnValue(chain),
    countDocuments: vi.fn().mockResolvedValue(0),
    aggregate: vi.fn().mockResolvedValue([]),
  };
  const service = new ProgressService(
    progressModel as never,
    { aggregate: vi.fn() } as never,
    {
      accessibleProjectIds: vi.fn().mockResolvedValue(accessible),
      assertProjectAccess: vi.fn().mockResolvedValue({}),
    } as never,
    {} as never,
  );
  return { service, progressModel };
}

describe('#B6 suite — progression CLIENT', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('intersects the CLIENT scope with a requested project in list()', async () => {
    const { service, progressModel } = makeProgress([OWN_PROJECT]);

    await service.list(
      { projectId: OTHER_PROJECT.toString() } as never,
      actor('CLIENT', CLIENT_ID),
    );

    expect(progressModel.find.mock.calls[0]?.[0]).toMatchObject({ projectId: { $in: [] } });
  });

  it('keeps the requested project when it belongs to the CLIENT in list()', async () => {
    const { service, progressModel } = makeProgress([OWN_PROJECT]);

    await service.list({ projectId: OWN_PROJECT.toString() } as never, actor('CLIENT', CLIENT_ID));

    expect(progressModel.find.mock.calls[0]?.[0]).toMatchObject({
      projectId: { $in: [OWN_PROJECT] },
    });
  });

  it('intersects the CLIENT scope in stats()', async () => {
    const { service, progressModel } = makeProgress([OWN_PROJECT]);

    await service.stats(actor('CLIENT', CLIENT_ID), OTHER_PROJECT.toString());

    expect(firstMatch(progressModel.aggregate).projectId).toEqual({ $in: [] });
  });

  it('preserves the unrestricted filter for an internal role', async () => {
    const { service, progressModel } = makeProgress(null);

    await service.list({ projectId: OTHER_PROJECT.toString() } as never, actor('DIRECTOR'));

    expect(progressModel.find.mock.calls[0]?.[0]).toMatchObject({ projectId: OTHER_PROJECT });
  });
});

// ─── Project filter must never widen the CLIENT scope on list endpoints ────────

function makePagedModel() {
  const chain = {
    sort: vi.fn().mockReturnThis(),
    skip: vi.fn().mockReturnThis(),
    limit: vi.fn().mockReturnThis(),
    lean: vi.fn().mockReturnValue({ exec: vi.fn().mockResolvedValue([]) }),
  };
  const model = {
    find: vi.fn().mockReturnValue(chain),
    countDocuments: vi.fn().mockResolvedValue(0),
    aggregate: vi.fn().mockResolvedValue([]),
  };
  return { model, find: model.find };
}

function makeProjects(accessible: Types.ObjectId[] | null) {
  return {
    accessibleProjectIds: vi.fn().mockResolvedValue(accessible),
    assertProjectAccess: vi.fn().mockResolvedValue({}),
  };
}

interface ScopeCase {
  name: string;
  make: (accessible: Types.ObjectId[] | null) => {
    list: (query: { projectId?: string }, user: AuthenticatedUser) => Promise<unknown>;
    find: ReturnType<typeof vi.fn>;
  };
}

const scopeCases: ScopeCase[] = [
  {
    name: 'warehouses.list()',
    make: (accessible) => {
      const { model, find } = makePagedModel();
      const service = new WarehousesService(
        model as never,
        { aggregate: vi.fn().mockResolvedValue([]) } as never,
        makeProjects(accessible) as never,
      );
      return { list: (query, user) => service.list(query as never, user), find };
    },
  },
  {
    name: 'purchaseOrders.list()',
    make: (accessible) => {
      const { model, find } = makePagedModel();
      const service = new PurchaseOrdersService(
        model as never,
        {} as never,
        {} as never,
        {} as never,
        {} as never,
        {} as never,
        makeProjects(accessible) as never,
      );
      return { list: (query, user) => service.list(query as never, user), find };
    },
  },
  {
    name: 'deliveries.list()',
    make: (accessible) => {
      const { model, find } = makePagedModel();
      const service = new DeliveriesService(
        model as never,
        {} as never,
        {} as never,
        {} as never,
        {} as never,
        makeProjects(accessible) as never,
      );
      return { list: (query, user) => service.list(query as never, user), find };
    },
  },
  {
    name: 'incidents.list()',
    make: (accessible) => {
      const { model, find } = makePagedModel();
      const service = new IncidentsService(
        model as never,
        {} as never,
        makeProjects(accessible) as never,
      );
      return { list: (query, user) => service.list(query as never, user), find };
    },
  },
];

describe.each(scopeCases)('#B6 suite — $name', ({ make }) => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('intersects the CLIENT scope with a foreign projectId', async () => {
    const { list, find } = make([OWN_PROJECT]);

    await list({ projectId: OTHER_PROJECT.toString() }, actor('CLIENT', CLIENT_ID));

    expect(find.mock.calls[0]?.[0]).toMatchObject({ projectId: { $in: [] } });
  });

  it('keeps an owned projectId', async () => {
    const { list, find } = make([OWN_PROJECT]);

    await list({ projectId: OWN_PROJECT.toString() }, actor('CLIENT', CLIENT_ID));

    expect(find.mock.calls[0]?.[0]).toMatchObject({ projectId: { $in: [OWN_PROJECT] } });
  });

  it('still honours projectId for an internal role', async () => {
    const { list, find } = make(null);

    await list({ projectId: OTHER_PROJECT.toString() }, actor('DIRECTOR'));

    expect(find.mock.calls[0]?.[0]).toMatchObject({ projectId: OTHER_PROJECT });
  });
});

describe('#B6 suite — warehouses.findAll()', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  function makeWarehouses(accessible: Types.ObjectId[] | null) {
    const lean = vi.fn().mockResolvedValue([]);
    const find = vi.fn().mockReturnValue({ sort: vi.fn().mockReturnValue({ lean }) });
    const service = new WarehousesService(
      { find, countDocuments: vi.fn() } as never,
      { aggregate: vi.fn().mockResolvedValue([]) } as never,
      makeProjects(accessible) as never,
    );
    return { service, find };
  }

  it('intersects the CLIENT scope with a foreign projectId', async () => {
    const { service, find } = makeWarehouses([OWN_PROJECT]);

    await service.findAll(actor('CLIENT', CLIENT_ID), OTHER_PROJECT.toString());

    expect(find.mock.calls[0]?.[0]).toMatchObject({ projectId: { $in: [] } });
  });

  it('keeps an owned projectId', async () => {
    const { service, find } = makeWarehouses([OWN_PROJECT]);

    await service.findAll(actor('CLIENT', CLIENT_ID), OWN_PROJECT.toString());

    expect(find.mock.calls[0]?.[0]).toMatchObject({ projectId: { $in: [OWN_PROJECT] } });
  });
});

// ─── Portail client : lecture de sa propre fiche sans clients.read ──────────────

describe('#B6 suite — clientsController.findOne()', () => {
  const OTHER_CLIENT_ID = '507f1f77bcf86cd799439099';

  function makeController() {
    const findOne = vi.fn().mockResolvedValue({ id: CLIENT_ID });
    const controller = new ClientsController(
      { findOne } as never,
      { record: vi.fn() } as never,
    );
    return { controller, findOne };
  }

  it('lets a CLIENT read its own company without clients.read', async () => {
    const { controller, findOne } = makeController();

    await expect(controller.findOne(CLIENT_ID, actor('CLIENT', CLIENT_ID))).resolves.toMatchObject({
      id: CLIENT_ID,
    });
    expect(findOne).toHaveBeenCalledWith(CLIENT_ID);
  });

  it('refuses a CLIENT reading another company', async () => {
    const { controller, findOne } = makeController();

    await expect(controller.findOne(OTHER_CLIENT_ID, actor('CLIENT', CLIENT_ID))).rejects.toBeInstanceOf(
      BusinessException,
    );
    expect(findOne).not.toHaveBeenCalled();
  });

  it('still lets an internal role with clients.read read any company', async () => {
    const { controller, findOne } = makeController();
    const internal = {
      ...actor('DIRECTOR'),
      permissions: ['clients.read'] as AuthenticatedUser['permissions'],
    };

    await expect(controller.findOne(OTHER_CLIENT_ID, internal)).resolves.toBeDefined();
    expect(findOne).toHaveBeenCalledWith(OTHER_CLIENT_ID);
  });
});
