import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  Post,
  Query,
  Res,
  UploadedFile,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import {
  ApiBearerAuth,
  ApiBody,
  ApiConsumes,
  ApiOperation,
  ApiTags,
} from '@nestjs/swagger';
import { type Response } from 'express';
import { memoryStorage } from 'multer';
import { CurrentUser, Permissions, Roles } from '../../common/decorators/index.js';
import { INTERNAL_ROLES } from '../../common/constants/permissions.js';
import type { AuthenticatedUser } from '../../common/interfaces/authenticated-user.interface.js';
import { ParseObjectIdPipe } from '../../common/pipes/parse-object-id.pipe.js';
import { AuditService } from '../audit/audit.service.js';
import { FileUploadQueryDto, ListFilesQueryDto } from './dto/files.dto.js';
import { FilesService } from './files.service.js';

@ApiTags('Files & Documents')
@ApiBearerAuth()
@Controller('files')
export class FilesController {
  constructor(
    private readonly files: FilesService,
    private readonly audit: AuditService,
  ) {}

  @Get()
  @ApiOperation({ summary: 'Liste paginee des fichiers accessibles' })
  @Permissions('projects.read')
  list(@Query() query: ListFilesQueryDto, @CurrentUser() user: AuthenticatedUser) {
    return this.files.list(query, user);
  }

  @Post('upload')
  @ApiOperation({ summary: 'Televerser un fichier (max 10 Mo par defaut)' })
  @ApiConsumes('multipart/form-data')
  @ApiBody({
    schema: {
      type: 'object',
      properties: {
        file: { type: 'string', format: 'binary' },
        entityType: { type: 'string' },
        entityId: { type: 'string' },
        projectId: { type: 'string' },
        description: { type: 'string' },
        isPublic: { type: 'boolean' },
      },
      required: ['file'],
    },
  })
  @Permissions('projects.read')
  // `projects.read` is held by CLIENT: writing must never follow from read access.
  // All internal roles keep their existing upload capability (no permission ID changed).
  @Roles(...INTERNAL_ROLES)
  // The hard cap comes from ConfigService through MulterModule in FilesModule,
  // so it can never drift from FilesService's MAX_UPLOAD_MB validation.
  @UseInterceptors(
    FileInterceptor('file', {
      storage: memoryStorage(),   // validated and written to disk by FilesService
    }),
  )
  async upload(
    @UploadedFile() file: Express.Multer.File,
    @Body() body: FileUploadQueryDto,
    @Query() query: FileUploadQueryDto,
    @CurrentUser() actor: AuthenticatedUser,
  ) {
    // Multipart form fields arrive in the body, but the same metadata is also
    // accepted as query parameters for clients that cannot send multipart fields.
    const metadata: FileUploadQueryDto = { ...query, ...body };
    const result = await this.files.upload(file, metadata, actor);
    await this.audit.record(
      {
        action: 'CREATE',
        module: 'Files',
        resourceId: String(result.id),
        resourceType: 'File',
        description: `Upload du fichier "${file.originalname}" (${metadata.entityType ?? 'general'})`,
        after: {
          originalName: file.originalname,
          size: file.size,
          mimeType: file.mimetype,
          entityType: metadata.entityType,
        },
      },
      actor,
    );
    return result;
  }

  @Get(':id')
  @ApiOperation({ summary: "Metadonnees d'un fichier" })
  @Permissions('projects.read')
  findOne(
    @Param('id', ParseObjectIdPipe) id: string,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.files.findOne(id, user);
  }

  @Get(':id/download')
  @ApiOperation({ summary: 'Telecharger un fichier (streamed)' })
  @Permissions('projects.read')
  download(
    @Param('id', ParseObjectIdPipe) id: string,
    @CurrentUser() user: AuthenticatedUser,
    @Res({ passthrough: true }) res: Response,
  ) {
    return this.files.download(id, user, res);
  }

  @Delete(':id')
  @ApiOperation({ summary: "Suppression logique d'un fichier" })
  @Permissions('projects.read')
  @Roles(...INTERNAL_ROLES)
  async remove(
    @Param('id', ParseObjectIdPipe) id: string,
    @CurrentUser() actor: AuthenticatedUser,
  ) {
    const result = await this.files.remove(id, actor);
    await this.audit.record(
      {
        action: 'DELETE',
        module: 'Files',
        resourceId: id,
        resourceType: 'File',
        description: `Suppression logique du fichier ${id}`,
        severity: 'warning',
      },
      actor,
    );
    return result;
  }
}
