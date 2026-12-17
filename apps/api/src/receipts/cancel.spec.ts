import { Prisma, ReceiptStatus, DispatchStatus, UserRole } from '@prisma/client';
import { DispatchesService } from '../dispatches/dispatches.service';
import { StockService } from '../stock/stock.service';
import { ReceiptsService } from './receipts.service';

const user = { id: 'u1', email: 'a@x.co', role: UserRole.ADMIN, modules: [] };
const dec = (n: number) => new Prisma.Decimal(n);

function setup(status: string, opts: { inStock?: number; returned?: unknown[]; updated?: number } = {}) {
  const doc = { id: 'd1', code: 'X-0001', status, photos: [] };
  const move = { productId: 'p1', lotId: 'l1', qty: dec(50), lot: { code: 'L1' }, product: { name: 'Lomo', measure: 'KG', unit: 'kg' } };
  const model = {
    findUnique: jest.fn().mockResolvedValue(doc),
    updateMany: jest.fn().mockResolvedValue({ count: opts.updated ?? 1 }),
  };
  const prisma = {
    receipt: model,
    dispatch: model,
    user: { findUnique: jest.fn().mockResolvedValue({ fullName: 'Carlos' }) },
    returnRecord: { findMany: jest.fn().mockResolvedValue(opts.returned ?? []) },
    stockMovement: {
      findMany: jest.fn().mockResolvedValue([move]),
      groupBy: jest.fn().mockResolvedValue([{ type: 'IN', _sum: { qty: dec(opts.inStock ?? 50) } }]),
      create: jest.fn(),
    },
    $transaction: (fn: (tx: unknown) => unknown) => fn(prisma),
  };
  const stock = new StockService(prisma as never);
  return {
    prisma,
    model,
    receipts: new ReceiptsService(prisma as never, {} as never, {} as never, stock),
    dispatches: new DispatchesService(prisma as never, {} as never, stock),
  };
}

describe('anular entradas', () => {
  it('confirmada: descuenta lo que sumó y guarda quién y por qué', async () => {
    const t = setup(ReceiptStatus.CONFIRMED);
    await t.receipts.cancel('d1', 'Cliente equivocado', user);
    expect(t.model.updateMany.mock.calls[0][0]).toMatchObject({
      where: { status: 'CONFIRMED' },
      data: { status: 'CANCELLED', cancelledBy: 'Carlos', cancelReason: 'Cliente equivocado' },
    });
    expect(t.prisma.stockMovement.create).toHaveBeenCalledTimes(1);
    expect(t.prisma.stockMovement.create.mock.calls[0][0].data).toMatchObject({ type: 'ADJUST_OUT', lotId: 'l1', qty: dec(50) });
  });

  it('en registro: no toca el inventario', async () => {
    const t = setup(ReceiptStatus.DRAFT);
    await t.receipts.cancel('d1', 'Duplicada', user);
    expect(t.prisma.stockMovement.create).not.toHaveBeenCalled();
  });

  it('se niega si parte de la mercancía ya salió', async () => {
    const t = setup(ReceiptStatus.CONFIRMED, { inStock: 20 });
    await expect(t.receipts.cancel('d1', 'Error', user)).rejects.toThrow('entraron 50 kg y quedan 20 kg');
    expect(t.prisma.stockMovement.create).not.toHaveBeenCalled();
  });

  it('se niega si una devolución se reintegró con ella', async () => {
    const t = setup(ReceiptStatus.CONFIRMED, { returned: [{ code: 'DV-00001', events: [{ reference: 'X-0001' }] }] });
    await expect(t.receipts.cancel('d1', 'Error', user)).rejects.toThrow('DV-00001');
  });
});

describe('anular salidas', () => {
  it('confirmada: devuelve el inventario al mismo lote', async () => {
    const t = setup(DispatchStatus.CONFIRMED);
    await t.dispatches.cancel('d1', 'No salió', user);
    expect(t.prisma.stockMovement.create.mock.calls[0][0].data).toMatchObject({ type: 'ADJUST_IN', lotId: 'l1', qty: dec(50) });
  });

  it('no se anula dos veces', async () => {
    await expect(setup(DispatchStatus.CANCELLED).dispatches.cancel('d1', 'x', user)).rejects.toThrow('ya está anulada');
    const t = setup(DispatchStatus.CONFIRMED, { updated: 0 });
    await expect(t.dispatches.cancel('d1', 'x', user)).rejects.toThrow('cambió de estado');
    expect(t.prisma.stockMovement.create).not.toHaveBeenCalled();
  });
});
