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
import type { AuthenticatedUser } from '../../common/interfaces/authenticated-user.interface.js';
import { ParseObjectIdPipe } from '../../common/pipes/parse-object-id.pipe.js';
import { AuditService } from '../audit/audit.service.js';
import { CreateTeamDto, ListTeamsQueryDto, UpdateTeamDto } from './dto/teams.dto.js';
import { TeamsService } from './teams.service.js';

@ApiTags('Teams')
@ApiBearerAuth()
@Controller('teams')
export class TeamsController {
  constructor(
    private readonly teams: TeamsService,
    private readonly audit: AuditService,
  ) {}

  @Get('stats')
  @Permissions('employees.read')
  stats(@CurrentUser() actor: AuthenticatedUser) {
    return this.teams.stats(actor);
  }

  @Get('all')
  @Permissions('employees.read')
  findAll(
    @CurrentUser() actor: AuthenticatedUser,
    @Query('projectId') projectId?: string,
  ) {
    return this.teams.findAll(actor, projectId);
  }

  @Get()
  @Permissions('employees.read')
  list(@Query() query: ListTeamsQueryDto, @CurrentUser() actor: AuthenticatedUser) {
    return this.teams.list(query, actor);
  }

  @Post()
  @Permissions('employees.create')
  async create(
    @Body() dto: CreateTeamDto,
    @CurrentUser() actor: AuthenticatedUser,
    @Ip() ip: string,
    @Headers('user-agent') userAgent?: string,
  ) {
    const team = await this.teams.create(dto, actor);
    await this.audit.record(
      {
        action: 'CREATE',
        module: 'Teams',
        resourceId: String(team.id),
        resourceType: 'Team',
        description: `Création de l'équipe ${dto.name}`,
        ipAddress: ip,
        userAgent,
      },
      actor,
    );
    return team;
  }

  @Get(':id')
  @Permissions('employees.read')
  findOne(@Param('id', ParseObjectIdPipe) id: string, @CurrentUser() actor: AuthenticatedUser) {
    return this.teams.findOne(id, actor);
  }

  @Patch(':id')
  @Permissions('employees.update')
  async update(
    @Param('id', ParseObjectIdPipe) id: string,
    @Body() dto: UpdateTeamDto,
    @CurrentUser() actor: AuthenticatedUser,
    @Ip() ip: string,
    @Headers('user-agent') userAgent?: string,
  ) {
    const team = await this.teams.update(id, dto, actor);
    await this.audit.record(
      {
        action: 'UPDATE',
        module: 'Teams',
        resourceId: id,
        resourceType: 'Team',
        description: `Mise à jour de l'équipe ${id}`,
        after: { ...dto },
        ipAddress: ip,
        userAgent,
      },
      actor,
    );
    return team;
  }

  @Delete(':id')
  @Permissions('employees.delete')
  async remove(
    @Param('id', ParseObjectIdPipe) id: string,
    @CurrentUser() actor: AuthenticatedUser,
    @Ip() ip: string,
    @Headers('user-agent') userAgent?: string,
  ) {
    const result = await this.teams.remove(id, actor);
    await this.audit.record(
      {
        action: 'DELETE',
        module: 'Teams',
        resourceId: id,
        resourceType: 'Team',
        description: `Suppression logique de l'équipe ${id}`,
        severity: 'warning',
        ipAddress: ip,
        userAgent,
      },
      actor,
    );
    return result;
  }
}
