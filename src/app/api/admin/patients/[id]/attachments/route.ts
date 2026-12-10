import { z } from 'zod';
import { badRequest, notFound } from '@/server/errors';
import { json, parse, staffRoute } from '@/server/http';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

const ALLOWED = new Set(['image/jpeg', 'image/png', 'image/webp', 'application/pdf']);
// Vercel acepta hasta 4,5 MB por petición: las fotos se comprimen en el navegador antes de subir
const MAX_BYTES = 4 * 1024 * 1024;

const metaSchema = z.object({
  kind: z.enum(['ECOGRAFIA', 'EXAMEN', 'OTRO']).default('OTRO'),
  evolutionId: z.preprocess((v) => (v ? v : null), z.string().uuid().nullable()),
  description: z.preprocess((v) => (typeof v === 'string' && v.trim() ? v.trim().slice(0, 300) : null), z.string().nullable()),
});

/** Subir ecografías o exámenes (JPG, PNG, WEBP o PDF hasta 4 MB). */
export const POST = staffRoute<{ id: string }>(async ({ request, params, repo }) => {
  if (!(await repo.getPatient(params.id))) throw notFound('Paciente no encontrada');
  const form = await request.formData().catch(() => null);
  const file = form?.get('file');
  if (!(file instanceof File)) throw badRequest('Elige un archivo');
  if (!ALLOWED.has(file.type)) throw badRequest('Formato no admitido. Usa JPG, PNG, WEBP o PDF.');
  if (file.size > MAX_BYTES) throw badRequest('El archivo supera 4 MB. Comprime el PDF o envía la foto en menor tamaño.');

  const meta = parse(metaSchema, {
    kind: form!.get('kind') ?? undefined,
    evolutionId: form!.get('evolutionId'),
    description: form!.get('description'),
  });
  const attachment = await repo.createAttachment(
    {
      patientId: params.id,
      evolutionId: meta.evolutionId,
      kind: meta.kind,
      fileName: file.name.slice(-120) || 'archivo',
      mimeType: file.type,
      description: meta.description,
    },
    new Uint8Array(await file.arrayBuffer())
  );
  return json({ attachment }, 201);
});
