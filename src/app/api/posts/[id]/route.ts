import { NextRequest, NextResponse } from 'next/server';
import { supabaseAdmin } from '../../../../lib/supabaseAdmin';
import { verifyAdminAuth } from '../../../../lib/security';
import { logger } from '../../../../lib/logger';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

export async function DELETE(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> | { id: string } }
) {
  try {
    if (!verifyAdminAuth(request)) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const { id } = await Promise.resolve(params);

    const { data: post, error: fetchError } = await supabaseAdmin
      .from('posts')
      .select('id, image_path')
      .eq('id', id)
      .single();

    if (fetchError || !post) {
      return NextResponse.json({ error: 'Publicación no encontrada' }, { status: 404 });
    }

    const { error: deleteError } = await supabaseAdmin
      .from('posts')
      .delete()
      .eq('id', id);

    if (deleteError) {
      logger.error({ error: deleteError, postId: id }, 'Error deleting post record');
      return NextResponse.json({ error: 'Error al eliminar la publicación' }, { status: 500 });
    }

    await supabaseAdmin.storage.from('posts').remove([post.image_path]);

    logger.info({ postId: id }, 'Post deleted successfully');

    return NextResponse.json({ success: true });
  } catch (error) {
    logger.error({ error }, 'Error in DELETE /api/posts/[id]');
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
  }
}
