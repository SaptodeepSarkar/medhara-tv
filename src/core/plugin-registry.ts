/**
 * Plugin Registry — maintains the inventory of all discovered plugins.
 *
 * The registry is populated at startup by the PluginLoader.
 * It provides lookup, status tracking, and enumeration capabilities.
 * No plugin instance is directly accessible outside the registry —
 * all interaction goes through the RegistryEntry wrapper.
 */

import { PluginStatus, AppError } from './types';
import { StreamingPlugin, PluginManifest } from './interfaces';
import { AppLogger } from '../services/logger';

// ══════════════════════════════════════════════════════════════════════
// Types
// ══════════════════════════════════════════════════════════════════════

/**
 * Internal registry entry for a discovered plugin.
 */
export interface RegistryEntry {
  /** Plugin unique identifier */
  id: string;
  /** Parsed and validated manifest */
  manifest: PluginManifest;
  /** Plugin instance (null until initialized) */
  instance: StreamingPlugin | null;
  /** Current lifecycle status */
  status: PluginStatus;
  /** Last error if status is ERROR */
  error?: AppError;
  /** Timestamp of last status change */
  lastUpdated: number;
}

/**
 * Public-facing plugin descriptor (no instance access).
 */
export interface PluginDescriptor {
  id: string;
  name: string;
  version: string;
  description: string;
  author: string;
  website: string;
  status: PluginStatus;
  capabilities: string[];
  hasError: boolean;
  errorMessage?: string;
}

// ══════════════════════════════════════════════════════════════════════
// Registry
// ══════════════════════════════════════════════════════════════════════

export class PluginRegistry {
  private readonly entries: Map<string, RegistryEntry> = new Map();
  private readonly logger = new AppLogger('PluginRegistry');

  // ─── Registration ─────────────────────────────────────────────

  /**
   * Register a discovered plugin.
   * Called by PluginLoader after manifest validation.
   *
   * @param manifest - Validated plugin manifest.
   * @throws If a plugin with the same ID is already registered.
   */
  register(manifest: PluginManifest): void {
    if (this.entries.has(manifest.id)) {
      const error = `Plugin "${manifest.id}" is already registered.`;
      this.logger.warn(error);
      throw new Error(error);
    }

    const entry: RegistryEntry = {
      id: manifest.id,
      manifest,
      instance: null,
      status: PluginStatus.DISCOVERED,
      lastUpdated: Date.now(),
    };

    this.entries.set(manifest.id, entry);
    this.logger.info(`Registered plugin: ${manifest.name} v${manifest.version}`);
  }

  /**
   * Update a plugin's status.
   *
   * @param pluginId - Plugin ID to update.
   * @param status - New status value.
   * @param error - Optional error if status is ERROR.
   */
  updateStatus(pluginId: string, status: PluginStatus, error?: AppError): void {
    const entry = this.entries.get(pluginId);
    if (!entry) {
      this.logger.warn(`Cannot update status: plugin "${pluginId}" not found.`);
      return;
    }

    entry.status = status;
    entry.lastUpdated = Date.now();

    if (error) {
      entry.error = error;
    }

    this.logger.debug(`Plugin "${pluginId}" status → ${status}`);
  }

  /**
   * Set the plugin instance after successful initialization.
   *
   * @param pluginId - Plugin ID.
   * @param instance - Initialized plugin instance.
   */
  setInstance(pluginId: string, instance: StreamingPlugin): void {
    const entry = this.entries.get(pluginId);
    if (!entry) {
      this.logger.warn(`Cannot set instance: plugin "${pluginId}" not found.`);
      return;
    }

    entry.instance = instance;
    this.logger.debug(`Plugin "${pluginId}" instance assigned.`);
  }

  // ─── Lookup ──────────────────────────────────────────────────

  /**
   * Get a registry entry by plugin ID.
   *
   * @param pluginId - Plugin identifier.
   * @returns The registry entry, or undefined if not found.
   */
  getEntry(pluginId: string): RegistryEntry | undefined {
    return this.entries.get(pluginId);
  }

  /**
   * Get the active plugin instance.
   *
   * @param pluginId - Plugin identifier.
   * @returns The plugin instance, or null if not initialized.
   */
  getInstance(pluginId: string): StreamingPlugin | null {
    const entry = this.entries.get(pluginId);
    return entry?.instance ?? null;
  }

  /**
   * Get the status of a specific plugin.
   *
   * @param pluginId - Plugin identifier.
   * @returns The plugin status, or undefined if not found.
   */
  getStatus(pluginId: string): PluginStatus | undefined {
    return this.entries.get(pluginId)?.status;
  }

  // ─── Enumeration ─────────────────────────────────────────────

  /**
   * Get descriptors for all registered plugins.
   * This is the safe public API — no direct instance access.
   */
  getAllPlugins(): PluginDescriptor[] {
    const descriptors: PluginDescriptor[] = [];

    for (const [, entry] of this.entries) {
      descriptors.push(this.toDescriptor(entry));
    }

    // Sort by plugin name for consistent display
    descriptors.sort((a, b) => a.name.localeCompare(b.name));

    return descriptors;
  }

  /**
   * Get descriptors for plugins matching a specific status.
   *
   * @param status - Status filter.
   */
  getPluginsByStatus(status: PluginStatus): PluginDescriptor[] {
    return this.getAllPlugins().filter((p) => p.status === status);
  }

  /**
   * Get descriptors for all enabled (READY or ACTIVE) plugins.
   */
  getEnabledPlugins(): PluginDescriptor[] {
    return this.getAllPlugins().filter(
      (p) => p.status === PluginStatus.READY || p.status === PluginStatus.ACTIVE
    );
  }

  // ─── Removal ─────────────────────────────────────────────────

  /**
   * Remove a plugin from the registry.
   * Should be called after the plugin instance is destroyed.
   *
   * @param pluginId - Plugin identifier to remove.
   */
  unregister(pluginId: string): void {
    const entry = this.entries.get(pluginId);
    if (!entry) {
      this.logger.warn(`Cannot unregister: plugin "${pluginId}" not found.`);
      return;
    }

    // Ensure instance is destroyed before removal
    if (entry.instance && entry.status !== PluginStatus.DESTROYED) {
      this.logger.warn(
        `Plugin "${pluginId}" removed without being destroyed first.`
      );
    }

    this.entries.delete(pluginId);
    this.logger.info(`Unregistered plugin: ${pluginId}`);
  }

  /**
   * Remove all plugins and reset the registry.
   */
  clear(): void {
    this.entries.clear();
    this.logger.info('Plugin registry cleared.');
  }

  // ─── Utilties ────────────────────────────────────────────────

  /**
   * Get the total number of registered plugins.
   */
  get count(): number {
    return this.entries.size;
  }

  /**
   * Convert a RegistryEntry to a safe public descriptor.
   */
  private toDescriptor(entry: RegistryEntry): PluginDescriptor {
    return {
      id: entry.id,
      name: entry.manifest.name,
      version: entry.manifest.version,
      description: entry.manifest.description,
      author: entry.manifest.author,
      website: entry.manifest.website,
      status: entry.status,
      capabilities: entry.manifest.capabilities.map((c) => c.toString()),
      hasError: entry.status === PluginStatus.ERROR && !!entry.error,
      errorMessage: entry.error?.message,
    };
  }
}
