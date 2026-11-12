import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';
import { AuditModule } from '../audit/audit.module.js';
import { INVENTORY_MODEL, InventorySchema } from '../inventory/schemas/inventory.schema.js';
import { ProjectsModule } from '../projects/projects.module.js';
import { WAREHOUSE_MODEL, WarehouseSchema } from './schemas/warehouse.schema.js';
import { WarehousesController } from './warehouses.controller.js';
import { WarehousesService } from './warehouses.service.js';

@Module({
  imports: [
    MongooseModule.forFeature([{ name: WAREHOUSE_MODEL, schema: WarehouseSchema }]),
    MongooseModule.forFeature([{ name: INVENTORY_MODEL, schema: InventorySchema }]),
    ProjectsModule,
    AuditModule,
  ],
  controllers: [WarehousesController],
  providers: [WarehousesService],
  exports: [WarehousesService],
})
export class WarehousesModule {}
