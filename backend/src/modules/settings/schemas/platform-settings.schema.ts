import { Schema, type HydratedDocument, type Types } from 'mongoose';

export const PLATFORM_SETTINGS_MODEL = 'PlatformSettings';

export interface PlatformSettings {
  key: string;
  companyName: string;
  companyEmail: string;
  companyPhone: string;
  companyAddress: string;
  currency: string;
  timezone: string;
  language: 'fr' | 'en' | 'ar';
  dateFormat: string;
  fiscalYearStartMonth: number;
  lowStockThresholdPercent: number;
  maintenanceMode: boolean;
  allowPublicRegistration: boolean;
  updatedBy?: Types.ObjectId;
  createdAt: Date;
  updatedAt: Date;
}

export type PlatformSettingsDocument = HydratedDocument<PlatformSettings>;

export const PlatformSettingsSchema = new Schema<PlatformSettings>(
  {
    key: { type: String, required: true, unique: true, default: 'platform' },
    companyName: { type: String, required: true, trim: true, maxlength: 160 },
    companyEmail: { type: String, required: true, lowercase: true, trim: true, maxlength: 160 },
    companyPhone: { type: String, trim: true, maxlength: 30, default: '' },
    companyAddress: { type: String, trim: true, maxlength: 300, default: '' },
    currency: { type: String, required: true, default: 'EUR', maxlength: 3 },
    timezone: { type: String, required: true, default: 'Europe/Paris', maxlength: 60 },
    language: { type: String, enum: ['fr', 'en', 'ar'], default: 'fr' },
    dateFormat: { type: String, default: 'DD/MM/YYYY', maxlength: 20 },
    fiscalYearStartMonth: { type: Number, default: 1, min: 1, max: 12 },
    lowStockThresholdPercent: { type: Number, default: 20, min: 0, max: 100 },
    maintenanceMode: { type: Boolean, default: false },
    allowPublicRegistration: { type: Boolean, default: true },
    updatedBy: { type: Schema.Types.ObjectId, ref: 'User' },
  },
  { timestamps: true, collection: 'platform_settings', versionKey: false },
);
