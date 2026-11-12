import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';
import { AuditModule } from '../audit/audit.module.js';
import { ProjectsModule } from '../projects/projects.module.js';
import {
  PURCHASE_ORDER_MODEL,
  PurchaseOrderSchema,
} from '../purchase-orders/schemas/purchase-order.schema.js';
import { StockMovementsModule } from '../stock-movements/stock-movements.module.js';
import { WAREHOUSE_MODEL, WarehouseSchema } from '../warehouses/schemas/warehouse.schema.js';
import { DeliveriesController } from './deliveries.controller.js';
import { DeliveriesService } from './deliveries.service.js';
import { DELIVERY_MODEL, DeliverySchema } from './schemas/delivery.schema.js';

@Module({
  imports: [
    MongooseModule.forFeature([{ name: DELIVERY_MODEL, schema: DeliverySchema }]),
    MongooseModule.forFeature([
      { name: PURCHASE_ORDER_MODEL, schema: PurchaseOrderSchema },
    ]),
    MongooseModule.forFeature([{ name: WAREHOUSE_MODEL, schema: WarehouseSchema }]),
    StockMovementsModule,
    ProjectsModule,
    AuditModule,
  ],
  controllers: [DeliveriesController],
  providers: [DeliveriesService],
  exports: [DeliveriesService],
})
export class DeliveriesModule {}
