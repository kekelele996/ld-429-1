import { create } from 'zustand';
import type { Favorite } from '../types';
import { db } from '../utils/db';

interface FavoriteState {
  favorites: Favorite[];
  loaded: boolean;
  initPromise: Promise<void> | null;
  initFavorites: () => Promise<void>;
  ensureLoaded: () => Promise<void>;
  isFavorited: (artworkId: string, visitorId: string) => boolean;
  getFavoriteCount: (artworkId: string) => number;
  toggleFavorite: (artworkId: string, visitorId: string) => Promise<void>;
  addFavorite: (artworkId: string, visitorId: string) => Promise<void>;
  removeFavorite: (artworkId: string, visitorId: string) => Promise<void>;
  clearVisitorFavorites: (visitorId: string) => Promise<void>;
}

export const useFavoriteStore = create<FavoriteState>((set, get) => ({
  favorites: [],
  loaded: false,
  initPromise: null,

  initFavorites: async () => {
    if (get().loaded) return;

    const existingPromise = get().initPromise;
    if (existingPromise) {
      await existingPromise;
      return;
    }

    const promise = (async () => {
      try {
        const favorites = await db.favorites.toArray();
        set({ favorites, loaded: true, initPromise: null });
      } catch {
        set({ loaded: true, initPromise: null });
      }
    })();

    set({ initPromise: promise });
    await promise;
  },

  ensureLoaded: async () => {
    if (get().loaded) return;
    await get().initFavorites();
  },

  isFavorited: (artworkId, visitorId) => {
    return get().favorites.some(
      (fav) => fav.artworkId === artworkId && fav.visitorId === visitorId,
    );
  },

  getFavoriteCount: (artworkId) => {
    return get().favorites.filter((fav) => fav.artworkId === artworkId).length;
  },

  toggleFavorite: async (artworkId, visitorId) => {
    await get().ensureLoaded();

    const existing = get().favorites.find(
      (fav) => fav.artworkId === artworkId && fav.visitorId === visitorId,
    );
    if (existing) {
      await get().removeFavorite(artworkId, visitorId);
    } else {
      await get().addFavorite(artworkId, visitorId);
    }
  },

  addFavorite: async (artworkId, visitorId) => {
    await get().ensureLoaded();

    const favoriteId = `fav-${visitorId}-${artworkId}`;

    const existingInMemory = get().favorites.find((fav) => fav.id === favoriteId);
    if (existingInMemory) return;

    const existingInDb = await db.favorites.get(favoriteId);
    if (existingInDb) {
      set((state) => {
        const alreadyInState = state.favorites.some((fav) => fav.id === favoriteId);
        if (alreadyInState) return state;
        return { favorites: [...state.favorites, existingInDb] };
      });
      return;
    }

    const favorite: Favorite = {
      id: favoriteId,
      artworkId,
      visitorId,
      createdAt: Date.now(),
    };

    try {
      await db.favorites.add(favorite);
    } catch {
      return;
    }

    set((state) => {
      const alreadyInState = state.favorites.some((fav) => fav.id === favoriteId);
      if (alreadyInState) return state;
      return { favorites: [...state.favorites, favorite] };
    });
  },

  removeFavorite: async (artworkId, visitorId) => {
    await get().ensureLoaded();

    const favoriteId = `fav-${visitorId}-${artworkId}`;
    const existing = get().favorites.find((fav) => fav.id === favoriteId);

    if (!existing) {
      const dbRecord = await db.favorites.get(favoriteId);
      if (dbRecord) {
        try {
          await db.favorites.delete(favoriteId);
        } catch {
          // ignore
        }
      }
      return;
    }

    try {
      await db.favorites.delete(favoriteId);
    } catch {
      // ignore
    }

    set((state) => ({
      favorites: state.favorites.filter((fav) => fav.id !== favoriteId),
    }));
  },

  clearVisitorFavorites: async (visitorId) => {
    await get().ensureLoaded();

    const visitorFavIds = get()
      .favorites.filter((fav) => fav.visitorId === visitorId)
      .map((fav) => fav.id);

    if (visitorFavIds.length === 0) {
      const dbRecords = await db.favorites
        .filter((fav) => fav.visitorId === visitorId)
        .toArray();
      if (dbRecords.length > 0) {
        try {
          await db.favorites.bulkDelete(dbRecords.map((fav) => fav.id));
        } catch {
          // ignore
        }
      }
      return;
    }

    try {
      await db.favorites.bulkDelete(visitorFavIds);
    } catch {
      // ignore
    }

    set((state) => ({
      favorites: state.favorites.filter((fav) => fav.visitorId !== visitorId),
    }));
  },
}));
