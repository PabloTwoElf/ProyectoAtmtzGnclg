'use client';

/** Utilidades de archivos en el navegador. */

const MAX_UPLOAD = 4 * 1024 * 1024;
const MAX_SIDE = 2000;

/**
 * Las fotos del celular pesan mucho: se reducen a 2000 px y JPEG de buena calidad antes de subir
 * (Vercel acepta hasta 4,5 MB por envío). Los PDF se suben tal cual.
 */
export async function prepareUpload(file: File): Promise<File> {
  if (!file.type.startsWith('image/') || file.type === 'image/gif') return file;
  if (file.size < 1.2 * 1024 * 1024) return file;
  try {
    const bitmap = await createImageBitmap(file);
    const scale = Math.min(1, MAX_SIDE / Math.max(bitmap.width, bitmap.height));
    const canvas = document.createElement('canvas');
    canvas.width = Math.round(bitmap.width * scale);
    canvas.height = Math.round(bitmap.height * scale);
    canvas.getContext('2d')!.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    bitmap.close();
    const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/jpeg', 0.85));
    if (!blob || blob.size >= file.size) return file;
    return new File([blob], file.name.replace(/\.\w+$/, '') + '.jpg', { type: 'image/jpeg' });
  } catch {
    return file;
  }
}

export function uploadError(file: File): string | null {
  if (!['image/jpeg', 'image/png', 'image/webp', 'application/pdf'].includes(file.type)) {
    return `"${file.name}": formato no admitido. Usa JPG, PNG, WEBP o PDF.`;
  }
  if (file.size > MAX_UPLOAD) return `"${file.name}" supera 4 MB.`;
  return null;
}

/** Descarga un archivo generado en el navegador. */
export function downloadBlob(blob: Blob, fileName: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = fileName;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 2000);
}
