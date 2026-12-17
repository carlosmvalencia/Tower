import { useEffect, useMemo, useRef, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ArrowLeft, Camera, X } from 'lucide-react';
import { api } from '../lib/api';
import { useAuthStore } from '../lib/auth-store';
import { apiError } from '../lib/errors';
import { shrinkImage } from '../lib/shrink-image';
import type { ExpectedReturn, ReturnRecord } from '../lib/types';
import { expectedSummary } from '../components/ExpectedReturns';
import { PageHeader } from '../components/PageHeader';
import { ReturnForm, toLocalInput, toPayload, type ReturnFormValues } from '../components/ReturnForm';

const MAX_PHOTOS = 10;

/** Devolución nueva. Con ?expected=… recibe una que viene en camino desde Sandor. */
export function ReturnNewPage() {
  const expectedId = useSearchParams()[0].get('expected');
  const { data, error } = useQuery({
    queryKey: ['expected-returns', expectedId],
    enabled: !!expectedId,
    queryFn: async () => (await api.get<ExpectedReturn>(`/expected-returns/${expectedId}`)).data,
  });
  if (error) {
    return <div role="alert" className="text-sm text-red-700">{apiError(error, 'No se pudo cargar la devolución')}</div>;
  }
  if (expectedId && !data) return <div className="text-slate-500 text-sm">Cargando…</div>;
  if (data && data.status !== 'PENDIENTE') {
    return (
      <p className="text-sm text-slate-700">
        La guía {data.guide} ya fue recibida o cerrada.{' '}
        <Link to="/returns" className="text-brand-700 underline">Ver devoluciones</Link>
      </p>
    );
  }
  return <NewReturn expected={data} />;
}

function NewReturn({ expected }: { expected?: ExpectedReturn }) {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const userName = useAuthStore((s) => s.user?.fullName ?? '');
  const inputRef = useRef<HTMLInputElement>(null);
  const [photos, setPhotos] = useState<File[]>([]);
  const [error, setError] = useState<string | null>(null);

  const [defaults] = useState<ReturnFormValues>(() => ({
    customerId: expected?.customerId ?? '',
    siteId: '',
    type: expected && !expected.partial ? 'TOTAL' : 'PARCIAL',
    reason: expected?.reason ?? '',
    receivedAt: toLocalInput(new Date()),
    environment: expected?.environment ?? '',
    product: '',
    lotCode: '',
    documentRef: expected?.guide.slice(0, 60) ?? '',
    boxes: '',
    units: '',
    productTempC: '',
    vehicleTempC: '',
    deliveredBy: expected?.driverName ?? '',
    receivedBy: userName,
    vehiclePlate: expected?.vehiclePlate?.slice(0, 10) ?? '',
    notes: expected?.reason === 'OTRO' ? expected.reasonText : '',
  }));

  const previews = useMemo(() => photos.map((f) => URL.createObjectURL(f)), [photos]);
  useEffect(() => () => previews.forEach((u) => URL.revokeObjectURL(u)), [previews]);

  const save = useMutation({
    mutationFn: async (values: ReturnFormValues) => {
      const form = new FormData();
      if (expected) form.append('expectedReturnId', expected.id);
      for (const [key, value] of Object.entries(toPayload(values))) {
        if (value !== null) form.append(key, String(value));
      }
      for (const photo of photos) form.append('photos', await shrinkImage(photo));
      const res = await api.post<ReturnRecord>('/returns', form, {
        headers: { 'Content-Type': 'multipart/form-data' },
      });
      return res.data;
    },
    onSuccess: (record) => {
      queryClient.invalidateQueries({ queryKey: ['returns'] });
      queryClient.invalidateQueries({ queryKey: ['expected-returns'], exact: true });
      queryClient.invalidateQueries({ queryKey: ['dashboard'] });
      navigate(`/returns/${record.id}`, { replace: true });
    },
    onError: (e) => setError(apiError(e, 'No se pudo guardar. Revisa la conexión e intenta de nuevo')),
  });

  const submit = (values: ReturnFormValues) => {
    if (photos.length === 0) {
      setError('Adjunta al menos una foto de la devolución');
      return;
    }
    setError(null);
    save.mutate(values);
  };

  return (
    <div className="max-w-3xl">
      <Link to="/returns" className="inline-flex items-center gap-1 text-sm text-brand-700 mb-3">
        <ArrowLeft size={16} /> Devoluciones
      </Link>
      <PageHeader title={expected ? `Recibir guía ${expected.guide}` : 'Nueva devolución'} />

      {expected && (
        <div className="card p-4 mb-4 flex gap-3 text-sm">
          {expected.photoUrl && (
            <a href={expected.photoUrl} target="_blank" rel="noreferrer" className="shrink-0">
              <img
                src={expected.photoUrl}
                alt="Foto del conductor"
                className="w-20 h-20 object-cover rounded-md border border-slate-200"
              />
            </a>
          )}
          <div className="text-slate-700">
            <div className="font-medium text-slate-900">
              {expected.customerName}, en {expected.pointName}
            </div>
            <div>{expectedSummary(expected)}</div>
            <div>Motivo: {expected.reasonText}</div>
            <div className="mt-1 text-slate-900">Cuenta lo que llegó y toma la temperatura antes de guardar.</div>
            {!expected.customerId && (
              <div className="mt-1 text-amber-800">
                No encontramos este cliente en Tower. Elígelo abajo y quedará recordado para la próxima.
              </div>
            )}
          </div>
        </div>
      )}

      <ReturnForm
        defaults={defaults}
        onSubmit={submit}
        error={error}
        actions={
          <button type="submit" className="btn-primary w-full py-3" disabled={save.isPending}>
            {save.isPending ? 'Guardando…' : 'Registrar devolución'}
          </button>
        }
      >
        <div className="card p-4">
          <div className="label">Fotos de la devolución *</div>
          <div className="flex gap-3 flex-wrap">
            {previews.map((url, i) => (
              <div key={url} className="relative">
                <img src={url} alt={`Foto ${i + 1}`} className="w-20 h-20 object-cover rounded-md border border-slate-200" />
                <button
                  type="button"
                  onClick={() => setPhotos((p) => p.filter((_, j) => j !== i))}
                  aria-label={`Quitar foto ${i + 1}`}
                  className="absolute -top-2 -right-2 bg-slate-700 text-white rounded-full p-1.5"
                >
                  <X size={12} />
                </button>
              </div>
            ))}
            {photos.length < MAX_PHOTOS && (
              <button
                type="button"
                onClick={() => inputRef.current?.click()}
                className="w-20 h-20 rounded-md border-2 border-dashed border-slate-300 flex flex-col items-center justify-center text-slate-500 hover:border-brand-500 hover:text-brand-700"
              >
                <Camera size={22} />
                <span className="text-[11px] mt-1">Agregar</span>
              </button>
            )}
          </div>
          <input
            ref={inputRef}
            type="file"
            accept="image/*"
            multiple
            className="hidden"
            onChange={(e) => {
              const picked = [...(e.target.files ?? [])];
              setPhotos((p) => [...p, ...picked].slice(0, MAX_PHOTOS));
              if (picked.length) setError(null);
              e.target.value = '';
            }}
          />
        </div>
      </ReturnForm>
    </div>
  );
}
