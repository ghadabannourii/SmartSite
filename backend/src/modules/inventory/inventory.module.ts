import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';
import { MATERIAL_MODEL, MaterialSchema } from '../materials/schemas/material.schema.js';
import { InventoryController } from './inventory.controller.js';
import { InventoryService } from './inventory.service.js';
import { INVENTORY_MODEL, InventorySchema } from './schemas/inventory.schema.js';

@Module({
  imports: [
    MongooseModule.forFeature([{ name: INVENTORY_MODEL, schema: InventorySchema }]),
    MongooseModule.forFeature([{ name: MATERIAL_MODEL, schema: MaterialSchema }]),
  ],
  controllers: [InventoryController],
  providers: [InventoryService],
  exports: [InventoryService],
})
export class InventoryModule {}
