import { ApiProperty, ApiPropertyOptional, OmitType, PartialType } from '@nestjs/swagger';
import { Environment, ReturnReason, ReturnStatus, ReturnType } from '@prisma/client';
import { Type } from 'class-transformer';
import {
  IsDateString,
  IsEnum,
  IsInt,
  IsNumber,
  IsOptional,
  IsString,
  Matches,
  Max,
  MaxLength,
  Min,
  MinLength,
} from 'class-validator';
import { PaginationQueryDto } from '../../common/pagination.dto';

// Llega como multipart (trae las fotos), por eso los números se convierten.
export class CreateReturnDto {
  @ApiPropertyOptional({ description: 'Devolución en camino (Sandor) que se está recibiendo' })
  @IsOptional()
  @IsString()
  expectedReturnId?: string;

  @ApiProperty()
  @IsString()
  @MinLength(1)
  customerId!: string;

  @ApiPropertyOptional({ description: 'Sede que devuelve' })
  @IsOptional()
  @IsString()
  siteId?: string;

  @ApiProperty({ enum: ReturnType })
  @IsEnum(ReturnType)
  type!: ReturnType;

  @ApiProperty({ enum: ReturnReason })
  @IsEnum(ReturnReason)
  reason!: ReturnReason;

  @ApiProperty()
  @IsDateString()
  receivedAt!: string;

  @ApiProperty({ enum: Environment })
  @IsEnum(Environment)
  environment!: Environment;

  @ApiProperty({ description: 'Referencia devuelta' })
  @IsString()
  @MinLength(2)
  @MaxLength(200)
  product!: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(60)
  lotCode?: string;

  @ApiPropertyOptional({ description: 'Remisión o factura de origen' })
  @IsOptional()
  @IsString()
  @MaxLength(60)
  documentRef?: string;

  @ApiProperty()
  @Type(() => Number)
  @IsInt()
  @Min(0)
  @Max(1_000_000)
  boxes!: number;

  @ApiProperty()
  @Type(() => Number)
  @IsInt()
  @Min(0)
  @Max(10_000_000)
  units!: number;

  @ApiPropertyOptional({ description: 'Obligatoria en refrigerado y congelado' })
  @IsOptional()
  @Type(() => Number)
  @IsNumber({ maxDecimalPlaces: 1 })
  @Min(-60)
  @Max(80)
  productTempC?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @Type(() => Number)
  @IsNumber({ maxDecimalPlaces: 1 })
  @Min(-60)
  @Max(80)
  vehicleTempC?: number;

  @ApiProperty()
  @IsString()
  @MinLength(2)
  @MaxLength(120)
  deliveredBy!: string;

  @ApiProperty()
  @IsString()
  @MinLength(2)
  @MaxLength(120)
  receivedBy!: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(10)
  vehiclePlate?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(2000)
  notes?: string;
}

/** Corrección de datos: en los campos opcionales, null los deja vacíos. */
export class UpdateReturnDto extends PartialType(OmitType(CreateReturnDto, ['expectedReturnId'])) {}

export class ChangeReturnStatusDto {
  @ApiProperty({ enum: ReturnStatus })
  @IsEnum(ReturnStatus)
  status!: ReturnStatus;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(120)
  personName?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(60)
  reference?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(2000)
  note?: string;
}

const DAY = /^\d{4}-\d{2}-\d{2}$/;

export class ListReturnsQueryDto extends PaginationQueryDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  customerId?: string;

  @ApiPropertyOptional({ enum: ReturnStatus })
  @IsOptional()
  @IsEnum(ReturnStatus)
  status?: ReturnStatus;

  @ApiPropertyOptional({ enum: ReturnReason })
  @IsOptional()
  @IsEnum(ReturnReason)
  reason?: ReturnReason;

  @ApiPropertyOptional()
  @IsOptional()
  @Matches(DAY)
  from?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @Matches(DAY)
  to?: string;
}
