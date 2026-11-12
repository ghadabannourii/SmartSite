import { Body, Controller, Get, Patch, Post } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { CurrentUser, Permissions } from '../../common/decorators/index.js';
import type { AuthenticatedUser } from '../../common/interfaces/authenticated-user.interface.js';
import { UpdatePlatformSettingsDto, UpdateUserPreferencesDto } from './dto/settings.dto.js';
import { SettingsService } from './settings.service.js';

@ApiTags('Settings')
@ApiBearerAuth()
@Controller('settings')
export class SettingsController {
  constructor(private readonly settings: SettingsService) {}

  @Get()
  @Permissions('settings.read')
  getPlatform() {
    return this.settings.getPlatformSettings();
  }

  @Patch()
  @Permissions('settings.update')
  updatePlatform(
    @Body() dto: UpdatePlatformSettingsDto,
    @CurrentUser() actor: AuthenticatedUser,
  ) {
    return this.settings.updatePlatformSettings(dto, actor);
  }

  @Get('preferences')
  getPreferences(@CurrentUser() user: AuthenticatedUser) {
    return this.settings.getPreferences(user.id);
  }

  @Patch('preferences')
  savePreferences(
    @CurrentUser() user: AuthenticatedUser,
    @Body() dto: UpdateUserPreferencesDto,
  ) {
    return this.settings.savePreferences(user.id, dto);
  }

  @Post('preferences/reset')
  resetPreferences(@CurrentUser() user: AuthenticatedUser) {
    return this.settings.resetPreferences(user.id);
  }
}
