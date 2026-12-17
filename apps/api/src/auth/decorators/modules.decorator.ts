import { SetMetadata } from '@nestjs/common';
import { SystemModule } from '@prisma/client';

export const MODULES_KEY = 'modules';

/** La ruta exige tener habilitado al menos uno de estos módulos. */
export const RequireModules = (...modules: [SystemModule, ...SystemModule[]]) => SetMetadata(MODULES_KEY, modules);

/** Consulta de apoyo (listas de clientes, productos…) que usan varios módulos. */
export const AnyModule = () => SetMetadata(MODULES_KEY, []);
