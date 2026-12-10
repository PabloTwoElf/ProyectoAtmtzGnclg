import { NextRequest, NextResponse } from 'next/server';
import { randomUUID } from 'crypto';
import { isSupabaseReady, supabaseAdmin } from '../../../lib/supabaseAdmin';
import { verifyAdminAuth } from '../../../lib/security';
import { parseSocialLink } from '../../../lib/social';
import { logger } from '../../../lib/logger';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

const ALLOWED_TYPES: Record<string, string> = {
  'image/jpeg': 'jpg',
  'image/png': 'png',
  'image/webp': 'webp',
};

const MAX_FILE_SIZE = 8 * 1024 * 1024; // 8MB

const PUBLIC_FIELDS = 'id, image_url, caption, link_url, network, created_at';
// Bases creadas antes de agregar los enlaces a redes (sin link_url ni network)
const LEGACY_FIELDS = 'id, image_url, caption, created_at';

export async function GET() {
  if (!isSupabaseReady()) return NextResponse.json({ posts: [] });

  try {
    const query = (fields: string) =>
      supabaseAdmin
        .from('posts')
        .select(fields)
        .eq('is_active', true)
        .order('created_at', { ascending: false })
        .limit(24);

    let { data: posts, error } = await query(PUBLIC_FIELDS);
    if (error?.code === '42703') {
      ({ data: posts, error } = await query(LEGACY_FIELDS));
    }

    if (error) {
      logger.error({ error }, 'Error fetching posts');
      return NextResponse.json({ posts: [] });
    }

    return NextResponse.json({ posts: posts ?? [] });
  } catch (error) {
    logger.error({ error }, 'Error in GET /api/posts');
    return NextResponse.json({ posts: [] });
  }
}

export async function POST(request: NextRequest) {
  try {
    if (!verifyAdminAuth(request)) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }
    if (!isSupabaseReady()) {
      return NextResponse.json({ error: 'La base de datos no está configurada' }, { status: 503 });
    }

    const formData = await request.formData();
    const file = formData.get('file');
    const caption = formData.get('caption');
    const link = formData.get('link');

    if (!(file instanceof File)) {
      return NextResponse.json({ error: 'Se requiere un archivo de imagen' }, { status: 400 });
    }

    let social: ReturnType<typeof parseSocialLink> = null;
    if (typeof link === 'string' && link.trim()) {
      social = parseSocialLink(link);
      if (!social) {
        return NextResponse.json(
          { error: 'El enlace debe ser de una publicación de Instagram, Facebook, TikTok o YouTube.' },
          { status: 400 }
        );
      }
    }

    const extension = ALLOWED_TYPES[file.type];
    if (!extension) {
      return NextResponse.json(
        { error: 'Formato no soportado. Usa JPG, PNG o WEBP.' },
        { status: 400 }
      );
    }

    if (file.size > MAX_FILE_SIZE) {
      return NextResponse.json(
        { error: 'La imagen supera el tamaño máximo de 8MB.' },
        { status: 400 }
      );
    }

    const imagePath = `${randomUUID()}.${extension}`;
    const buffer = Buffer.from(await file.arrayBuffer());

    const { error: uploadError } = await supabaseAdmin.storage
      .from('posts')
      .upload(imagePath, buffer, {
        contentType: file.type,
        upsert: false,
      });

    if (uploadError) {
      logger.error({ error: uploadError }, 'Error uploading post image');
      return NextResponse.json({ error: 'Error al subir la imagen' }, { status: 500 });
    }

    const { data: publicUrlData } = supabaseAdmin.storage
      .from('posts')
      .getPublicUrl(imagePath);

    const { data: post, error: insertError } = await supabaseAdmin
      .from('posts')
      .insert({
        image_path: imagePath,
        image_url: publicUrlData.publicUrl,
        caption: typeof caption === 'string' && caption.trim() ? caption.trim().slice(0, 280) : null,
        link_url: social?.url ?? null,
        network: social?.network ?? null,
      })
      .select(PUBLIC_FIELDS)
      .single();

    if (insertError) {
      logger.error({ error: insertError }, 'Error saving post record');
      await supabaseAdmin.storage.from('posts').remove([imagePath]);
      return NextResponse.json({ error: 'Error al guardar la publicación' }, { status: 500 });
    }

    logger.info({ postId: (post as { id: string }).id }, 'Post created successfully');

    return NextResponse.json({ post }, { status: 201 });
  } catch (error) {
    logger.error({ error }, 'Error in POST /api/posts');
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
  }
}
