import { ApiPropertyOptional } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import {
  IsBoolean,
  IsIn,
  IsMongoId,
  IsOptional,
  IsString,
  MaxLength,
} from 'class-validator';
import { FILE_ENTITY_TYPES, type FileEntityType } from '../schemas/file.schema.js';
import { PaginationQueryDto } from '../../../common/dto/pagination.dto.js';

export class ListFilesQueryDto extends PaginationQueryDto {
  @ApiPropertyOptional({ enum: FILE_ENTITY_TYPES })
  @IsOptional()
  @IsIn(FILE_ENTITY_TYPES as unknown as string[])
  entityType?: FileEntityType;

  @ApiPropertyOptional()
  @IsOptional()
  @IsMongoId()
  entityId?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsMongoId()
  projectId?: string;
}

export class FileUploadQueryDto {
  @ApiPropertyOptional({ enum: FILE_ENTITY_TYPES, default: 'general' })
  @IsOptional()
  @IsIn(FILE_ENTITY_TYPES as unknown as string[])
  entityType?: FileEntityType;

  @ApiPropertyOptional()
  @IsOptional()
  @IsMongoId()
  entityId?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsMongoId()
  projectId?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(1000)
  description?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @Transform(({ value }) =>
    value === undefined || value === null ? value : value === true || value === 'true',
  )
  @IsBoolean()
  isPublic?: boolean;
}
