import { Injectable, Logger } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Types, type Model, type QueryFilter } from 'mongoose';
import type { PaginationQueryDto } from '../../common/dto/pagination.dto.js';
import { paginate, type PaginatedResponse } from '../../common/dto/pagination.dto.js';
import { serialize } from '../../common/utils/serialize.util.js';
import { escapeRegex } from '../../common/utils/query.util.js';
import {
  AUDIT_LOG_MODEL,
  type AuditLog,
  type AuditLogDocument,
} from './schemas/audit-log.schema.js';

export interface AuditActor {
  id?: string;
  email?: string;
}

export interface AuditEntry {
  action: string;
  module: string;
  description: string;
  resourceId?: string;
  resourceType?: string;
  severity?: 'info' | 'warning' | 'critical';
  before?: Record<string, unknown>;
  after?: Record<string, unknown>;
  ipAddress?: string;
  userAgent?: string;
}

export interface AuditQueryDto extends PaginationQueryDto {
  userId?: string;
  module?: string;
  action?: string;
  severity?: string;
  resourceType?: string;
  from?: string;
  to?: string;
}

@Injectable()
export class AuditService {
  private readonly logger = new Logger(AuditService.name);

  constructor(
    @InjectModel(AUDIT_LOG_MODEL) private readonly auditModel: Model<AuditLog>,
  ) {}

  /**
   * Fire-and-forget audit write. Auditing must never break the business
   * operation, but failures are logged loudly.
   */
  async record(entry: AuditEntry, actor?: AuditActor | null): Promise<void> {
    try {
      await this.auditModel.create({
        actorId: actor?.id && Types.ObjectId.isValid(actor.id) ? new Types.ObjectId(actor.id) : undefined,
        actorEmail: actor?.email,
        action: entry.action,
        module: entry.module,
        resourceId: entry.resourceId,
        resourceType: entry.resourceType,
        description: entry.description,
        ipAddress: entry.ipAddress ?? 'unknown',
        userAgent: entry.userAgent,
        before: entry.before,
        after: entry.after,
        severity: entry.severity ?? 'info',
        timestamp: new Date(),
      });
    } catch (error) {
      this.logger.error(
        `Audit write failed: ${entry.module}/${entry.action}`,
        error instanceof Error ? error.stack : String(error),
      );
    }
  }

  async list(query: AuditQueryDto): Promise<PaginatedResponse<unknown>> {
    const filter: QueryFilter<AuditLog> = {};

    if (query.userId) {
      if (Types.ObjectId.isValid(query.userId)) {
        filter.actorId = new Types.ObjectId(query.userId);
      } else {
        filter.actorId = { $in: [] };
      }
    }
    if (query.module) filter.module = query.module;
    if (query.action) filter.action = query.action;
    if (query.severity) filter.severity = query.severity;
    if (query.resourceType) filter.resourceType = query.resourceType;

    if (query.from || query.to) {
      const range: Record<string, Date> = {};
      if (query.from) range.$gte = new Date(query.from);
      if (query.to) {
        const to = new Date(query.to);
        to.setUTCHours(23, 59, 59, 999);
        range.$lte = to;
      }
      filter.timestamp = range;
    }

    if (query.search) {
      const regex = new RegExp(escapeRegex(query.search), 'i');
      filter.$or = [
        { description: regex },
        { module: regex },
        { resourceId: regex },
        { actorEmail: regex },
      ];
    }

    const result = await paginate(this.auditModel, filter, query, {
      sort: { timestamp: -1 },
      allowedSortFields: ['timestamp'],
      transform: (doc) => {
        const plain = serialize<Record<string, unknown>>(doc);
        // Compatibility aliases consumed by the existing React table.
        return {
          ...plain,
          userId: plain.actorId ?? null,
          createdAt: plain.timestamp,
        };
      },
    });
    return result;
  }

  async findOne(id: string): Promise<unknown> {
    const doc = await this.auditModel.findById(id).lean();
    return doc ? serialize(doc) : null;
  }

  async modules(): Promise<string[]> {
    const values = await this.auditModel.distinct('module');
    return (values as string[]).sort();
  }
}
