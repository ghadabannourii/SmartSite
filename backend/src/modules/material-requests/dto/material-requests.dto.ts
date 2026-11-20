import { ApiProperty, ApiPropertyOptional, PartialType } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import {
  ArrayMinSize,
  IsArray,
  IsDateString,
  IsIn,
  IsMongoId,
  IsNumber,
  IsOptional,
  IsString,
  MaxLength,
  Min,
  MinLength,
  ValidateNested,
} from 'class-validator';
import {
  MATERIAL_REQUEST_STATUSES,
  type MaterialRequestStatus,
} from '../../../common/constants/enums.js';
import { PaginationQueryDto } from '../../../common/dto/pagination.dto.js';

export class MaterialRequestItemDto {
  @ApiProperty()
  @IsMongoId()
  materialId!: string;

  @ApiProperty()
  @Type(() => Number)
  @IsNumber()
  @Min(0.0001)
  quantity!: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(500)
  notes?: string;
}

export class CreateMaterialRequestDto {
  @ApiProperty()
  @IsMongoId()
  projectId!: string;

  @ApiProperty({ type: [MaterialRequestItemDto] })
  @IsArray()
  @ArrayMinSize(1)
  @ValidateNested({ each: true })
  @Type(() => MaterialRequestItemDto)
  items!: MaterialRequestItemDto[];

  @ApiProperty()
  @IsDateString()
  requiredDate!: string;

  @ApiProperty()
  @IsString()
  @MinLength(3)
  @MaxLength(2000)
  justification!: string;
}

export class UpdateMaterialRequestDto extends PartialType(CreateMaterialRequestDto) {}

export class ListMaterialRequestsQueryDto extends PaginationQueryDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsMongoId()
  projectId?: string;

  @ApiPropertyOptional({ enum: MATERIAL_REQUEST_STATUSES })
  @IsOptional()
  @IsIn(MATERIAL_REQUEST_STATUSES as unknown as string[])
  status?: MaterialRequestStatus;

  @ApiPropertyOptional()
  @IsOptional()
  @IsMongoId()
  requestedById?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsDateString()
  from?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsDateString()
  to?: string;
}

export class TransitionMaterialRequestDto {
  @ApiProperty({ enum: MATERIAL_REQUEST_STATUSES })
  @IsIn(MATERIAL_REQUEST_STATUSES as unknown as string[])
  status!: MaterialRequestStatus;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(1000)
  note?: string;

  @ApiPropertyOptional({ description: 'Required when the target status is REJECTED.' })
  @IsOptional()
  @IsString()
  @MaxLength(1000)
  rejectionReason?: string;
}

/** Validated body for the fixed-status action routes (submit, approve). */
export class MaterialRequestActionDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(1000)
  note?: string;
}

/** `rejectionReason` is mandatory for the REJECTED transition (service rule). */
export class MaterialRequestRejectActionDto extends MaterialRequestActionDto {
  @ApiProperty({ description: 'Motif du rejet' })
  @IsString()
  @MaxLength(1000)
  rejectionReason!: string;
}

export class MaterialRequestCancelActionDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(1000)
  reason?: string;
}
