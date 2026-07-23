/**
 * Core interfaces for Medhāra TV.
 *
 * Defines the contracts between the core framework and all plugins/services.
 * Every exported interface is documented and versioned.
 */

import {
  PluginPermission,
  PluginCapability,
  Credentials,
  HealthStatus,
  BridgeMessage,
  FocusNode,
  FocusLayer,
  NetworkState,
} from './types';

// ══════════════════════════════════════════════════════════════════════
// Plugin Interface
// ══════════════════════════════════════════════════════════════════════

/**
 * The contract every streaming site plugin must implement.
 *
 * Plugins are discovered at startup by scanning the `plugins/` directory.
 * Each plugin has a full lifecycle: discover → validate → init → launch → suspend → destroy.
 *
 * @version 1
 */
export interface StreamingPlugin {
  // ─── Metadata (read-only, defined in manifest) ────────────────

  /** Unique plugin identifier (e.g., "cineby") */
  readonly id: string;
  /** Human-readable display name */
  readonly name: string;
  /** Semantic version of the plugin */
  readonly version: string;
  /** Short description of what this plugin provides */
  readonly description: string;
  /** Base URL of the streaming website */
  readonly website: string;

  // ─── Lifecycle Methods ────────────────────────────────────────

  /**
   * Initialize the plugin.
   * Called once after discovery and validation.
   * Use this to allocate resources, load stored state, and prepare the iframe container.
   */
  initialize(container: HTMLElement): Promise<void>;

  /**
   * Destroy the plugin and release all resources.
   * Called when the plugin is disabled, removed, or the app is terminating.
   */
  destroy(): Promise<void>;

  // ─── Navigation Methods ───────────────────────────────────────

  /**
   * Launch the plugin's main content.
   * This navigates the iframe to the plugin's primary page (home/landing).
   */
  launch(): Promise<void>;

  /**
   * Navigate to the plugin's home/landing page.
   */
  home(): Promise<void>;

  /**
   * Perform a search on the streaming site.
   * @param query - Search query string. If empty, opens the search page.
   */
  search(query?: string): Promise<void>;

  /**
   * Navigate to a specific URL within the plugin's domain.
   * @param url - Absolute or relative URL to navigate to.
   */
  navigate(url: string): Promise<void>;

  // ─── Content Methods ──────────────────────────────────────────

  /**
   * Start playback of a specific piece of content.
   * @param identifier - Content ID, URL, or slug identifying what to play.
   */
  play(identifier: string): Promise<void>;

  /**
   * Navigate to a specific episode of a TV series.
   * @param showId - Identifier for the TV series.
   * @param season - Season number (1-indexed).
   * @param episode - Episode number (1-indexed).
   */
  episode(showId: string, season: number, episode: number): Promise<void>;

  // ─── Authentication Methods ───────────────────────────────────

  /**
   * Check whether the user is currently logged in.
   * @returns `true` if the session is active, `false` otherwise.
   */
  checkLogin(): Promise<boolean>;

  /**
   * Authenticate the user.
   * @param credentials - Optional credentials. If omitted, use stored credentials.
   * @returns `true` if login was successful.
   */
  login(credentials?: Credentials): Promise<boolean>;

  /**
   * Log the user out and clear the session.
   */
  logout(): Promise<void>;

  /**
   * Attempt to recover an expired session using stored credentials/cookies.
   * @returns `true` if the session was successfully recovered.
   */
  recoverSession(): Promise<boolean>;

  // ─── Health / Monitoring ──────────────────────────────────────

  /**
   * Perform a health check.
   * @returns Health status indicating whether the plugin is functioning correctly.
   */
  healthCheck(): Promise<HealthStatus>;
}

// ══════════════════════════════════════════════════════════════════════
// Plugin Manifest
// ══════════════════════════════════════════════════════════════════════

/**
 * Plugin manifest describing metadata and requirements.
 * Every plugin must export a `manifest` constant matching this interface.
 */
