import { useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ArrowLeft, Pencil } from 'lucide-react';
import { api } from '../lib/api';
import { useAuthStore } from '../lib/auth-store';
import { apiError } from '../lib/errors';
import {
  ENVIRONMENT_LABELS,
  RETURN_REASON_LABELS,
  RETURN_STATUS_LABELS,
  RETURN_TYPE_LABELS,
  type ReturnRecord,
  type ReturnStatus,
  type UserRole,
} from '../lib/types';
import { lateText } from '../components/LateReturns';
import { Modal } from '../components/Modal';
import { PhotoGallery } from '../components/PhotoGallery';
import { ReturnForm, toLocalInput, toPayload, type ReturnFormValues } from '../components/ReturnForm';
import { ReturnStatusBadge } from '../components/ReturnStatusBadge';
import { quantity } from './Returns';

interface Action {
  to: ReturnStatus;
  label: string;
  className: string;
  roles: UserRole[];
  hint?: string;
  person?: string;
  reference?: string;
  referenceRequired?: boolean;
  noteRequired?: boolean;
}

const ALL: UserRole[] = ['ADMIN', 'SUPERVISOR', 'OPERARIO'];
const SUPERVISOR: UserRole[] = ['ADMIN', 'SUPERVISOR'];

const REOPEN: Action = {
  to: 'EN_BODEGA',
  label: 'Reabrir',
  className: 'btn-secondary',
  roles: ['ADMIN'],
  noteRequired: true,
  hint: 'Vuelve a quedar en bodega, por definir. El cambio queda en el historial.',
};

// Espejo de apps/api/src/returns/return-flow.ts, que es quien decide.
const ACTIONS: Record<ReturnStatus, Action[]> = {
  EN_BODEGA: [
    {
      to: 'LISTO_REDESPACHO',
      label: 'Listo para redespacho',
      className: 'btn-primary',
      roles: ALL,
      hint: 'Queda en bodega, alistada para volver a salir hacia el punto de entrega.',
    },
    {
      to: 'DEVUELTA_CLIENTE',
      label: 'Devolver al cliente',
      className: 'btn-secondary',
      roles: ALL,
      person: 'Quién recibe por parte del cliente',
      reference: 'Remisión de entrega',
    },
    {
      to: 'DESTRUCCION_AUTORIZADA',
      label: 'Autorizar destrucción',
      className: 'btn-danger',
      roles: SUPERVISOR,
      person: 'Quién autoriza la destrucción',
      reference: 'Documento o correo de autorización',
    },
    {
      to: 'REINTEGRADA',
      label: 'Reintegrar al inventario',
      className: 'btn-secondary',
      roles: SUPERVISOR,
      reference: 'Código de la entrada (EM) o del ajuste (AJ)',
      referenceRequired: true,
      hint: 'Este cambio no suma inventario. Primero registra la entrada (EM) o el ajuste de suma (AJ) y escribe aquí su código.',
    },
    {
      to: 'ANULADA',
      label: 'Anular',
      className: 'btn-secondary',
      roles: SUPERVISOR,
      noteRequired: true,
      hint: 'Solo para registros hechos por error. No se borra: queda anulada y con su historial.',
    },
  ],
  DESTRUCCION_AUTORIZADA: [
    {
      to: 'DESTRUIDA',
      label: 'Registrar destrucción',
      className: 'btn-danger',
      roles: SUPERVISOR,
      person: 'Quién realizó la destrucción',
      reference: 'No. de acta o certificado',
    },
    { to: 'EN_BODEGA', label: 'Revertir autorización', className: 'btn-secondary', roles: SUPERVISOR, noteRequired: true },
  ],
  LISTO_REDESPACHO: [
    {
      to: 'REDESPACHADO',
      label: 'Marcar redespachado',
      className: 'btn-primary',
      roles: ALL,
      reference: 'Guía o remisión con la que sale',
    },
    {
      to: 'EN_BODEGA',
      label: 'Ya no se redespacha',
      className: 'btn-secondary',
      roles: ALL,
      noteRequired: true,
      hint: 'Vuelve a quedar en bodega, por definir.',
    },
  ],
  REDESPACHADO: [REOPEN],
  DESTRUIDA: [REOPEN],
  DEVUELTA_CLIENTE: [REOPEN],
  REINTEGRADA: [REOPEN],
  ANULADA: [REOPEN],
};

const PERSON_LABELS: Partial<Record<ReturnStatus, string>> = {
  DEVUELTA_CLIENTE: 'Recibió',
  DESTRUCCION_AUTORIZADA: 'Autorizó',
  DESTRUIDA: 'Realizó',
};

const dateTime = (iso: string) => new Date(iso).toLocaleString('es-CO', { dateStyle: 'medium', timeStyle: 'short' });
const temp = (v?: string | null) => (v == null ? '—' : `${Number(v).toLocaleString('es-CO')} °C`);

