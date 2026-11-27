import { useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useMutation, useQuery } from '@tanstack/react-query';
import clsx from 'clsx';
import { ArrowLeft } from 'lucide-react';
import { api } from '../lib/api';
import type { AssetRef, CheckItemResult, PreOpCheck, PreOpTemplateItem } from '../lib/types';
import { PageHeader } from '../components/PageHeader';

interface Answer {
  result: CheckItemResult;
  observation: string;
}

const RESULT_OPTIONS: { value: CheckItemResult; label: string; activeClass: string }[] = [
  { value: 'OK', label: 'OK', activeClass: 'bg-green-600 text-white' },
  { value: 'FAIL', label: 'MAL', activeClass: 'bg-red-600 text-white' },
  { value: 'NA', label: 'N/A', activeClass: 'bg-slate-500 text-white' },
];

export function PreOpCheckNewPage() {
  const navigate = useNavigate();
  const [assetId, setAssetId] = useState('');
  const [horometer, setHorometer] = useState('');
  const [batteryPct, setBatteryPct] = useState('');
  const [errorCodes, setErrorCodes] = useState('');
  const [notes, setNotes] = useState('');
  const [answers, setAnswers] = useState<Record<string, Answer>>({});
  const [formError, setFormError] = useState<string | null>(null);

  const assets = useQuery({
    queryKey: ['assets', 'options'],
    queryFn: async () => (await api.get<AssetRef[]>('/maintenance/assets/options')).data,
  });

  const { data: template } = useQuery({
    queryKey: ['preop-template'],
    queryFn: async () => (await api.get<PreOpTemplateItem[]>('/preop-checks/template')).data,
  });

  const groups = useMemo(() => {
    const map = new Map<string, PreOpTemplateItem[]>();
    for (const item of template ?? []) {
      map.set(item.group, [...(map.get(item.group) ?? []), item]);
    }
    return [...map.entries()];
  }, [template]);

  const setResult = (key: string, result: CheckItemResult) =>
    setAnswers((s) => ({ ...s, [key]: { result, observation: s[key]?.observation ?? '' } }));
  const setObservation = (key: string, observation: string) =>
    setAnswers((s) => ({ ...s, [key]: { result: s[key]?.result ?? 'OK', observation } }));

  const answeredCount = template?.filter((t) => answers[t.key]).length ?? 0;
  const allAnswered = template ? answeredCount === template.length : false;
  const failCount = Object.values(answers).filter((a) => a.result === 'FAIL').length;

  const markAllOk = () => {
    if (!template) return;
    const next: Record<string, Answer> = {};
    for (const t of template) next[t.key] = answers[t.key] ?? { result: 'OK', observation: '' };
    for (const key of Object.keys(next)) if (!answers[key]) next[key] = { result: 'OK', observation: '' };
    setAnswers(next);
  };

  const save = useMutation({
    mutationFn: async () =>
      (
        await api.post<PreOpCheck>('/preop-checks', {
          assetId,
          horometer: horometer !== '' ? Number(horometer) : undefined,
          batteryPct: batteryPct !== '' ? Number(batteryPct) : undefined,
          errorCodes: errorCodes.trim() || undefined,
          notes: notes.trim() || undefined,
          items: template!.map((t) => ({
            key: t.key,
            result: answers[t.key].result,
            observation: answers[t.key].observation.trim() || undefined,
          })),
        })
      ).data,
    onSuccess: (check) => navigate(`/maintenance/checks/${check.id}`, { replace: true }),
    onError: (e: unknown) => {
      const msg = (e as { response?: { data?: { message?: string } } })?.response?.data?.message;
      setFormError(msg ?? 'No se pudo guardar el chequeo');
      window.scrollTo({ top: document.body.scrollHeight, behavior: 'smooth' });
    },
  });

  const canSubmit = assetId && allAnswered && !save.isPending;

  return (
    <div className="max-w-2xl">
      <Link to="/maintenance/checks" className="inline-flex items-center gap-1 text-sm text-brand-700 mb-3">
        <ArrowLeft size={16} /> Chequeos
      </Link>
      <PageHeader title="Nuevo chequeo preoperativo" subtitle="Complétalo ANTES de operar el equipo" />

      {/* ---------- Encabezado ---------- */}
      <div className="card p-4 mb-4 space-y-4">
        <div>
          <label className="label">Equipo *</label>
          <select className="input" value={assetId} onChange={(e) => setAssetId(e.target.value)}>
            <option value="">Selecciona…</option>
            {assets.data?.map((a) => (
              <option key={a.id} value={a.id}>
                {a.name}
              </option>
            ))}
          </select>
        </div>
        <div className="grid grid-cols-3 gap-3">
          <div>
            <label className="label">Horómetro (h)</label>
            <input className="input" type="number" step="0.1" min={0} inputMode="decimal" value={horometer} onChange={(e) => setHorometer(e.target.value)} />
          </div>
          <div>
            <label className="label">Batería (%)</label>
            <input className="input" type="number" min={0} max={100} inputMode="numeric" value={batteryPct} onChange={(e) => setBatteryPct(e.target.value)} />
          </div>
          <div>
            <label className="label">Códigos de error</label>
            <input className="input" placeholder="Ninguno" value={errorCodes} onChange={(e) => setErrorCodes(e.target.value)} />
          </div>
        </div>
      </div>

      {/* ---------- Ítems ---------- */}
      <div className="flex items-center justify-between mb-2">
        <div className="text-sm text-slate-500">
          {answeredCount}/{template?.length ?? 0} respondidos
          {failCount > 0 && <span className="text-red-700 font-semibold"> · {failCount} falla(s)</span>}
        </div>
        <button type="button" className="btn-secondary text-xs" onClick={markAllOk}>
          Marcar pendientes como OK
        </button>
      </div>

      {groups.map(([group, items]) => (
        <div key={group} className="card p-4 mb-4">
          <div className="font-semibold text-sm mb-3">{group}</div>
          <div className="space-y-3">
            {items.map((item) => {
              const answer = answers[item.key];
              return (
                <div key={item.key} className="border-t border-slate-100 pt-3 first:border-0 first:pt-0">
                  <div className="flex items-start justify-between gap-3">
                    <div className="text-sm">{item.label}</div>
                    <div className="flex rounded-md overflow-hidden border border-slate-200 shrink-0">
                      {RESULT_OPTIONS.map((opt) => (
                        <button
                          key={opt.value}
                          type="button"
                          onClick={() => setResult(item.key, opt.value)}
                          className={clsx(
                            'px-2.5 py-1.5 text-xs font-semibold',
                            answer?.result === opt.value ? opt.activeClass : 'bg-white text-slate-500 hover:bg-slate-100',
                          )}
                        >
                          {opt.label}
                        </button>
                      ))}
                    </div>
                  </div>
                  {answer?.result === 'FAIL' && (
                    <input
                      className="input mt-2"
                      placeholder="Describe la falla *"
                      value={answer.observation}
                      onChange={(e) => setObservation(item.key, e.target.value)}
                    />
                  )}
                </div>
              );
            })}
          </div>
        </div>
      ))}

      <div className="card p-4 mb-4">
        <label className="label">Notas generales</label>
        <textarea className="input" rows={2} value={notes} onChange={(e) => setNotes(e.target.value)} />
      </div>

      {formError && (
        <div className="rounded-md bg-red-50 border border-red-200 text-red-800 text-sm p-3 mb-4">{formError}</div>
      )}

      <div className="sticky bottom-20 md:bottom-4">
        <button className="btn-primary w-full py-3" disabled={!canSubmit} onClick={() => save.mutate()}>
          {save.isPending
            ? 'Guardando…'
            : !assetId
              ? 'Selecciona el equipo'
              : !allAnswered
                ? `Faltan ${(template?.length ?? 0) - answeredCount} ítem(s)`
                : failCount > 0
                  ? `Guardar chequeo — NO APTO (${failCount} falla(s))`
                  : 'Guardar chequeo — APTO'}
        </button>
      </div>
    </div>
  );
}
