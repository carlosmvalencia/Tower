import { useEffect, useId } from 'react';
import { useQuery } from '@tanstack/react-query';
import { useForm, useWatch } from 'react-hook-form';
import { api } from '../lib/api';
import {
  ENVIRONMENT_LABELS,
  RETURN_REASON_LABELS,
  RETURN_TYPE_LABELS,
  type CustomerOption,
  type CustomerSite,
  type Environment,
  type Paginated,
  type Product,
  type ReturnReason,
  type ReturnType,
} from '../lib/types';

export interface ReturnFormValues {
  customerId: string;
  siteId: string;
  type: ReturnType;
  reason: ReturnReason | '';
  receivedAt: string; // datetime-local
  environment: Environment | '';
  product: string;
  lotCode: string;
  documentRef: string;
  boxes: string;
  units: string;
  productTempC: string;
  vehicleTempC: string;
  deliveredBy: string;
  receivedBy: string;
  vehiclePlate: string;
  notes: string;
}

/** Fecha y hora local en el formato de <input type="datetime-local">. */
export function toLocalInput(d: Date): string {
  return new Date(d.getTime() - d.getTimezoneOffset() * 60_000).toISOString().slice(0, 16);
}

/** Valores listos para la API: los opcionales vacíos van como null. */
export function toPayload(v: ReturnFormValues) {
  const text = (s: string) => s.trim() || null;
  const temp = (s: string) => (normalizeTemp(s) === '' ? null : Number(normalizeTemp(s)));
  return {
    customerId: v.customerId,
    siteId: text(v.siteId),
    type: v.type,
    reason: v.reason,
    receivedAt: new Date(v.receivedAt).toISOString(),
    environment: v.environment,
    product: v.product.trim(),
    lotCode: text(v.lotCode),
    documentRef: text(v.documentRef),
    boxes: Number(v.boxes) || 0,
    units: Number(v.units) || 0,
    productTempC: temp(v.productTempC),
    vehicleTempC: temp(v.vehicleTempC),
    deliveredBy: v.deliveredBy.trim(),
    receivedBy: v.receivedBy.trim(),
    vehiclePlate: text(v.vehiclePlate),
    notes: text(v.notes),
  };
}

interface Props {
  defaults: ReturnFormValues;
  onSubmit: (values: ReturnFormValues) => void;
  error?: string | null;
  /** Va entre los campos y los botones (ej. las fotos). */
  children?: React.ReactNode;
  actions: React.ReactNode;
}

