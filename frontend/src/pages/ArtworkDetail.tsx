import { useCallback, useEffect, useMemo, useState } from 'react';
import { useParams } from 'react-router-dom';
import { ArtworkInfoCard } from '../components/common/ArtworkInfoCard';
import { GuideTooltip } from '../components/common/GuideTooltip';
import { EmptyState } from '../components/common/EmptyState';
import { useArtworkStore } from '../stores/artworkStore';
import { useFavoriteStore } from '../stores/favoriteStore';
import { useGuideStore } from '../stores/guideStore';
import { useVisitorStore } from '../stores/visitorStore';
import { useVisitorTracking } from '../hooks/useVisitorTracking';

export function ArtworkDetail() {
  const { id } = useParams();
  const [scale, setScale] = useState(1);
  const [isToggling, setIsToggling] = useState(false);
  const artworks = useArtworkStore((state) => state.artworks);
  const annotations = useGuideStore((state) => state.annotations);
  const artwork = useMemo(() => artworks.find((item) => item.id === id), [artworks, id]);
  const currentVisitorId = useVisitorStore((state) => state.currentVisitorId);
  const initFavorites = useFavoriteStore((state) => state.initFavorites);
  const loaded = useFavoriteStore((state) => state.loaded);
  const isFavorited = useFavoriteStore((state) => state.isFavorited);
  const toggleFavorite = useFavoriteStore((state) => state.toggleFavorite);
  const getFavoriteCount = useFavoriteStore((state) => state.getFavoriteCount);
  useVisitorTracking(artwork?.id);

  useEffect(() => {
    if (!loaded) {
      initFavorites();
    }
  }, [loaded, initFavorites]);

  const handleToggleFavorite = useCallback(async () => {
    if (!artwork || isToggling || !loaded) return;
    setIsToggling(true);
    try {
      await toggleFavorite(artwork.id, currentVisitorId);
    } finally {
      setIsToggling(false);
    }
  }, [artwork, isToggling, loaded, toggleFavorite, currentVisitorId]);

  if (!artwork) {
    return <EmptyState title="未找到作品" description="当前作品可能已经移出展览，返回展览列表继续浏览。" />;
  }

  const favorited = loaded ? isFavorited(artwork.id, currentVisitorId) : false;
  const favoriteCount = loaded ? getFavoriteCount(artwork.id) : 0;
  const buttonDisabled = !loaded || isToggling;

  return (
    <div className="grid gap-6 lg:grid-cols-[1fr_360px]">
      <section className="panel overflow-hidden p-4">
        <div className="mb-4 flex items-center justify-between">
          <h1 className="text-4xl font-semibold">{artwork.title}</h1>
          <div className="flex items-center gap-3">
            <label className="text-sm text-[var(--color-muted)]">
              缩放
              <input className="ml-3 align-middle" type="range" min="0.8" max="1.8" step="0.1" value={scale} onChange={(event) => setScale(Number(event.target.value))} />
            </label>
            <button
              className={`focus-ring flex items-center gap-2 border px-4 py-2 transition-colors ${
                buttonDisabled
                  ? 'cursor-not-allowed opacity-50'
                  : favorited
                    ? 'border-[var(--color-accent)] bg-[var(--color-accent)] text-white hover:bg-[var(--color-accent)]/90'
                    : 'border-[var(--color-line)] hover:border-[var(--color-accent)] hover:text-[var(--color-accent)]'
              }`}
              onClick={handleToggleFavorite}
              disabled={buttonDisabled}
            >
              <svg className="h-5 w-5" viewBox="0 0 24 24" fill={favorited ? 'currentColor' : 'none'} stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                <polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2" />
              </svg>
              {!loaded ? '加载中...' : favorited ? '已收藏' : '收藏'}
              {loaded && <span className="ml-1 text-xs opacity-80">({favoriteCount})</span>}
            </button>
          </div>
        </div>
        <div className="grid min-h-[58vh] place-items-center overflow-auto bg-[#211f1a] p-8">
          <img
            src={artwork.imageUrl}
            alt={artwork.title}
            className="max-h-[70vh] max-w-full border-[10px] border-[#f4efe6] object-contain shadow-2xl transition-transform"
            style={{ transform: `scale(${scale})` }}
          />
        </div>
      </section>
      <aside className="space-y-4">
        <ArtworkInfoCard artwork={artwork} />
        {annotations
          .filter((annotation) => annotation.artworkId === artwork.id)
          .map((annotation) => (
            <GuideTooltip key={annotation.id} annotation={annotation} />
          ))}
      </aside>
    </div>
  );
}
