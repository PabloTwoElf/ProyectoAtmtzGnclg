import { NextRequest, NextResponse } from 'next/server';
import { randomUUID } from 'crypto';
import { supabaseAdmin } from '../../../lib/supabaseAdmin';
import { verifyAdminAuth } from '../../../lib/security';
import { logger } from '../../../lib/logger';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

const ALLOWED_TYPES: Record<string, string> = {
  'image/jpeg': 'jpg',
  'image/png': 'png',
  'image/webp': 'webp',
};

const MAX_FILE_SIZE = 8 * 1024 * 1024; // 8MB

export async function GET() {
  try {
    const { data: posts, error } = await supabaseAdmin
      .from('posts')
      .select('id, image_url, caption, created_at')
      .eq('is_active', true)
      .order('created_at', { ascending: false });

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

    const formData = await request.formData();
    const file = formData.get('file');
    const caption = formData.get('caption');

    if (!(file instanceof File)) {
      return NextResponse.json({ error: 'Se requiere un archivo de imagen' }, { status: 400 });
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
      })
      .select('id, image_url, caption, created_at')
      .single();

    if (insertError) {
      logger.error({ error: insertError }, 'Error saving post record');
      await supabaseAdmin.storage.from('posts').remove([imagePath]);
      return NextResponse.json({ error: 'Error al guardar la publicación' }, { status: 500 });
    }

    logger.info({ postId: post.id }, 'Post created successfully');

    return NextResponse.json({ post }, { status: 201 });
  } catch (error) {
    logger.error({ error }, 'Error in POST /api/posts');
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
  }
}