export function ReturnForm({ defaults, onSubmit, error, children, actions }: Props) {
  const uid = useId();
  const id = (name: string) => `${uid}-${name}`;
  const { register, handleSubmit, control, setValue, formState } = useForm<ReturnFormValues>({
    defaultValues: defaults,
  });
  const { errors } = formState;
  const [customerId, siteId, environment, reason] = useWatch({
    control,
    name: ['customerId', 'siteId', 'environment', 'reason'],
  });

  const customers = useQuery({
    queryKey: ['customers', 'options'],
    queryFn: async () => (await api.get<CustomerOption[]>('/customers/options')).data,
  });
  const sites = useQuery({
    queryKey: ['sites', customerId],
    enabled: !!customerId,
    queryFn: async () => (await api.get<CustomerSite[]>(`/customers/${customerId}/sites`)).data,
  });
  const products = useQuery({
    queryKey: ['products', 'all', customerId],
    enabled: !!customerId,
    queryFn: async () =>
      (await api.get<Paginated<Product>>('/products', { params: { customerId, pageSize: 100 } })).data.items,
  });

  // Los <select> se pintan antes de tener opciones: al llegar, se vuelve a fijar el valor.
  useEffect(() => {
    if (customers.data) setValue('customerId', customerId);
  }, [customers.data, customerId, setValue]);
  useEffect(() => {
    if (sites.data) setValue('siteId', siteId);
  }, [sites.data, siteId, setValue]);

  const cold = environment === 'FROZEN' || environment === 'REFRIGERATED';
  const required = { required: 'Requerido' };
  const person = { ...required, minLength: { value: 2, message: 'Muy corto' } };
  const whole = (v: string) => v === '' || /^\d+$/.test(v) || 'Escribe un número entero';
  const err = (name: keyof ReturnFormValues) =>
    errors[name] && <p className="text-xs text-red-600 mt-1">{errors[name]?.message}</p>;

  return (
    <form onSubmit={handleSubmit(onSubmit)} className="space-y-4" noValidate>
      <div className="card p-4 grid sm:grid-cols-2 gap-4">
        <div>
          <label className="label" htmlFor={id('customer')}>Cliente *</label>
          <select
            id={id('customer')}
            className="input"
            {...register('customerId', { ...required, onChange: () => setValue('siteId', '') })}
          >
            <option value="">Selecciona…</option>
            {customers.data?.map((c) => (
              <option key={c.id} value={c.id}>{c.name}</option>
            ))}
          </select>
          {err('customerId')}
        </div>
        <div>
          <label className="label" htmlFor={id('site')}>Sede que devuelve</label>
          <select id={id('site')} className="input" {...register('siteId')}>
            <option value="">
              {customerId && sites.data?.length === 0 ? 'El cliente no tiene sedes' : 'Sin especificar'}
            </option>
            {sites.data?.map((s) => (
              <option key={s.id} value={s.id}>{s.name}{s.city ? ` — ${s.city}` : ''}</option>
            ))}
          </select>
        </div>
        <div>
          <label className="label" htmlFor={id('type')}>Tipo de devolución *</label>
          <select id={id('type')} className="input" {...register('type', required)}>
            {Object.entries(RETURN_TYPE_LABELS).map(([v, l]) => <option key={v} value={v}>{l}</option>)}
          </select>
        </div>
        <div>
          <label className="label" htmlFor={id('reason')}>Motivo *</label>
          <select id={id('reason')} className="input" {...register('reason', required)}>
            <option value="">Selecciona…</option>
            {Object.entries(RETURN_REASON_LABELS).map(([v, l]) => <option key={v} value={v}>{l}</option>)}
          </select>
          {err('reason')}
        </div>
        <div>
          <label className="label" htmlFor={id('doc')}>Remisión o factura de origen</label>
          <input id={id('doc')} className="input" placeholder="Ej: SM-0012" {...register('documentRef')} />
        </div>
        <div>
          <label className="label" htmlFor={id('date')}>Fecha y hora de ingreso *</label>
          <input id={id('date')} type="datetime-local" className="input" {...register('receivedAt', required)} />
          {err('receivedAt')}
        </div>
      </div>

      <div className="card p-4 grid grid-cols-2 gap-4">
        <div className="col-span-2 sm:col-span-1">
          <label className="label" htmlFor={id('product')}>Producto *</label>
          <input id={id('product')} className="input" list={id('products')} autoComplete="off" {...register('product', person)} />
          <datalist id={id('products')}>
            {products.data?.map((p) => <option key={p.id} value={`${p.code} — ${p.name}`} />)}
          </datalist>
          {err('product')}
        </div>
        <div className="col-span-2 sm:col-span-1">
          <label className="label" htmlFor={id('lot')}>Lote</label>
          <input id={id('lot')} className="input" {...register('lotCode')} />
        </div>
        <div>
          <label className="label" htmlFor={id('boxes')}>Cajas</label>
          <input
            id={id('boxes')}
            className="input"
            inputMode="numeric"
            {...register('boxes', {
              validate: (v, f) => {
                if (whole(v) !== true) return whole(v);
                return Number(v) + Number(f.units) > 0 || 'Registra cajas o unidades';
              },
            })}
          />
          {err('boxes')}
        </div>
        <div>
          <label className="label" htmlFor={id('units')}>Unidades</label>
          <input id={id('units')} className="input" inputMode="numeric" {...register('units', { validate: whole })} />
          {err('units')}
        </div>
        <div className="col-span-2">
          <label className="label" htmlFor={id('env')}>Ambiente al que ingresa *</label>
          <select id={id('env')} className="input" {...register('environment', required)}>
            <option value="">Selecciona…</option>
            {Object.entries(ENVIRONMENT_LABELS).map(([v, l]) => <option key={v} value={v}>{l}</option>)}
          </select>
          {err('environment')}
        </div>
        {/* Sin inputMode numérico: el teclado de varios celulares no trae el signo menos */}
        <div>
          <label className="label" htmlFor={id('tempP')}>Temp. producto{cold && ' *'}</label>
          <input
            id={id('tempP')}
            className="input"
            placeholder="°C, ej: -18"
            {...register('productTempC', { validate: (v) => tempError(v, cold) })}
          />
          {err('productTempC')}
        </div>
        <div>
          <label className="label" htmlFor={id('tempV')}>Temp. vehículo</label>
          <input id={id('tempV')} className="input" placeholder="°C" {...register('vehicleTempC', { validate: (v) => tempError(v, false) })} />
          {err('vehicleTempC')}
        </div>
      </div>

      <div className="card p-4 grid sm:grid-cols-3 gap-4">
        <div>
          <label className="label" htmlFor={id('from')}>Quién entrega *</label>
          <input id={id('from')} className="input" {...register('deliveredBy', person)} />
          {err('deliveredBy')}
        </div>
        <div>
          <label className="label" htmlFor={id('to')}>Quién recibe *</label>
          <input id={id('to')} className="input" {...register('receivedBy', person)} />
          {err('receivedBy')}
        </div>
        <div>
          <label className="label" htmlFor={id('plate')}>Placa</label>
          <input id={id('plate')} className="input uppercase" maxLength={10} {...register('vehiclePlate')} />
        </div>
        <div className="sm:col-span-3">
          <label className="label" htmlFor={id('notes')}>Notas{reason === 'OTRO' && ' *'}</label>
          <textarea
            id={id('notes')}
            className="input"
            rows={2}
            {...register('notes', { validate: (v, f) => f.reason !== 'OTRO' || !!v.trim() || 'Explica el motivo' })}
          />
          {err('notes')}
        </div>
      </div>

      {children}
      {error && (
        <div role="alert" className="rounded-md bg-red-50 border border-red-200 text-red-800 text-sm p-3">{error}</div>
      )}
      {actions}
    </form>
  );
}

function normalizeTemp(v: string): string {
  return v.trim().replace(',', '.').replace(/[−–]/, '-');
}

function tempError(raw: string, isRequired: boolean): true | string {
  const v = normalizeTemp(raw);
  if (v === '') return !isRequired || 'Obligatoria en refrigerado y congelado';
  if (!/^-?\d+(\.\d)?$/.test(v)) return 'Escribe un número, ej: -18 o 4,5';
  return (Number(v) >= -60 && Number(v) <= 80) || 'Fuera de rango';
}
