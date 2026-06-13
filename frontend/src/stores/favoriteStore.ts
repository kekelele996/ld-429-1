import { create } from 'zustand';
import type { Favorite } from '../types';
import { db } from '../utils/db';

interface FavoriteState {
  favorites: Favorite[];
  loaded: boolean;
  initFavorites: () => Promise<void>;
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

  initFavorites: async () => {
    try {
      const favorites = await db.favorites.toArray();
      set({ favorites, loaded: true });
    } catch {
      set({ loaded: true });
    }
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
    const existing = get().favorites.find(
      (fav) => fav.artworkId === artworkId && fav.visitorId === visitorId,
    );
    if (existing) return;

    const favorite: Favorite = {
      id: `fav-${Date.now()}-${Math.random().toString(36).slice(2, 9)}`,
      artworkId,
      visitorId,
      createdAt: Date.now(),
    };

    try {
      await db.favorites.add(favorite);
    } catch {
      // ignore
    }

    set((state) => ({
      favorites: [...state.favorites, favorite],
    }));
  },

  removeFavorite: async (artworkId, visitorId) => {
    const existing = get().favorites.find(
      (fav) => fav.artworkId === artworkId && fav.visitorId === visitorId,
    );
    if (!existing) return;

    try {
      await db.favorites.delete(existing.id);
    } catch {
      // ignore
    }

    set((state) => ({
      favorites: state.favorites.filter(
        (fav) => !(fav.artworkId === artworkId && fav.visitorId === visitorId),
      ),
    }));
  },

  clearVisitorFavorites: async (visitorId) => {
    const visitorFavIds = get()
      .favorites.filter((fav) => fav.visitorId === visitorId)
      .map((fav) => fav.id);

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
