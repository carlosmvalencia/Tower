import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useMutation } from '@tanstack/react-query';
import { api } from '../lib/api';
import { useAuthStore } from '../lib/auth-store';
import { apiError } from '../lib/errors';
import { AuthCard } from '../components/AuthCard';
import { NewPasswordForm } from '../components/NewPasswordForm';

/** Destino del enlace del correo: /reset-password#token=… */
export function ResetPasswordPage() {
  const [token] = useState(() => new URLSearchParams(window.location.hash.slice(1)).get('token') ?? '');
  const clear = useAuthStore((s) => s.clear);

  const reset = useMutation({
    mutationFn: async (newPassword: string) => api.post('/auth/reset-password', { token, newPassword }),
    // La sesión que hubiera en este equipo quedó cerrada en el servidor.
    onSuccess: clear,
  });

  return (
    <AuthCard>
      <h1 className="text-lg font-semibold text-slate-900 mb-4">Pon tu contraseña nueva</h1>
      {reset.isSuccess ? (
        <div className="space-y-4" role="status">
          <p className="text-sm text-slate-700">Listo, tu contraseña quedó cambiada.</p>
          <Link to="/login" className="btn-primary w-full">Entrar a Tower</Link>
        </div>
      ) : token ? (
        <>
          <NewPasswordForm
            onSubmit={(v) => reset.mutate(v.newPassword)}
            pending={reset.isPending}
            error={reset.error && apiError(reset.error, 'No se pudo cambiar. Revisa la conexión')}
          />
          {reset.error && (
            <Link to="/forgot-password" className="block text-center text-sm text-brand-700 mt-4">Pedir otro enlace</Link>
          )}
        </>
      ) : (
        <p className="text-sm text-slate-700">
          El enlace está incompleto. Ábrelo de nuevo desde el correo o{' '}
          <Link to="/forgot-password" className="text-brand-700 underline">pide otro</Link>.
        </p>
      )}
    </AuthCard>
  );
}
