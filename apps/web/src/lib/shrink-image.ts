const MAX_SIDE = 1600;
// Tope de la API por foto.
const MAX_BYTES = 10 * 1024 * 1024;

/** Problema con la foto misma; su mensaje se le muestra al usuario. */
export class PhotoError extends Error {}

/** Foto lista para subir, o un PhotoError que dice qué hacer. */
export async function preparePhoto(file: File): Promise<File> {
  const photo = await shrinkImage(file);
  if (!photo.type.startsWith('image/')) {
    throw new PhotoError('Tower no puede leer ese archivo. Usa una foto JPG o PNG');
  }
  if (photo.size > MAX_BYTES) {
    throw new PhotoError('La foto pesa más de 10 MB y no se pudo reducir. Tómala de nuevo con menos resolución');
  }
  return photo;
}

/**
 * Reduce la foto antes de subirla: las del celular pesan varios MB y en
 * bodega la señal es débil. Si el navegador no puede leerla, va la original.
 */
async function shrinkImage(file: File): Promise<File> {
  try {
    const bitmap = await createImageBitmap(file);
    const scale = Math.min(1, MAX_SIDE / Math.max(bitmap.width, bitmap.height));
    const canvas = document.createElement('canvas');
    canvas.width = Math.round(bitmap.width * scale);
    canvas.height = Math.round(bitmap.height * scale);
    canvas.getContext('2d')!.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    bitmap.close();
    const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/jpeg', 0.82));
    if (!blob || blob.size >= file.size) return file;
    return new File([blob], file.name.replace(/\.\w+$/, '') + '.jpg', { type: 'image/jpeg' });
  } catch {
    return file;
  }
}
