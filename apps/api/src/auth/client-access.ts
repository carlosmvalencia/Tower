import { User, UserRole } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';

/**
 * ¿Puede entrar? Un usuario de cliente además necesita que su empresa
 * siga activa en Tower: al desactivar el cliente, sus usuarios quedan por fuera.
 */
export async function canSignIn(prisma: PrismaService, user: Pick<User, 'isActive' | 'role' | 'customerId'>): Promise<boolean> {
  if (!user.isActive) return false;
  if (user.role !== UserRole.CLIENTE) return true;
  if (!user.customerId) return false;
  const customer = await prisma.customer.findUnique({ where: { id: user.customerId }, select: { isActive: true } });
  return !!customer?.isActive;
}
