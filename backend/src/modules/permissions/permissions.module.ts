import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';
import { RolesModule } from '../roles/roles.module.js';
import { PermissionsController } from './permissions.controller.js';
import { PermissionsService } from './permissions.service.js';
import {
  USER_PERMISSION_OVERRIDE_MODEL,
  UserPermissionOverrideSchema,
} from './schemas/user-permission-override.schema.js';

@Module({
  imports: [
    RolesModule,
    MongooseModule.forFeature([
      { name: USER_PERMISSION_OVERRIDE_MODEL, schema: UserPermissionOverrideSchema },
    ]),
  ],
  controllers: [PermissionsController],
  providers: [PermissionsService],
  exports: [PermissionsService, RolesModule],
})
export class PermissionsModule {}
