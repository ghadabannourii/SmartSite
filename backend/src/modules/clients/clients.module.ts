import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';
import { AuditModule } from '../audit/audit.module.js';
import { ClientsController } from './clients.controller.js';
import { ClientsService } from './clients.service.js';
import { CLIENT_MODEL, ClientSchema } from './schemas/client.schema.js';

@Module({
  imports: [
    MongooseModule.forFeature([{ name: CLIENT_MODEL, schema: ClientSchema }]),
    AuditModule,
  ],
  controllers: [ClientsController],
  providers: [ClientsService],
  exports: [ClientsService],
})
export class ClientsModule {}
