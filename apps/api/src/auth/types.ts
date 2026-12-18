import { SystemModule, UserRole } from '@prisma/client';

export interface AuthenticatedUser {
  id: string;
  email: string;
  role: UserRole;
  modules: SystemModule[];
  /** Solo CLIENTE: la empresa cuyo inventario puede consultar. */
  customerId?: string | null;
}
