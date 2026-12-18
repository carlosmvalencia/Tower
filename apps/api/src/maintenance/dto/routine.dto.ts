import { ApiProperty, ApiPropertyOptional, PartialType } from '@nestjs/swagger';
import { RoutineFrequency, RoutineKind } from '@prisma/client';
import { Transform, Type } from 'class-transformer';
import {
  ArrayMaxSize,
  ArrayUnique,
  IsArray,
  IsBoolean,
  IsEnum,
  IsIn,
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

const trim = () => Transform(({ value }) => (typeof value === 'string' ? value.trim() : value));
/** Lista de nombres: sin espacios sobrantes ni vacíos. */
const names = () =>
  Transform(({ value }) =>
    Array.isArray(value) ? value.map((v) => (typeof v === 'string' ? v.trim() : v)).filter((v) => v !== '') : value,
  );
const DAY = /^\d{4}-\d{2}-\d{2}$/;

export class CreateRoutinePlanDto {
  @ApiProperty({ enum: RoutineKind })
  @IsEnum(RoutineKind)
  kind!: RoutineKind;

  @ApiProperty({ description: 'Ej: Aseo cuarto congelado' })
  @trim()
  @IsString()
  @MinLength(3, { message: 'Escribe el nombre de la tarea' })
  @MaxLength(80)
  name!: string;

  @ApiProperty({ description: 'Dónde: cuarto congelado, muelle 2…' })
  @trim()
  @IsString()
  @MinLength(2, { message: 'Escribe el área' })
  @MaxLength(60)
  area!: string;

  @ApiPropertyOptional({ description: 'Equipo (cuarto frío, estantería, puerta…)' })
  @IsOptional()
  @IsString()
  assetId?: string | null;

  @ApiPropertyOptional({ description: 'Qué hay que hacer' })
  @IsOptional()
  @trim()
  @IsString()
  @MaxLength(1000)
  instructions?: string | null;

  @ApiProperty({ enum: RoutineFrequency })
  @IsEnum(RoutineFrequency)
  frequency!: RoutineFrequency;

  @ApiPropertyOptional({ description: 'Cada cuántos días / semanas / meses', default: 1 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(31)
  every?: number;

  @ApiPropertyOptional({ description: 'SEMANAL: 1 = lunes … 7 = domingo', type: [Number] })
  @IsOptional()
  @IsArray()
  @ArrayUnique()
  @IsInt({ each: true })
  @Min(1, { each: true })
  @Max(7, { each: true })
  weekdays?: number[];

  @ApiProperty({ description: 'Desde qué día (AAAA-MM-DD)' })
  @Matches(DAY, { message: 'Fecha inválida' })
  startDate!: string;

  @ApiProperty({ description: 'Responsable (usuario de Tower)' })
  @IsString()
  @MinLength(1, { message: 'Elige el responsable' })
  responsibleId!: string;

  @ApiPropertyOptional({ description: 'Quienes hacen la tarea con el responsable', type: [String] })
  @IsOptional()
  @names()
  @IsArray()
  @ArrayMaxSize(20)
  @IsString({ each: true })
  @MaxLength(60, { each: true })
  team?: string[];
}

export class UpdateRoutinePlanDto extends PartialType(CreateRoutinePlanDto) {
  @ApiPropertyOptional({ description: 'false = deja de crear tareas' })
  @IsOptional()
  @IsBoolean()
  isActive?: boolean;
}

export class ListRoutineTasksQueryDto {
  @ApiProperty({ enum: ['mine', 'overdue', 'range'] })
  @IsIn(['mine', 'overdue', 'range'])
  scope!: 'mine' | 'overdue' | 'range';

  @ApiPropertyOptional({ description: 'range: desde (AAAA-MM-DD)' })
  @IsOptional()
  @Matches(DAY, { message: 'Fecha inválida' })
  from?: string;

  @ApiPropertyOptional({ description: 'range: hasta (AAAA-MM-DD)' })
  @IsOptional()
  @Matches(DAY, { message: 'Fecha inválida' })
  to?: string;
}

export class FinishRoutineTaskDto {
  @ApiPropertyOptional({ description: 'Observaciones' })
  @IsOptional()
  @trim()
  @IsString()
  @MaxLength(1000)
  notes?: string;

  @ApiPropertyOptional({ description: 'Quienes la hicieron', type: [String] })
  @IsOptional()
  @names()
  @IsArray()
  @ArrayMaxSize(20)
  @IsString({ each: true })
  @MaxLength(60, { each: true })
  team?: string[];

  @ApiPropertyOptional({ description: 'Técnico o empresa externa' })
  @IsOptional()
  @trim()
  @IsString()
  @MaxLength(100)
  providerName?: string;

  @ApiPropertyOptional({ description: 'Costo, si lo hubo' })
  @IsOptional()
  @Type(() => Number)
  @IsNumber({ maxDecimalPlaces: 2 })
  @Min(0)
  cost?: number;
}

export class SkipRoutineTaskDto {
  @ApiProperty({ description: 'Por qué no se hizo' })
  @trim()
  @IsString()
  @MinLength(3, { message: 'Escribe por qué no se hizo' })
  @MaxLength(500)
  reason!: string;
}

export class ReassignRoutineTaskDto {
  @ApiProperty()
  @IsString()
  @MinLength(1, { message: 'Elige el responsable' })
  responsibleId!: string;
}
