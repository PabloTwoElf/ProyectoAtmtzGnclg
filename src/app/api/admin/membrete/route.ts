/**
 * Hoja membretada del Dr. Criollo (A4) para las recetas.
 * Se sirve solo con sesión del panel: no queda una URL pública con el membrete y el registro MSP.
 * La imagen viene de "Hoja Membretada Logo GINECACDireccionNueva.docx" (fondo + dirección nueva).
 */
import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { staffRoute } from '@/server/http';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

let cache: Promise<Buffer> | null = null;

export const GET = staffRoute(async () => {
  cache ??= readFile(join(process.cwd(), 'src', 'assets', 'membrete', 'hoja-receta.jpg'));
  const image = await cache;
  return new Response(new Uint8Array(image), {
    headers: {
      'Content-Type': 'image/jpeg',
      'Content-Length': String(image.length),
      'Cache-Control': 'private, max-age=86400',
    },
  });
});
