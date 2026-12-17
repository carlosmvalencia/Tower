import { useState } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { api } from '../lib/api';
import { useAuthStore } from '../lib/auth-store';
import { apiError } from '../lib/errors';
import { Modal } from './Modal';

interface CancelButtonProps {
  kind: 'entrada' | 'salida';
  code: string;
  /** Ruta del documento en la API, ej. /receipts/abc */
  path: string;
  status: 'DRAFT' | 'CONFIRMED' | 'CANCELLED';
}

const EFFECT = {
  entrada: 'La mercancía que sumó esta entrada se descontará del inventario.',
  salida: 'La mercancía de esta salida volverá al inventario, a los mismos lotes.',
};

/** Botón de anular una entrada o salida. Solo lo ve el administrador. */
export function CancelButton({ kind, code, path, status }: CancelButtonProps) {
  const queryClient = useQueryClient();
  const isAdmin = useAuthStore((s) => s.user?.role === 'ADMIN');
  const [open, setOpen] = useState(false);
  const [reason, setReason] = useState('');

  const cancel = useMutation({
    mutationFn: async () => api.post(`${path}/cancel`, { reason: reason.trim() }),
    onSuccess: () => {
      // Cambian el documento, los listados, el inventario y el tablero.
      queryClient.invalidateQueries();
      setOpen(false);
    },
  });

  if (!isAdmin || status === 'CANCELLED') return null;

  return (
    <>
      <button
        type="button"
        className="btn-danger print:hidden"
        onClick={() => {
          cancel.reset();
          setReason('');
          setOpen(true);
        }}
      >
        Anular
      </button>
      <Modal open={open} title={`Anular ${kind} ${code}`} onClose={() => setOpen(false)} size="sm">
        <form
          className="space-y-4"
          onSubmit={(e) => {
            e.preventDefault();
            cancel.mutate();
          }}
        >
          <p className="text-sm text-amber-900 bg-amber-50 border border-amber-200 rounded-md p-3">
            {status === 'CONFIRMED' ? EFFECT[kind] : `Esta ${kind} no se ha confirmado: el inventario no cambia.`} No se
            borra: queda anulada con tu nombre y el motivo. Esto no se puede deshacer.
          </p>
          <div>
            <label className="label" htmlFor="cancel-reason">Motivo *</label>
            <textarea
              id="cancel-reason"
              className="input"
              rows={2}
              required
              minLength={3}
              maxLength={500}
              value={reason}
              onChange={(e) => setReason(e.target.value)}
            />
          </div>
          {cancel.error && (
            <div role="alert" className="rounded-md bg-red-50 border border-red-200 text-red-800 text-sm p-3">
              {apiError(cancel.error, 'No se pudo anular')}
            </div>
          )}
          <div className="flex justify-end gap-2">
            <button type="button" className="btn-secondary" onClick={() => setOpen(false)}>
              Volver
            </button>
            <button type="submit" className="btn-danger" disabled={cancel.isPending}>
              {cancel.isPending ? 'Anulando…' : `Anular ${kind}`}
            </button>
          </div>
        </form>
      </Modal>
    </>
  );
}

interface CancelledNoticeProps {
  cancelledAt?: string | null;
  cancelledBy?: string | null;
  cancelReason?: string | null;
}

export function CancelledNotice({ cancelledAt, cancelledBy, cancelReason }: CancelledNoticeProps) {
  if (!cancelledAt) return null;
  return (
    <div className="rounded-md bg-slate-100 border border-slate-300 text-slate-800 text-sm p-3 mb-4">
      Anulada por {cancelledBy} el{' '}
      {new Date(cancelledAt).toLocaleString('es-CO', { dateStyle: 'long', timeStyle: 'short' })}
      <div className="break-words">Motivo: {cancelReason}</div>
    </div>
  );
}
