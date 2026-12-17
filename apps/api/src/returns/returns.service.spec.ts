import { UserRole } from '@prisma/client';
import { CreateReturnDto } from './dto/return.dto';
import { transitionError } from './return-flow';
import { ReturnsService } from './returns.service';

const operario = { id: 'u1', email: 'op@x.co', role: UserRole.OPERARIO, modules: [] };
const supervisor = { id: 'u2', email: 'sup@x.co', role: UserRole.SUPERVISOR, modules: [] };
const foto = { buffer: Buffer.from('x'), originalname: 'a.jpg', mimetype: 'image/jpeg' } as Express.Multer.File;

const valid = {
  customerId: 'c1',
  type: 'PARCIAL',
  reason: 'AVERIA',
  receivedAt: '2026-12-15T15:00:00Z',
  environment: 'FROZEN',
  product: 'Costilla de cerdo',
  boxes: 3,
  units: 0,
  productTempC: -18,
  deliveredBy: 'José',
  receivedBy: 'Ana',
} as CreateReturnDto;

function setup(record: Record<string, unknown> = {}) {
  const current = { id: 'r1', status: 'EN_BODEGA', photos: [], events: [], ...valid, ...record };
  const prisma = {
    customer: { count: jest.fn().mockResolvedValue(1) },
    customerSite: { count: jest.fn().mockResolvedValue(1) },
    user: { findUnique: jest.fn().mockResolvedValue({ fullName: 'Ana Ruiz' }) },
    photo: { count: jest.fn().mockResolvedValue(0), create: jest.fn() },
    receipt: { count: jest.fn().mockResolvedValue(0) },
    adjustment: { count: jest.fn().mockResolvedValue(0) },
    returnEvent: { create: jest.fn() },
    returnRecord: {
      findUnique: jest.fn().mockResolvedValue(current),
      findFirst: jest.fn().mockResolvedValue({ code: 'DV-00041' }),
      create: jest.fn().mockResolvedValue({ id: 'r1' }),
      updateMany: jest.fn().mockResolvedValue({ count: 1 }),
    },
    $transaction: jest.fn(),
  };
  prisma.$transaction.mockImplementation((fn: (tx: unknown) => unknown) => fn(prisma));
  const storage = { save: jest.fn().mockResolvedValue('returns/a.jpg'), remove: jest.fn(), getReadUrl: jest.fn() };
  return { prisma, storage, service: new ReturnsService(prisma as never, storage as never) };
}

describe('crear devolución', () => {
  it('asigna consecutivo y deja el primer registro del historial', async () => {
    const { service, prisma } = setup();
    await service.create(valid, [foto], operario);
    const { data } = prisma.returnRecord.create.mock.calls[0][0];
    expect(data.code).toBe('DV-00042');
    expect(data.photos.create).toHaveLength(1);
    expect(data.events.create).toMatchObject({ toStatus: 'EN_BODEGA', byName: 'Ana Ruiz' });
  });

  it.each([
    ['sin foto', {}, [], 'Adjunta al menos una foto'],
    ['sin cantidades', { boxes: 0, units: 0 }, [foto], 'cuántas cajas o unidades'],
    ['congelado sin temperatura', { productTempC: undefined }, [foto], 'temperatura del producto'],
    ['motivo Otro sin explicar', { reason: 'OTRO' }, [foto], 'explícalo en las notas'],
    ['fecha futura', { receivedAt: '2999-01-01T00:00:00Z' }, [foto], 'futuro'],
  ])('rechaza %s', async (_n, over, files, message) => {
    const { service, prisma } = setup();
    await expect(service.create({ ...valid, ...over } as CreateReturnDto, files, operario)).rejects.toThrow(message);
    expect(prisma.returnRecord.create).not.toHaveBeenCalled();
  });

  it('acepta 0 °C como temperatura registrada', async () => {
    const { service } = setup();
    await expect(service.create({ ...valid, productTempC: 0 }, [foto], operario)).resolves.toBeDefined();
  });

  it('en seco la temperatura es opcional', async () => {
    const { service } = setup();
    const dry = { ...valid, environment: 'DRY', productTempC: undefined } as CreateReturnDto;
    await expect(service.create(dry, [foto], operario)).resolves.toBeDefined();
  });

  it('si la base falla, no deja fotos huérfanas', async () => {
    const { service, prisma, storage } = setup();
    prisma.returnRecord.create.mockRejectedValue(new Error('db'));
    await expect(service.create(valid, [foto], operario)).rejects.toThrow('db');
    expect(storage.remove).toHaveBeenCalledWith('returns/a.jpg');
  });
});

