import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';
import { AuditModule } from '../audit/audit.module.js';
import { DELIVERY_MODEL, DeliverySchema } from '../deliveries/schemas/delivery.schema.js';
import { MATERIAL_MODEL, MaterialSchema } from '../materials/schemas/material.schema.js';
import {
  MATERIAL_REQUEST_MODEL,
  MaterialRequestSchema,
} from '../material-requests/schemas/material-request.schema.js';
import { ProjectsModule } from '../projects/projects.module.js';
import { SUPPLIER_MODEL, SupplierSchema } from '../suppliers/schemas/supplier.schema.js';
import { PurchaseOrdersController } from './purchase-orders.controller.js';
import { PurchaseOrdersService } from './purchase-orders.service.js';
import {
  PURCHASE_ORDER_MODEL,
  PurchaseOrderSchema,
} from './schemas/purchase-order.schema.js';

@Module({
  imports: [
    MongooseModule.forFeature([
      { name: PURCHASE_ORDER_MODEL, schema: PurchaseOrderSchema },
    ]),
    MongooseModule.forFeature([{ name: MATERIAL_MODEL, schema: MaterialSchema }]),
    MongooseModule.forFeature([{ name: SUPPLIER_MODEL, schema: SupplierSchema }]),
    MongooseModule.forFeature([
      { name: MATERIAL_REQUEST_MODEL, schema: MaterialRequestSchema },
    ]),
    MongooseModule.forFeature([{ name: DELIVERY_MODEL, schema: DeliverySchema }]),
    ProjectsModule,
    AuditModule,
  ],
  controllers: [PurchaseOrdersController],
  providers: [PurchaseOrdersService],
  exports: [PurchaseOrdersService],
})
export class PurchaseOrdersModule {}
