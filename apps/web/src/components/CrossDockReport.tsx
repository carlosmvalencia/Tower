import { useRef, useState } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { FileText, Trash2, Upload } from 'lucide-react';
import { api } from '../lib/api';
import { useAuthStore } from '../lib/auth-store';
import { apiError } from '../lib/errors';
import type { CrossDockDocument, CrossDockReceipt } from '../lib/types';

const MAX_MB = 20;

/** Reporte en PDF con el que se le confirman al cliente cantidades y novedades. */
export function CrossDockReport({ receipt }: { receipt: CrossDockReceipt }) {
  const queryClient = useQueryClient();
  const canRemove = useAuthStore((s) => s.user?.role !== 'OPERARIO');
  const inputRef = useRef<HTMLInputElement>(null);
  const [error, setError] = useState<string | null>(null);
  const active = receipt.status !== 'CANCELLED';
  const documents = receipt.documents ?? [];

  const refresh = () => {
    queryClient.invalidateQueries({ queryKey: ['crossdock'] });
    queryClient.invalidateQueries({ queryKey: ['dashboard'] });
  };

  const upload = useMutation({
    mutationFn: async (file: File) => {
      const form = new FormData();
      form.append('document', file);
      return api.post(`/crossdock/${receipt.id}/documents`, form, {
        headers: { 'Content-Type': 'multipart/form-data' },
      });
    },
    onSuccess: refresh,
    onError: (e) => setError(apiError(e, 'No se pudo cargar el reporte. Revisa la conexión e intenta de nuevo')),
  });
  const remove = useMutation({
    mutationFn: async (d: CrossDockDocument) => api.delete(`/crossdock/${receipt.id}/documents/${d.id}`),
    onSuccess: refresh,
    onError: (e) => setError(apiError(e, 'No se pudo eliminar el reporte')),
  });

  const pick = (file: File | undefined) => {
    if (!file) return;
    setError(null);
    if (!/\.pdf$/i.test(file.name) && file.type !== 'application/pdf') {
      setError('El reporte debe ser un archivo PDF');
    } else if (file.size > MAX_MB * 1024 * 1024) {
      setError(`El archivo pesa más de ${MAX_MB} MB`);
    } else {
      upload.mutate(file);
    }
  };

  return (
    <div className="card p-4 mb-5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <div className="font-semibold text-sm">
            Reporte para el cliente (PDF)
            {active && documents.length === 0 && <span className="badge-red ml-2">Falta</span>}
          </div>
          <div className="text-xs text-slate-500 mt-0.5">Cantidades recibidas y novedades</div>
        </div>
        {active && (
          <button
            type="button"
            className={documents.length === 0 ? 'btn-primary' : 'btn-secondary'}
            disabled={upload.isPending}
            onClick={() => inputRef.current?.click()}
          >
            <Upload size={16} className="mr-1" />
            {upload.isPending ? 'Cargando…' : documents.length === 0 ? 'Cargar PDF' : 'Cargar otro'}
          </button>
        )}
      </div>
      {documents.length > 0 && (
        <ul className="mt-3 divide-y divide-slate-100 border-t border-slate-100">
          {documents.map((d) => (
            <li key={d.id} className="flex items-center gap-3 py-2">
              <FileText size={20} className="text-red-600 shrink-0" />
              <div className="flex-1 min-w-0">
                <a href={d.url} target="_blank" rel="noreferrer" className="text-sm font-medium text-brand-700 underline break-words">
                  {d.name}
                </a>
                <div className="text-xs text-slate-500">
                  {d.uploadedBy} · {new Date(d.createdAt).toLocaleString('es-CO', { dateStyle: 'medium', timeStyle: 'short' })}
                </div>
              </div>
              {active && canRemove && (
                <button
                  type="button"
                  className="text-slate-400 hover:text-red-600 p-2"
                  aria-label={`Eliminar ${d.name}`}
                  disabled={remove.isPending}
                  onClick={() => {
                    if (window.confirm(`¿Eliminar el reporte "${d.name}"? No se puede recuperar.`)) {
                      setError(null);
                      remove.mutate(d);
                    }
                  }}
                >
                  <Trash2 size={16} />
                </button>
              )}
            </li>
          ))}
        </ul>
      )}
      {error && <p role="alert" className="text-sm text-red-700 mt-2">{error}</p>}
      <input
        ref={inputRef}
        type="file"
        accept="application/pdf,.pdf"
        className="hidden"
        onChange={(e) => {
          pick(e.target.files?.[0]);
          e.target.value = '';
        }}
      />
    </div>
  );
}
