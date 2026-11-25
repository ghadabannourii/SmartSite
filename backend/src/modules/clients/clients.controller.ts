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
import { BusinessException } from '../../common/exceptions/business.exception.js';
import { AuditService } from '../audit/audit.service.js';
import { ClientsService } from './clients.service.js';
import { CreateClientDto, ListClientsQueryDto, UpdateClientDto } from './dto/clients.dto.js';

@ApiTags('Clients')
@ApiBearerAuth()
@Controller('clients')
export class ClientsController {
  constructor(
    private readonly clients: ClientsService,
    private readonly audit: AuditService,
  ) {}

  @Get('stats')
  @Permissions('clients.read')
  stats() {
    return this.clients.stats();
  }

  @Get('all')
  @Permissions('clients.read')
  findAll() {
    return this.clients.findAll();
  }

  @Get()
  @Permissions('clients.read')
  list(@Query() query: ListClientsQueryDto) {
    return this.clients.list(query);
  }

  @Post()
  @Permissions('clients.create')
  async create(
    @Body() dto: CreateClientDto,
    @CurrentUser() actor: AuthenticatedUser,
    @Ip() ip: string,
    @Headers('user-agent') userAgent?: string,
  ) {
    const client = await this.clients.create(dto, actor);
    await this.audit.record(
      {
        action: 'CREATE',
        module: 'Clients',
        resourceId: String(client.id),
        resourceType: 'Client',
        description: `Création du client ${dto.companyName}`,
        ipAddress: ip,
        userAgent,
      },
      actor,
    );
    return client;
  }

  @Get(':id')
  async findOne(@Param('id', ParseObjectIdPipe) id: string, @CurrentUser() actor: AuthenticatedUser) {
    // A CLIENT may read its own company record for the portal without being
    // granted the global clients.read permission (which would expose every
    // client). All other reads still require clients.read.
    if (!actor.permissions.includes('clients.read') && actor.clientId !== id) {
      throw BusinessException.forbidden('Permission requise: clients.read');
    }
    return this.clients.findOne(id);
  }

  @Patch(':id')
  @Permissions('clients.update')
  async update(
    @Param('id', ParseObjectIdPipe) id: string,
    @Body() dto: UpdateClientDto,
    @CurrentUser() actor: AuthenticatedUser,
    @Ip() ip: string,
    @Headers('user-agent') userAgent?: string,
  ) {
    const client = await this.clients.update(id, dto, actor);
    await this.audit.record(
      {
        action: 'UPDATE',
        module: 'Clients',
        resourceId: id,
        resourceType: 'Client',
        description: `Mise à jour du client ${String(client.companyName ?? id)}`,
        after: { ...dto },
        ipAddress: ip,
        userAgent,
      },
      actor,
    );
    return client;
  }

  @Delete(':id')
  @Permissions('clients.delete')
  async remove(
    @Param('id', ParseObjectIdPipe) id: string,
    @CurrentUser() actor: AuthenticatedUser,
    @Ip() ip: string,
    @Headers('user-agent') userAgent?: string,
  ) {
    const result = await this.clients.remove(id, actor);
    await this.audit.record(
      {
        action: 'DELETE',
        module: 'Clients',
        resourceId: id,
        resourceType: 'Client',
        description: `Suppression logique du client ${id}`,
        severity: 'warning',
        ipAddress: ip,
        userAgent,
      },
      actor,
    );
    return result;
  }
}
