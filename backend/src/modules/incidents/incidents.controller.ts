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
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { CurrentUser, Permissions } from '../../common/decorators/index.js';
import type { AuthenticatedUser } from '../../common/interfaces/authenticated-user.interface.js';
import { ParseObjectIdPipe } from '../../common/pipes/parse-object-id.pipe.js';
import { AuditService } from '../audit/audit.service.js';
import {
  CreateCorrectiveActionDto,
  CreateIncidentDto,
  ListIncidentsQueryDto,
  TransitionIncidentDto,
  UpdateIncidentDto,
} from './dto/incidents.dto.js';
import { IncidentsService } from './incidents.service.js';

@ApiTags('Incidents & QHSE')
@ApiBearerAuth()
@Controller('incidents')
export class IncidentsController {
  constructor(
    private readonly incidents: IncidentsService,
    private readonly audit: AuditService,
  ) {}

  @Get('stats')
  @ApiOperation({ summary: 'Statistiques des incidents (par statut, gravité, projet)' })
  @Permissions('incidents.read')
  stats(@CurrentUser() user: AuthenticatedUser) {
    return this.incidents.stats(user);
  }

  @Get()
  @ApiOperation({ summary: 'Liste paginée des incidents avec filtres' })
  @Permissions('incidents.read')
  list(@Query() query: ListIncidentsQueryDto, @CurrentUser() user: AuthenticatedUser) {
    return this.incidents.list(query, user);
  }

  @Post()
  @ApiOperation({ summary: 'Déclarer un nouvel incident' })
  @Permissions('incidents.create')
  async create(
    @Body() dto: CreateIncidentDto,
    @CurrentUser() actor: AuthenticatedUser,
    @Ip() ip: string,
    @Headers('user-agent') userAgent?: string,
  ) {
    const incident = await this.incidents.create(dto, actor);
    await this.audit.record(
      {
        action: 'CREATE',
        module: 'Incidents',
        resourceId: String(incident.id),
        resourceType: 'Incident',
        description: `Déclaration de l'incident ${String(incident.reference)} — ${dto.severity.toUpperCase()}`,
        severity: dto.severity === 'critical' ? 'critical' : dto.severity === 'high' ? 'warning' : 'info',
        after: { title: dto.title, severity: dto.severity, category: dto.category },
        ipAddress: ip,
        userAgent,
      },
      actor,
    );
    return incident;
  }

  @Get(':id')
  @ApiOperation({ summary: "Détail d'un incident" })
  @Permissions('incidents.read')
  findOne(
    @Param('id', ParseObjectIdPipe) id: string,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.incidents.findOne(id, user);
  }

  @Patch(':id')
  @ApiOperation({ summary: 'Modifier un incident (hors transition de statut)' })
  @Permissions('incidents.update')
  async update(
    @Param('id', ParseObjectIdPipe) id: string,
    @Body() dto: UpdateIncidentDto,
    @CurrentUser() actor: AuthenticatedUser,
    @Ip() ip: string,
    @Headers('user-agent') userAgent?: string,
  ) {
    const incident = await this.incidents.update(id, dto, actor);
    await this.audit.record(
      {
        action: 'UPDATE',
        module: 'Incidents',
        resourceId: id,
        resourceType: 'Incident',
        description: `Mise à jour de l'incident ${String(incident.reference)}`,
        after: { ...dto },
        ipAddress: ip,
        userAgent,
      },
      actor,
    );
    return incident;
  }

  @Patch(':id/transition')
  @ApiOperation({ summary: 'Changer le statut (open → investigating → resolved → closed)' })
  @Permissions('incidents.update')
  async transition(
    @Param('id', ParseObjectIdPipe) id: string,
    @Body() dto: TransitionIncidentDto,
    @CurrentUser() actor: AuthenticatedUser,
    @Ip() ip: string,
    @Headers('user-agent') userAgent?: string,
  ) {
    const incident = await this.incidents.transition(id, dto, actor);
    await this.audit.record(
      {
        action: 'UPDATE',
        module: 'Incidents',
        resourceId: id,
        resourceType: 'Incident',
        description: `Transition de statut incident ${String(incident.reference)} → ${dto.status}`,
        severity: dto.status === 'closed' ? 'info' : 'warning',
        after: { status: dto.status },
        ipAddress: ip,
        userAgent,
      },
      actor,
    );
    return incident;
  }

  @Post(':id/corrective-actions')
  @ApiOperation({ summary: 'Ajouter une action corrective' })
  @Permissions('incidents.update')
  addCorrectiveAction(
    @Param('id', ParseObjectIdPipe) id: string,
    @Body() dto: CreateCorrectiveActionDto,
    @CurrentUser() actor: AuthenticatedUser,
  ) {
    return this.incidents.addCorrectiveAction(id, dto, actor);
  }

  @Patch(':id/corrective-actions/:actionId')
  @ApiOperation({ summary: 'Mettre à jour une action corrective' })
  @Permissions('incidents.update')
  updateCorrectiveAction(
    @Param('id', ParseObjectIdPipe) id: string,
    @Param('actionId', ParseObjectIdPipe) actionId: string,
    @Body() dto: CreateCorrectiveActionDto,
    @CurrentUser() actor: AuthenticatedUser,
  ) {
    return this.incidents.updateCorrectiveAction(id, actionId, dto, actor);
  }

  @Delete(':id')
  @ApiOperation({ summary: 'Suppression logique (uniquement incidents clôturés)' })
  @Permissions('incidents.delete')
  async remove(
    @Param('id', ParseObjectIdPipe) id: string,
    @CurrentUser() actor: AuthenticatedUser,
    @Ip() ip: string,
    @Headers('user-agent') userAgent?: string,
  ) {
    const result = await this.incidents.remove(id, actor);
    await this.audit.record(
      {
        action: 'DELETE',
        module: 'Incidents',
        resourceId: id,
        resourceType: 'Incident',
        description: `Archivage de l'incident ${id}`,
        severity: 'warning',
        ipAddress: ip,
        userAgent,
      },
      actor,
    );
    return result;
  }
}
