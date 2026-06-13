import Dexie, { type EntityTable } from 'dexie';
import type { Artwork, Exhibition, Favorite, GalleryRoom, GuideAnnotation, VisitorLog } from '../types';

export class GalleryDatabase extends Dexie {
  rooms!: EntityTable<GalleryRoom, 'id'>;
  artworks!: EntityTable<Artwork, 'id'>;
  exhibitions!: EntityTable<Exhibition, 'id'>;
  annotations!: EntityTable<GuideAnnotation, 'id'>;
  visitors!: EntityTable<VisitorLog, 'visitorId'>;
  favorites!: EntityTable<Favorite, 'id'>;

  constructor() {
    super('virtual-gallery-tour');
    this.version(1).stores({
      rooms: 'id, roomType',
      artworks: 'id, roomId, artistName',
      exhibitions: 'id, status',
      annotations: 'id, artworkId',
      visitors: 'visitorId, currentRoomId, onlineStatus',
      favorites: 'id, artworkId, visitorId, createdAt',
    });
  }
}

export const db = new GalleryDatabase();
