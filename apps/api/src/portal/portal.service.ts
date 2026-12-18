import { ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { Environment, UserRole } from '@prisma/client';
import * as XLSX from 'xlsx';
import { AuthenticatedUser } from '../auth/types';
import { PrismaService } from '../prisma/prisma.service';
import { StockService } from '../stock/stock.service';

const ENVIRONMENT_LABELS: Record<Environment, string> = {
  FROZEN: 'Congelado',
  REFRIGERATED: 'Refrigerado',
  DRY: 'Seco',
};
/** Un cliente puede tener muchas referencias: aquí no se corta en 300 como en la pantalla interna. */
const MAX_PRODUCTS = 5000;

export interface PortalInventoryFilters {
  q?: string;
  environment?: Environment;
}

/**
 * Portal de clientes: solo consulta, y siempre del cliente del usuario.
 * El cliente nunca viene de la petición: sale de la sesión.
 */
@Injectable()
export class PortalService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly stock: StockService,
  ) {}

  async me(user: AuthenticatedUser) {
    const customer = await this.prisma.customer.findUnique({
      where: { id: customerOf(user) },
      select: { code: true, name: true, serviceType: true },
    });
    if (!customer) throw new NotFoundException('Cliente no encontrado');
    return { customer };
  }

  /** Saldos con existencias, por producto y lote (primero en vencer primero). */
  async inventory(user: AuthenticatedUser, filters: PortalInventoryFilters = {}) {
    const rows = await this.stock.summary({ customerId: customerOf(user), environment: filters.environment, q: filters.q }, MAX_PRODUCTS);
    return rows
      .filter((r) => r.total > 0)
      .map(({ product, total, lots }) => ({
        product: {
          id: product.id,
          code: product.code,
          name: product.name,
          environment: product.environment,
          unit: product.measure === 'KG' ? 'kg' : product.unit,
        },
        total,
        lots: lots.map((l) => ({ lotCode: l.lotCode, expiryDate: l.expiryDate, available: l.available })),
      }));
  }

  async exportInventory(user: AuthenticatedUser): Promise<{ filename: string; buffer: Buffer }> {
    const { customer } = await this.me(user);
    const rows = await this.inventory(user);
    const now = new Date();
    const cut = now.toLocaleString('es-CO', { timeZone: 'America/Bogota', dateStyle: 'long', timeStyle: 'short' });

    const sheet: (string | number | null)[][] = [
      [`Inventario de ${customer.name}`],
      [`Corte: ${cut}`],
      [],
      ['Código', 'Producto', 'Bodega', 'Lote', 'Vencimiento', 'Cantidad', 'Unidad'],
    ];
    for (const { product, lots } of rows) {
      for (const lot of lots) {
        sheet.push([
          product.code,
          product.name,
          ENVIRONMENT_LABELS[product.environment],
          lot.lotCode,
          lot.expiryDate ? lot.expiryDate.toISOString().slice(0, 10) : null,
          lot.available,
          product.unit,
        ]);
      }
    }
    const ws = XLSX.utils.aoa_to_sheet(sheet);
    ws['!cols'] = [{ wch: 14 }, { wch: 40 }, { wch: 12 }, { wch: 16 }, { wch: 12 }, { wch: 12 }, { wch: 8 }];
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, 'Inventario');
    const buffer = XLSX.write(wb, { type: 'buffer', bookType: 'xlsx' }) as Buffer;

    const day = new Date(now.getTime() - 5 * 3_600_000).toISOString().slice(0, 10);
    const safeName = customer.name.replace(/[^\p{L}\p{N} ._-]/gu, '').trim() || customer.code;
    return { filename: `inventario-${safeName}-${day}.xlsx`, buffer };
  }
}

/** El cliente del usuario. Los usuarios internos usan la pantalla de Inventario. */
function customerOf(user: AuthenticatedUser): string {
  if (user.role !== UserRole.CLIENTE || !user.customerId) {
    throw new ForbiddenException('Esta consulta es solo para usuarios de clientes');
  }
  return user.customerId;
}
