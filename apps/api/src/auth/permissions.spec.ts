import { ExecutionContext, ForbiddenException } from '@nestjs/common';
import { METHOD_METADATA } from '@nestjs/common/constants';
import { MetadataScanner, Reflector } from '@nestjs/core';
import { SystemModule, UserRole } from '@prisma/client';
import { readdirSync } from 'fs';
import { join } from 'path';
import { MODULES_KEY } from './decorators/modules.decorator';
import { ROLES_KEY } from './decorators/roles.decorator';
import { RolesGuard } from './guards/roles.guard';

type Controller = { name: string; prototype: Record<string, () => unknown> };

const src = join(__dirname, '..');
const controllers = (readdirSync(src, { recursive: true }) as string[])
  .filter((f) => f.endsWith('.controller.ts'))
  .flatMap((f) => Object.values(require(join(src, f))) as Controller[]);

const routes = controllers.flatMap((c) =>
  new MetadataScanner()
    .getAllMethodNames(c.prototype)
    .filter((m) => Reflect.hasMetadata(METHOD_METADATA, c.prototype[m]))
    .map((m) => ({ id: `${c.name}.${m}`, controller: c, handler: c.prototype[m] })),
);

function access(id: string, role: UserRole, modules: SystemModule[], customerId: string | null = null) {
  const route = routes.find((r) => r.id === id)!;
  const context = {
    getHandler: () => route.handler,
    getClass: () => route.controller,
    switchToHttp: () => ({ getRequest: () => ({ user: { id: 'u', email: 'e', role, modules, customerId } }) }),
  } as unknown as ExecutionContext;
  return () => new RolesGuard(new Reflector()).canActivate(context);
}

describe('permisos por módulo', () => {
  it('toda ruta declara su módulo, es solo de ADMIN o no usa este guard', () => {
    const withoutGuard = ['AuthController', 'HealthController', 'SandorIntegrationController'];
    const reflector = new Reflector();
    const undeclared = routes
      .filter((r) => !withoutGuard.includes(r.controller.name))
      .filter((r) => {
        const targets = [r.handler, r.controller] as never[];
        const roles = reflector.getAllAndOverride<UserRole[]>(ROLES_KEY, targets);
        const adminOnly = roles?.length === 1 && roles[0] === UserRole.ADMIN;
        return !adminOnly && reflector.getAllAndOverride(MODULES_KEY, targets) === undefined;
      })
      .map((r) => r.id);
    expect(routes.length).toBeGreaterThan(90);
    expect(undeclared).toEqual([]);
  });

  const salidas = [SystemModule.DISPATCHES];

  it.each([
    'DispatchesController.list',
    'DispatchesController.create',
    'DispatchesController.confirm',
    // consultas de apoyo que usa la pantalla de salidas
    'CustomersController.options',
    'CustomersController.listSites',
    'ProductsController.list',
    'UsersController.me',
  ])('un operario con solo Salidas entra a %s', (id) => {
    expect(access(id, UserRole.OPERARIO, salidas)()).toBe(true);
  });

  it.each(['ReceiptsController.list', 'ReceiptsController.create', 'StockController.summary', 'DashboardController.now', 'CustomersController.list'])(
    'un operario con solo Salidas no entra a %s',
    (id) => {
      expect(access(id, UserRole.OPERARIO, salidas)).toThrow(ForbiddenException);
    },
  );

  it('tener el módulo no salta el rol', () => {
    expect(access('ReturnsController.update', UserRole.OPERARIO, [SystemModule.RETURNS])).toThrow('rol');
    expect(access('ReturnsController.update', UserRole.SUPERVISOR, [SystemModule.RETURNS])()).toBe(true);
    expect(access('ReturnsController.update', UserRole.SUPERVISOR, salidas)).toThrow('módulo');
  });

  it('solo el ADMIN anula entradas y salidas, y cancela cross-docks', () => {
    const all = Object.values(SystemModule);
    for (const id of ['ReceiptsController.cancel', 'DispatchesController.cancel', 'CrossDockController.cancel']) {
      expect(access(id, UserRole.SUPERVISOR, all)).toThrow('rol');
      expect(access(id, UserRole.OPERARIO, all)).toThrow('rol');
    }
  });

  const portal = ['PortalController.me', 'PortalController.inventory', 'PortalController.export', 'UsersController.me'];

  it('el usuario de un cliente solo entra al portal', () => {
    const withoutGuard = ['AuthController', 'HealthController', 'SandorIntegrationController'];
    for (const id of portal) expect(access(id, UserRole.CLIENTE, [], 'c1')()).toBe(true);
    const others = routes.filter((r) => !portal.includes(r.id) && !withoutGuard.includes(r.controller.name));
    expect(others.length).toBeGreaterThan(90);
    // Aunque por error tuviera módulos, no le sirven.
    for (const r of others) expect(access(r.id, UserRole.CLIENTE, Object.values(SystemModule), 'c1')).toThrow('inventario de tu empresa');
  });

  it('un usuario de cliente sin cliente asignado no entra ni al portal', () => {
    expect(access('PortalController.inventory', UserRole.CLIENTE, [], null)).toThrow(ForbiddenException);
  });

  it('los usuarios internos no usan el portal (tienen Inventario)', () => {
    const all = Object.values(SystemModule);
    expect(access('PortalController.inventory', UserRole.SUPERVISOR, all)).toThrow('rol');
    expect(access('PortalController.inventory', UserRole.OPERARIO, all)).toThrow('rol');
  });

  it('el ADMIN entra a todo aunque no tenga módulos', () => {
    for (const r of routes) expect(access(r.id, UserRole.ADMIN, [])()).toBe(true);
  });
});
