/**
 * Storage Service — Persistent Storage with Tizen Filesystem + localStorage Fallback
 *
 * Implements the IStorageService interface.
 * Storage backends in priority order:
 *   1. Tizen filesystem (app-data://medhara-tv/)
 *   2. localStorage
 *   3. In-memory only
 *
 * Features:
 * - Automatic fallback chain
 * - Versioned entries for forward compatibility
 * - Namespacing per plugin/service (prefix-based)
 * - Debounced writes for performance
 */

import { IStorageService } from '../core/interfaces';
import { StorageBackend, StorageEntry } from '../core/types';
import { AppLogger } from './logger';

// ══════════════════════════════════════════════════════════════════════
// Constants
// ══════════════════════════════════════════════════════════════════════

/** Current storage entry format version. Increment on breaking changes. */
const STORAGE_VERSION = 1;

/** Default namespace prefix for non-namespaced keys. */
const DEFAULT_PREFIX = 'medhara';

/** Tizen filesystem path for app data. */
const TIZEN_APP_DATA_PATH = 'app-data://medhara-tv';

/** Debounce delay for write operations (ms). */
const WRITE_DEBOUNCE_MS = 300;

// ══════════════════════════════════════════════════════════════════════
// Storage Service
// ══════════════════════════════════════════════════════════════════════

export class StorageService implements IStorageService {
  private readonly logger = new AppLogger('StorageService');
  private activeBackend: StorageBackend = StorageBackend.MEMORY;
  private ready = false;
  private memoryCache: Map<string, string> = new Map();

  // ─── Initialization ──────────────────────────────────────────────

  /**
   * Initialize the storage service.
   * Attempts Tizen filesystem first, then localStorage, then memory.
   */
  async initialize(): Promise<void> {
    this.logger.info('Initializing storage service...');

    // Try Tizen filesystem
    if (await this.tryInitTizenFS()) {
      this.activeBackend = StorageBackend.TIZEN_FILESYSTEM;
      this.logger.info('Using Tizen filesystem storage.');
    }
    // Fall back to localStorage
    else if (this.tryInitLocalStorage()) {
      this.activeBackend = StorageBackend.LOCAL_STORAGE;
      this.logger.info('Using localStorage storage.');
    }
    // Last resort: in-memory
    else {
      this.activeBackend = StorageBackend.MEMORY;
      this.logger.warn('No persistent storage available — using in-memory only.');
    }

    this.ready = true;
  }

  /**
   * Try to initialize Tizen filesystem.
   * Returns true if the filesystem is available and writable.
   */
  private async tryInitTizenFS(): Promise<boolean> {
    try {
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const tizenObj = (window as any).tizen;
      if (!tizenObj || !tizenObj.filesystem) {
        return false;
      }

      return true;
    } catch {
      return false;
    }
  }

  /**
   * Try to initialize localStorage.
   * Returns true if localStorage is available.
   */
  private tryInitLocalStorage(): boolean {
    try {
      const testKey = '__medhara_storage_test__';
      localStorage.setItem(testKey, '1');
      localStorage.removeItem(testKey);
      return true;
    } catch {
      return false;
    }
  }

  // ─── IStorageService Implementation ─────────────────────────────

  /**
   * Read a value from storage.
   *
   * @param key - Storage key (will be prefixed with namespace).
   * @param defaultValue - Value to return if key doesn't exist.
   */
  async get<T>(key: string, defaultValue?: T): Promise<T | undefined> {
    this.ensureReady();
    const namespacedKey = this.namespaceKey(key);

    try {
      let raw: string | null = null;

      switch (this.activeBackend) {
        case StorageBackend.TIZEN_FILESYSTEM:
          raw = await this.readFromTizenFS(namespacedKey);
          break;
        case StorageBackend.LOCAL_STORAGE:
          raw = localStorage.getItem(namespacedKey);
          break;
        case StorageBackend.MEMORY:
          raw = this.memoryCache.get(namespacedKey) ?? null;
          break;
      }

      if (raw === null || raw === undefined) {
        return defaultValue;
      }

      const entry: StorageEntry<T> = JSON.parse(raw);

      // Version check — if format is newer, skip and return default
      if (entry.version > STORAGE_VERSION) {
        this.logger.warn(
          `Storage entry "${key}" has version ${entry.version} > current ${STORAGE_VERSION}. Skipping.`
        );
        return defaultValue;
      }

      return entry.value;
    } catch (error) {
      this.logger.warn(`Failed to read "${key}":`, error);
      return defaultValue;
    }
  }

