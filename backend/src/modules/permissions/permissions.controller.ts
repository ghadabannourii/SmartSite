import { Body, Controller, Delete, Get, Param, Put } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import {
  CurrentUser,
  Permissions,
} from '../../common/decorators/index.js';
import { ParseObjectIdPipe } from '../../common/pipes/parse-object-id.pipe.js';
import type { AuthenticatedUser } from '../../common/interfaces/authenticated-user.interface.js';
import { SetUserOverrideDto } from './dto/permissions.dto.js';
import { PermissionsService } from './permissions.service.js';

@ApiTags('Permissions')
@ApiBearerAuth()
@Controller('permissions')
export class PermissionsController {
  constructor(private readonly permissionsService: PermissionsService) {}

  @Get()
  @Permissions('permissions.read')
  async overview() {
    const [catalog, matrix] = await Promise.all([
      this.permissionsService.catalog(),
      this.permissionsService.matrix(),
    ]);
    return { ...catalog, matrix };
  }

  @Get('catalog')
  @Permissions('permissions.read')
  catalog() {
    return this.permissionsService.catalog();
  }

  @Get('matrix')
  @Permissions('permissions.read')
  matrix() {
    return this.permissionsService.matrix();
  }

  /** Every authenticated user may read their own effective permissions. */
  @Get('me')
  async me(@CurrentUser() user: AuthenticatedUser) {
    return this.permissionsService.resolve(user.id, user.role);
  }

  @Get('roles-with/:permission')
  @Permissions('permissions.read')
  rolesWith(@Param('permission') permission: string) {
    return this.permissionsService.rolesWith(permission);
  }

  @Get('overrides')
  @Permissions('permissions.read')
  overrides() {
    return this.permissionsService.listOverrides();
  }

  @Get('overrides/:userId')
  @Permissions('permissions.read')
  override(@Param('userId', ParseObjectIdPipe) userId: string) {
    return this.permissionsService.overrideFor(userId);
  }

  @Put('overrides/:userId')
  @Permissions('permissions.update')
  setOverride(
    @Param('userId', ParseObjectIdPipe) userId: string,
    @Body() dto: SetUserOverrideDto,
    @CurrentUser('id') actorId: string,
  ) {
    return this.permissionsService.setOverride(userId, dto.granted, dto.revoked, actorId);
  }

  @Delete('overrides/:userId')
  @Permissions('permissions.update')
  async clearOverride(@Param('userId', ParseObjectIdPipe) userId: string) {
    await this.permissionsService.clearOverride(userId);
    return { cleared: true };
  }
}
