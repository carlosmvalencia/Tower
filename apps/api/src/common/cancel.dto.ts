import { ApiProperty } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import { IsString, MaxLength, MinLength } from 'class-validator';

export class CancelDto {
  @ApiProperty({ description: 'Por qué se anula' })
  @Transform(({ value }) => (typeof value === 'string' ? value.trim() : value))
  @IsString()
  @MinLength(3, { message: 'Escribe el motivo de la anulación' })
  @MaxLength(500)
  reason!: string;
}
