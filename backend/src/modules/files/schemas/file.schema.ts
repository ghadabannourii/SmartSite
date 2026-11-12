import { Schema, type HydratedDocument, type Types } from 'mongoose';

export const FILE_MODEL = 'File';

export const FILE_ENTITY_TYPES = [
  'project',
  'incident',
  'delivery',
  'purchase_order',
  'material_request',
  'task',
  'progress',
  'general',
] as const;

export type FileEntityType = (typeof FILE_ENTITY_TYPES)[number];

export const ALLOWED_MIME_TYPES: ReadonlySet<string> = new Set([
  // Images
  'image/jpeg',
  'image/png',
  'image/gif',
  'image/webp',
  'image/svg+xml',
  // Documents
  'application/pdf',
  'application/msword',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  'application/vnd.ms-excel',
  'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  'application/vnd.ms-powerpoint',
  'application/vnd.openxmlformats-officedocument.presentationml.presentation',
  // Text
  'text/plain',
  'text/csv',
  // Archives
  'application/zip',
  'application/x-rar-compressed',
]);

export const ALLOWED_EXTENSIONS: ReadonlySet<string> = new Set([
  '.jpg', '.jpeg', '.png', '.gif', '.webp', '.svg',
  '.pdf', '.doc', '.docx', '.xls', '.xlsx', '.ppt', '.pptx',
  '.txt', '.csv', '.zip', '.rar',
]);

export interface UploadedFile {
  originalName: string;
  storedName: string;      // randomised UUID filename
  mimeType: string;
  size: number;            // bytes
  storageDriver: 'local' | 's3';
  storagePath: string;     // relative path (local) or S3 key
  entityType: FileEntityType;
  entityId?: Types.ObjectId;
  projectId?: Types.ObjectId;
  uploadedById: Types.ObjectId;
  description?: string;
  isPublic: boolean;
  deletedAt?: Date;
  createdAt: Date;
  updatedAt: Date;
}

export type UploadedFileDocument = HydratedDocument<UploadedFile>;

export const FileSchema = new Schema<UploadedFile>(
  {
    originalName: { type: String, required: true, trim: true, maxlength: 255 },
    storedName: { type: String, required: true, trim: true, maxlength: 255 },
    mimeType: { type: String, required: true, maxlength: 128 },
    size: { type: Number, required: true, min: 1 },
    storageDriver: { type: String, enum: ['local', 's3'], required: true },
    storagePath: { type: String, required: true, maxlength: 1000 },
    entityType: { type: String, enum: FILE_ENTITY_TYPES, required: true, index: true },
    entityId: { type: Schema.Types.ObjectId, index: true },
    projectId: { type: Schema.Types.ObjectId, ref: 'Project', index: true },
    uploadedById: { type: Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    description: { type: String, trim: true, maxlength: 1000 },
    isPublic: { type: Boolean, default: false },
    deletedAt: { type: Date },
  },
  { timestamps: true, collection: 'files', versionKey: false },
);

FileSchema.index({ entityType: 1, entityId: 1, deletedAt: 1 });
FileSchema.index({ projectId: 1, deletedAt: 1 });
FileSchema.index({ uploadedById: 1, createdAt: -1 });
