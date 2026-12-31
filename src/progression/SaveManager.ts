import { PlayerProfile } from '../game/types';
import { createDefaultProfile, validateAndMigrateProfile } from './PlayerProfile';

const DB_NAME = 'project_apex_db';
const DB_VERSION = 1;
const STORE_NAME = 'profiles';
const PROFILE_KEY = 'primary_player';

export class SaveManager {
  private db: IDBDatabase | null = null;

  private open(): Promise<IDBDatabase | null> {
    if (this.db) return Promise.resolve(this.db);
    if (typeof indexedDB === 'undefined') return Promise.resolve(null);

    return new Promise((resolve) => {
      try {
        const req = indexedDB.open(DB_NAME, DB_VERSION);
        req.onupgradeneeded = () => {
          const db = req.result;
          if (!db.objectStoreNames.contains(STORE_NAME)) {
            db.createObjectStore(STORE_NAME);
          }
        };
        req.onsuccess = () => {
          this.db = req.result;
          this.db.onversionchange = () => { this.db?.close(); this.db = null; };
          this.db.onclose = () => { this.db = null; };
          resolve(this.db);
        };
        req.onerror = () => resolve(null);
        req.onblocked = () => resolve(null);
      } catch {
        resolve(null);
      }
    });
  }

  public async loadProfile(): Promise<PlayerProfile> {
    const db = await this.open();
    if (!db) {
      return createDefaultProfile();
    }
    return new Promise((resolve) => {
      try {
        const tx = db.transaction(STORE_NAME, 'readonly');
        const store = tx.objectStore(STORE_NAME);
        const req = store.get(PROFILE_KEY);
        req.onsuccess = () => {
          if (req.result) {
            resolve(validateAndMigrateProfile(req.result));
          } else {
            resolve(createDefaultProfile());
          }
        };
        req.onerror = () => resolve(createDefaultProfile());
      } catch {
        resolve(createDefaultProfile());
      }
    });
  }

  public async saveProfile(profile: PlayerProfile): Promise<boolean> {
    // Never persist an unvalidated profile: in-memory corruption (NaN
    // credits, upgrade level 99) would otherwise survive every reload.
    profile = validateAndMigrateProfile(profile);
    const db = await this.open();
    if (!db) return false;
    return new Promise((resolve) => {
      try {
        const tx = db.transaction(STORE_NAME, 'readwrite');
        const store = tx.objectStore(STORE_NAME);
        const req = store.put(profile, PROFILE_KEY);
        tx.oncomplete = () => resolve(true);
        tx.onerror = () => resolve(false);
        tx.onabort = () => resolve(false);
        req.onerror = () => resolve(false);
      } catch {
        resolve(false);
      }
    });
  }

  public async resetProfile(): Promise<{ profile: PlayerProfile; saved: boolean }> {
    const fresh = createDefaultProfile();
    const saved = await this.saveProfile(fresh);
    return { profile: fresh, saved };
  }
}
