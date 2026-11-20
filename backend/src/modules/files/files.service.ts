import { createReadStream, existsSync } from 'node:fs';
import { mkdir, unlink } from 'node:fs/promises';
import path from 'node:path';
import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  Logger,
  NotFoundException,
  StreamableFile,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { InjectModel } from '@nestjs/mongoose';
import { randomUUID } from 'crypto';
import { type Response } from 'express';
import { Types, type Model, type QueryFilter } from 'mongoose';
import { paginate } from '../../common/dto/pagination.dto.js';
import { serialize } from '../../common/utils/serialize.util.js';
import type { AuthenticatedUser } from '../../common/interfaces/authenticated-user.interface.js';
import { ProjectsService } from '../projects/projects.service.js';
import type { FileUploadQueryDto, ListFilesQueryDto } from './dto/files.dto.js';
import {
  ALLOWED_EXTENSIONS,
  ALLOWED_MIME_TYPES,
  FILE_MODEL,
  type UploadedFile,
} from './schemas/file.schema.js';

@Injectable()
export class FilesService {
  private readonly logger = new Logger(FilesService.name);
  private readonly localDir: string;
  private readonly maxSizeBytes: number;
  private readonly driver: 'local' | 's3';

  constructor(
    @InjectModel(FILE_MODEL) private readonly fileModel: Model<UploadedFile>,
    private readonly config: ConfigService,
    private readonly projectsService: ProjectsService,
  ) {
    this.driver = (this.config.get<string>('storage.driver') ?? 'local') as 'local' | 's3';
    this.localDir = this.config.get<string>('storage.localDir') ?? 'var/uploads';
    this.maxSizeBytes =
      (this.config.get<number>('storage.maxUploadMb') ?? 10) * 1024 * 1024;
  }

  // ─── Upload ──────────────────────────────────────────────────────────────────

  async upload(
    file: Express.Multer.File,
    query: FileUploadQueryDto,
    actor: AuthenticatedUser,
  ) {
    this.assertWritableActor(actor);
    this.validateFile(file);

    if (query.projectId) {
      await this.projectsService.assertProjectAccess(actor, query.projectId);
    }

    const ext = path.extname(file.originalname).toLowerCase();
    const storedName = `${randomUUID()}${ext}`;

    let storagePath: string;
    if (this.driver === 'local') {
      storagePath = await this.saveLocal(file, storedName);
    } else {
      // S3 abstraction — extend here when S3 credentials are configured
      throw new BadRequestException('S3 storage driver not yet configured.');
    }

    const doc = await this.fileModel.create({
      originalName: file.originalname.trim().slice(0, 255),
      storedName,
      mimeType: file.mimetype,
      size: file.size,
      storageDriver: this.driver,
      storagePath,
      entityType: query.entityType ?? 'general',
      entityId: query.entityId ? new Types.ObjectId(query.entityId) : undefined,
      projectId: query.projectId ? new Types.ObjectId(query.projectId) : undefined,
      uploadedById: new Types.ObjectId(actor.id),
      description: query.description,
      isPublic: query.isPublic ?? false,
    });

    return serialize(doc.toObject());
  }

  // ─── List ────────────────────────────────────────────────────────────────────

  async list(query: ListFilesQueryDto, actor: AuthenticatedUser) {
    const filter: QueryFilter<UploadedFile> = { deletedAt: null };

    if (query.entityType) filter.entityType = query.entityType;
    if (query.entityId) filter.entityId = new Types.ObjectId(query.entityId);

    if (query.projectId) {
      await this.projectsService.assertProjectAccess(actor, query.projectId);
      filter.projectId = new Types.ObjectId(query.projectId);
    } else if (actor.role === 'CLIENT') {
      // CLIENT can only see files from their own projects
      const ids = await this.projectsService.accessibleProjectIds(actor);
      if (!ids) {
        filter.projectId = { $exists: true };
      } else if (ids.length === 0) {
        return { data: [], meta: this.emptyMeta(query) };
      } else {
        filter.projectId = { $in: ids };
      }
    }

    return paginate(this.fileModel, filter, query, {
      sort: { createdAt: -1 },
      allowedSortFields: ['createdAt', 'originalName', 'size', 'mimeType'],
      transform: (doc) => this.toApi(doc),
    });
  }

  // ─── Metadata ────────────────────────────────────────────────────────────────

  async findOne(id: string, actor: AuthenticatedUser) {
    const doc = await this.fileModel.findOne({ _id: id, deletedAt: null }).lean();
    if (!doc) throw new NotFoundException('Fichier introuvable.');
    await this.assertAccess(actor, doc);
    return this.toApi(doc);
  }

  // ─── Download ────────────────────────────────────────────────────────────────

