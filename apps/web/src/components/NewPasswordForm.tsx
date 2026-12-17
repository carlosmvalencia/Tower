import { useState } from 'react';
import { useForm } from 'react-hook-form';

interface Values {
  currentPassword: string;
  newPassword: string;
  confirm: string;
}

interface Props {
  /** Etiqueta de la clave actual; sin ella no se pide (enlace del correo). */
  currentLabel?: string;
  onSubmit: (values: Values) => void;
  error?: string | null;
  pending: boolean;
}

export function NewPasswordForm({ currentLabel, onSubmit, error, pending }: Props) {
  const [visible, setVisible] = useState(false);
  const { register, handleSubmit, formState: { errors } } = useForm<Values>();
  const type = visible ? 'text' : 'password';

  const field = (
    name: keyof Values,
    label: string,
    autoComplete: string,
    rules: Parameters<typeof register>[1],
  ) => (
    <div>
      <label className="label" htmlFor={name}>{label}</label>
      <input id={name} type={type} className="input" autoComplete={autoComplete} {...register(name, rules)} />
      {errors[name] && <p className="text-xs text-red-600 mt-1">{errors[name]?.message}</p>}
    </div>
  );

  return (
    <form onSubmit={handleSubmit(onSubmit)} className="space-y-4" noValidate>
      {currentLabel && field('currentPassword', currentLabel, 'current-password', { required: 'Requerida' })}
      {field('newPassword', 'Contraseña nueva', 'new-password', {
        required: 'Requerida',
        minLength: { value: 8, message: 'Mínimo 8 caracteres' },
        maxLength: { value: 72, message: 'Máximo 72 caracteres' },
      })}
      {field('confirm', 'Repite la contraseña nueva', 'new-password', {
        validate: (v: string | undefined, all: Values) => v === all.newPassword || 'No coincide con la contraseña nueva',
      })}
      <label className="flex items-center gap-2 text-sm text-slate-700">
        <input type="checkbox" checked={visible} onChange={(e) => setVisible(e.target.checked)} /> Mostrar lo que escribo
      </label>
      {error && (
        <div role="alert" className="rounded-md bg-red-50 border border-red-200 text-red-800 text-sm p-3">{error}</div>
      )}
      <button type="submit" className="btn-primary w-full" disabled={pending}>
        {pending ? 'Guardando…' : 'Guardar contraseña'}
      </button>
    </form>
  );
}
