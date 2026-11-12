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
import {
  CreateWarehouseDto,
  ListWarehousesQueryDto,
  UpdateWarehouseDto,
} from './dto/warehouses.dto.js';
import { WarehousesService } from './warehouses.service.js';

@ApiTags('Warehouses')
@ApiBearerAuth()
@Controller('warehouses')
export class WarehousesController {
  constructor(
    private readonly warehouses: WarehousesService,
    private readonly audit: AuditService,
  ) {}

  @Get('stats')
  @Permissions('inventory.read')
  stats(@CurrentUser() actor: AuthenticatedUser) {
    return this.warehouses.stats(actor);
  }

  @Get('all')
  @Permissions('inventory.read')
  findAll(@CurrentUser() actor: AuthenticatedUser, @Query('projectId') projectId?: string) {
    return this.warehouses.findAll(actor, projectId);
  }

  @Get()
  @Permissions('inventory.read')
  list(@Query() query: ListWarehousesQueryDto, @CurrentUser() actor: AuthenticatedUser) {
    return this.warehouses.list(query, actor);
  }

  @Post()
  @Permissions('inventory.adjust')
  async create(
    @Body() dto: CreateWarehouseDto,
    @CurrentUser() actor: AuthenticatedUser,
    @Ip() ip: string,
    @Headers('user-agent') userAgent?: string,
  ) {
    const warehouse = await this.warehouses.create(dto, actor);
    await this.audit.record(
      {
        action: 'CREATE',
        module: 'Warehouses',
        resourceId: String(warehouse.id),
        resourceType: 'Warehouse',
        description: `Création de l'entrepôt ${dto.name}`,
        ipAddress: ip,
        userAgent,
      },
      actor,
    );
    return warehouse;
  }

  @Get(':id')
  @Permissions('inventory.read')
  findOne(@Param('id', ParseObjectIdPipe) id: string, @CurrentUser() actor: AuthenticatedUser) {
    return this.warehouses.findOne(id, actor);
  }

  @Patch(':id')
  @Permissions('inventory.adjust')
  async update(
    @Param('id', ParseObjectIdPipe) id: string,
    @Body() dto: UpdateWarehouseDto,
    @CurrentUser() actor: AuthenticatedUser,
    @Ip() ip: string,
    @Headers('user-agent') userAgent?: string,
  ) {
    const warehouse = await this.warehouses.update(id, dto, actor);
    await this.audit.record(
      {
        action: 'UPDATE',
        module: 'Warehouses',
        resourceId: id,
        resourceType: 'Warehouse',
        description: `Mise à jour de l'entrepôt ${id}`,
        after: { ...dto },
        ipAddress: ip,
        userAgent,
      },
      actor,
    );
    return warehouse;
  }

  @Delete(':id')
  @Permissions('inventory.adjust')
  async remove(
    @Param('id', ParseObjectIdPipe) id: string,
    @CurrentUser() actor: AuthenticatedUser,
    @Ip() ip: string,
    @Headers('user-agent') userAgent?: string,
  ) {
    const result = await this.warehouses.remove(id, actor);
    await this.audit.record(
      {
        action: 'DELETE',
        module: 'Warehouses',
        resourceId: id,
        resourceType: 'Warehouse',
        description: `Suppression logique de l'entrepôt ${id}`,
        severity: 'warning',
        ipAddress: ip,
        userAgent,
      },
      actor,
    );
    return result;
  }
}
