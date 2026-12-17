import { ApiProperty } from '@nestjs/swagger';
import { IsEmail, IsString, MinLength } from 'class-validator';
import { Trim } from '../../common/transforms';

export class LoginDto {
  @ApiProperty({ example: 'admin@all-logistics.com' })
  @Trim()
  @IsEmail()
  email!: string;

  @ApiProperty({ example: 'Admin123!' })
  @IsString()
  @MinLength(6)
  password!: string;
}
