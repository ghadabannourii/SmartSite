import { Controller, Get, Param, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { Permissions } from '../../common/decorators/index.js';
import { ParseObjectIdPipe } from '../../common/pipes/parse-object-id.pipe.js';
import { ListInventoryQueryDto } from './dto/inventory.dto.js';
import { InventoryService } from './inventory.service.js';

@ApiTags('Inventory')
@ApiBearerAuth()
@Controller('inventory')
export class InventoryController {
  constructor(private readonly inventory: InventoryService) {}

  @Get('stats')
  @Permissions('inventory.read')
  stats() {
    return this.inventory.stats();
  }

  @Get('low-stock')
  @Permissions('inventory.read')
  lowStock() {
    return this.inventory.lowStock();
  }

  @Get('materials/:materialId')
  @Permissions('inventory.read')
  byMaterial(@Param('materialId', ParseObjectIdPipe) materialId: string) {
    return this.inventory.byMaterial(materialId);
  }

  @Get('warehouses/:warehouseId')
  @Permissions('inventory.read')
  byWarehouse(@Param('warehouseId', ParseObjectIdPipe) warehouseId: string) {
    return this.inventory.byWarehouse(warehouseId);
  }

  @Get()
  @Permissions('inventory.read')
  list(@Query() query: ListInventoryQueryDto) {
    return this.inventory.list(query);
  }

  @Get(':id')
  @Permissions('inventory.read')
  findOne(@Param('id', ParseObjectIdPipe) id: string) {
    return this.inventory.findOne(id);
  }
}
