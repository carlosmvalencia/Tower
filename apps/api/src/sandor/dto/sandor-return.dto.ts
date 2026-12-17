import { ApiProperty } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import {
  IsDateString,
  IsIn,
  IsInt,
  IsOptional,
  IsString,
  Matches,
  MaxLength,
  Min,
  MinLength,
  ValidateNested,
} from 'class-validator';

export const LINE_STATES = ['REJECTED', 'PARTIAL', 'CANCELLED'] as const;
export type LineState = (typeof LINE_STATES)[number];

class SandorCustomerDto {
  @IsString()
  id!: string;

  @IsString()
  @MaxLength(200)
  name!: string;

  @IsOptional()
  @IsString()
  taxId?: string | null;
}

class SandorUnitsDto {
  @IsInt()
  @Min(0)
  frozen!: number;

  @IsInt()
  @Min(0)
  refrigerated!: number;

  @IsInt()
  @Min(0)
  dry!: number;
}

/** Guía de Sandor rechazada o entregada parcial. El contrato lo envía apps/api/src/tower de Sandor. */
export class SandorReturnDto {
  @ApiProperty()
  @IsString()
  @MinLength(1)
  lineId!: string;

  /** Fecha del último cambio de la guía en Sandor. */
  @IsDateString()
  version!: string;

  @IsString()
  @MaxLength(100)
  guide!: string;

  @ValidateNested()
  @Type(() => SandorCustomerDto)
  customer!: SandorCustomerDto;

  @IsString()
  @MaxLength(200)
  pointName!: string;

  @ValidateNested()
  @Type(() => SandorUnitsDto)
  units!: SandorUnitsDto;

  @IsIn(['REJECTED', 'PARTIAL'])
  state!: 'REJECTED' | 'PARTIAL';

  /** Motivo de Sandor (NoveltyReason). Uno desconocido queda como "Otro". */
  @IsOptional()
  @IsString()
  reason?: string | null;

  /** El mismo motivo como lo ve la gente, con el detalle que escribió el conductor. */
  @IsOptional()
  @IsString()
  @MaxLength(500)
  reasonText?: string | null;

  @IsOptional()
  @IsString()
  @MaxLength(20)
  vehiclePlate?: string | null;

  @IsOptional()
  @IsString()
  @MaxLength(120)
  driverName?: string | null;

  @IsDateString()
  occurredAt!: string;

  // Solo fotos de entrega: evita que se pida copiar otro archivo del bucket.
  @IsOptional()
  @Matches(/^pod\/[\w-]+\.\w{1,5}$/)
  photoKey?: string | null;
}

export class SandorCancelDto {
  @IsString()
  @MinLength(1)
  lineId!: string;

  @IsDateString()
  version!: string;

  /** Ej: "la guía quedó como Entregada". */
  @IsString()
  @MaxLength(200)
  detail!: string;
}

export class DiscardExpectedDto {
  @IsString()
  @MinLength(3, { message: 'Explica por qué no llegó la mercancía' })
  @MaxLength(500)
  note!: string;
}
