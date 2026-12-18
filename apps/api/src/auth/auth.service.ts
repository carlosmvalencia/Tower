import { BadRequestException, Injectable, Logger, UnauthorizedException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import * as bcrypt from 'bcrypt';
import { createHash, randomBytes, randomUUID } from 'crypto';
import { PrismaService } from '../prisma/prisma.service';
import { MailService } from '../mail/mail.service';
import { LoginDto } from './dto/login.dto';
import { Prisma, SystemModule, User, UserRole } from '@prisma/client';
import { canSignIn } from './client-access';

export interface JwtPayload {
  sub: string;
  email: string;
  role: UserRole;
}

export interface AuthTokens {
  accessToken: string;
  refreshToken: string;
}

const RESET_MINUTES = 30;
/** Intentos fallidos seguidos antes de frenar ese correo un rato (ahora entran clientes de afuera). */
const MAX_FAILED_LOGINS = 8;
const LOCK_MS = 15 * 60_000;
/** Entre un correo y otro al mismo usuario, para que nadie le llene el buzón. */
const RESET_COOLDOWN_MS = 2 * 60_000;

@Injectable()
export class AuthService {
  private readonly logger = new Logger(AuthService.name);
  /** Correo → intentos fallidos. En memoria: basta para frenar a quien adivina claves. */
  private readonly failedLogins = new Map<string, { count: number; since: number }>();

  constructor(
    private readonly prisma: PrismaService,
    private readonly jwt: JwtService,
    private readonly config: ConfigService,
    private readonly mail: MailService,
  ) {}

  async login(dto: LoginDto): Promise<AuthTokens & { user: SafeUser }> {
    const key = dto.email.trim().toLowerCase();
    const failed = this.failedLogins.get(key);
    if (failed && Date.now() - failed.since > LOCK_MS) this.failedLogins.delete(key);
    else if (failed && failed.count >= MAX_FAILED_LOGINS) {
      throw new UnauthorizedException('Demasiados intentos fallidos. Espera 15 minutos o usa "Olvidé mi contraseña"');
    }
    const user = await this.findByEmail(dto.email);
    const ok = !!user && (await bcrypt.compare(dto.password, user.passwordHash));
    if (!user || !ok) {
      this.countFailure(key);
      throw new UnauthorizedException('Credenciales inválidas');
    }
    this.failedLogins.delete(key);
    if (!(await canSignIn(this.prisma, user))) {
      throw new UnauthorizedException(user.isActive ? 'El acceso de tu empresa está desactivado' : 'Credenciales inválidas');
    }
    await this.prisma.user.update({ where: { id: user.id }, data: { lastLoginAt: new Date() } });
    const tokens = await this.issueTokens(user);
    return { ...tokens, user: toSafeUser(user) };
  }

  async refresh(userId: string, refreshToken: string): Promise<AuthTokens> {
    const user = await this.prisma.user.findUnique({ where: { id: userId } });
    if (!user || !(await canSignIn(this.prisma, user))) throw new UnauthorizedException();

    const tokenHash = hashToken(refreshToken);
    const stored = await this.prisma.refreshToken.findUnique({ where: { tokenHash } });
    if (!stored || stored.userId !== userId || stored.revokedAt || stored.expiresAt < new Date()) {
      throw new UnauthorizedException('Refresh token inválido');
    }

    await this.prisma.refreshToken.update({
      where: { id: stored.id },
      data: { revokedAt: new Date() },
    });
    return this.issueTokens(user);
  }

  async logout(userId: string): Promise<void> {
    await this.prisma.refreshToken.updateMany({
      where: { userId, revokedAt: null },
      data: { revokedAt: new Date() },
    });
  }

  /**
   * El usuario cambia su propia contraseña. Requiere conocer la actual
   * para evitar que un token robado pueda cambiarla.
   * Tras el cambio se cierran las sesiones de los demás dispositivos y se
   * devuelven tokens nuevos para que esta siga abierta.
   */
  async changePassword(
    userId: string,
    currentPassword: string,
    newPassword: string,
  ): Promise<AuthTokens & { user: SafeUser }> {
    const user = await this.prisma.user.findUnique({ where: { id: userId } });
    if (!user) throw new UnauthorizedException('Usuario no encontrado');

    const ok = await bcrypt.compare(currentPassword, user.passwordHash);
    if (!ok) throw new BadRequestException('La contraseña actual es incorrecta');
    if (currentPassword === newPassword) {
      throw new BadRequestException('La contraseña nueva debe ser distinta de la actual');
    }

    const updated = await this.prisma.$transaction((tx) => this.setPassword(tx, userId, newPassword));
    return { ...(await this.issueTokens(updated)), user: toSafeUser(updated) };
  }

  /**
   * "Olvidé mi contraseña". Responde igual exista o no el correo, para no
   * revelar quién tiene cuenta. La solicitud también le queda al administrador,
   * que puede generar una clave temporal si el usuario no tiene correo.
   */
  async forgotPassword(email: string): Promise<{ emailEnabled: boolean }> {
    const result = { emailEnabled: this.mail.enabled };
    const user = await this.findByEmail(email);
    if (!user || !user.isActive) return result;

    const recent = await this.prisma.passwordResetToken.count({
      where: { userId: user.id, createdAt: { gt: new Date(Date.now() - RESET_COOLDOWN_MS) } },
    });
    await this.prisma.user.update({ where: { id: user.id }, data: { passwordResetRequestedAt: new Date() } });
    if (recent > 0 || !this.mail.enabled) return result;

    const token = randomBytes(32).toString('base64url');
    await this.prisma.passwordResetToken.create({
      data: {
        userId: user.id,
        tokenHash: hashToken(token),
        expiresAt: new Date(Date.now() + RESET_MINUTES * 60_000),
      },
    });
    try {
      await this.mail.sendPasswordReset(user, token, RESET_MINUTES);
    } catch (e) {
      // El administrador igual ve la solicitud en Usuarios.
      this.logger.error(`No se pudo enviar el correo de recuperación: ${(e as Error).message}`);
    }
    return result;
  }

  async resetPassword(token: string, newPassword: string): Promise<void> {
    const invalid = 'El enlace no es válido o ya venció. Pide uno nuevo en "Olvidé mi contraseña"';
    const stored = await this.prisma.passwordResetToken.findUnique({
      where: { tokenHash: hashToken(token) },
      include: { user: { select: { isActive: true } } },
    });
    if (!stored || stored.usedAt || stored.expiresAt < new Date() || !stored.user.isActive) {
      throw new BadRequestException(invalid);
    }
    await this.prisma.$transaction(async (tx) => {
      const { count } = await tx.passwordResetToken.updateMany({
        where: { id: stored.id, usedAt: null },
        data: { usedAt: new Date() },
      });
      if (count === 0) throw new BadRequestException(invalid);
      await this.setPassword(tx, stored.userId, newPassword);
    });
  }

  /** Clave elegida por el propio usuario: cierra sesiones y anula enlaces pendientes. */
  private async setPassword(tx: Prisma.TransactionClient, userId: string, password: string): Promise<User> {
    const now = new Date();
    const passwordHash = await bcrypt.hash(password, Number(this.config.get('BCRYPT_ROUNDS', 10)));
    await tx.refreshToken.updateMany({ where: { userId, revokedAt: null }, data: { revokedAt: now } });
    await tx.passwordResetToken.updateMany({ where: { userId, usedAt: null }, data: { usedAt: now } });
    return tx.user.update({
      where: { id: userId },
      data: { passwordHash, mustChangePassword: false, passwordResetRequestedAt: null },
    });
  }

  private countFailure(key: string) {
    const now = Date.now();
    // Que el mapa no crezca sin fin con correos inventados.
    if (this.failedLogins.size > 5000) {
      for (const [k, v] of this.failedLogins) if (now - v.since > LOCK_MS) this.failedLogins.delete(k);
    }
    const current = this.failedLogins.get(key);
    this.failedLogins.set(key, { count: (current?.count ?? 0) + 1, since: current?.since ?? now });
  }

  /** El teclado del celular suele poner mayúscula inicial o un espacio al final. */
  private async findByEmail(email: string): Promise<User | null> {
    const typed = email.trim();
    return (
      (await this.prisma.user.findUnique({ where: { email: typed } })) ??
      (await this.prisma.user.findUnique({ where: { email: typed.toLowerCase() } }))
    );
  }

  private async issueTokens(user: User): Promise<AuthTokens> {
    const payload: JwtPayload = { sub: user.id, email: user.email, role: user.role };

    const accessToken = await this.jwt.signAsync(payload);

    const refreshSecret = this.config.getOrThrow<string>('JWT_REFRESH_SECRET');
    const refreshTtl = this.config.get<string>('JWT_REFRESH_TTL', '7d');
    const jti = randomUUID();
    const refreshToken = await this.jwt.signAsync(
      { ...payload, jti },
      { secret: refreshSecret, expiresIn: refreshTtl },
    );

    const expiresAt = new Date(Date.now() + parseTtlToMs(refreshTtl));
    await this.prisma.refreshToken.create({
      data: {
        userId: user.id,
        tokenHash: hashToken(refreshToken),
        expiresAt,
      },
    });

    return { accessToken, refreshToken };
  }
}

export type SafeUser = Pick<
  User,
  'id' | 'email' | 'fullName' | 'role' | 'isActive' | 'modules' | 'mustChangePassword' | 'passwordResetRequestedAt' | 'customerId'
> & { customer?: { id: string; name: string } | null };

export function toSafeUser(user: User & { customer?: { id: string; name: string } | null }): SafeUser {
  return {
    id: user.id,
    email: user.email,
    fullName: user.fullName,
    role: user.role,
    isActive: user.isActive,
    modules: user.role === UserRole.ADMIN ? Object.values(SystemModule) : user.modules,
    mustChangePassword: user.mustChangePassword,
    passwordResetRequestedAt: user.passwordResetRequestedAt,
    customerId: user.customerId,
    ...(user.customer !== undefined ? { customer: user.customer } : {}),
  };
}

function hashToken(token: string): string {
  return createHash('sha256').update(token).digest('hex');
}

function parseTtlToMs(ttl: string): number {
  const m = ttl.match(/^(\d+)([smhd])$/);
  if (!m) return 7 * 24 * 60 * 60 * 1000;
  const value = parseInt(m[1], 10);
  const unit = m[2];
  const multipliers: Record<string, number> = {
    s: 1000,
    m: 60 * 1000,
    h: 60 * 60 * 1000,
    d: 24 * 60 * 60 * 1000,
  };
  return value * multipliers[unit];
}
