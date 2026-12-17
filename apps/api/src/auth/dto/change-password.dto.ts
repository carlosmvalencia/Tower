import { IsEmail, IsString, MaxLength, MinLength } from 'class-validator';
import { Trim } from '../../common/transforms';

const SHORT = { message: 'La nueva contraseña debe tener al menos 8 caracteres' };

export class ChangePasswordDto {
  @IsString()
  currentPassword!: string;

  @IsString()
  @MinLength(8, SHORT)
  @MaxLength(72)
  newPassword!: string;
}

export class ForgotPasswordDto {
  @Trim()
  @IsEmail({}, { message: 'Escribe un correo válido' })
  email!: string;
}

export class ResetPasswordDto {
  @IsString()
  @MaxLength(200)
  token!: string;

  @IsString()
  @MinLength(8, SHORT)
  @MaxLength(72)
  newPassword!: string;
}
