import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useMutation } from '@tanstack/react-query';
import { api } from '../lib/api';
import { apiError } from '../lib/errors';
import { AuthCard } from '../components/AuthCard';

export function ForgotPasswordPage() {
  const [email, setEmail] = useState('');
  const request = useMutation({
    mutationFn: async () => (await api.post<{ emailEnabled: boolean }>('/auth/forgot-password', { email })).data,
  });

  return (
    <AuthCard>
      <h1 className="text-lg font-semibold text-slate-900 mb-2">Olvidé mi contraseña</h1>
      {request.data ? (
        <div className="space-y-3 text-sm text-slate-700" role="status">
          {request.data.emailEnabled ? (
            <>
              <p>
                Si <strong>{email.trim()}</strong> tiene cuenta en Tower, te enviamos un enlace para poner una
                contraseña nueva. Vence en 30 minutos.
              </p>
              <p>
                ¿No te llega? Revisa el correo no deseado. Tu administrador también recibió la solicitud y te puede dar
                una contraseña temporal.
              </p>
            </>
          ) : (
            <p>
              Si <strong>{email.trim()}</strong> tiene cuenta en Tower, tu administrador ya recibió la solicitud. Pídele
              la contraseña temporal; al entrar podrás poner la tuya.
            </p>
          )}
        </div>
      ) : (
        <form
          className="space-y-4"
          onSubmit={(e) => {
            e.preventDefault();
            request.mutate();
          }}
        >
          <p className="text-sm text-slate-600">Escribe el correo con el que entras a Tower.</p>
          <div>
            <label className="label" htmlFor="email">Correo electrónico</label>
            <input
              id="email"
              type="email"
              className="input"
              autoComplete="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
            />
          </div>
          {request.error && (
            <div role="alert" className="rounded-md bg-red-50 border border-red-200 text-red-800 text-sm p-3">
              {apiError(request.error, 'No se pudo enviar la solicitud. Revisa la conexión')}
            </div>
          )}
          <button type="submit" className="btn-primary w-full" disabled={request.isPending}>
            {request.isPending ? 'Enviando…' : 'Pedir contraseña nueva'}
          </button>
        </form>
      )}
      <Link to="/login" className="block text-center text-sm text-brand-700 mt-5">Volver a entrar</Link>
    </AuthCard>
  );
}
