import { json, publicRoute } from '@/server/http';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

/** Publicaciones que se muestran en la página principal (las sube el doctor desde el panel). */
export const GET = publicRoute(
  async ({ repo }) => {
    try {
      const posts = await repo.listPosts(24);
      return json(
        {
          posts: posts.map((p) => ({
            id: p.id,
            image_url: p.imageUrl,
            caption: p.caption,
            link_url: p.linkUrl,
            network: p.network,
            created_at: p.createdAt,
          })),
        },
        200,
        { 'Cache-Control': 'public, s-maxage=60, stale-while-revalidate=300' }
      );
    } catch {
      // La sección de publicaciones nunca debe romper la página
      return json({ posts: [] });
    }
  },
  () => json({ posts: [] })
);
