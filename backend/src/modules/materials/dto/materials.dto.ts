import { ApiProperty, ApiPropertyOptional, PartialType } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import {
  IsBooleanString,
  IsDateString,
  IsIn,
  IsMongoId,
  IsNumber,
  IsOptional,
  IsString,
  MaxLength,
  Min,
  MinLength,
} from 'class-validator';
import {
  MATERIAL_CATEGORIES,
  MATERIAL_UNITS,
  type MaterialCategory,
  type MaterialUnit,
} from '../../../common/constants/enums.js';
import { PaginationQueryDto } from '../../../common/dto/pagination.dto.js';

export class CreateMaterialDto {
  @ApiPropertyOptional({ description: 'Auto-generated when omitted.' })
  @IsOptional()
  @IsString()
  @MaxLength(60)
  code?: string;

  @ApiProperty()
  @IsString()
  @MinLength(2)
  @MaxLength(200)
  name!: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(2000)
  description?: string;

  @ApiPropertyOptional({ enum: MATERIAL_CATEGORIES })
  @IsOptional()
  @IsIn(MATERIAL_CATEGORIES as unknown as string[])
  category?: MaterialCategory;

  @ApiPropertyOptional({ enum: MATERIAL_UNITS })
  @IsOptional()
  @IsIn(MATERIAL_UNITS as unknown as string[])
  unit?: MaterialUnit;

  @ApiPropertyOptional()
  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  @Min(0)
  unitPrice?: number;

  @ApiPropertyOptional({ description: 'Opening balance, recorded as an audited ADJUSTMENT movement.' })
  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  @Min(0)
  currentStock?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  @Min(0)
  minimumStock?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  @Min(0)
  maximumStock?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsMongoId()
  supplierId?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsMongoId()
  warehouseId?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(2000)
  specifications?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsDateString()
  expirationDate?: string;
}

export class UpdateMaterialDto extends PartialType(CreateMaterialDto) {}

export class ListMaterialsQueryDto extends PaginationQueryDto {
  @ApiPropertyOptional({ enum: MATERIAL_CATEGORIES })
  @IsOptional()
  @IsIn(MATERIAL_CATEGORIES as unknown as string[])
  category?: MaterialCategory;

  @ApiPropertyOptional()
  @IsOptional()
  @IsMongoId()
  warehouseId?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsMongoId()
  supplierId?: string;

  @ApiPropertyOptional({ description: 'Only materials at or below 120% of the minimum stock.' })
  @IsOptional()
  @IsBooleanString()
  lowStock?: string;
}
