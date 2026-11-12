import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';
import { INCIDENT_MODEL, IncidentSchema } from '../incidents/schemas/incident.schema.js';
import { INVENTORY_MODEL, InventorySchema } from '../inventory/schemas/inventory.schema.js';
import {
  MATERIAL_REQUEST_MODEL,
  MaterialRequestSchema,
} from '../material-requests/schemas/material-request.schema.js';
import { MATERIAL_MODEL, MaterialSchema } from '../materials/schemas/material.schema.js';
import { PROJECT_MODEL, ProjectSchema } from '../projects/schemas/project.schema.js';
import {
  PURCHASE_ORDER_MODEL,
  PurchaseOrderSchema,
} from '../purchase-orders/schemas/purchase-order.schema.js';
import { TASK_MODEL, TaskSchema } from '../tasks/schemas/task.schema.js';
import { ProjectsModule } from '../projects/projects.module.js';
import { ReportsController } from './reports.controller.js';
import { ReportsService } from './reports.service.js';

@Module({
  imports: [
    MongooseModule.forFeature([
      { name: PROJECT_MODEL, schema: ProjectSchema },
      { name: TASK_MODEL, schema: TaskSchema },
      { name: INCIDENT_MODEL, schema: IncidentSchema },
      { name: MATERIAL_MODEL, schema: MaterialSchema },
      { name: INVENTORY_MODEL, schema: InventorySchema },
      { name: PURCHASE_ORDER_MODEL, schema: PurchaseOrderSchema },
      { name: MATERIAL_REQUEST_MODEL, schema: MaterialRequestSchema },
    ]),
    ProjectsModule,
  ],
  controllers: [ReportsController],
  providers: [ReportsService],
  exports: [ReportsService],
})
export class ReportsModule {}
