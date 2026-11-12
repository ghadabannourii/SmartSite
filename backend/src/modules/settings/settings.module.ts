import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';
import { SettingsController } from './settings.controller.js';
import { SettingsService } from './settings.service.js';
import {
  PLATFORM_SETTINGS_MODEL,
  PlatformSettingsSchema,
} from './schemas/platform-settings.schema.js';
import {
  USER_PREFERENCE_MODEL,
  UserPreferenceSchema,
} from './schemas/user-preference.schema.js';

@Module({
  imports: [
    MongooseModule.forFeature([
      { name: PLATFORM_SETTINGS_MODEL, schema: PlatformSettingsSchema },
      { name: USER_PREFERENCE_MODEL, schema: UserPreferenceSchema },
    ]),
  ],
  controllers: [SettingsController],
  providers: [SettingsService],
  exports: [SettingsService],
})
export class SettingsModule {}
