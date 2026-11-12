import { Injectable, Logger, type OnApplicationBootstrap } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Types, type Model } from 'mongoose';
import type { AuthenticatedUser } from '../../common/interfaces/authenticated-user.interface.js';
import { serialize } from '../../common/utils/serialize.util.js';
import type { UpdatePlatformSettingsDto, UpdateUserPreferencesDto } from './dto/settings.dto.js';
import {
  PLATFORM_SETTINGS_MODEL,
  type PlatformSettings,
} from './schemas/platform-settings.schema.js';
import {
  DEFAULT_PREFERENCES,
  USER_PREFERENCE_MODEL,
  type UserPreference,
} from './schemas/user-preference.schema.js';

const PLATFORM_DEFAULTS = {
  key: 'platform',
  companyName: 'SmartSite AI',
  companyEmail: 'contact@smartsite.ai',
  companyPhone: '',
  companyAddress: '',
  currency: 'EUR',
  timezone: 'Europe/Paris',
  language: 'fr' as const,
  dateFormat: 'DD/MM/YYYY',
  fiscalYearStartMonth: 1,
  lowStockThresholdPercent: 20,
  maintenanceMode: false,
  allowPublicRegistration: true,
};

@Injectable()
export class SettingsService implements OnApplicationBootstrap {
  private readonly logger = new Logger(SettingsService.name);

  constructor(
    @InjectModel(PLATFORM_SETTINGS_MODEL)
    private readonly settingsModel: Model<PlatformSettings>,
    @InjectModel(USER_PREFERENCE_MODEL)
    private readonly preferenceModel: Model<UserPreference>,
  ) {}

  async onApplicationBootstrap(): Promise<void> {
    await this.settingsModel.updateOne(
      { key: 'platform' },
      { $setOnInsert: PLATFORM_DEFAULTS },
      { upsert: true },
    );
    this.logger.log('Platform settings ready.');
  }

  async getPlatformSettings() {
    const settings =
      (await this.settingsModel.findOne({ key: 'platform' }).lean()) ??
      (await this.settingsModel.findOneAndUpdate(
        { key: 'platform' },
        { $setOnInsert: PLATFORM_DEFAULTS },
        { upsert: true, returnDocument: 'after' },
      ).lean());
    return serialize(settings);
  }

  async updatePlatformSettings(dto: UpdatePlatformSettingsDto, actor: AuthenticatedUser) {
    const settings = await this.settingsModel.findOneAndUpdate(
      { key: 'platform' },
      { $set: { ...dto, updatedBy: new Types.ObjectId(actor.id) } },
      { upsert: true, returnDocument: 'after', runValidators: true },
    ).lean();
    return serialize(settings);
  }

  async getPreferences(userId: string) {
    const stored = await this.preferenceModel.findOne({ userId }).lean();
    return this.hydrate(stored, userId);
  }

  async savePreferences(userId: string, dto: UpdateUserPreferencesDto) {
    const update: Record<string, unknown> = {};
    for (const [key, value] of Object.entries(dto)) {
      if (value === undefined) continue;
      if (key === 'quietHours' && value && typeof value === 'object') {
        const quiet = value as Record<string, unknown>;
        for (const [qKey, qValue] of Object.entries(quiet)) {
          if (qValue !== undefined) update[`quietHours.${qKey}`] = qValue;
        }
        continue;
      }
      update[key] = value;
    }

    const saved = await this.preferenceModel.findOneAndUpdate(
      { userId },
      { $set: update, $setOnInsert: { userId } },
      { upsert: true, returnDocument: 'after', runValidators: true },
    ).lean();
    return this.hydrate(saved, userId);
  }

  async resetPreferences(userId: string) {
    await this.preferenceModel.deleteOne({ userId });
    return this.getPreferences(userId);
  }

  private hydrate(stored: UserPreference | null, userId: string) {
    const base = {
      ...DEFAULT_PREFERENCES,
      ...(stored ?? {}),
      quietHours: {
        ...DEFAULT_PREFERENCES.quietHours,
        ...(stored?.quietHours ?? {}),
      },
      userId,
    };
    return serialize<Record<string, unknown>>(base);
  }
}
