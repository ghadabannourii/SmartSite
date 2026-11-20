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
import { CurrentUser, Permissions, RequireAnyPermissions } from '../../common/decorators/index.js';
import type { AuthenticatedUser } from '../../common/interfaces/authenticated-user.interface.js';
import { ParseObjectIdPipe } from '../../common/pipes/parse-object-id.pipe.js';
import { AuditService } from '../audit/audit.service.js';
import {
  CreateMaterialRequestDto,
  ListMaterialRequestsQueryDto,
  MaterialRequestActionDto,
  MaterialRequestCancelActionDto,
  MaterialRequestRejectActionDto,
  TransitionMaterialRequestDto,
  UpdateMaterialRequestDto,
} from './dto/material-requests.dto.js';
import { MaterialRequestsService } from './material-requests.service.js';

@ApiTags('Material requests')
@ApiBearerAuth()
@Controller('material-requests')
export class MaterialRequestsController {
  constructor(
    private readonly requests: MaterialRequestsService,
    private readonly audit: AuditService,
  ) {}

  @Get('stats')
  @Permissions('materials.read')
  stats(@CurrentUser() actor: AuthenticatedUser) {
    return this.requests.stats(actor);
  }

  @Get()
  @Permissions('materials.read')
  list(@Query() query: ListMaterialRequestsQueryDto, @CurrentUser() actor: AuthenticatedUser) {
    return this.requests.list(query, actor);
  }

  @Post()
  @Permissions('materials.create')
  async create(
    @Body() dto: CreateMaterialRequestDto,
    @CurrentUser() actor: AuthenticatedUser,
    @Ip() ip: string,
    @Headers('user-agent') userAgent?: string,
  ) {
    const request = await this.requests.create(dto, actor);
    await this.audit.record(
      {
        action: 'CREATE',
        module: 'MaterialRequests',
        resourceId: String(request.id),
        resourceType: 'MaterialRequest',
        description: `Création de la demande ${String(request.reference)}`,
        ipAddress: ip,
        userAgent,
      },
      actor,
    );
    return request;
  }

  @Get(':id')
  @Permissions('materials.read')
  findOne(@Param('id', ParseObjectIdPipe) id: string, @CurrentUser() actor: AuthenticatedUser) {
    return this.requests.findOne(id, actor);
  }

  @Patch(':id')
  @Permissions('materials.update')
  async update(
    @Param('id', ParseObjectIdPipe) id: string,
    @Body() dto: UpdateMaterialRequestDto,
    @CurrentUser() actor: AuthenticatedUser,
    @Ip() ip: string,
    @Headers('user-agent') userAgent?: string,
  ) {
    const request = await this.requests.update(id, dto, actor);
    await this.audit.record(
      {
        action: 'UPDATE',
        module: 'MaterialRequests',
        resourceId: id,
        resourceType: 'MaterialRequest',
        description: `Mise à jour de la demande ${id}`,
        after: { ...dto },
        ipAddress: ip,
        userAgent,
      },
      actor,
    );
    return request;
  }

  @Patch(':id/transition')
  @RequireAnyPermissions('materials.update', 'materials.approve')
  async transition(
    @Param('id', ParseObjectIdPipe) id: string,
    @Body() dto: TransitionMaterialRequestDto,
    @CurrentUser() actor: AuthenticatedUser,
    @Ip() ip: string,
    @Headers('user-agent') userAgent?: string,
  ) {
    const request = await this.requests.transition(id, dto, actor);
    await this.audit.record(
      {
        action: dto.status === 'APPROVED' ? 'APPROVE' : dto.status === 'REJECTED' ? 'REJECT' : 'UPDATE',
        module: 'MaterialRequests',
        resourceId: id,
        resourceType: 'MaterialRequest',
        description: `Passage de la demande ${id} au statut ${dto.status}`,
        after: { status: dto.status, note: dto.note },
        severity: dto.status === 'REJECTED' ? 'warning' : 'info',
        ipAddress: ip,
        userAgent,
      },
      actor,
    );
    return request;
  }

  @Post(':id/submit')
  @Permissions('materials.update')
  submit(
    @Param('id', ParseObjectIdPipe) id: string,
    @CurrentUser() actor: AuthenticatedUser,
    @Body() body: MaterialRequestActionDto,
  ) {
    return this.requests.transition(id, { status: 'SUBMITTED', note: body?.note }, actor);
  }

  @Post(':id/approve')
  @Permissions('materials.approve')
  approve(
    @Param('id', ParseObjectIdPipe) id: string,
    @CurrentUser() actor: AuthenticatedUser,
    @Body() body: MaterialRequestActionDto,
  ) {
    return this.requests.transition(id, { status: 'APPROVED', note: body?.note }, actor);
  }

  @Post(':id/reject')
  @Permissions('materials.approve')
  reject(
    @Param('id', ParseObjectIdPipe) id: string,
    @CurrentUser() actor: AuthenticatedUser,
    @Body() body: MaterialRequestRejectActionDto,
  ) {
    return this.requests.transition(
      id,
      { status: 'REJECTED', rejectionReason: body?.rejectionReason, note: body?.note },
      actor,
    );
  }

  @Post(':id/cancel')
  @Permissions('materials.update')
  cancel(
    @Param('id', ParseObjectIdPipe) id: string,
    @CurrentUser() actor: AuthenticatedUser,
    @Body() body: MaterialRequestCancelActionDto,
  ) {
    return this.requests.transition(id, { status: 'CANCELLED', note: body?.reason }, actor);
  }

  @Delete(':id')
  @Permissions('materials.delete')
  async remove(
    @Param('id', ParseObjectIdPipe) id: string,
    @CurrentUser() actor: AuthenticatedUser,
    @Ip() ip: string,
    @Headers('user-agent') userAgent?: string,
  ) {
    const result = await this.requests.remove(id, actor);
    await this.audit.record(
      {
        action: 'DELETE',
        module: 'MaterialRequests',
        resourceId: id,
        resourceType: 'MaterialRequest',
        description: `Suppression logique de la demande ${id}`,
        severity: 'warning',
        ipAddress: ip,
        userAgent,
      },
      actor,
    );
    return result;
  }
}
