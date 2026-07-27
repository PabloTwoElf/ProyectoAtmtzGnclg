'use client';

import { useEffect, useRef, useState } from 'react';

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

    // Nada que mostrar todavía (ni cargando, ni posts) — no dejamos una sección vacía en producción
    if (!loading && posts.length === 0) {
        return null;
    }

    return (
        <section id="publicaciones" ref={sectionRef} className="py-24 bg-[--bg-primary] relative overflow-hidden">
            <div className="absolute -top-24 -right-24 w-72 h-72 bg-[#2A9D8F] blob-shape blur-3xl opacity-10"></div>

            <div className="section-container relative z-10">
                <div className="text-center max-w-2xl mx-auto mb-14 space-y-4">
                    <span className="section-eyebrow justify-center text-[#2A9D8F]">Síguenos</span>
                    <h2 className="font-display text-4xl font-semibold text-gray-900 text-balance">
                        Últimas publicaciones
                    </h2>
                    <p className="text-lg text-gray-600 leading-relaxed">
                        Contenido educativo y novedades, tal como lo compartimos en redes sociales.
                    </p>
                </div>

                {loading ? (
                    <div className="columns-2 lg:columns-3 gap-4 lg:gap-6">
                        {[0, 1, 2, 3].map((i) => (
                            <div
                                key={i}
                                className="mb-4 lg:mb-6 rounded-3xl bg-gray-100 animate-pulse break-inside-avoid"
                                style={{ height: `${220 + (i % 3) * 60}px` }}
                            />
                        ))}
                    </div>
                ) : (
                    <div className={`columns-2 lg:columns-3 gap-4 lg:gap-6 reveal-stagger ${isVisible ? 'is-visible' : ''}`}>
                        {posts.map((post) => (
                            <div
                                key={post.id}
                                className="group relative mb-4 lg:mb-6 rounded-3xl overflow-hidden shadow-lg hover:shadow-2xl transition-all duration-500 break-inside-avoid"
                            >
                                <img
                                    src={post.image_url}
                                    alt={post.caption || 'Publicación'}
                                    className="w-full h-auto block transition-transform duration-700 group-hover:scale-105"
                                    loading="lazy"
                                />
                                {post.caption && (
                                    <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/70 to-transparent p-4 opacity-0 group-hover:opacity-100 transition-opacity duration-300">
                                        <p className="text-white text-sm font-medium">{post.caption}</p>
                                    </div>
                                )}
                            </div>
                        ))}
                    </div>
                )}
            </div>
        </section>
    );
};

export default Posts;
