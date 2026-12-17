import { RETURN_STATUS_LABELS, type ReturnStatus } from '../lib/types';

const classes: Record<ReturnStatus, string> = {
  EN_BODEGA: 'badge-yellow',
  DESTRUCCION_AUTORIZADA: 'badge-red',
  DESTRUIDA: 'badge-gray',
  DEVUELTA_CLIENTE: 'badge-green',
  REINTEGRADA: 'badge-blue',
  ANULADA: 'badge-gray',
  LISTO_REDESPACHO: 'badge-cyan',
  REDESPACHADO: 'badge-green',
};

export function ReturnStatusBadge({ status }: { status: ReturnStatus }) {
  return <span className={`${classes[status]} whitespace-nowrap`}>{RETURN_STATUS_LABELS[status]}</span>;
}
