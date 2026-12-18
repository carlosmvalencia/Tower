import { ApiProperty, ApiPropertyOptional, PartialType } from '@nestjs/swagger';
import { Environment, ForkliftTaskType } from '@prisma/client';
import { Transform, Type } from 'class-transformer';
import { IsBoolean, IsEnum, IsIn, IsInt, IsOptional, IsString, Matches, Max, MaxLength, Min, MinLength } from 'class-validator';

const trim = () => Transform(({ value }) => (typeof value === 'string' ? value.trim() : value));

export class CreateForkliftTaskDto {
  @ApiProperty({ enum: ForkliftTaskType })
  @IsEnum(ForkliftTaskType)
  type!: ForkliftTaskType;

  @ApiProperty({ enum: Environment, description: 'Bodega donde se hace' })
  @IsEnum(Environment)
  environment!: Environment;

  @ApiProperty({ description: 'Desde dónde: posición o "Piso"' })
  @trim()
  @IsString()
  @MinLength(1, { message: 'Escribe desde dónde se mueve' })
  @MaxLength(60)
  fromLocation!: string;

  @ApiProperty({ description: 'Hacia dónde: posición o "Piso"' })
  @trim()
  @IsString()
  @MinLength(1, { message: 'Escribe hacia dónde se mueve' })
  @MaxLength(60)
  toLocation!: string;

  @ApiPropertyOptional({ description: 'Cuántas estibas', default: 1 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(200)
  pallets?: number;

  @ApiPropertyOptional({ description: 'Cédula de la estiba (TW-…)' })
  @IsOptional()
  @trim()
  @IsString()
  @MaxLength(30)
  palletCode?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  customerId?: string;

  @ApiPropertyOptional({ description: 'Qué se mueve' })
  @IsOptional()
  @trim()
  @IsString()
  @MaxLength(200)
  description?: string;

  @ApiProperty({ description: 'Montacarguista' })
  @IsString()
  @MinLength(1, { message: 'Elige a quién se le asigna' })
  assignedToId!: string;

  @ApiPropertyOptional({ description: 'Montacargas (equipo)' })
  @IsOptional()
  @IsString()
  assetId?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  urgent?: boolean;

  @ApiPropertyOptional()
  @IsOptional()
  @trim()
  @IsString()
  @MaxLength(500)
  notes?: string;
}

/** Editar o reasignar: en los opcionales, null los deja vacíos. */
export class UpdateForkliftTaskDto extends PartialType(CreateForkliftTaskDto) {}

export class FinishForkliftTaskDto {
  @ApiPropertyOptional({ description: 'Novedad' })
  @IsOptional()
  @trim()
  @IsString()
  @MaxLength(500)
  note?: string;
}

export class ListForkliftTasksQueryDto {
  @ApiProperty({ enum: ['open', 'done'] })
  @IsIn(['open', 'done'])
  scope!: 'open' | 'done';

  @ApiPropertyOptional({ description: 'Solo las de esta persona' })
  @IsOptional()
  @IsString()
  assignedToId?: string;

  @ApiPropertyOptional({ description: 'Día (AAAA-MM-DD) de las terminadas o canceladas; hoy por defecto' })
  @IsOptional()
  @Matches(/^\d{4}-\d{2}-\d{2}$/)
  date?: string;
}
