import { Module } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { MongooseModule } from '@nestjs/mongoose';
import { MulterModule } from '@nestjs/platform-express';
import { AuditModule } from '../audit/audit.module.js';
import { ProjectsModule } from '../projects/projects.module.js';
import { fileUploadLimits } from './file-upload-options.js';
import { FilesController } from './files.controller.js';
import { FilesService } from './files.service.js';
import { FILE_MODEL, FileSchema } from './schemas/file.schema.js';

@Module({
  imports: [
    MulterModule.registerAsync({
      inject: [ConfigService],
      useFactory: (config: ConfigService) =>
        fileUploadLimits(config.get<number>('storage.maxUploadMb')),
    }),
    MongooseModule.forFeature([{ name: FILE_MODEL, schema: FileSchema }]),
    ProjectsModule,
    AuditModule,
  ],
  controllers: [FilesController],
  providers: [FilesService],
  exports: [FilesService],
})
export class FilesModule {}