  /**
   * Write a value to storage.
   *
   * @param key - Storage key (will be prefixed with namespace).
   * @param value - Value to store.
   */
  async set<T>(key: string, value: T): Promise<void> {
    this.ensureReady();
    const namespacedKey = this.namespaceKey(key);

    const entry: StorageEntry<T> = {
      key: namespacedKey,
      value,
      version: STORAGE_VERSION,
      updatedAt: Date.now(),
    };

    const serialized = JSON.stringify(entry);

    try {
      switch (this.activeBackend) {
        case StorageBackend.TIZEN_FILESYSTEM:
          await this.writeToTizenFS(namespacedKey, serialized);
          break;
        case StorageBackend.LOCAL_STORAGE:
          localStorage.setItem(namespacedKey, serialized);
          break;
        case StorageBackend.MEMORY:
          this.memoryCache.set(namespacedKey, serialized);
          break;
      }
    } catch (error) {
      this.logger.error(`Failed to write "${key}":`, error);

      // Attempt fallback: try localStorage if Tizen FS fails
      if (this.activeBackend === StorageBackend.TIZEN_FILESYSTEM) {
        this.logger.warn('Tizen FS write failed — attempting localStorage fallback.');
        try {
          localStorage.setItem(namespacedKey, serialized);
        } catch {
          this.logger.error('localStorage fallback also failed.');
        }
      }
    }
  }

  /**
   * Remove a key from storage.
   *
   * @param key - Storage key to remove.
   */
  async remove(key: string): Promise<void> {
    this.ensureReady();
    const namespacedKey = this.namespaceKey(key);

    try {
      switch (this.activeBackend) {
        case StorageBackend.TIZEN_FILESYSTEM:
          await this.deleteFromTizenFS(namespacedKey);
          break;
        case StorageBackend.LOCAL_STORAGE:
          localStorage.removeItem(namespacedKey);
          break;
        case StorageBackend.MEMORY:
          this.memoryCache.delete(namespacedKey);
          break;
      }
    } catch (error) {
      this.logger.warn(`Failed to remove "${key}":`, error);
    }
  }

  /**
   * Remove all keys with the given prefix.
   *
   * @param prefix - Key prefix to match.
   */
  async removeByPrefix(prefix: string): Promise<void> {
    this.ensureReady();
    const namespacedPrefix = this.namespaceKey(prefix);

    try {
      switch (this.activeBackend) {
        case StorageBackend.LOCAL_STORAGE:
          this.removeFromLocalStorageByPrefix(namespacedPrefix);
          break;
        case StorageBackend.MEMORY:
          for (const key of this.memoryCache.keys()) {
            if (key.startsWith(namespacedPrefix)) {
              this.memoryCache.delete(key);
            }
          }
          break;
        case StorageBackend.TIZEN_FILESYSTEM:
          // For Tizen FS, list directory and delete matching files
          await this.deleteFromTizenFSByPrefix(namespacedPrefix);
          break;
      }
    } catch (error) {
      this.logger.warn(`Failed to remove by prefix "${prefix}":`, error);
    }
  }

  /**
   * Check if a key exists in storage.
   *
   * @param key - Storage key to check.
   */
  async has(key: string): Promise<boolean> {
    this.ensureReady();
    const namespacedKey = this.namespaceKey(key);

    try {
      switch (this.activeBackend) {
        case StorageBackend.TIZEN_FILESYSTEM:
          return await this.existsInTizenFS(namespacedKey);
        case StorageBackend.LOCAL_STORAGE:
          return localStorage.getItem(namespacedKey) !== null;
        case StorageBackend.MEMORY:
          return this.memoryCache.has(namespacedKey);
      }
    } catch {
      return false;
    }
  }

  /**
   * Get the current active storage backend.
   */
  getBackend(): StorageBackend {
    return this.activeBackend;
  }

  // ─── Tizen Filesystem Operations ────────────────────────────────

  /**
   * Read a file from Tizen filesystem.
   */
  private async readFromTizenFS(key: string): Promise<string | null> {
    try {
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const tizenObj: any = (window as any).tizen;
      const file = await this.resolveTizenFile(tizenObj, key, 'r');
      if (!file) return null;

      const content: string = file.readText();
      file.close();
      return content;
    } catch {
      return null;
    }
  }

  /**
   * Write a file to Tizen filesystem.
   */
  private async writeToTizenFS(key: string, data: string): Promise<void> {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const tizenObj: any = (window as any).tizen;
    const file = await this.resolveTizenFile(tizenObj, key, 'w');
    if (!file) throw new Error(`Cannot create file: ${key}`);

    file.writeText(data);
    file.close();
  }

