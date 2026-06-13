import { create } from 'zustand';
import type { Favorite } from '../types';
import { db } from '../utils/db';

const composeFavoriteId = (visitorId: string, artworkId: string) => `fav-${visitorId}-${artworkId}`;

interface DedupResult {
  normalized: Favorite[];
  duplicatesRemoved: number;
  migratedCount: number;
}

function dedupAndNormalizeFavorites(records: Favorite[]): DedupResult {
  const groups = new Map<string, Favorite[]>();
  for (const record of records) {
    const key = `${record.visitorId}::${record.artworkId}`;
    const list = groups.get(key);
    if (list) {
      list.push(record);
    } else {
      groups.set(key, [record]);
    }
  }

  const normalized: Favorite[] = [];
  let duplicatesRemoved = 0;
  let migratedCount = 0;

  for (const [key, list] of groups.entries()) {
    list.sort((a, b) => a.createdAt - b.createdAt);
    const [earliest, ...rest] = list;
    duplicatesRemoved += rest.length;

    const expectedId = composeFavoriteId(earliest.visitorId, earliest.artworkId);
    if (earliest.id !== expectedId) {
      normalized.push({
        ...earliest,
        id: expectedId,
      });
      migratedCount += 1;
    } else {
      normalized.push(earliest);
    }
  }

  return { normalized, duplicatesRemoved, migratedCount };
}

interface FavoriteState {
  favorites: Favorite[];
  loaded: boolean;
  initPromise: Promise<void> | null;
  dedupInfo: { duplicatesRemoved: number; migratedCount: number } | null;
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
  dedupInfo: null,

  initFavorites: async () => {
    if (get().loaded) return;

    const existingPromise = get().initPromise;
    if (existingPromise) {
      await existingPromise;
      return;
    }

    const promise = (async () => {
      try {
        const rawFavorites = await db.favorites.toArray();
        const { normalized, duplicatesRemoved, migratedCount } = dedupAndNormalizeFavorites(rawFavorites);

        if (duplicatesRemoved > 0 || migratedCount > 0) {
          try {
            const validIds = new Set(normalized.map((f) => f.id));
            const rawIds = new Set(rawFavorites.map((f) => f.id));
            const idsToDelete: string[] = [];
            for (const id of rawIds) {
              if (!validIds.has(id)) {
                idsToDelete.push(id);
              }
            }
            if (idsToDelete.length > 0) {
              await db.favorites.bulkDelete(idsToDelete);
            }

            if (migratedCount > 0) {
              const oldToNewMap = new Map<string, Favorite>();
              for (const record of rawFavorites) {
                const key = `${record.visitorId}::${record.artworkId}`;
                if (!oldToNewMap.has(key)) {
                  const expectedId = composeFavoriteId(record.visitorId, record.artworkId);
                  if (record.id !== expectedId) {
                    oldToNewMap.set(key, { ...record, id: expectedId });
                  }
                }
              }
              if (oldToNewMap.size > 0) {
                const newRecords = Array.from(oldToNewMap.values());
                await db.favorites.bulkPut(newRecords);
              }
            }
          } catch {
            // ignore
          }
        }

        set({
          favorites: normalized,
          loaded: true,
          initPromise: null,
          dedupInfo: { duplicatesRemoved, migratedCount },
        });
      } catch {
        set({ loaded: true, initPromise: null, dedupInfo: null });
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
    const seen = new Set<string>();
    let count = 0;
    for (const fav of get().favorites) {
      if (fav.artworkId !== artworkId) continue;
      const key = fav.visitorId;
      if (!seen.has(key)) {
        seen.add(key);
        count += 1;
      }
    }
    return count;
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

    const favoriteId = composeFavoriteId(visitorId, artworkId);

    const existingInMemory = get().favorites.find(
      (fav) => fav.artworkId === artworkId && fav.visitorId === visitorId,
    );
    if (existingInMemory) return;

    const existingInDb = await db.favorites.get(favoriteId);
    if (existingInDb) {
      set((state) => {
        const alreadyInState = state.favorites.some(
          (fav) => fav.artworkId === artworkId && fav.visitorId === visitorId,
        );
        if (alreadyInState) return state;
        return { favorites: [...state.favorites, existingInDb] };
      });
      return;
    }

    const legacyInDb = await db.favorites
      .where('artworkId')
      .equals(artworkId)
      .filter((fav) => fav.visitorId === visitorId)
      .toArray();

    if (legacyInDb.length > 0) {
      legacyInDb.sort((a, b) => a.createdAt - b.createdAt);
      const earliest = legacyInDb[0];
      const normalized: Favorite = { ...earliest, id: favoriteId };

      try {
        if (legacyInDb.length > 1) {
          await db.favorites.bulkDelete(legacyInDb.map((f) => f.id));
        } else {
          await db.favorites.delete(earliest.id);
        }
        await db.favorites.add(normalized);
      } catch {
        // ignore
      }

      set((state) => {
        const alreadyInState = state.favorites.some(
          (fav) => fav.artworkId === artworkId && fav.visitorId === visitorId,
        );
        if (alreadyInState) return state;
        return { favorites: [...state.favorites, normalized] };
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
      const alreadyInState = state.favorites.some(
        (fav) => fav.artworkId === artworkId && fav.visitorId === visitorId,
      );
      if (alreadyInState) return state;
      return { favorites: [...state.favorites, favorite] };
    });
  },

  removeFavorite: async (artworkId, visitorId) => {
    await get().ensureLoaded();

    const favoriteId = composeFavoriteId(visitorId, artworkId);
    const inState = get().favorites.filter(
      (fav) => fav.artworkId === artworkId && fav.visitorId === visitorId,
    );

    const dbMatches = await db.favorites
      .where('artworkId')
      .equals(artworkId)
      .filter((fav) => fav.visitorId === visitorId)
      .toArray();

    const allIdsToDelete = new Set<string>();
    for (const fav of inState) allIdsToDelete.add(fav.id);
    for (const fav of dbMatches) allIdsToDelete.add(fav.id);
    allIdsToDelete.add(favoriteId);

    if (allIdsToDelete.size > 0) {
      try {
        await db.favorites.bulkDelete(Array.from(allIdsToDelete));
      } catch {
        // ignore
      }
    }

    set((state) => ({
      favorites: state.favorites.filter(
        (fav) => !(fav.artworkId === artworkId && fav.visitorId === visitorId),
      ),
    }));
  },

  clearVisitorFavorites: async (visitorId) => {
    await get().ensureLoaded();

    const inStateIds = get()
      .favorites.filter((fav) => fav.visitorId === visitorId)
      .map((fav) => fav.id);

    const dbRecords = await db.favorites
      .filter((fav) => fav.visitorId === visitorId)
      .toArray();

    const allIdsToDelete = new Set<string>([
      ...inStateIds,
      ...dbRecords.map((fav) => fav.id),
    ]);

    if (allIdsToDelete.size === 0) return;

    try {
      await db.favorites.bulkDelete(Array.from(allIdsToDelete));
    } catch {
      // ignore
    }

    set((state) => ({
      favorites: state.favorites.filter((fav) => fav.visitorId !== visitorId),
    }));
  },
}));

export const _testHelpers = {
  composeFavoriteId,
  dedupAndNormalizeFavorites,
};