export function ReturnDetailPage() {
  const { id } = useParams<{ id: string }>();
  const queryClient = useQueryClient();
  const role = useAuthStore((s) => s.user?.role);
  const [action, setAction] = useState<Action | null>(null);
  const [editing, setEditing] = useState(false);

  const { data: r, error } = useQuery({
    queryKey: ['return', id],
    queryFn: async () => (await api.get<ReturnRecord>(`/returns/${id}`)).data,
  });

  const updated = (record: ReturnRecord) => {
    queryClient.setQueryData(['return', id], record);
    queryClient.invalidateQueries({ queryKey: ['returns'] });
    queryClient.invalidateQueries({ queryKey: ['dashboard'] });
  };

  const edit = useMutation({
    mutationFn: async (v: ReturnFormValues) => (await api.patch<ReturnRecord>(`/returns/${id}`, toPayload(v))).data,
    onSuccess: (record) => {
      updated(record);
      setEditing(false);
    },
  });

  if (error) {
    return <div role="alert" className="text-sm text-red-700">{apiError(error, 'No se pudo cargar la devolución')}</div>;
  }
  if (!r) return <div className="text-slate-500 text-sm">Cargando…</div>;

  const actions = ACTIONS[r.status].filter((a) => role && a.roles.includes(role));
  const canEdit = r.status === 'EN_BODEGA' && !!role && SUPERVISOR.includes(role);

  const facts: [string, string][] = [
    ['Tipo', RETURN_TYPE_LABELS[r.type]],
    ['Motivo', RETURN_REASON_LABELS[r.reason]],
    ['Remisión / factura', r.documentRef ?? '—'],
    ['Fecha de ingreso', dateTime(r.receivedAt)],
    ['Producto', r.product],
    ['Lote', r.lotCode ?? '—'],
    ['Cantidad', quantity(r)],
    ['Ambiente', ENVIRONMENT_LABELS[r.environment]],
    ['Temp. del producto', temp(r.productTempC)],
    ['Temp. del vehículo', temp(r.vehicleTempC)],
    ['Entrega', r.deliveredBy],
    ['Recibe', r.receivedBy],
    ['Placa', r.vehiclePlate ?? '—'],
  ];

  return (
    <div className="max-w-4xl">
      <Link to="/returns" className="inline-flex items-center gap-1 text-sm text-brand-700 mb-3">
        <ArrowLeft size={16} /> Devoluciones
      </Link>

      <div className="mb-4">
        <h1 className="text-2xl font-bold text-slate-900">
          <span className="font-mono mr-3">{r.code}</span>
          <span className="text-lg font-medium text-slate-600">
            {r.customer.name}
            {r.site && ` · ${r.site.name}`}
          </span>
        </h1>
        <div className="mt-2 flex flex-wrap gap-1">
          <ReturnStatusBadge status={r.status} />
          {!!r.daysLate && <span className="badge-red">Llegó con {lateText(r.daysLate)} de mora</span>}
        </div>
      </div>

      {actions.length > 0 && (
        <div className="flex flex-wrap gap-2 mb-5">
          {actions.map((a) => (
            <button key={a.to} className={a.className} onClick={() => setAction(a)}>
              {a.label}
            </button>
          ))}
        </div>
      )}

      <section className="card p-4 mb-4">
        <div className="flex items-center justify-between mb-3">
          <h2 className="font-semibold text-sm">Datos</h2>
          {canEdit && (
            <button
              className="btn-secondary text-xs"
              onClick={() => {
                edit.reset();
                setEditing(true);
              }}
            >
              <Pencil size={13} className="mr-1" /> Corregir
            </button>
          )}
        </div>
        <dl className="grid grid-cols-2 sm:grid-cols-3 gap-x-4 gap-y-3 text-sm">
          {facts.map(([label, value]) => (
            <div key={label} className="min-w-0">
              <dt className="text-xs text-slate-500">{label}</dt>
              <dd className="text-slate-900 break-words">{value}</dd>
            </div>
          ))}
        </dl>
        {r.notes && (
          <p className="text-sm text-slate-700 mt-3 pt-3 border-t border-slate-100 whitespace-pre-line">{r.notes}</p>
        )}
      </section>

      <section className="card p-4 mb-4">
        <h2 className="font-semibold text-sm mb-3">Fotos</h2>
        <PhotoGallery
          photos={r.photos}
          onUpload={async (file) => {
            const form = new FormData();
            form.append('photos', file);
            const res = await api.post<ReturnRecord>(`/returns/${id}/photos`, form, {
              headers: { 'Content-Type': 'multipart/form-data' },
            });
            updated(res.data);
          }}
        />
      </section>

      <section className="card p-4">
        <h2 className="font-semibold text-sm mb-3">Historial</h2>
        <ol className="space-y-4">
          {[...r.events].reverse().map((e) => (
            <li key={e.id} className="text-sm border-l-2 border-slate-200 pl-3">
              <div className="font-medium text-slate-900">
                {e.byName === 'Sandor'
                  ? 'Aviso de Sandor'
                  : e.fromStatus === e.toStatus
                    ? 'Corrección de datos'
                    : RETURN_STATUS_LABELS[e.toStatus]}
              </div>
              {(e.personName || e.reference) && (
                <div className="text-slate-700">
                  {[
                    e.personName && `${PERSON_LABELS[e.toStatus] ?? 'Persona'}: ${e.personName}`,
                    e.reference && `${e.byName === 'Sandor' ? 'Guía' : 'Documento'}: ${e.reference}`,
                  ]
                    .filter(Boolean)
                    .join(' · ')}
                </div>
              )}
              {e.note && <div className="text-slate-700 whitespace-pre-line break-words">{e.note}</div>}
              <div className="text-xs text-slate-500 mt-0.5">
                {dateTime(e.createdAt)}
                {e.byName !== 'Sandor' && ` · registró ${e.byName}`}
              </div>
            </li>
          ))}
        </ol>
      </section>

      {action && <StatusModal record={r} action={action} onClose={() => setAction(null)} onDone={updated} />}

      <Modal open={editing} title={`Corregir ${r.code}`} onClose={() => setEditing(false)} size="lg">
        <ReturnForm
          defaults={{
            customerId: r.customerId,
            siteId: r.siteId ?? '',
            type: r.type,
            reason: r.reason,
            receivedAt: toLocalInput(new Date(r.receivedAt)),
            environment: r.environment,
            product: r.product,
            lotCode: r.lotCode ?? '',
            documentRef: r.documentRef ?? '',
            boxes: String(r.boxes),
            units: String(r.units),
            productTempC: r.productTempC ?? '',
            vehicleTempC: r.vehicleTempC ?? '',
            deliveredBy: r.deliveredBy,
            receivedBy: r.receivedBy,
            vehiclePlate: r.vehiclePlate ?? '',
            notes: r.notes ?? '',
          }}
          onSubmit={(v) => edit.mutate(v)}
          error={edit.error ? apiError(edit.error, 'No se pudo guardar') : null}
          actions={
            <div className="flex justify-end gap-2">
              <button type="button" className="btn-secondary" onClick={() => setEditing(false)}>
                Cancelar
              </button>
              <button type="submit" className="btn-primary" disabled={edit.isPending}>
                {edit.isPending ? 'Guardando…' : 'Guardar corrección'}
              </button>
            </div>
          }
        />
      </Modal>
    </div>
  );
}

