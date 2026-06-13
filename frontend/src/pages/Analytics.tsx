import { useEffect, useMemo } from 'react';
import { useArtworkStore } from '../stores/artworkStore';
import { useFavoriteStore } from '../stores/favoriteStore';
import { useVisitorStore } from '../stores/visitorStore';
import { VisitorStatus } from '../types/enums';

export function Analytics() {
  const artworks = useArtworkStore((state) => state.artworks);
  const visitors = useVisitorStore((state) => state.visitors);
  const favorites = useFavoriteStore((state) => state.favorites);
  const initFavorites = useFavoriteStore((state) => state.initFavorites);
  const favoritesLoaded = useFavoriteStore((state) => state.loaded);

  useEffect(() => {
    if (!favoritesLoaded) {
      initFavorites();
    }
  }, [favoritesLoaded, initFavorites]);

  const getFavoriteCount = useFavoriteStore((state) => state.getFavoriteCount);

  const ranked = useMemo(
    () =>
      artworks
        .map((artwork) => ({
          artwork,
          views: visitors.filter((visitor) => visitor.viewedArtworkIds.includes(artwork.id)).length,
        }))
        .sort((a, b) => b.views - a.views),
    [artworks, visitors],
  );

  const favoriteRanked = useMemo(
    () =>
      artworks
        .map((artwork) => ({
          artwork,
          favorites: getFavoriteCount(artwork.id),
        }))
        .sort((a, b) => b.favorites - a.favorites),
    [artworks, getFavoriteCount],
  );

  const activeVisitors = visitors.filter((visitor) => visitor.onlineStatus === VisitorStatus.InGallery).length;

  const totalFavorites = useMemo(() => {
    const counted = new Set<string>();
    favorites.forEach((f) => counted.add(`${f.visitorId}::${f.artworkId}`));
    return counted.size;
  }, [favorites]);

  return (
    <div>
      <div className="grid gap-4 md:grid-cols-4">
        <div className="panel p-5">
          <p className="text-sm text-[var(--color-muted)]">在线参观</p>
          <p className="mt-2 text-5xl font-semibold">{activeVisitors}</p>
        </div>
        <div className="panel p-5">
          <p className="text-sm text-[var(--color-muted)]">总停留分钟</p>
          <p className="mt-2 text-5xl font-semibold">{Math.round(visitors.reduce((sum, item) => sum + item.staySeconds, 0) / 60)}</p>
        </div>
        <div className="panel p-5">
          <p className="text-sm text-[var(--color-muted)]">覆盖作品</p>
          <p className="mt-2 text-5xl font-semibold">{new Set(visitors.flatMap((item) => item.viewedArtworkIds)).size}</p>
        </div>
        <div className="panel p-5">
          <p className="text-sm text-[var(--color-muted)]">总收藏数</p>
          <p className="mt-2 text-5xl font-semibold">{totalFavorites}</p>
        </div>
      </div>
      <section className="mt-6 grid gap-4 lg:grid-cols-[1fr_1fr]">
        <div className="panel p-5">
          <h2 className="text-2xl font-semibold">浏览量排行</h2>
          <div className="mt-5 space-y-3">
            {ranked.map(({ artwork, views }, index) => (
              <div key={artwork.id} className="grid grid-cols-[auto_1fr_auto] items-center gap-3 border-b border-[var(--color-line)] pb-3">
                <span
                  className={`flex h-7 w-7 items-center justify-center rounded-full text-sm font-semibold ${
                    index === 0
                      ? 'bg-yellow-400 text-white'
                      : index === 1
                        ? 'bg-gray-300 text-white'
                        : index === 2
                          ? 'bg-orange-400 text-white'
                          : 'bg-[var(--color-line)] text-[var(--color-muted)]'
                  }`}
                >
                  {index + 1}
                </span>
                <span className="truncate">{artwork.title}</span>
                <span className="text-[var(--color-accent)]">{views} views</span>
              </div>
            ))}
          </div>
        </div>
        <div className="panel p-5">
          <h2 className="text-2xl font-semibold">收藏量排行</h2>
          <div className="mt-5 space-y-3">
            {favoriteRanked.map(({ artwork, favorites: favCount }, index) => (
              <div key={artwork.id} className="grid grid-cols-[auto_1fr_auto] items-center gap-3 border-b border-[var(--color-line)] pb-3">
                <span
                  className={`flex h-7 w-7 items-center justify-center rounded-full text-sm font-semibold ${
                    index === 0
                      ? 'bg-yellow-400 text-white'
                      : index === 1
                        ? 'bg-gray-300 text-white'
                        : index === 2
                          ? 'bg-orange-400 text-white'
                          : 'bg-[var(--color-line)] text-[var(--color-muted)]'
                  }`}
                >
                  {index + 1}
                </span>
                <span className="truncate">{artwork.title}</span>
                <span className="text-[var(--color-accent)]">
                  <span className="inline-flex items-center gap-1">
                    <svg className="h-4 w-4" viewBox="0 0 24 24" fill={favCount > 0 ? 'currentColor' : 'none'} stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                      <polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2" />
                    </svg>
                    {favCount}
                  </span>
                </span>
              </div>
            ))}
          </div>
        </div>
      </section>
      <section className="mt-6">
        <div className="panel p-5">
          <h2 className="text-2xl font-semibold">路线回放</h2>
          <div className="mt-5 space-y-3">
            {visitors.map((visitor) => (
              <div key={visitor.visitorId} className="border border-[var(--color-line)] p-3 text-sm">
                <p className="font-semibold">{visitor.visitorId}</p>
                <p className="mt-1 text-[var(--color-muted)]">{visitor.viewedArtworkIds.join(' -> ') || '尚未浏览作品'}</p>
              </div>
            ))}
          </div>
        </div>
      </section>
    </div>
  );
}
