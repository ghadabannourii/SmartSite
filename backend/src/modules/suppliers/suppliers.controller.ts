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
  CreateSupplierDto,
  ListSuppliersQueryDto,
  NearbySuppliersQueryDto,
  UpdateSupplierDto,
} from './dto/suppliers.dto.js';
import { SuppliersService } from './suppliers.service.js';

@ApiTags('Suppliers')
@ApiBearerAuth()
@Controller('suppliers')
export class SuppliersController {
  constructor(
    private readonly suppliers: SuppliersService,
    private readonly audit: AuditService,
  ) {}

  @Get('stats')
  @Permissions('suppliers.read')
  stats() {
    return this.suppliers.stats();
  }

  @Get('all')
  @Permissions('suppliers.read')
  findAll() {
    return this.suppliers.findAll();
  }

  @Get('nearby')
  @Permissions('suppliers.read')
  nearby(@Query() query: NearbySuppliersQueryDto) {
    return this.suppliers.nearby(query);
  }

  @Get()
  @Permissions('suppliers.read')
  list(@Query() query: ListSuppliersQueryDto) {
    return this.suppliers.list(query);
  }

  @Post()
  @Permissions('suppliers.create')
  async create(
    @Body() dto: CreateSupplierDto,
    @CurrentUser() actor: AuthenticatedUser,
    @Ip() ip: string,
    @Headers('user-agent') userAgent?: string,
  ) {
    const supplier = await this.suppliers.create(dto, actor);
    await this.audit.record(
      {
        action: 'CREATE',
        module: 'Suppliers',
        resourceId: String(supplier.id),
        resourceType: 'Supplier',
        description: `Création du fournisseur ${dto.name}`,
        ipAddress: ip,
        userAgent,
      },
      actor,
    );
    return supplier;
  }

  @Get(':id')
  @Permissions('suppliers.read')
  findOne(@Param('id', ParseObjectIdPipe) id: string) {
    return this.suppliers.findOne(id);
  }

  @Patch(':id')
  @Permissions('suppliers.update')
  async update(
    @Param('id', ParseObjectIdPipe) id: string,
    @Body() dto: UpdateSupplierDto,
    @CurrentUser() actor: AuthenticatedUser,
    @Ip() ip: string,
    @Headers('user-agent') userAgent?: string,
  ) {
    const supplier = await this.suppliers.update(id, dto, actor);
    await this.audit.record(
      {
        action: 'UPDATE',
        module: 'Suppliers',
        resourceId: id,
        resourceType: 'Supplier',
        description: `Mise à jour du fournisseur ${id}`,
        after: { ...dto },
        ipAddress: ip,
        userAgent,
      },
      actor,
    );
    return supplier;
  }

  @Delete(':id')
  @Permissions('suppliers.delete')
  async remove(
    @Param('id', ParseObjectIdPipe) id: string,
    @CurrentUser() actor: AuthenticatedUser,
    @Ip() ip: string,
    @Headers('user-agent') userAgent?: string,
  ) {
    const result = await this.suppliers.remove(id, actor);
    await this.audit.record(
      {
        action: 'DELETE',
        module: 'Suppliers',
        resourceId: id,
        resourceType: 'Supplier',
        description: `Suppression logique du fournisseur ${id}`,
        severity: 'warning',
        ipAddress: ip,
        userAgent,
      },
      actor,
    );
    return result;
  }
}
