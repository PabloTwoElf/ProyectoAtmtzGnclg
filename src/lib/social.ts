/**
 * Enlaces a publicaciones de redes sociales que el doctor pega en /admin.
 * Solo se aceptan redes conocidas, con https.
 */
export type SocialNetwork = 'instagram' | 'facebook' | 'tiktok' | 'youtube';

const NETWORK_HOSTS: Record<SocialNetwork, string[]> = {
  instagram: ['instagram.com', 'instagr.am'],
  facebook: ['facebook.com', 'fb.com', 'fb.watch'],
  tiktok: ['tiktok.com'],
  youtube: ['youtube.com', 'youtu.be'],
};

export const NETWORK_LABEL: Record<SocialNetwork, string> = {
  instagram: 'Instagram',
  facebook: 'Facebook',
  tiktok: 'TikTok',
  youtube: 'YouTube',
};

/** Devuelve la URL limpia y la red, o null si el enlace no es de una red admitida. */
export function parseSocialLink(raw: string): { url: string; network: SocialNetwork } | null {
  let url: URL;
  try {
    url = new URL(raw.trim());
  } catch {
    return null;
  }
  if (url.protocol !== 'https:') return null;

  const host = url.hostname.toLowerCase().replace(/^(www|m|web|vm)\./, '');
  for (const [network, hosts] of Object.entries(NETWORK_HOSTS) as [SocialNetwork, string[]][]) {
    if (hosts.some((h) => host === h || host.endsWith(`.${h}`))) {
      // Se quitan parámetros de rastreo (igsh, utm_…), salvo los que identifican el contenido en YouTube/Facebook
      const keep = new URLSearchParams();
      for (const key of ['v', 'story_fbid', 'id', 'fbid']) {
        const value = url.searchParams.get(key);
        if (value) keep.set(key, value);
      }
      url.search = keep.toString();
      url.hash = '';
      return { url: url.toString(), network };
    }
  }
  return null;
}
