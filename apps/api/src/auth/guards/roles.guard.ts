import { CanActivate, ExecutionContext, ForbiddenException, Injectable } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { SystemModule, UserRole } from '@prisma/client';
import { CLIENT_PORTAL_KEY } from '../decorators/client-portal.decorator';
import { MODULES_KEY } from '../decorators/modules.decorator';
import { ROLES_KEY } from '../decorators/roles.decorator';
import { AuthenticatedUser } from '../types';

/**
 * Permisos por rol (@Roles) y por módulo (@RequireModules / @AnyModule).
 * Una ruta sin módulo declarado queda solo para el ADMIN: olvidar el
 * decorador cierra el acceso en vez de abrirlo. El usuario de un cliente
 * (CLIENTE) solo entra a las rutas marcadas con @ClientPortal.
 */
@Injectable()
export class RolesGuard implements CanActivate {
  constructor(private readonly reflector: Reflector) {}

  canActivate(context: ExecutionContext): boolean {
    const { user } = context.switchToHttp().getRequest<{ user?: AuthenticatedUser }>();
    if (!user) return false;
    const targets = [context.getHandler(), context.getClass()];

    if (user.role === UserRole.CLIENTE) {
      const portal = this.reflector.getAllAndOverride<boolean>(CLIENT_PORTAL_KEY, targets);
      if (!portal || !user.customerId) throw new ForbiddenException('Tu usuario solo puede consultar el inventario de tu empresa');
      return true;
    }
    if (user.role === UserRole.ADMIN) return true;

    const roles = this.reflector.getAllAndOverride<UserRole[]>(ROLES_KEY, targets);
    if (roles?.length && !roles.includes(user.role)) {
      throw new ForbiddenException('Tu rol no permite hacer esto');
    }

    const modules = this.reflector.getAllAndOverride<SystemModule[]>(MODULES_KEY, targets);
    if (!modules || (modules.length > 0 && !modules.some((m) => user.modules.includes(m)))) {
      throw new ForbiddenException('No tienes habilitado este módulo. Pídeselo a un administrador');
    }
    return true;
  }
}
