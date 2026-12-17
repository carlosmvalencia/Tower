import { ReturnStatus as S, UserRole } from '@prisma/client';

interface Transition {
  /** Solo SUPERVISOR o ADMIN. */
  supervisor?: boolean;
  /** Solo ADMIN: reabrir una devolución ya cerrada. */
  admin?: boolean;
  /** Persona que debe quedar registrada en el cambio. */
  person?: string;
  /** Documento que debe quedar registrado en el cambio. */
  reference?: string;
  /** El cambio exige una nota. */
  note?: boolean;
}

const REOPEN: Transition = { admin: true, note: true };

/** Cambios de estado permitidos. Lo que no está aquí se rechaza. */
export const RETURN_TRANSITIONS: Record<S, Partial<Record<S, Transition>>> = {
  EN_BODEGA: {
    DEVUELTA_CLIENTE: { person: 'quién recibe por parte del cliente' },
    DESTRUCCION_AUTORIZADA: { supervisor: true, person: 'quién autoriza la destrucción' },
    REINTEGRADA: { supervisor: true, reference: 'el código de la entrada (EM) o del ajuste (AJ)' },
    ANULADA: { supervisor: true, note: true },
    LISTO_REDESPACHO: {},
  },
  LISTO_REDESPACHO: {
    REDESPACHADO: {},
    EN_BODEGA: { note: true },
  },
  DESTRUCCION_AUTORIZADA: {
    DESTRUIDA: { supervisor: true, person: 'quién realizó la destrucción' },
    EN_BODEGA: { supervisor: true, note: true },
  },
  DESTRUIDA: { EN_BODEGA: REOPEN },
  DEVUELTA_CLIENTE: { EN_BODEGA: REOPEN },
  REINTEGRADA: { EN_BODEGA: REOPEN },
  ANULADA: { EN_BODEGA: REOPEN },
  REDESPACHADO: { EN_BODEGA: REOPEN },
};

export interface TransitionInput {
  personName?: string;
  reference?: string;
  note?: string;
}

export interface TransitionError {
  message: string;
  forbidden?: boolean;
}

/** Devuelve el motivo del rechazo, o null si el cambio es válido. */
export function transitionError(
  from: S,
  to: S,
  role: UserRole,
  input: TransitionInput,
): TransitionError | null {
  const rule = RETURN_TRANSITIONS[from][to];
  if (!rule) return { message: 'Ese cambio de estado no está permitido desde el estado actual' };
  if (rule.admin && role !== UserRole.ADMIN) {
    return { message: 'Solo un administrador puede reabrir una devolución cerrada', forbidden: true };
  }
  if (rule.supervisor && role === UserRole.OPERARIO) {
    return { message: 'Solo un supervisor o administrador puede hacer este cambio', forbidden: true };
  }
  if (rule.person && !input.personName?.trim()) return { message: `Falta registrar ${rule.person}` };
  if (rule.reference && !input.reference?.trim()) return { message: `Falta registrar ${rule.reference}` };
  if (rule.note && !input.note?.trim()) return { message: 'Explica el motivo en la nota' };
  return null;
}
