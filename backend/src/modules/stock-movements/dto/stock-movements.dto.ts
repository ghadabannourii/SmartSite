import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import {
  IsIn,
  IsMongoId,
  IsNumber,
  IsOptional,
  IsString,
  MaxLength,
  MinLength,
  NotEquals,
} from 'class-validator';
import {
  STOCK_MOVEMENT_TYPES,
  type StockMovementType,
} from '../../../common/constants/enums.js';
import { PaginationQueryDto } from '../../../common/dto/pagination.dto.js';

export class CreateStockMovementDto {
  @ApiProperty()
  @IsMongoId()
  materialId!: string;

  @ApiProperty()
  @IsMongoId()
  warehouseId!: string;

  @ApiProperty({ enum: STOCK_MOVEMENT_TYPES })
  @IsIn(STOCK_MOVEMENT_TYPES as unknown as string[])
  movementType!: StockMovementType;

  /** Negative values are only accepted for ADJUSTMENT. */
  @ApiProperty()
  @Type(() => Number)
  @IsNumber()
  @NotEquals(0)
  quantity!: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsMongoId()
  destinationWarehouseId?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsMongoId()
  projectId?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsMongoId()
  taskId?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsMongoId()
  materialRequestId?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsMongoId()
  purchaseOrderId?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsMongoId()
  deliveryId?: string;

  @ApiProperty()
  @IsString()
  @MinLength(3)
  @MaxLength(500)
  reason!: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(80)
  reference?: string;

  @ApiPropertyOptional({ description: 'Optional client-supplied deduplication key.' })
  @IsOptional()
  @IsString()
  @MaxLength(120)
  idempotencyKey?: string;
}

export class ListStockMovementsQueryDto extends PaginationQueryDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsMongoId()
  materialId?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsMongoId()
  warehouseId?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsMongoId()
  projectId?: string;

  @ApiPropertyOptional({ enum: STOCK_MOVEMENT_TYPES })
  @IsOptional()
  @IsIn(STOCK_MOVEMENT_TYPES as unknown as string[])
  movementType?: StockMovementType;
}