  async download(id: string, actor: AuthenticatedUser, res: Response): Promise<StreamableFile> {
    const doc = await this.fileModel.findOne({ _id: id, deletedAt: null }).lean();
    if (!doc) throw new NotFoundException('Fichier introuvable.');
    await this.assertAccess(actor, doc);

    if (doc.storageDriver !== 'local') {
      throw new BadRequestException('S3 download not yet configured.');
    }

    const absPath = path.resolve(doc.storagePath);
    if (!existsSync(absPath)) {
      throw new NotFoundException('Fichier physique introuvable.');
    }

    // Security: ensure the resolved path stays inside the uploads directory
    const uploadsRoot = path.resolve(this.localDir);
    if (!absPath.startsWith(uploadsRoot + path.sep)) {
      this.logger.warn(`Path traversal attempt blocked: ${absPath}`);
      throw new ForbiddenException('Chemin de fichier non autorisé.');
    }

    res.set({
      'Content-Type': doc.mimeType,
      'Content-Disposition': `attachment; filename="${encodeURIComponent(doc.originalName)}"`,
      'Content-Length': doc.size.toString(),
      'Cache-Control': 'private, no-cache',
    });

    return new StreamableFile(createReadStream(absPath));
  }

  // ─── Delete (logical) ────────────────────────────────────────────────────────

  async remove(id: string, actor: AuthenticatedUser) {
    this.assertWritableActor(actor);
    const doc = await this.fileModel.findOne({ _id: id, deletedAt: null }).lean();
    if (!doc) throw new NotFoundException('Fichier introuvable.');
    await this.assertAccess(actor, doc);

    await this.fileModel.updateOne(
      { _id: id },
      { $set: { deletedAt: new Date() } },
    );
    return { id, deleted: true };
  }

  // ─── Private ─────────────────────────────────────────────────────────────────

  /**
   * Defense in depth: `projects.read` is deliberately kept on read routes for
   * the client portal, so write routes must reject CLIENT independently of the
   * permission resolver (including permission overrides stored in MongoDB).
   */
  private assertWritableActor(actor: AuthenticatedUser): void {
    if (actor.role === 'CLIENT') {
      throw new ForbiddenException("Vous n'avez pas le droit de modifier des fichiers.");
    }
  }

  private validateFile(file: Express.Multer.File): void {
    if (file.size > this.maxSizeBytes) {
      throw new BadRequestException(
        `La taille du fichier dépasse la limite de ${this.config.get<number>('storage.maxUploadMb') ?? 10} Mo.`,
      );
    }
    if (!ALLOWED_MIME_TYPES.has(file.mimetype)) {
      throw new BadRequestException(`Type MIME non autorisé : ${file.mimetype}.`);
    }
    const ext = path.extname(file.originalname).toLowerCase();
    if (!ALLOWED_EXTENSIONS.has(ext)) {
      throw new BadRequestException(`Extension de fichier non autorisée : ${ext}.`);
    }
    // Prevent double extensions (e.g. file.pdf.exe)
    const basename = path.basename(file.originalname, ext);
    if (ALLOWED_EXTENSIONS.has(path.extname(basename).toLowerCase())) {
      throw new BadRequestException('Nom de fichier suspect détecté.');
    }
  }

  private async saveLocal(file: Express.Multer.File, storedName: string): Promise<string> {
    const dest = path.resolve(this.localDir);
    await mkdir(dest, { recursive: true });
    const absPath = path.join(dest, storedName);
    await import('node:fs/promises').then(({ writeFile }) => writeFile(absPath, file.buffer));
    return absPath;
  }

  /** Resource-level auth: uploader, project member, or admin can access. */
  private async assertAccess(actor: AuthenticatedUser, doc: UploadedFile): Promise<void> {
    // Public files are readable by anyone authenticated
    if ((doc as unknown as Record<string, unknown>).isPublic) return;

    // Owner can always access their own file
    if (doc.uploadedById.toString() === actor.id) return;

    // Admin / internal roles can access anything
    if (!['CLIENT'].includes(actor.role)) return;

    // Client: must own the project this file belongs to
    if (doc.projectId) {
      try {
        await this.projectsService.assertProjectAccess(actor, doc.projectId.toString());
        return;
      } catch {
        // fall through to forbidden
      }
    }

    throw new ForbiddenException("Vous n'avez pas accès à ce fichier.");
  }

  private toApi(doc: unknown): Record<string, unknown> {
    const view = serialize<Record<string, unknown>>(doc);
    // Never expose the internal filesystem path
    delete view.storagePath;
    return view;
  }

  private emptyMeta(query: ListFilesQueryDto) {
    const limit = query.limit ?? query.pageSize ?? 20;
    return { page: query.page ?? 1, limit, pageSize: limit, total: 0, totalPages: 0 };
  }
}
