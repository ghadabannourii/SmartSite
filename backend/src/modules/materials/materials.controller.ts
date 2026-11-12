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
  CreateMaterialDto,
  ListMaterialsQueryDto,
  UpdateMaterialDto,
} from './dto/materials.dto.js';
import { MaterialsService } from './materials.service.js';

@ApiTags('Materials')
@ApiBearerAuth()
@Controller('materials')
export class MaterialsController {
  constructor(
    private readonly materials: MaterialsService,
    private readonly audit: AuditService,
  ) {}

  @Get('stats')
  @Permissions('materials.read')
  stats() {
    return this.materials.stats();
  }

  @Get('all')
  @Permissions('materials.read')
  findAll() {
    return this.materials.findAll();
  }

  @Get('low-stock')
  @Permissions('materials.read')
  lowStock() {
    return this.materials.lowStock();
  }

  @Get()
  @Permissions('materials.read')
  list(@Query() query: ListMaterialsQueryDto) {
    return this.materials.list(query);
  }

  @Post()
  @Permissions('materials.create')
  async create(
    @Body() dto: CreateMaterialDto,
    @CurrentUser() actor: AuthenticatedUser,
    @Ip() ip: string,
    @Headers('user-agent') userAgent?: string,
  ) {
    const material = await this.materials.create(dto, actor);
    await this.audit.record(
      {
        action: 'CREATE',
        module: 'Materials',
        resourceId: String(material.id),
        resourceType: 'Material',
        description: `Création du matériau ${dto.name}`,
        ipAddress: ip,
        userAgent,
      },
      actor,
    );
    return material;
  }

  @Get(':id')
  @Permissions('materials.read')
  findOne(@Param('id', ParseObjectIdPipe) id: string) {
    return this.materials.findOne(id);
  }

  @Patch(':id')
  @Permissions('materials.update')
  async update(
    @Param('id', ParseObjectIdPipe) id: string,
    @Body() dto: UpdateMaterialDto,
    @CurrentUser() actor: AuthenticatedUser,
    @Ip() ip: string,
    @Headers('user-agent') userAgent?: string,
  ) {
    const material = await this.materials.update(id, dto, actor);
    await this.audit.record(
      {
        action: 'UPDATE',
        module: 'Materials',
        resourceId: id,
        resourceType: 'Material',
        description: `Mise à jour du matériau ${id}`,
        after: { ...dto },
        ipAddress: ip,
        userAgent,
      },
      actor,
    );
    return material;
  }

  @Delete(':id')
  @Permissions('materials.delete')
  async remove(
    @Param('id', ParseObjectIdPipe) id: string,
    @CurrentUser() actor: AuthenticatedUser,
    @Ip() ip: string,
    @Headers('user-agent') userAgent?: string,
  ) {
    const result = await this.materials.remove(id, actor);
    await this.audit.record(
      {
        action: 'DELETE',
        module: 'Materials',
        resourceId: id,
        resourceType: 'Material',
        description: `Suppression logique du matériau ${id}`,
        severity: 'warning',
        ipAddress: ip,
        userAgent,
      },
      actor,
    );
    return result;
  }
}