interface StatusModalProps {
  record: ReturnRecord;
  action: Action;
  onClose: () => void;
  onDone: (r: ReturnRecord) => void;
}

function StatusModal({ record, action, onClose, onDone }: StatusModalProps) {
  const [personName, setPersonName] = useState('');
  const [reference, setReference] = useState('');
  const [note, setNote] = useState('');

  const change = useMutation({
    mutationFn: async () =>
      (
        await api.post<ReturnRecord>(`/returns/${record.id}/status`, {
          status: action.to,
          personName: personName.trim() || undefined,
          reference: reference.trim() || undefined,
          note: note.trim() || undefined,
        })
      ).data,
    onSuccess: (r) => {
      onDone(r);
      onClose();
    },
  });

  return (
    <Modal open title={action.label} onClose={onClose} size="sm">
      <form
        className="space-y-4"
        onSubmit={(e) => {
          e.preventDefault();
          change.mutate();
        }}
      >
        <p className="text-sm text-slate-600">
          {record.code} · {record.product} · {quantity(record)}
        </p>
        {action.hint && (
          <p className="text-sm text-amber-900 bg-amber-50 border border-amber-200 rounded-md p-3">{action.hint}</p>
        )}
        {action.person && (
          <div>
            <label className="label" htmlFor="personName">{action.person} *</label>
            <input id="personName" className="input" required value={personName} onChange={(e) => setPersonName(e.target.value)} />
          </div>
        )}
        {action.reference && (
          <div>
            <label className="label" htmlFor="reference">
              {action.reference}
              {action.referenceRequired && ' *'}
            </label>
            <input
              id="reference"
              className="input"
              required={action.referenceRequired}
              value={reference}
              onChange={(e) => setReference(e.target.value)}
            />
          </div>
        )}
        <div>
          <label className="label" htmlFor="note">{action.noteRequired ? 'Motivo *' : 'Nota'}</label>
          <textarea id="note" className="input" rows={2} required={action.noteRequired} value={note} onChange={(e) => setNote(e.target.value)} />
        </div>
        {change.error && (
          <div role="alert" className="rounded-md bg-red-50 border border-red-200 text-red-800 text-sm p-3">
            {apiError(change.error, 'No se pudo guardar el cambio')}
          </div>
        )}
        <div className="flex justify-end gap-2">
          <button type="button" className="btn-secondary" onClick={onClose}>
            Cancelar
          </button>
          <button type="submit" className={action.className} disabled={change.isPending}>
            {change.isPending ? 'Guardando…' : action.label}
          </button>
        </div>
      </form>
    </Modal>
  );
}
