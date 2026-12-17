import { useState } from 'react';
import { Trash2 } from 'lucide-react';
import type { Photo } from '../lib/types';
import { PhotoPicker } from './PhotoPicker';

interface Props {
  photos: Photo[];
  onUpload: (file: File) => Promise<void>;
  onDelete?: (photo: Photo) => Promise<void>;
  readonly?: boolean;
}

/** Tira de fotos con subida desde la cámara o la galería. */
export function PhotoGallery({ photos, onUpload, onDelete, readonly }: Props) {
  const [preview, setPreview] = useState<Photo | null>(null);

  return (
    <div>
      <div className="flex gap-2 flex-wrap">
        {photos.map((p) => (
          <div key={p.id} className="relative group">
            <button type="button" onClick={() => setPreview(p)}>
              <img
                src={p.url}
                alt="Soporte"
                className="w-20 h-20 object-cover rounded-md border border-slate-200"
              />
            </button>
            {!readonly && onDelete && (
              <button
                type="button"
                onClick={() => onDelete(p)}
                aria-label="Eliminar foto"
                className="absolute -top-2 -right-2 bg-red-600 text-white rounded-full p-1 shadow md:opacity-0 md:group-hover:opacity-100 transition-opacity"
              >
                <Trash2 size={12} />
              </button>
            )}
          </div>
        ))}
        {!readonly && <PhotoPicker onPick={onUpload} />}
      </div>

      {/* Vista ampliada */}
      {preview && (
        <div
          className="fixed inset-0 z-50 bg-slate-900/80 flex items-center justify-center p-4"
          onClick={() => setPreview(null)}
        >
          <img src={preview.url} alt="Soporte" className="max-h-[85vh] max-w-full rounded-lg" />
        </div>
      )}
    </div>
  );
}
