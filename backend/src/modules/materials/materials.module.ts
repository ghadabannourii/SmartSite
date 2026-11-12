import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';
import { AuditModule } from '../audit/audit.module.js';
import { INVENTORY_MODEL, InventorySchema } from '../inventory/schemas/inventory.schema.js';
import {
  STOCK_MOVEMENT_MODEL,
  StockMovementSchema,
} from '../stock-movements/schemas/stock-movement.schema.js';
import { MaterialsController } from './materials.controller.js';
import { MaterialsService } from './materials.service.js';
import { MATERIAL_MODEL, MaterialSchema } from './schemas/material.schema.js';

@Module({
  imports: [
    MongooseModule.forFeature([{ name: MATERIAL_MODEL, schema: MaterialSchema }]),
    MongooseModule.forFeature([{ name: INVENTORY_MODEL, schema: InventorySchema }]),
    MongooseModule.forFeature([{ name: STOCK_MOVEMENT_MODEL, schema: StockMovementSchema }]),
    AuditModule,
  ],
  controllers: [MaterialsController],
  providers: [MaterialsService],
  exports: [MaterialsService],
})
export class MaterialsModule {}
