'use client';

import { useEffect, useRef, useState } from 'react';
import { Facebook, Instagram, ExternalLink } from 'lucide-react';
import { LINKS } from '../constants/links';

const NETWORK_LABEL = {
    instagram: 'Instagram',
    facebook: 'Facebook',
    tiktok: 'TikTok',
    youtube: 'YouTube',
};

const FollowButtons = () => (
    <div className="flex flex-wrap justify-center gap-3">
        <a
            href={LINKS.social.instagram}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-2 rounded-full bg-gradient-to-r from-[#6A4C93] to-[#F48FB1] px-6 py-3 font-semibold text-white shadow-lg shadow-[#F48FB1]/30 transition-all duration-300 hover:-translate-y-0.5 hover:shadow-xl"
        >
            <Instagram size={20} /> Seguir en Instagram
        </a>
        <a
            href={LINKS.social.facebook}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-2 rounded-full border-2 border-[#6A4C93] px-6 py-3 font-semibold text-[#6A4C93] transition-all duration-300 hover:bg-[#6A4C93] hover:text-white"
        >
            <Facebook size={20} /> Seguir en Facebook
        </a>
    </div>
);

const PostCard = ({ post }) => {
    const network = post.network && NETWORK_LABEL[post.network];
    const content = (
        <>
            <img
                src={post.image_url}
                alt={post.caption || 'Publicación del Dr. Álex Criollo'}
                className="block h-auto w-full transition-transform duration-700 group-hover:scale-105"
                loading="lazy"
            />
            {network && (
                <span className="absolute left-3 top-3 inline-flex items-center gap-1 rounded-full bg-white/90 px-3 py-1 text-xs font-semibold text-[#6A4C93] shadow backdrop-blur-sm">
                    {post.network === 'instagram' && <Instagram size={14} />}
                    {post.network === 'facebook' && <Facebook size={14} />}
                    {network}
                </span>
            )}
            {(post.caption || post.link_url) && (
                <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/75 to-transparent p-4 opacity-100 transition-opacity duration-300 md:opacity-0 md:group-hover:opacity-100">
                    {post.caption && <p className="text-sm font-medium text-white">{post.caption}</p>}
                    {post.link_url && (
                        <span className="mt-1 inline-flex items-center gap-1 text-xs font-semibold text-white/90">
                            Ver en {network || 'redes'} <ExternalLink size={12} />
                        </span>
                    )}
                </div>
            )}
        </>
    );

    const className =
        'group relative mb-4 block overflow-hidden rounded-3xl shadow-lg transition-all duration-500 hover:shadow-2xl break-inside-avoid lg:mb-6';

    return post.link_url ? (
        <a href={post.link_url} target="_blank" rel="noopener noreferrer" className={className}>
            {content}
        </a>
    ) : (
        <div className={className}>{content}</div>
    );
};

const Posts = () => {
    const sectionRef = useRef(null);
    const [isVisible, setIsVisible] = useState(false);
    const [posts, setPosts] = useState([]);
    const [loading, setLoading] = useState(true);

    useEffect(() => {
        let cancelled = false;

        fetch('/api/posts')
            .then((res) => res.json())
            .then((data) => {
                if (!cancelled) setPosts(data.posts ?? []);
            })
            .catch(() => {
                if (!cancelled) setPosts([]);
            })
            .finally(() => {
                if (!cancelled) setLoading(false);
            });

        return () => {
            cancelled = true;
        };
    }, []);

    useEffect(() => {
        const node = sectionRef.current;
        if (!node) return;

        const observer = new IntersectionObserver(
            ([entry]) => {
                if (entry.isIntersecting) {
                    setIsVisible(true);
                    observer.disconnect();
                }
            },
            { threshold: 0.1 }
        );

        observer.observe(node);
        return () => observer.disconnect();
    }, []);

    const hasPosts = !loading && posts.length > 0;

    return (
        <section id="publicaciones" ref={sectionRef} className="relative overflow-hidden bg-[--bg-primary] py-24">
            <div className="blob-shape absolute -right-24 -top-24 h-72 w-72 bg-[#2A9D8F] opacity-10 blur-3xl"></div>

            <div className="section-container relative z-10">
                <div className="mx-auto mb-10 max-w-2xl space-y-4 text-center">
                    <span className="section-eyebrow justify-center text-[#2A9D8F]">Síguenos</span>
                    <h2 className="font-display text-4xl font-semibold text-gray-900 text-balance">
                        {hasPosts || loading ? 'Últimas publicaciones' : 'Contenido para tu salud'}
                    </h2>
                    <p className="text-lg leading-relaxed text-gray-600">
                        Consejos de ginecología, embarazo y parto que compartimos en Instagram y Facebook.
                    </p>
                </div>

                {loading && (
                    <div className="columns-2 gap-4 lg:columns-3 lg:gap-6">
                        {[0, 1, 2].map((i) => (
                            <div
                                key={i}
                                className="mb-4 animate-pulse rounded-3xl bg-gray-100 break-inside-avoid lg:mb-6"
                                style={{ height: `${220 + (i % 3) * 60}px` }}
                            />
                        ))}
                    </div>
                )}

                {hasPosts && (
                    <div className={`reveal-stagger columns-2 gap-4 lg:columns-3 lg:gap-6 ${isVisible ? 'is-visible' : ''}`}>
                        {posts.map((post) => (
                            <PostCard key={post.id} post={post} />
                        ))}
                    </div>
                )}

                <div className={hasPosts || loading ? 'mt-10' : ''}>
                    <FollowButtons />
                </div>
            </div>
        </section>
    );
};

export default Posts;