export interface PluginManifest {
  /** Unique plugin identifier (e.g., "cineby") */
  id: string;
  /** Human-readable display name */
  name: string;
  /** Semantic version (e.g., "1.0.0") */
  version: string;
  /** Short description */
  description: string;
  /** Plugin author name or entity */
  author: string;
  /** Base URL of the streaming website */
  website: string;
  /** Plugin API version this plugin targets */
  apiVersion: number;
  /** Relative path to the plugin entry point module */
  entryPoint: string;
  /** Required permissions */
  permissions: PluginPermission[];
  /** Declared capabilities */
  capabilities: PluginCapability[];
  /** Default plugin configuration */
  config: Record<string, unknown>;
}

// ══════════════════════════════════════════════════════════════════════
// Services
// ══════════════════════════════════════════════════════════════════════

/**
 * Storage service interface.
 * Implementations can use Tizen filesystem, localStorage, or in-memory storage.
 */
export interface IStorageService {
  /**
   * Initialize the storage backend.
   */
  initialize(): Promise<void>;

  /**
   * Read a value from storage.
   * @param key - Storage key (namespaced by plugin/service).
   * @param defaultValue - Value to return if key doesn't exist.
   */
  get<T>(key: string, defaultValue?: T): Promise<T | undefined>;

  /**
   * Write a value to storage.
   * @param key - Storage key (namespaced by plugin/service).
   * @param value - Value to store.
   */
  set<T>(key: string, value: T): Promise<void>;

  /**
   * Remove a key from storage.
   * @param key - Storage key to remove.
   */
  remove(key: string): Promise<void>;

  /**
   * Remove all keys with the given prefix.
   * @param prefix - Key prefix to match.
   */
  removeByPrefix(prefix: string): Promise<void>;

  /**
   * Check if a key exists in storage.
   * @param key - Storage key to check.
   */
  has(key: string): Promise<boolean>;
}

/**
 * Focus/navigation engine interface.
 */
export interface IFocusEngine {
  /**
   * Initialize the focus engine and attach event listeners.
   */
  initialize(): void;

  /**
   * Move focus up from the current node.
   */
  moveUp(): FocusNode | null;

  /**
   * Move focus down from the current node.
   */
  moveDown(): FocusNode | null;

  /**
   * Move focus left from the current node.
   */
  moveLeft(): FocusNode | null;

  /**
   * Move focus right from the current node.
   */
  moveRight(): FocusNode | null;

  /**
   * Execute the current focus node's `onEnter` action.
   */
  enter(): void;

  /**
   * Execute the current focus node's `onBack` action or pop the focus layer.
   */
  back(): void;

  /**
   * Set focus to a specific node by ID.
   * @param nodeId - The ID of the node to focus.
   */
  setFocus(nodeId: string): void;

  /**
   * Register a focusable node.
   * @param node - The node to register.
   */
  registerNode(node: FocusNode): void;

  /**
   * Unregister a focusable node.
   * @param nodeId - The ID of the node to remove.
   */
  unregisterNode(nodeId: string): void;

  /**
   * Get the currently focused node.
   */
  getCurrentFocus(): FocusNode | null;

  /**
   * Push a new focus layer onto the stack.
   * The new layer becomes the active focus context.
   * @param layer - The layer to push.
   */
  pushLayer(layer: FocusLayer): void;

  /**
   * Pop the current focus layer and restore the previous one.
   */
  popLayer(): FocusLayer | null;

  /**
   * Destroy the focus engine and clean up listeners.
   */
  destroy(): void;
}

/**
 * Network monitoring service interface.
 */
export interface INetworkService {
  /**
   * Initialize network monitoring.
   */
  initialize(): void;

  /**
   * Get the current network state.
   */
  getState(): NetworkState;

  /**
   * Register a callback for network state changes.
   * @param callback - Called with the new state on changes.
   */
  onStateChange(callback: (state: NetworkState) => void): void;

  /**
   * Unregister a network change callback.
   * @param callback - The callback to remove.
   */
  offStateChange(callback: (state: NetworkState) => void): void;

  /**
   * Destroy the network service.
   */
  destroy(): void;
}

// Types are imported at the top of the file
