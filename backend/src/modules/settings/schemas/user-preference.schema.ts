import { Schema, type HydratedDocument, type Types } from 'mongoose';
import type { NotificationCategory } from '../../../common/constants/enums.js';

export const USER_PREFERENCE_MODEL = 'UserPreference';

export interface QuietHours {
  enabled: boolean;
  start: string;
  end: string;
}

export interface UserPreference {
  userId: Types.ObjectId;
  emailNotifs: boolean;
  pushNotifs: boolean;
  projectUpdates: boolean;
  materialAlerts: boolean;
  incidentAlerts: boolean;
  procurementAlerts: boolean;
  aiInsights: boolean;
  systemUpdates: boolean;
  quietHours: QuietHours;
  pageSize: number;
  language: 'fr' | 'en' | 'ar';
  theme: 'dark' | 'light';
  updatedAt: Date;
  createdAt: Date;
}

export type UserPreferenceDocument = HydratedDocument<UserPreference>;

export const DEFAULT_PREFERENCES = {
  emailNotifs: true,
  pushNotifs: true,
  projectUpdates: true,
  materialAlerts: true,
  incidentAlerts: true,
  procurementAlerts: false,
  aiInsights: true,
  systemUpdates: false,
  quietHours: { enabled: false, start: '22:00', end: '07:00' },
  pageSize: 20,
  language: 'fr' as const,
  theme: 'dark' as const,
};

/** Maps a notification category to the preference flag that can mute it. */
export const CATEGORY_PREFERENCE_KEYS: Partial<Record<NotificationCategory, keyof UserPreference>> = {
  project: 'projectUpdates',
  material: 'materialAlerts',
  procurement: 'procurementAlerts',
  incident: 'incidentAlerts',
  system: 'systemUpdates',
  ai: 'aiInsights',
};

export const UserPreferenceSchema = new Schema<UserPreference>(
  {
    userId: { type: Schema.Types.ObjectId, ref: 'User', required: true, unique: true },
    emailNotifs: { type: Boolean, default: DEFAULT_PREFERENCES.emailNotifs },
    pushNotifs: { type: Boolean, default: DEFAULT_PREFERENCES.pushNotifs },
    projectUpdates: { type: Boolean, default: DEFAULT_PREFERENCES.projectUpdates },
    materialAlerts: { type: Boolean, default: DEFAULT_PREFERENCES.materialAlerts },
    incidentAlerts: { type: Boolean, default: DEFAULT_PREFERENCES.incidentAlerts },
    procurementAlerts: { type: Boolean, default: DEFAULT_PREFERENCES.procurementAlerts },
    aiInsights: { type: Boolean, default: DEFAULT_PREFERENCES.aiInsights },
    systemUpdates: { type: Boolean, default: DEFAULT_PREFERENCES.systemUpdates },
    quietHours: {
      enabled: { type: Boolean, default: false },
      start: { type: String, default: '22:00', match: /^([01]\d|2[0-3]):[0-5]\d$/ },
      end: { type: String, default: '07:00', match: /^([01]\d|2[0-3]):[0-5]\d$/ },
    },
    pageSize: { type: Number, default: 20, enum: [10, 20, 50] },
    language: { type: String, enum: ['fr', 'en', 'ar'], default: 'fr' },
    theme: { type: String, enum: ['dark', 'light'], default: 'dark' },
  },
  { timestamps: true, collection: 'user_preferences', versionKey: false },
);
