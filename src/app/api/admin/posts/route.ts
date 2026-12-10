import { parseSocialLink } from '@/lib/social';
import { badRequest } from '@/server/errors';
import { json, staffRoute } from '@/server/http';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

const ALLOWED_TYPES: Record<string, string> = { 'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp' };
const MAX_BYTES = 4 * 1024 * 1024;

/** Lista para el panel (las mismas que ve la web). */
export const GET = staffRoute(async ({ repo }) => ({ posts: await repo.listPosts(48) }));

/** Nueva publicación: imagen + enlace al post original de Instagram/Facebook/TikTok/YouTube. */
export const POST = staffRoute(async ({ request, repo }) => {
  const form = await request.formData().catch(() => null);
  const file = form?.get('file');
  const link = form?.get('link');
  const caption = form?.get('caption');
  if (!(file instanceof File)) throw badRequest('Elige la imagen de la publicación.');
  const extension = ALLOWED_TYPES[file.type];
  if (!extension) throw badRequest('Formato no soportado. Usa JPG, PNG o WEBP.');
  if (file.size > MAX_BYTES) throw badRequest('La imagen supera 4 MB.');

  let social: ReturnType<typeof parseSocialLink> = null;
  if (typeof link === 'string' && link.trim()) {
    social = parseSocialLink(link);
    if (!social) throw badRequest('El enlace debe ser de una publicación de Instagram, Facebook, TikTok o YouTube.');
  }

  const post = await repo.createPost({
    bytes: new Uint8Array(await file.arrayBuffer()),
    contentType: file.type,
    extension,
    caption: typeof caption === 'string' && caption.trim() ? caption.trim().slice(0, 280) : null,
    linkUrl: social?.url ?? null,
    network: social?.network ?? null,
  });
  return json({ post }, 201);
});
