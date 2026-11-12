import {
  Body,
  Controller,
  Delete,
  Get,
  Headers,
  Ip,
  Param,
  Patch,
  Post,
  Query,
} from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { CurrentUser, Permissions } from '../../common/decorators/index.js';
import { ParseObjectIdPipe } from '../../common/pipes/parse-object-id.pipe.js';
import type { AuthenticatedUser } from '../../common/interfaces/authenticated-user.interface.js';
import { AuditService } from '../audit/audit.service.js';
import { CreateUserDto, ListUsersQueryDto, UpdateUserDto } from './dto/users.dto.js';
import { UsersService } from './users.service.js';

@ApiTags('Users')
@ApiBearerAuth()
@Controller('users')
export class UsersController {
  constructor(
    private readonly usersService: UsersService,
    private readonly auditService: AuditService,
  ) {}

  @Get('stats')
  @Permissions('users.read')
  stats() {
    return this.usersService.stats();
  }

  @Get()
  @Permissions('users.read')
  list(@Query() query: ListUsersQueryDto) {
    return this.usersService.list(query);
  }

  @Get(':id')
  @Permissions('users.read')
  findOne(@Param('id', ParseObjectIdPipe) id: string) {
    return this.usersService.profile(id);
  }

  @Get(':id/permissions')
  @Permissions('permissions.read')
  permissions(@Param('id', ParseObjectIdPipe) id: string) {
    return this.usersService.effectiveForUser(id);
  }

  @Post()
  @Permissions('users.create')
  async create(
    @Body() dto: CreateUserDto,
    @CurrentUser() actor: AuthenticatedUser,
    @Ip() ip: string,
    @Headers('user-agent') userAgent?: string,
  ) {
    const user = await this.usersService.createByAdmin(dto, actor);
    await this.auditService.record(
      {
        action: 'CREATE',
        module: 'Users',
        resourceId: user.id,
        resourceType: 'User',
        description: `Création du compte ${user.email} (${user.role})`,
        severity: user.role === 'SUPER_ADMIN' ? 'critical' : 'info',
        after: { email: user.email, role: user.role, status: user.status },
        ipAddress: ip,
        userAgent,
      },
      actor,
    );
    return user;
  }

  @Patch(':id')
  @Permissions('users.update')
  async update(
    @Param('id', ParseObjectIdPipe) id: string,
    @Body() dto: UpdateUserDto,
    @CurrentUser() actor: AuthenticatedUser,
    @Ip() ip: string,
    @Headers('user-agent') userAgent?: string,
  ) {
    const user = await this.usersService.update(id, dto, actor);
    await this.auditService.record(
      {
        action: 'UPDATE',
        module: 'Users',
        resourceId: id,
        resourceType: 'User',
        description: `Mise à jour du compte ${user.email}`,
        severity: dto.role !== undefined || dto.status !== undefined ? 'warning' : 'info',
        after: { ...dto },
        ipAddress: ip,
        userAgent,
      },
      actor,
    );
    return user;
  }

  @Post(':id/toggle-status')
  @Permissions('users.update')
  async toggleStatus(
    @Param('id', ParseObjectIdPipe) id: string,
    @CurrentUser() actor: AuthenticatedUser,
    @Ip() ip: string,
    @Headers('user-agent') userAgent?: string,
  ) {
    const user = await this.usersService.toggleStatus(id, actor);
    await this.auditService.record(
      {
        action: 'UPDATE',
        module: 'Users',
        resourceId: id,
        resourceType: 'User',
        description: `Statut du compte ${user.email} changé en ${user.status}`,
        severity: 'warning',
        after: { status: user.status },
        ipAddress: ip,
        userAgent,
      },
      actor,
    );
    return user;
  }

  @Delete(':id')
  @Permissions('users.delete')
  async remove(
    @Param('id', ParseObjectIdPipe) id: string,
    @CurrentUser() actor: AuthenticatedUser,
    @Ip() ip: string,
    @Headers('user-agent') userAgent?: string,
  ) {
    const result = await this.usersService.remove(id, actor);
    await this.auditService.record(
      {
        action: 'DELETE',
        module: 'Users',
        resourceId: id,
        resourceType: 'User',
        description: `Suppression (logique) du compte ${id}`,
        severity: 'critical',
        ipAddress: ip,
        userAgent,
      },
      actor,
    );
    return result;
  }
}
