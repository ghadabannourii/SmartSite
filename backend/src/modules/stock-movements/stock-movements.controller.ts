import { Body, Controller, Get, Headers, Ip, Param, Post, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import {
  CurrentUser,
  Permissions,
  RequireAnyPermissions,
} from '../../common/decorators/index.js';
import type { AuthenticatedUser } from '../../common/interfaces/authenticated-user.interface.js';
import { ParseObjectIdPipe } from '../../common/pipes/parse-object-id.pipe.js';
import { AuditService } from '../audit/audit.service.js';
import {
  CreateStockMovementDto,
  ListStockMovementsQueryDto,
} from './dto/stock-movements.dto.js';
import { StockMovementsService } from './stock-movements.service.js';

@ApiTags('Stock movements')
@ApiBearerAuth()
@Controller('stock-movements')
export class StockMovementsController {
  constructor(
    private readonly movements: StockMovementsService,
    private readonly audit: AuditService,
  ) {}

  @Get('stats')
  @RequireAnyPermissions('materials.read', 'inventory.read')
  stats(@CurrentUser() actor: AuthenticatedUser) {
    return this.movements.stats(actor);
  }

  @Get()
  @RequireAnyPermissions('materials.read', 'inventory.read')
  list(@Query() query: ListStockMovementsQueryDto, @CurrentUser() actor: AuthenticatedUser) {
    return this.movements.list(query, actor);
  }

  @Post()
  @RequireAnyPermissions(
    'materials.receive',
    'materials.transfer',
    'materials.update',
    'inventory.adjust',
  )
  async record(
    @Body() dto: CreateStockMovementDto,
    @CurrentUser() actor: AuthenticatedUser,
    @Ip() ip: string,
    @Headers('user-agent') userAgent?: string,
  ) {
    const movement = await this.movements.record(dto, actor);
    await this.audit.record(
      {
        action: 'UPDATE',
        module: 'Stock',
        resourceId: String(movement.id),
        resourceType: 'StockMovement',
        description: `Mouvement ${dto.movementType} de ${dto.quantity} (${dto.reason})`,
        after: {
          materialId: dto.materialId,
          warehouseId: dto.warehouseId,
          movementType: dto.movementType,
          quantity: dto.quantity,
        },
        severity: 'warning',
        ipAddress: ip,
        userAgent,
      },
      actor,
    );
    return movement;
  }

  @Get(':id')
  @RequireAnyPermissions('materials.read', 'inventory.read')
  findOne(@Param('id', ParseObjectIdPipe) id: string) {
    return this.movements.findOne(id);
  }
}
