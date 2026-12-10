'use client';

import { useEffect, useRef, useState, type FormEvent } from 'react';
import { ExternalLink, ImagePlus, Instagram, Megaphone, Send, Trash2 } from 'lucide-react';
import { api, useApi } from '@/components/admin/api';
import { prepareUpload } from '@/components/admin/files';
import { Button, Card, EmptyState, Field, Input, LoadingBlock, Notice, PageHeader, useToast } from '@/components/admin/ui';
import { LINKS } from '@/constants/links';
import { NETWORK_LABEL, parseSocialLink, type SocialNetwork } from '@/lib/social';
import { formatDateShort } from '@/lib/medical/format';
import type { Post } from '@/lib/medical/types';

export default function PostsPage() {
  const toast = useToast();
  const { data, error, loading, reload } = useApi<{ posts: Post[] }>('/api/admin/posts');
  const [file, setFile] = useState<File | null>(null);
  const [preview, setPreview] = useState('');
  const [link, setLink] = useState('');
  const [caption, setCaption] = useState('');
  const [formError, setFormError] = useState('');
  const [saving, setSaving] = useState(false);
  const input = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!file) {
      setPreview('');
      return;
    }
    const url = URL.createObjectURL(file);
    setPreview(url);
    return () => URL.revokeObjectURL(url);
  }, [file]);

  const social = link.trim() ? parseSocialLink(link.trim()) : null;

  async function submit(event: FormEvent) {
    event.preventDefault();
    setFormError('');
    if (!file) {
      setFormError('Elige la imagen de la publicación.');
      return;
    }
    if (link.trim() && !social) {
      setFormError('El enlace debe ser de una publicación de Instagram, Facebook, TikTok o YouTube.');
      return;
    }
    setSaving(true);
    try {
      const form = new FormData();
      form.append('file', await prepareUpload(file));
      if (link.trim()) form.append('link', link.trim());
      if (caption.trim()) form.append('caption', caption.trim());
      await api('/api/admin/posts', { form });
      toast('¡Publicado! Ya aparece en la página principal.');
      setFile(null);
      setLink('');
      setCaption('');
      if (input.current) input.current.value = '';
      reload();
    } catch (err) {
      setFormError((err as Error).message);
    } finally {
      setSaving(false);
    }
  }

  async function remove(post: Post) {
    if (!window.confirm('¿Quitar esta publicación de la página?')) return;
    try {
      await api(`/api/admin/posts/${post.id}`, { method: 'DELETE' });
      toast('Publicación quitada');
      reload();
    } catch (err) {
      toast((err as Error).message, 'error');
    }
  }

  return (
    <>
      <PageHeader
        title="Publicaciones"
        subtitle="Lo que publicas en redes, también en la web: las pacientes se informan y llegan a tu perfil."
        actions={
          <a href="/#publicaciones" target="_blank" rel="noopener" className="inline-flex items-center gap-1.5 text-sm font-semibold text-brand-600 hover:text-brand-800 dark:text-brand-300">
            Ver en la web <ExternalLink className="h-4 w-4" aria-hidden />
          </a>
        }
      />

      <div className="grid gap-4 lg:grid-cols-5">
        <Card title="Nueva publicación" className="lg:col-span-2">
          <ol className="mb-4 list-decimal space-y-1 pl-5 text-sm text-slate-600 dark:text-slate-300">
            <li>
              En{' '}
              <a href={LINKS.social.instagram} target="_blank" rel="noopener noreferrer" className="font-semibold text-brand-600 underline-offset-2 hover:underline dark:text-brand-300">
                Instagram
              </a>{' '}
              o{' '}
              <a href={LINKS.social.facebook} target="_blank" rel="noopener noreferrer" className="font-semibold text-brand-600 underline-offset-2 hover:underline dark:text-brand-300">
                Facebook
              </a>{' '}
              abre tu publicación, toca «Compartir» o «···» y elige «Copiar enlace».
            </li>
            <li>Pégalo abajo y elige la misma imagen desde la galería.</li>
            <li>Toca «Publicar»: aparece en la web y al tocarla abre tu publicación original.</li>
          </ol>

          <form onSubmit={submit} className="space-y-4" noValidate>
            {formError && <Notice tone="error">{formError}</Notice>}

            <button
              type="button"
              onClick={() => input.current?.click()}
              className="flex aspect-square w-full items-center justify-center overflow-hidden rounded-2xl border-2 border-dashed border-slate-300 bg-slate-50 text-slate-400 transition hover:border-brand-400 hover:text-brand-500 dark:border-slate-700 dark:bg-slate-950/40"
            >
              {preview ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={preview} alt="Vista previa" className="h-full w-full object-cover" />
              ) : (
                <span className="flex flex-col items-center gap-2 text-sm font-medium">
                  <ImagePlus className="h-8 w-8" aria-hidden />
                  Elegir imagen
                  <span className="text-xs font-normal">JPG, PNG o WEBP</span>
                </span>
              )}
            </button>
            <input
              ref={input}
              type="file"
              accept="image/jpeg,image/png,image/webp"
              className="hidden"
              onChange={(e) => setFile(e.target.files?.[0] ?? null)}
            />

            <Field
              label="Enlace de la publicación"
              hint={social ? `✓ ${NETWORK_LABEL[social.network as SocialNetwork]}` : 'Instagram, Facebook, TikTok o YouTube'}
            >
              <Input type="url" inputMode="url" value={link} onChange={(e) => setLink(e.target.value)} placeholder="https://www.instagram.com/p/…" />
            </Field>
            <Field label="Texto corto" hint="Opcional, hasta 280 caracteres.">
              <Input value={caption} onChange={(e) => setCaption(e.target.value)} maxLength={280} placeholder="Ej.: Parto humanizado: tu pareja puede acompañarte" />
            </Field>
            <Button type="submit" icon={Send} loading={saving} className="w-full">
              Publicar en la web
            </Button>
          </form>
        </Card>

        <Card title="En la página ahora" subtitle="Se muestran las más recientes en la sección «Publicaciones»." className="lg:col-span-3">
          {error && <Notice tone="error">{error}</Notice>}
          {loading && !data ? (
            <LoadingBlock />
          ) : !data?.posts.length ? (
            <EmptyState icon={Megaphone} title="Todavía no hay publicaciones" text="Sube la primera para mantener informadas a tus pacientes." />
          ) : (
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
              {data.posts.map((post) => (
                <div key={post.id} className="overflow-hidden rounded-2xl border border-slate-200 dark:border-slate-800">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={post.imageUrl} alt={post.caption || 'Publicación'} loading="lazy" className="aspect-square w-full object-cover" />
                  <div className="space-y-1.5 p-2.5">
                    {post.caption && <p className="line-clamp-2 text-xs text-slate-600 dark:text-slate-300">{post.caption}</p>}
                    <div className="flex items-center justify-between gap-2">
                      {post.linkUrl ? (
                        <a
                          href={post.linkUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1 text-xs font-semibold text-brand-600 dark:text-brand-300"
                        >
                          {post.network === 'instagram' && <Instagram className="h-3.5 w-3.5" aria-hidden />}
                          {post.network ? NETWORK_LABEL[post.network as SocialNetwork] ?? 'Ver' : 'Ver'}
                        </a>
                      ) : (
                        <span className="text-xs text-slate-400">Sin enlace</span>
                      )}
                      <span className="text-[11px] text-slate-400">{formatDateShort(post.createdAt)}</span>
                      <button
                        type="button"
                        onClick={() => remove(post)}
                        className="rounded-full p-1.5 text-slate-400 hover:bg-red-50 hover:text-red-600 dark:hover:bg-red-500/10"
                        aria-label="Quitar publicación"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </Card>
      </div>
    </>
  );
}
