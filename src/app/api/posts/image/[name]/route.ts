import { json, publicRoute } from '@/server/http';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

/** Solo en modo local: imágenes de publicaciones guardadas en .data/ (en producción las sirve Supabase). */
export const GET = publicRoute<{ name: string }>(async ({ params, repo }) => {
  const file = await repo.readPostImage(params.name);
  if (!file?.bytes) return json({ error: 'No encontrada' }, 404);
  return new Response(Buffer.from(file.bytes), {
    headers: { 'Content-Type': file.contentType ?? 'image/jpeg', 'Cache-Control': 'public, max-age=86400' },
  });
});
