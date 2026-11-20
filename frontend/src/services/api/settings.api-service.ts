// ============================================================
// SmartSite AI – NestJS user preferences adapter
// ============================================================
// Only the three real SettingsController routes are called:
// GET /settings/preferences, PATCH /settings/preferences and
// POST /settings/preferences/reset. Platform settings (GET/PATCH
// /settings) are a separate domain and are not touched here.
//
// The backend derives the userId from the token, so the caller's id is
// never sent. The demo `UserPreferences` shape maps 1:1 to
// UpdateUserPreferencesDto / UserPreference, except for `updatedAt`
// which is read-only and dropped from writes.
// ============================================================
import { apiRequest } from '@/lib/api';
import type { QuietHours, UserPreferences } from '@/services/mock/settings.mock-service';

const TIME = /^([01]\d|2[0-3]):[0-5]\d$/;
const PAGE_SIZES = [10, 20, 50];
const LANGUAGES = ['fr', 'en', 'ar'] as const;
const THEMES = ['dark', 'light'] as const;

const BOOL_FIELDS = [
  'emailNotifs', 'pushNotifs', 'projectUpdates', 'materialAlerts',
  'incidentAlerts', 'procurementAlerts', 'aiInsights', 'systemUpdates',
] as const;

function asBoolean(value: unknown, fallback: boolean): boolean {
  if (typeof value === 'boolean') return value;
  if (typeof value === 'string') {
    if (value === 'true') return true;
    if (value === 'false') return false;
  }
  return fallback;
}

function asDate(value: unknown): string {
  if (typeof value !== 'string' || value.trim() === '') return '';
  const parsed = new Date(value);
  return Number.isNaN(parsed.getTime()) ? '' : parsed.toISOString();
}

function asTime(value: unknown, fallback: string): string {
  return typeof value === 'string' && TIME.test(value) ? value : fallback;
}

/** Map a serialized backend preference document onto the frontend type. */
export function mapApiPreferences(raw: Record<string, unknown>, userId: string): UserPreferences {
  const quiet = (raw.quietHours ?? {}) as Record<string, unknown>;
  const pageSize = Number(raw.pageSize);
  const language = String(raw.language ?? 'fr');
  const theme = String(raw.theme ?? 'dark');

  const prefs = {} as UserPreferences;
  BOOL_FIELDS.forEach(field => {
    prefs[field] = asBoolean(raw[field], field === 'procurementAlerts' || field === 'systemUpdates' ? false : true);
  });

  return {
    ...prefs,
    userId,
    quietHours: {
      enabled: asBoolean(quiet.enabled, false),
      start: asTime(quiet.start, '22:00'),
      end: asTime(quiet.end, '07:00'),
    } as QuietHours,
    pageSize: PAGE_SIZES.includes(pageSize) ? pageSize : 20,
    language: LANGUAGES.includes(language as (typeof LANGUAGES)[number])
      ? language as UserPreferences['language'] : 'fr',
    theme: THEMES.includes(theme as (typeof THEMES)[number])
      ? theme as UserPreferences['theme'] : 'dark',
    updatedAt: asDate(raw.updatedAt),
  };
}

/** Whitelist exactly UpdateUserPreferencesDto; drop userId/updatedAt/unknowns. */
export function toPreferencesDto(patch: Partial<UserPreferences>): Record<string, unknown> {
  const dto: Record<string, unknown> = {};
  BOOL_FIELDS.forEach(field => {
    const value = patch[field];
    if (typeof value === 'boolean') dto[field] = value;
  });

  if (patch.quietHours) {
    const quiet = patch.quietHours;
    dto.quietHours = {
      enabled: asBoolean(quiet.enabled, false),
      start: asTime(quiet.start, '22:00'),
      end: asTime(quiet.end, '07:00'),
    };
  }
  if (patch.pageSize !== undefined) {
    if (!PAGE_SIZES.includes(patch.pageSize)) throw new Error('Taille de page invalide (10, 20 ou 50).');
    dto.pageSize = patch.pageSize;
  }
  if (patch.language !== undefined) {
    if (!LANGUAGES.includes(patch.language)) throw new Error('Langue invalide.');
    dto.language = patch.language;
  }
  if (patch.theme !== undefined) {
    if (!THEMES.includes(patch.theme)) throw new Error('Thème invalide.');
    dto.theme = patch.theme;
  }
  return dto;
}

export const settingsApiService = {
  /** `userId` is accepted for call-site symmetry but never sent: token wins. */
  async getPreferences(userId: string): Promise<UserPreferences> {
    const raw = await apiRequest<Record<string, unknown>>('/settings/preferences');
    return mapApiPreferences(raw, userId);
  },

  async savePreferences(patch: Partial<UserPreferences>, userId: string): Promise<UserPreferences> {
    const raw = await apiRequest<Record<string, unknown>>('/settings/preferences', {
      method: 'PATCH',
      body: toPreferencesDto(patch),
    });
    return mapApiPreferences(raw, userId);
  },

  async resetPreferences(userId: string): Promise<UserPreferences> {
    const raw = await apiRequest<Record<string, unknown>>('/settings/preferences/reset', {
      method: 'POST',
    });
    return mapApiPreferences(raw, userId);
  },
};
