import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';
import { AuditModule } from '../audit/audit.module.js';
import { INVENTORY_MODEL, InventorySchema } from '../inventory/schemas/inventory.schema.js';
import { MATERIAL_MODEL, MaterialSchema } from '../materials/schemas/material.schema.js';
import { ProjectsModule } from '../projects/projects.module.js';
import { WAREHOUSE_MODEL, WarehouseSchema } from '../warehouses/schemas/warehouse.schema.js';
import {
  STOCK_MOVEMENT_MODEL,
  StockMovementSchema,
} from './schemas/stock-movement.schema.js';
import { StockMovementsController } from './stock-movements.controller.js';
import { StockMovementsService } from './stock-movements.service.js';

@Module({
  imports: [
    MongooseModule.forFeature([{ name: STOCK_MOVEMENT_MODEL, schema: StockMovementSchema }]),
    MongooseModule.forFeature([{ name: MATERIAL_MODEL, schema: MaterialSchema }]),
    MongooseModule.forFeature([{ name: INVENTORY_MODEL, schema: InventorySchema }]),
    MongooseModule.forFeature([{ name: WAREHOUSE_MODEL, schema: WarehouseSchema }]),
    ProjectsModule,
    AuditModule,
  ],
  controllers: [StockMovementsController],
  providers: [StockMovementsService],
  exports: [StockMovementsService],
})
export class StockMovementsModule {}
