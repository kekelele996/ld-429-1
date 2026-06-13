import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { EmptyState } from '../components/common/EmptyState';
import { useArtworkStore } from '../stores/artworkStore';
import { useFavoriteStore } from '../stores/favoriteStore';
import { useVisitorStore } from '../stores/visitorStore';

export function Favorites() {
  const artworks = useArtworkStore((state) => state.artworks);
  const favorites = useFavoriteStore((state) => state.favorites);
  const initFavorites = useFavoriteStore((state) => state.initFavorites);
  const loaded = useFavoriteStore((state) => state.loaded);
  const removeFavorite = useFavoriteStore((state) => state.removeFavorite);
  const clearVisitorFavorites = useFavoriteStore((state) => state.clearVisitorFavorites);
  const currentVisitorId = useVisitorStore((state) => state.currentVisitorId);
  const [removingId, setRemovingId] = useState<string | null>(null);
  const [isClearing, setIsClearing] = useState(false);

  useEffect(() => {
    if (!loaded) {
      initFavorites();
    }
  }, [loaded, initFavorites]);

  const myFavorites = useMemo(
    () => favorites.filter((fav) => fav.visitorId === currentVisitorId).sort((a, b) => b.createdAt - a.createdAt),
    [favorites, currentVisitorId],
  );

  const favoriteArtworks = useMemo(() => {
    return myFavorites
      .map((fav) => {
        const artwork = artworks.find((item) => item.id === fav.artworkId);
        return artwork ? { artwork, favorite: fav } : null;
      })
      .filter((item): item is { artwork: (typeof artworks)[number]; favorite: (typeof myFavorites)[number] } => item !== null);
  }, [myFavorites, artworks]);

  const handleRemove = useCallback(
    async (artworkId: string) => {
      if (!loaded || removingId || isClearing) return;
      setRemovingId(artworkId);
      try {
        await removeFavorite(artworkId, currentVisitorId);
      } finally {
        setRemovingId(null);
      }
    },
    [loaded, removingId, isClearing, removeFavorite, currentVisitorId],
  );

  const handleClearAll = useCallback(async () => {
    if (!loaded || isClearing || removingId) return;
    if (!confirm('确定要清空全部收藏吗？')) return;
    setIsClearing(true);
    try {
      await clearVisitorFavorites(currentVisitorId);
    } finally {
      setIsClearing(false);
    }
  }, [loaded, isClearing, removingId, clearVisitorFavorites, currentVisitorId]);

  if (!loaded) {
    return (
      <div>
        <div className="mb-8 max-w-3xl">
          <p className="text-xs uppercase tracking-[0.28em] text-[var(--color-accent)]">Favorites</p>
          <h1 className="mt-3 text-5xl font-semibold">我的收藏</h1>
        </div>
        <div className="panel flex min-h-48 items-center justify-center">
          <p className="text-sm text-[var(--color-muted)]">加载中...</p>
        </div>
      </div>
    );
  }

  if (favoriteArtworks.length === 0) {
    return (
      <div>
        <div className="mb-8 max-w-3xl">
          <p className="text-xs uppercase tracking-[0.28em] text-[var(--color-accent)]">Favorites</p>
          <h1 className="mt-3 text-5xl font-semibold">我的收藏</h1>
        </div>
        <EmptyState title="收藏夹空空如也" description="浏览作品时，点击作品详情页的收藏按钮，即可将喜欢的作品加入收藏。" />
      </div>
    );
  }

  const actionsDisabled = !loaded || isClearing || removingId !== null;

  return (
    <div>
      <div className="mb-8 flex items-start justify-between gap-4">
        <div className="max-w-3xl">
          <p className="text-xs uppercase tracking-[0.28em] text-[var(--color-accent)]">Favorites</p>
          <h1 className="mt-3 text-5xl font-semibold">我的收藏</h1>
          <p className="mt-2 text-sm text-[var(--color-muted)]">共收藏 {favoriteArtworks.length} 件作品</p>
        </div>
        <button
          className={`focus-ring border px-4 py-2 text-sm transition-colors ${
            actionsDisabled
              ? 'cursor-not-allowed opacity-50'
              : 'border-[var(--color-line)] hover:border-red-500 hover:text-red-500'
          }`}
          onClick={handleClearAll}
          disabled={actionsDisabled}
        >
          {isClearing ? '清空中...' : '清空收藏'}
        </button>
      </div>
      <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
        {favoriteArtworks.map(({ artwork, favorite }) => {
          const isRemoving = removingId === artwork.id;
          return (
            <article key={favorite.id} className="panel group overflow-hidden">
              <Link to={`/artwork/${artwork.id}`} className="block overflow-hidden border border-[var(--color-line)] bg-black/5">
                <img
                  src={artwork.thumbnailUrl}
                  alt={artwork.title}
                  className="aspect-[4/3] w-full object-cover transition-transform duration-300 group-hover:scale-105"
                  loading="lazy"
                />
              </Link>
              <div className="p-5">
                <p className="text-xs uppercase tracking-[0.22em] text-[var(--color-muted)]">{artwork.artistName}</p>
                <h3 className="mt-1 text-xl font-semibold">
                  <Link to={`/artwork/${artwork.id}`} className="focus-ring hover:text-[var(--color-accent)]">
                    {artwork.title}
                  </Link>
                </h3>
                <p className="mt-1 text-sm text-[var(--color-muted)]">
                  {artwork.year} · {artwork.medium}
                </p>
                <div className="mt-4 flex items-center justify-between">
                  <span className="text-xs text-[var(--color-muted)]">
                    {new Date(favorite.createdAt).toLocaleDateString('zh-CN')} 收藏
                  </span>
                  <button
                    className={`focus-ring flex items-center gap-1 border px-3 py-1.5 text-xs transition-colors ${
                      actionsDisabled
                        ? 'cursor-not-allowed opacity-50'
                        : 'border-red-200 text-red-500 hover:bg-red-50 dark:border-red-900 dark:hover:bg-red-950/50'
                    }`}
                    onClick={() => handleRemove(artwork.id)}
                    disabled={actionsDisabled}
                  >
                    <svg className="h-4 w-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                      <path d="M3 6h18" />
                      <path d="M19 6v14c0 1-1 2-2 2H7c-1 0-2-1-2-2V6" />
                      <path d="M8 6V4c0-1 1-2 2-2h4c1 0 2 1 2 2v2" />
                    </svg>
                    {isRemoving ? '移除中...' : '移除'}
                  </button>
                </div>
              </div>
            </article>
          );
        })}
      </div>
    </div>
  );
}
