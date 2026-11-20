// ============================================================
// SmartSite AI – User preferences facade (demo / NestJS API)
// ============================================================
// Demo keeps the localStorage-backed settingsMockService exactly as before.
// API mode uses the real /settings/preferences routes; the userId argument is
// retained for call-site compatibility but is only used to label the mapped
// result, never sent to the backend (the actor comes from the token).
// ============================================================
import { isApiMode } from '@/lib/auth-config';
import { settingsApiService } from './api/settings.api-service';
import { settingsMockService, type UserPreferences } from './mock/settings.mock-service';

export const settingsService = {
  getPreferences: (userId: string): Promise<UserPreferences> =>
    isApiMode()
      ? settingsApiService.getPreferences(userId)
      : settingsMockService.getPreferences(userId),

  savePreferences: (userId: string, patch: Partial<UserPreferences>): Promise<UserPreferences> =>
    isApiMode()
      ? settingsApiService.savePreferences(patch, userId)
      : settingsMockService.savePreferences(userId, patch),

  resetPreferences: (userId: string): Promise<UserPreferences> =>
    isApiMode()
      ? settingsApiService.resetPreferences(userId)
      : (settingsMockService.resetToDefaults(userId), settingsMockService.getPreferences(userId)),
};
