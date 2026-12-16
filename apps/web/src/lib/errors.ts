/** Mensaje de la API (texto o lista de validaciones) o el texto por defecto. */
export function apiError(e: unknown, fallback: string): string {
  const message = (e as { response?: { data?: { message?: string | string[] } } })?.response?.data?.message;
  if (Array.isArray(message)) return message.join('. ');
  return message ?? fallback;
}
