/**
 * Plugin Loader — discovers, validates, and instantiates plugins.
 *
 * At startup, the loader reads the centrally registered plugin index
 * (`src/plugins/index.ts`), validates each manifest, and instantiates
 * the plugins on demand.
 *
 * The loader handles:
 * 1. Manifest validation against schema
 * 2. Plugin instantiation via pre-registered constructors
 * 3. Lifecycle management (initialize, destroy)
 * 4. Interface compliance verification
 */

import { PluginRegistry } from './plugin-registry';
import { StreamingPlugin, PluginManifest } from './interfaces';
import {
  PluginStatus,
  AppErrorCode,
  AppError,
  PluginPermission,
  PluginCapability,
} from './types';
import { AppLogger } from '../services/logger';

// ══════════════════════════════════════════════════════════════════════
// Constants
// ══════════════════════════════════════════════════════════════════════

/**
 * Current version of the plugin API.
 * Increment when breaking changes are made to StreamingPlugin interface.
 */
export const PLUGIN_API_VERSION = 1;

/**
 * List of API versions the current core supports.
 */
export const SUPPORTED_API_VERSIONS = [1];

// ══════════════════════════════════════════════════════════════════════
// Manifest Schema Validation
// ══════════════════════════════════════════════════════════════════════

interface ValidationResult {
  valid: boolean;
  errors: string[];
}

/**
 * Validate a plugin manifest against the expected schema.
 *
 * @param manifest - The manifest object to validate.
 * @param source - Source identifier for error messages.
 */
function validateManifest(
  manifest: Partial<PluginManifest>,
  source: string
): ValidationResult {
  const errors: string[] = [];

  // Required fields
  if (!manifest.id || typeof manifest.id !== 'string') {
    errors.push('Missing or invalid "id" (must be a non-empty string).');
  } else if (!/^[a-z0-9_-]+$/.test(manifest.id)) {
    errors.push(
      'Invalid "id": must contain only lowercase letters, numbers, hyphens, and underscores.'
    );
  }

  if (!manifest.name || typeof manifest.name !== 'string') {
    errors.push('Missing or invalid "name" (must be a non-empty string).');
  }

  if (!manifest.version || typeof manifest.version !== 'string') {
    errors.push('Missing or invalid "version" (must be a semver string).');
  } else if (!/^\d+\.\d+\.\d+$/.test(manifest.version)) {
    errors.push('Invalid "version": must be semver (e.g., "1.0.0").');
  }

  if (!manifest.entryPoint || typeof manifest.entryPoint !== 'string') {
    errors.push('Missing or invalid "entryPoint" (must be a module path).');
  }

  // API version check
  if (manifest.apiVersion === undefined || manifest.apiVersion === null) {
    errors.push('Missing "apiVersion".');
  } else if (typeof manifest.apiVersion !== 'number') {
    errors.push('Invalid "apiVersion": must be a number.');
  } else if (!SUPPORTED_API_VERSIONS.includes(manifest.apiVersion)) {
    errors.push(
      `Unsupported "apiVersion": ${manifest.apiVersion}. ` +
        `Supported versions: [${SUPPORTED_API_VERSIONS.join(', ')}].`
    );
  }

  // Optional but validated if present
  if (manifest.permissions !== undefined) {
    if (!Array.isArray(manifest.permissions)) {
      errors.push('Invalid "permissions": must be an array.');
    } else {
      const validPermissions = Object.values(PluginPermission);
      for (const perm of manifest.permissions) {
        if (!validPermissions.includes(perm as PluginPermission)) {
          errors.push(`Unknown permission: "${perm}".`);
        }
      }
    }
  }

  if (manifest.capabilities !== undefined) {
    if (!Array.isArray(manifest.capabilities)) {
      errors.push('Invalid "capabilities": must be an array.');
    } else {
      const validCapabilities = Object.values(PluginCapability);
      for (const cap of manifest.capabilities) {
        if (!validCapabilities.includes(cap as PluginCapability)) {
          errors.push(`Unknown capability: "${cap}".`);
        }
      }
    }
  }

  return {
    valid: errors.length === 0,
    errors,
  };
}

// ══════════════════════════════════════════════════════════════════════
// Plugin Loader
// ══════════════════════════════════════════════════════════════════════

export class PluginLoader {
  private readonly logger = new AppLogger('PluginLoader');

  /**
   * @param registry - The plugin registry to populate.
   */
  constructor(private readonly registry: PluginRegistry) {}

  // ─── Discovery ────────────────────────────────────────────────

  /**
   * Discover and register all available plugins.
   *
   * Reads from the central plugin index (`src/plugins/index.ts`),
   * validates each manifest, and registers valid plugins with the registry.
   *
   * @returns Array of successfully registered plugin manifests.
   */
  async discoverPlugins(): Promise<PluginManifest[]> {
    this.logger.info('Starting plugin discovery...');

    // Import the static plugin index
    const pluginIndex = await this.loadPluginIndex();

    const validManifests: PluginManifest[] = [];

    for (const manifest of pluginIndex) {
      const validation = validateManifest(manifest, manifest.id ?? 'unknown');

      if (!validation.valid) {
        this.logger.warn(
          `Plugin "${manifest.id ?? 'unknown'}" validation failed:`,
          validation.errors
        );
        continue;
      }

      const fullManifest = manifest as PluginManifest;
      try {
        this.registry.register(fullManifest);
        validManifests.push(fullManifest);
      } catch (error) {
        this.logger.warn(
          `Failed to register plugin "${fullManifest.id}":`,
          error
        );
      }
    }

    this.logger.info(
      `Plugin discovery complete: ${validManifests.length} valid, ` +
        `${pluginIndex.length - validManifests.length} invalid`
    );

    return validManifests;
  }

