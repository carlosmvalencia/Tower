import { useRef, useState } from 'react';
import { Camera, Images } from 'lucide-react';
import { apiError } from '../lib/errors';
import { PhotoError, preparePhoto } from '../lib/shrink-image';

interface Props {
  /** Se llama una vez por foto, ya reducida. */
  onPick: (photo: File) => void | Promise<void>;
  /** Avisa mientras hay fotos en proceso. */
  onBusy?: (busy: boolean) => void;
}

const TILE =
  'w-20 h-20 rounded-md border-2 border-dashed border-slate-300 flex flex-col items-center justify-center text-slate-500 hover:border-brand-500 hover:text-brand-700 disabled:opacity-50';

/**
 * Botones para agregar fotos. Van separados porque en Android 14 y
 * posteriores un selector sin `capture` abre la galería sin ofrecer la cámara.
 * En computador (puntero fino) solo se muestra el de elegir archivo.
 */
export function PhotoPicker({ onPick, onBusy }: Props) {
  const cameraRef = useRef<HTMLInputElement>(null);
  const galleryRef = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const changeBusy = (value: boolean) => {
    setBusy(value);
    onBusy?.(value);
  };

  const pick = async (input: HTMLInputElement) => {
    const files = [...(input.files ?? [])];
    if (files.length === 0) return;
    changeBusy(true);
    setError(null);
    try {
      for (const file of files) await onPick(await preparePhoto(file));
    } catch (e) {
      setError(
        e instanceof PhotoError ? e.message : apiError(e, 'No se pudo subir la foto. Revisa la conexión e intenta de nuevo'),
      );
    } finally {
      input.value = '';
      changeBusy(false);
    }
  };

  return (
    <>
      <button
        type="button"
        disabled={busy}
        onClick={() => cameraRef.current?.click()}
        className={`${TILE} [@media(pointer:fine)]:hidden`}
      >
        <Camera size={22} />
        <span className="text-[11px] mt-1">{busy ? 'Cargando…' : 'Cámara'}</span>
      </button>
      <button type="button" disabled={busy} onClick={() => galleryRef.current?.click()} className={TILE}>
        <Images size={22} />
        <span className="text-[11px] mt-1">{busy ? 'Cargando…' : 'Elegir foto'}</span>
      </button>
      <input
        ref={cameraRef}
        type="file"
        accept="image/*"
        capture="environment"
        className="hidden"
        onChange={(e) => pick(e.currentTarget)}
      />
      <input
        ref={galleryRef}
        type="file"
        accept="image/*"
        multiple
        className="hidden"
        onChange={(e) => pick(e.currentTarget)}
      />
      {error && <p role="alert" className="w-full text-sm text-red-700">{error}</p>}
    </>
  );
}
