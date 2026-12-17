import { Environment, ReturnReason } from '@prisma/client';
import { normalizeName } from '../dashboard/metrics';

interface Candidate {
  id: string;
  name: string;
  taxId: string | null;
}

/**
 * Busca el cliente de Tower por NIT y, si no, por nombre. Solo acepta una
 * coincidencia única: ante la duda devuelve null y bodega lo elige al recibir.
 */
export function matchCustomer(
  sandor: { name: string; taxId?: string | null },
  candidates: Candidate[],
): string | null {
  const only = (found: Candidate[]) => (found.length === 1 ? found[0].id : null);
  const nit = digits(sandor.taxId);
  if (nit.length >= 8) {
    const byNit = candidates.filter((c) => sameNit(nit, digits(c.taxId)));
    if (byNit.length > 0) return only(byNit);
  }
  const name = normalizeName(sandor.name);
  return only(candidates.filter((c) => normalizeName(c.name) === name));
}

function digits(s?: string | null): string {
  return (s ?? '').replace(/\D/g, '');
}

/** El mismo NIT puede estar con o sin dígito de verificación. */
function sameNit(a: string, b: string): boolean {
  if (b.length < 8) return false;
  if (a === b) return true;
  const [short, long] = a.length < b.length ? [a, b] : [b, a];
  return short.length === 9 && long.length === 10 && long.startsWith(short);
}

const REASONS: Record<string, ReturnReason> = {
  PRODUCTO_NO_PEDIDO: ReturnReason.NO_PEDIDO,
  PRODUCTO_TROCADO: ReturnReason.ERROR_DESPACHO,
  PRODUCTO_NO_FACTURADO: ReturnReason.DOCUMENTOS,
  LLEGADA_FUERA_HORARIO: ReturnReason.FUERA_HORARIO,
  ORDEN_COMPRA_NO_EXISTE: ReturnReason.DOCUMENTOS,
  FACTURA_VENCIDA: ReturnReason.DOCUMENTOS,
  FECHA_VENCIMIENTO_CORTA: ReturnReason.VENCIMIENTO,
  PRODUCTO_VENCIDO: ReturnReason.VENCIMIENTO,
  AVISO_DESPACHO_NO_CARGADO: ReturnReason.DOCUMENTOS,
};

export function mapReason(sandorReason?: string | null): ReturnReason {
  return REASONS[sandorReason ?? ''] ?? ReturnReason.OTRO;
}

/** Una devolución por ambiente con unidades; si la guía no trae, una sin ambiente. */
export function splitByEnvironment(units: {
  frozen: number;
  refrigerated: number;
  dry: number;
}): { environment: Environment | null; units: number }[] {
  const parts = [
    { environment: Environment.FROZEN, units: units.frozen },
    { environment: Environment.REFRIGERATED, units: units.refrigerated },
    { environment: Environment.DRY, units: units.dry },
  ].filter((p) => p.units > 0);
  return parts.length > 0 ? parts : [{ environment: null, units: 0 }];
}
