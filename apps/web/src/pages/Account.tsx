import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useMutation } from '@tanstack/react-query';
import { api } from '../lib/api';
import { useAuthStore } from '../lib/auth-store';
import { apiError } from '../lib/errors';
import { ROLE_LABELS, type LoginResponse } from '../lib/types';
import { NewPasswordForm } from '../components/NewPasswordForm';
import { PageHeader } from '../components/PageHeader';

export function AccountPage() {
  const navigate = useNavigate();
  const { user, setSession } = useAuthStore();
  const [formKey, setFormKey] = useState(0);
  const [done, setDone] = useState(false);
  const forced = !!user?.mustChangePassword;

  const change = useMutation({
    mutationFn: async (v: { currentPassword: string; newPassword: string }) =>
      (
        await api.post<LoginResponse>('/auth/change-password', {
          currentPassword: v.currentPassword,
          newPassword: v.newPassword,
        })
      ).data,
    onMutate: () => setDone(false),
    onSuccess: (session) => {
      setSession(session);
      if (forced) {
        navigate('/', { replace: true });
      } else {
        setDone(true);
        setFormKey((k) => k + 1); // deja el formulario vacío
      }
    },
  });

  return (
    <div className="max-w-md">
      <PageHeader title="Mi cuenta" subtitle={user ? `${user.fullName} · ${ROLE_LABELS[user.role]} · ${user.email}` : ''} />
      {forced && (
        <p className="text-sm text-amber-900 bg-amber-50 border border-amber-200 rounded-md p-3 mb-4">
          Entraste con una contraseña temporal. Pon la tuya para continuar.
        </p>
      )}
      <div className="card p-5">
        <h2 className="font-semibold text-slate-900 mb-4">Cambiar contraseña</h2>
        <NewPasswordForm
          key={formKey}
          currentLabel={forced ? 'Contraseña temporal' : 'Contraseña actual'}
          onSubmit={(v) => change.mutate(v)}
          pending={change.isPending}
          error={change.error && apiError(change.error, 'No se pudo cambiar. Revisa la conexión')}
        />
        {done && (
          <p role="status" className="text-sm text-green-700 mt-3">
            Contraseña cambiada. Se cerró la sesión en tus otros equipos.
          </p>
        )}
      </div>
    </div>
  );
}