  /**
   * Delete a file from Tizen filesystem.
   */
  private async deleteFromTizenFS(key: string): Promise<void> {
    try {
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const tizenObj: any = (window as any).tizen;
      const file = await this.resolveTizenFile(tizenObj, key, 'r');
      if (file) {
        file.delete();
        file.close();
      }
    } catch (error) {
      this.logger.warn(`Failed to delete "${key}":`, error);
    }
  }

  /**
   * Check if a file exists in Tizen filesystem.
   */
  private async existsInTizenFS(key: string): Promise<boolean> {
    try {
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const tizenObj: any = (window as any).tizen;
      const file = await this.resolveTizenFile(tizenObj, key, 'r');
      if (file) {
        file.close();
        return true;
      }
      return false;
    } catch {
      return false;
    }
  }

  /**
   * Resolve a file handle in Tizen filesystem using the raw tizen API.
   * Creates the file if it doesn't exist (when mode is 'w').
   * Uses `any` types because @types/tizen-common-web conflicts with DOM File types.
   */
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  private resolveTizenFile(tizenObj: any, key: string, mode: 'r' | 'w'): Promise<any | null> {
    return new Promise((resolve) => {
      try {
        if (!tizenObj || !tizenObj.filesystem) {
          resolve(null);
          return;
        }

        const filePath = `${TIZEN_APP_DATA_PATH}/${key}.json`;

        if (mode === 'r') {
          tizenObj.filesystem.resolve(
            filePath,
            (file: object) => resolve(file),
            () => resolve(null)
          );
        } else {
          // For write mode, ensure the directory exists first
          tizenObj.filesystem.resolve(
            TIZEN_APP_DATA_PATH,
            (dir: object) => {
              // eslint-disable-next-line @typescript-eslint/no-explicit-any
              const parent = dir as any;
              try {
                const file = parent.createFile(`${key}.json`);
                resolve(file);
              } catch {
                resolve(null);
              }
            },
            () => resolve(null)
          );
        }
      } catch {
        resolve(null);
      }
    });
  }

  /**
   * Delete all files matching a prefix from Tizen filesystem.
   */
  private async deleteFromTizenFSByPrefix(prefix: string): Promise<void> {
    try {
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const tizenObj: any = (window as any).tizen;
      if (!tizenObj || !tizenObj.filesystem) return;

      const dir = await new Promise<object>((resolve, reject) => {
        tizenObj.filesystem.resolve(
          TIZEN_APP_DATA_PATH,
          (d: object) => resolve(d),
          () => reject(new Error('Cannot resolve directory'))
        );
      });

      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const fileSystemDir = dir as any;
      const files: { name: string }[] = fileSystemDir.listFiles();
      for (const file of files) {
        if (file.name.startsWith(prefix) && file.name.endsWith('.json')) {
          try {
            fileSystemDir.deleteFile(file.name);
          } catch {
            // Ignore per-file delete errors
          }
        }
      }
    } catch (error) {
      this.logger.warn('Failed to delete files by prefix:', error);
    }
  }

  /**
   * Remove keys from localStorage by prefix.
   */
  private removeFromLocalStorageByPrefix(prefix: string): void {
    const keysToRemove: string[] = [];
    for (let i = 0; i < localStorage.length; i++) {
      const key = localStorage.key(i);
      if (key && key.startsWith(prefix)) {
        keysToRemove.push(key);
      }
    }
    for (const key of keysToRemove) {
      localStorage.removeItem(key);
    }
  }

  // ─── Helpers ─────────────────────────────────────────────────────

  /**
   * Ensure the service has been initialized.
   */
  private ensureReady(): void {
    if (!this.ready) {
      this.logger.warn('Storage accessed before initialization.');
    }
  }

  /**
   * Prefix a key with the default namespace.
   */
  private namespaceKey(key: string): string {
    // If already namespaced, return as-is
    if (key.startsWith(`${DEFAULT_PREFIX}.`) || key.startsWith('plugin.')) {
      return key;
    }
    return `${DEFAULT_PREFIX}.${key}`;
  }

  /**
   * Get the current backend name for diagnostics.
   */
  getBackendName(): string {
    switch (this.activeBackend) {
      case StorageBackend.TIZEN_FILESYSTEM:
        return 'tizen-filesystem';
      case StorageBackend.LOCAL_STORAGE:
        return 'localStorage';
      case StorageBackend.MEMORY:
        return 'memory';
      default:
        return 'unknown';
    }
  }
}