  /**
   * Load the plugin index — the map of all available plugins.
   * Reads from the central plugin registry (`src/plugins/index.ts`).
   */
  private async loadPluginIndex(): Promise<PluginManifest[]> {
    try {
      const { getAllPluginManifests } = await import('../plugins/index');
      return getAllPluginManifests();
    } catch (error) {
      this.logger.error('Failed to load plugin index:', error);
      return [];
    }
  }

  // ─── Initialization ───────────────────────────────────────────

  /**
   * Initialize a specific plugin by its ID.
   *
   * @param pluginId - ID of the plugin to initialize.
   * @param container - DOM element for plugin rendering.
   * @returns The initialized plugin instance.
   * @throws If plugin is not found, already loading, or initialization fails.
   */
  async initializePlugin(
    pluginId: string,
    container: HTMLElement
  ): Promise<StreamingPlugin> {
    const entry = this.registry.getEntry(pluginId);
    if (!entry) {
      throw new Error(`Plugin "${pluginId}" not found in registry.`);
    }

    if (entry.status === PluginStatus.LOADING) {
      throw new Error(`Plugin "${pluginId}" is already being initialized.`);
    }

    if (
      entry.status === PluginStatus.READY ||
      entry.status === PluginStatus.ACTIVE
    ) {
      this.logger.warn(`Plugin "${pluginId}" is already initialized.`);
      return entry.instance!;
    }

    this.logger.info(`Initializing plugin: ${pluginId}`);
    this.registry.updateStatus(pluginId, PluginStatus.LOADING);

    try {
      // Get the constructor from the plugin index
      const constructor = await this.getPluginConstructor(pluginId);

      if (!constructor) {
        throw new Error(
          `No constructor registered for plugin "${pluginId}".`
        );
      }

      // Instantiate the plugin
      const instance: StreamingPlugin = new constructor();

      // Verify it implements StreamingPlugin
      this.validatePluginInterface(instance, pluginId);

      // Store the instance
      this.registry.setInstance(pluginId, instance);

      // Call initialize
      await instance.initialize(container);

      this.registry.updateStatus(pluginId, PluginStatus.READY);
      this.logger.info(`Plugin "${pluginId}" initialized successfully.`);

      return instance;
    } catch (error) {
      const appError: AppError = {
        code: AppErrorCode.PLUGIN_INIT_FAILED,
        message: `Failed to initialize plugin "${pluginId}": ${
          error instanceof Error ? error.message : String(error)
        }`,
        details: error,
        source: `plugin.${pluginId}`,
        timestamp: Date.now(),
        recoverable: false,
      };

      this.registry.updateStatus(pluginId, PluginStatus.ERROR, appError);
      this.logger.error(
        `Plugin "${pluginId}" initialization failed:`,
        error
      );

      throw error;
    }
  }

  // ─── Destruction ──────────────────────────────────────────────

  /**
   * Destroy a plugin and release its resources.
   *
   * @param pluginId - ID of the plugin to destroy.
   */
  async destroyPlugin(pluginId: string): Promise<void> {
    const entry = this.registry.getEntry(pluginId);
    if (!entry) {
      this.logger.warn(`Cannot destroy: plugin "${pluginId}" not found.`);
      return;
    }

    if (!entry.instance) {
      this.logger.warn(`Plugin "${pluginId}" has no instance to destroy.`);
      this.registry.unregister(pluginId);
      return;
    }

    this.logger.info(`Destroying plugin: ${pluginId}`);

    try {
      await entry.instance.destroy();
    } catch (error) {
      this.logger.error(`Error destroying plugin "${pluginId}":`, error);
    }

    this.registry.updateStatus(pluginId, PluginStatus.DESTROYED);
    this.registry.unregister(pluginId);
    this.logger.info(`Plugin "${pluginId}" destroyed.`);
  }

  // ─── Private Helpers ──────────────────────────────────────────

  /**
   * Get a plugin constructor from the plugin index.
   *
   * @param pluginId - The plugin ID to look up.
   * @returns The constructor function, or undefined.
   */
  private async getPluginConstructor(
    pluginId: string
  ): Promise<(new () => StreamingPlugin) | undefined> {
    try {
      const { getPluginConstructor } = await import('../plugins/index');
      return getPluginConstructor(pluginId);
    } catch (error) {
      this.logger.error(
        `Failed to get constructor for plugin "${pluginId}":`,
        error
      );
      return undefined;
    }
  }

  /**
   * Verify that an instance implements the required methods of StreamingPlugin.
   */
  private validatePluginInterface(
    instance: Partial<StreamingPlugin>,
    pluginId: string
  ): asserts instance is StreamingPlugin {
    const requiredMethods: Array<keyof StreamingPlugin> = [
      'initialize',
      'destroy',
      'launch',
      'home',
      'search',
      'navigate',
      'play',
      'episode',
      'checkLogin',
      'login',
      'logout',
      'recoverSession',
      'healthCheck',
    ];

    const missing: string[] = [];

    for (const method of requiredMethods) {
      if (typeof instance[method] !== 'function') {
        missing.push(method);
      }
    }

    if (missing.length > 0) {
      throw new Error(
        `Plugin "${pluginId}" is missing required methods: ${missing.join(', ')}`
      );
    }
  }
}
