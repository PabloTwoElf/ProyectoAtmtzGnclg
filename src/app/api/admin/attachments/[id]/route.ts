import { NextResponse } from 'next/server';
import { notFound } from '@/server/errors';
import { staffRoute } from '@/server/http';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

/** Ver o descargar un archivo clínico (solo con sesión). */
export const GET = staffRoute<{ id: string }>(async ({ request, params, repo }) => {
  const attachment = await repo.getAttachment(params.id);
  if (!attachment) throw notFound('Archivo no encontrado');
  const file = await repo.readAttachment(attachment);
  if (file.redirectUrl) return NextResponse.redirect(file.redirectUrl, { headers: { 'Cache-Control': 'no-store' } });
  if (!file.bytes) throw notFound('Archivo no encontrado');
  const download = request.nextUrl.searchParams.get('descargar') === '1';
  return new Response(Buffer.from(file.bytes), {
    headers: {
      'Content-Type': attachment.mimeType,
      'Content-Disposition': `${download ? 'attachment' : 'inline'}; filename*=UTF-8''${encodeURIComponent(attachment.fileName)}`,
      'Cache-Control': 'private, no-store',
      'X-Content-Type-Options': 'nosniff',
    },
  });
});

export const DELETE = staffRoute<{ id: string }>(async ({ params, repo }) => {
  if (!(await repo.deleteAttachment(params.id))) throw notFound('Archivo no encontrado');
  return { ok: true };
});
