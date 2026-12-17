import { mapReason, matchCustomer, splitByEnvironment } from './matching';

const tower = [
  { id: 'gc', name: 'La Gran Colombia S.A.S', taxId: '900.123.456-7' },
  { id: 'da', name: 'Del Alba', taxId: null },
  { id: 's1', name: 'Sodexo', taxId: '800999888' },
  { id: 's2', name: 'Sodexo', taxId: '800999888' },
];

describe('cliente de Sandor → cliente de Tower', () => {
  it.each([
    ['NIT con o sin dígito de verificación', { name: 'Gran Colombia', taxId: '900123456' }, 'gc'],
    ['NIT completo', { name: 'x', taxId: '900123456-7' }, 'gc'],
    ['nombre sin tildes, puntos ni mayúsculas', { name: 'la gran colombia sas' }, 'gc'],
    ['nombre exacto', { name: 'DEL ALBA', taxId: '' }, 'da'],
    ['nada coincide', { name: 'Karen', taxId: '111222333' }, null],
    ['nombre parecido no basta', { name: 'Gran Colombia' }, null],
    ['dos clientes con el mismo NIT: no adivina', { name: 'x', taxId: '800999888' }, null],
  ])('%s', (_n, customer, expected) => {
    expect(matchCustomer(customer, tower)).toBe(expected);
  });
});

it('una devolución por cada ambiente con unidades', () => {
  expect(splitByEnvironment({ frozen: 3, refrigerated: 0, dry: 2 })).toEqual([
    { environment: 'FROZEN', units: 3 },
    { environment: 'DRY', units: 2 },
  ]);
  expect(splitByEnvironment({ frozen: 0, refrigerated: 0, dry: 0 })).toEqual([{ environment: null, units: 0 }]);
});

it('un motivo desconocido o vacío queda como Otro', () => {
  expect(mapReason('PRODUCTO_NO_PEDIDO')).toBe('NO_PEDIDO');
  expect(mapReason('ALGO_NUEVO')).toBe('OTRO');
  expect(mapReason(null)).toBe('OTRO');
});
