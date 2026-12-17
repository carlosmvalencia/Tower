import { CanActivate, ExecutionContext, Injectable, Logger, UnauthorizedException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Request } from 'express';
import { OAuth2Client } from 'google-auth-library';

/**
 * Solo deja pasar a la API de Sandor. Sandor se identifica con un token que
 * Google le firma a su cuenta de servicio, así que no hay claves compartidas
 * que guardar ni rotar.
 *
 * Va en un encabezado propio porque Cloud Run altera los tokens de Google que
 * llegan en Authorization.
 */
@Injectable()
export class SandorGuard implements CanActivate {
  private readonly logger = new Logger(SandorGuard.name);
  private readonly client = new OAuth2Client();

  constructor(private readonly config: ConfigService) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const token = context.switchToHttp().getRequest<Request>().header('x-sandor-token');
    const account = this.config.get<string>('SANDOR_SERVICE_ACCOUNT');
    const audience = this.config.get<string>('SANDOR_AUDIENCE');
    if (!token || !account || !audience) throw new UnauthorizedException();
    try {
      const payload = (await this.client.verifyIdToken({ idToken: token, audience })).getPayload();
      if (payload?.email_verified && payload.email === account) return true;
      this.logger.warn(`Token de una cuenta no autorizada: ${payload?.email}`);
    } catch (e) {
      this.logger.warn(`Token de Sandor inválido: ${(e as Error).message.slice(0, 120)}`);
    }
    throw new UnauthorizedException();
  }
}