describe('cambios de estado', () => {
  it.each([
    ['EN_BODEGA', 'DEVUELTA_CLIENTE', UserRole.OPERARIO, { personName: 'Luis' }, null],
    ['EN_BODEGA', 'DEVUELTA_CLIENTE', UserRole.OPERARIO, {}, 'quién recibe'],
    ['EN_BODEGA', 'DESTRUCCION_AUTORIZADA', UserRole.OPERARIO, { personName: 'Luis' }, 'Solo un supervisor'],
    ['EN_BODEGA', 'DESTRUCCION_AUTORIZADA', UserRole.SUPERVISOR, { personName: 'Luis' }, null],
    ['EN_BODEGA', 'DESTRUIDA', UserRole.ADMIN, { personName: 'Luis' }, 'no está permitido'],
    ['DESTRUCCION_AUTORIZADA', 'DESTRUIDA', UserRole.SUPERVISOR, { personName: 'Luis' }, null],
    ['DEVUELTA_CLIENTE', 'EN_BODEGA', UserRole.SUPERVISOR, { note: 'x' }, 'Solo un administrador'],
    ['DEVUELTA_CLIENTE', 'EN_BODEGA', UserRole.ADMIN, { note: 'error' }, null],
    ['EN_BODEGA', 'LISTO_REDESPACHO', UserRole.OPERARIO, {}, null],
    ['EN_BODEGA', 'REDESPACHADO', UserRole.ADMIN, {}, 'no está permitido'],
    ['LISTO_REDESPACHO', 'REDESPACHADO', UserRole.OPERARIO, { reference: 'G-1001' }, null],
    ['LISTO_REDESPACHO', 'EN_BODEGA', UserRole.OPERARIO, {}, 'Explica el motivo'],
    ['LISTO_REDESPACHO', 'EN_BODEGA', UserRole.OPERARIO, { note: 'el cliente ya no la quiere' }, null],
    ['REDESPACHADO', 'EN_BODEGA', UserRole.SUPERVISOR, { note: 'x' }, 'Solo un administrador'],
  ] as const)('%s → %s (%s)', (from, to, role, input, expected) => {
    const message = transitionError(from, to, role, input)?.message ?? null;
    if (expected === null) expect(message).toBeNull();
    else expect(message).toContain(expected);
  });

  it('reintegrar exige una EM o AJ real del cliente', async () => {
    const { service, prisma } = setup();
    const dto = { status: 'REINTEGRADA', reference: 'em-0007' } as const;
    await expect(service.changeStatus('r1', dto, supervisor)).rejects.toThrow('EM-0007');
    expect(prisma.returnRecord.updateMany).not.toHaveBeenCalled();

    prisma.receipt.count.mockResolvedValue(1);
    await service.changeStatus('r1', dto, supervisor);
    expect(prisma.returnEvent.create.mock.calls[0][0].data).toMatchObject({
      fromStatus: 'EN_BODEGA',
      toStatus: 'REINTEGRADA',
      reference: 'EM-0007',
      byName: 'Ana Ruiz',
    });
  });

  it('si otra persona la cerró al tiempo, no registra el cambio', async () => {
    const { service, prisma } = setup();
    prisma.returnRecord.updateMany.mockResolvedValue({ count: 0 });
    await expect(
      service.changeStatus('r1', { status: 'DEVUELTA_CLIENTE', personName: 'Luis' }, operario),
    ).rejects.toThrow('ya cambió de estado');
    expect(prisma.returnEvent.create).not.toHaveBeenCalled();
  });
});

describe('corregir datos', () => {
  it('guarda en el historial el valor anterior y el nuevo', async () => {
    const { service, prisma } = setup();
    await service.update('r1', { boxes: 5, lotCode: undefined }, supervisor);
    const { note } = prisma.returnEvent.create.mock.calls[0][0].data;
    expect(note).toBe('Datos corregidos. Cajas: 3 → 5');
  });

  it('no se corrige una devolución cerrada', async () => {
    const { service } = setup({ status: 'DESTRUIDA' });
    await expect(service.update('r1', { boxes: 5 }, supervisor)).rejects.toThrow('mientras la devolución está en bodega');
  });
});
