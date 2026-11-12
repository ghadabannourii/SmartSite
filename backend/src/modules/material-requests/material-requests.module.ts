import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';
import { AuditModule } from '../audit/audit.module.js';
import { MATERIAL_MODEL, MaterialSchema } from '../materials/schemas/material.schema.js';
import { ProjectsModule } from '../projects/projects.module.js';
import { MaterialRequestsController } from './material-requests.controller.js';
import { MaterialRequestsService } from './material-requests.service.js';
import {
  MATERIAL_REQUEST_MODEL,
  MaterialRequestSchema,
} from './schemas/material-request.schema.js';

@Module({
  imports: [
    MongooseModule.forFeature([
      { name: MATERIAL_REQUEST_MODEL, schema: MaterialRequestSchema },
    ]),
    MongooseModule.forFeature([{ name: MATERIAL_MODEL, schema: MaterialSchema }]),
    ProjectsModule,
    AuditModule,
  ],
  controllers: [MaterialRequestsController],
  providers: [MaterialRequestsService],
  exports: [MaterialRequestsService],
})
export class MaterialRequestsModule {}
