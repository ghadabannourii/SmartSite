// ============================================================
// SmartSite AI – User preferences mock service
// One localStorage key (smartsite_user_preferences) holding a
// userId -> preferences map. Read by Settings (form) and by the
// Notifications page (muted categories, page size, quiet hours).
// ============================================================
import type { NotificationCategory } from '@/types';
import { sleep, storageGet, storageSet } from './storage.service';

export const PREFERENCES_KEY = 'user_preferences';

/** Notification topics that map 1:1 to a notification category. */
export type NotifTopicKey =
  | 'projectUpdates' | 'materialAlerts' | 'incidentAlerts'
  | 'procurementAlerts' | 'aiInsights' | 'systemUpdates';

export type NotificationToggleKey = 'emailNotifs' | 'pushNotifs' | NotifTopicKey;

export interface QuietHours {
  enabled: boolean;
  /** 24h "HH:MM" – window may cross midnight. */
  start: string;
  end: string;
}

export interface UserPreferences {
  userId: string;
  emailNotifs: boolean;
  pushNotifs: boolean;
  projectUpdates: boolean;
  materialAlerts: boolean;
  incidentAlerts: boolean;
  procurementAlerts: boolean;
  aiInsights: boolean;
  systemUpdates: boolean;
  quietHours: QuietHours;
  /** Notifications displayed per page. */
  pageSize: number;
  language: 'fr' | 'en' | 'ar';
  theme: 'dark' | 'light';
  updatedAt: string;
}

export const DEFAULT_PREFERENCES: Omit<UserPreferences, 'userId' | 'updatedAt'> = {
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
  language: 'fr',
  theme: 'dark',
};

export const PAGE_SIZE_OPTIONS = [10, 20, 50];

export const NOTIF_TOGGLE_LABELS: Record<NotificationToggleKey, string> = {
  emailNotifs: 'Notifications par email',
  pushNotifs: 'Notifications push',
  projectUpdates: 'Mises à jour des projets',
  materialAlerts: 'Alertes stock matériaux',
  incidentAlerts: 'Alertes incidents QHSE',
  procurementAlerts: 'Alertes achats & livraisons',
  aiInsights: 'Insights et prédictions IA',
  systemUpdates: 'Mises à jour système',
};

/** Only these categories can be muted; 'task' has no dedicated toggle. */
export const CATEGORY_TOGGLES: Partial<Record<NotificationCategory, NotifTopicKey>> = {
  project: 'projectUpdates',
  material: 'materialAlerts',
  procurement: 'procurementAlerts',
  incident: 'incidentAlerts',
  system: 'systemUpdates',
  ai: 'aiInsights',
};

export const MUTABLE_CATEGORIES = Object.keys(CATEGORY_TOGGLES) as NotificationCategory[];

type PreferencesMap = Record<string, UserPreferences>;

const readMap = (): PreferencesMap => storageGet<PreferencesMap>(PREFERENCES_KEY, {});
const writeMap = (map: PreferencesMap): void => storageSet(PREFERENCES_KEY, map);

/** Stored entry merged over the defaults so new fields never break old data. */
function hydrate(stored: UserPreferences | undefined, userId: string): UserPreferences {
  return {
    ...DEFAULT_PREFERENCES,
    ...stored,
    userId,
    quietHours: { ...DEFAULT_PREFERENCES.quietHours, ...stored?.quietHours },
    updatedAt: stored?.updatedAt ?? '',
  };
}

export function isCategoryMuted(prefs: UserPreferences | null, category: NotificationCategory): boolean {
  if (!prefs) return false;
  const key = CATEGORY_TOGGLES[category];
  return key ? !prefs[key] : false;
}

/** True when `at` falls inside the saved quiet-hours window (midnight crossing included). */
export function isWithinQuietHours(prefs: UserPreferences, at: Date = new Date()): boolean {
  if (!prefs.quietHours.enabled) return false;
  const toMinutes = (value: string) => {
    const [h, m] = value.split(':').map(Number);
    return (h || 0) * 60 + (m || 0);
  };
  const now = at.getHours() * 60 + at.getMinutes();
  const start = toMinutes(prefs.quietHours.start);
  const end = toMinutes(prefs.quietHours.end);
  return start <= end ? now >= start && now < end : now >= start || now < end;
}

export const settingsMockService = {
  async getPreferences(userId: string): Promise<UserPreferences> {
    await sleep(150);
    return hydrate(readMap()[userId], userId);
  },

  async savePreferences(userId: string, patch: Partial<UserPreferences>): Promise<UserPreferences> {
    await sleep(250);
    const map = readMap();
    const base = hydrate(map[userId], userId);
    const next: UserPreferences = {
      ...base,
      ...patch,
      userId,
      quietHours: { ...base.quietHours, ...patch.quietHours },
      updatedAt: new Date().toISOString(),
    };
    map[userId] = next;
    writeMap(map);
    return next;
  },

  /** No argument clears every stored preference – used by the demo reset. */
  resetToDefaults(userId?: string): void {
    if (userId) {
      const map = readMap();
      delete map[userId];
      writeMap(map);
      return;
    }
    writeMap({});
  },
};
