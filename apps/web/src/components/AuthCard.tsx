/** Marco de las pantallas sin sesión: entrar y recuperar la contraseña. */
export function AuthCard({ children }: { children: React.ReactNode }) {
  return (
    <div className="min-h-screen flex items-center justify-center bg-slate-100 p-4">
      <div className="card w-full max-w-md p-8">
        <div className="text-center mb-6">
          <div className="text-3xl font-bold text-brand-700">Tower</div>
          <div className="text-sm text-slate-500">WMS de All-logistics</div>
        </div>
        {children}
      </div>
    </div>
  );
}
