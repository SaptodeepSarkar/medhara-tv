/**
 * Core type definitions for Medhāra TV.
 *
 * This file contains all shared types used across the application.
 * No plugin-specific types should be defined here.
 */

// ─── Application State ──────────────────────────────────────────────

/**
 * Top-level application lifecycle states.
 */
export enum AppState {
  /** Application has not been initialized */
  UNINITIALIZED = 'UNINITIALIZED',
  /** Core services and plugins are being loaded */
  LOADING = 'LOADING',
  /** Application is ready but no plugin is active */
  READY = 'READY',
  /** A plugin is active and user is interacting */
  ACTIVE = 'ACTIVE',
  /** Application is in background (visibility hidden) */
  SUSPENDED = 'SUSPENDED',
  /** Application is terminating */
  DESTROYED = 'DESTROYED',
}

/**
 * Error states the application can encounter.
 */
export enum AppErrorCode {
  CONFIG_LOAD_FAILED = 'CONFIG_LOAD_FAILED',
  SERVICE_INIT_FAILED = 'SERVICE_INIT_FAILED',
  PLUGIN_DISCOVERY_FAILED = 'PLUGIN_DISCOVERY_FAILED',
  PLUGIN_INIT_FAILED = 'PLUGIN_INIT_FAILED',
  PLUGIN_CRASHED = 'PLUGIN_CRASHED',
  STORAGE_UNAVAILABLE = 'STORAGE_UNAVAILABLE',
  NETWORK_UNAVAILABLE = 'NETWORK_UNAVAILABLE',
  AUTH_FAILED = 'AUTH_FAILED',
  SESSION_EXPIRED = 'SESSION_EXPIRED',
  UNKNOWN = 'UNKNOWN',
}

/**
 * Structured error object used throughout the application.
 */
export interface AppError {
  /** Machine-readable error code */
  code: AppErrorCode;
  /** Human-readable error message (user-facing) */
  message: string;
  /** Technical details for developer mode */
  details?: unknown;
  /** Origin of the error ('core', 'plugin.<id>', 'service.<name>') */
  source: string;
  /** Unix timestamp when the error occurred */
  timestamp: number;
  /** Whether the system can attempt automatic recovery */
  recoverable: boolean;
}

// ─── Plugin Types ───────────────────────────────────────────────────

/**
 * Status of a plugin in the registry lifecycle.
 */
export enum PluginStatus {
  /** Plugin directory found but not yet validated */
  DISCOVERED = 'DISCOVERED',
  /** Plugin manifest is being loaded and validated */
  VALIDATING = 'VALIDATING',
  /** Plugin is being instantiated and initialized */
  LOADING = 'LOADING',
  /** Plugin is ready for activation */
  READY = 'READY',
  /** Plugin is currently active (user is interacting) */
  ACTIVE = 'ACTIVE',
  /** Plugin encountered an error */
  ERROR = 'ERROR',
  /** Plugin has been explicitly disabled by user */
  DISABLED = 'DISABLED',
  /** Plugin has been destroyed and resources released */
  DESTROYED = 'DESTROYED',
}

/**
 * Permissions a plugin can request.
 */
export enum PluginPermission {
  /** Access to cookies and session data */
  COOKIES = 'cookies',
  /** Access to stored credentials */
  CREDENTIALS = 'credentials',
  /** Ability to open URLs in external browser */
  OPEN_EXTERNAL = 'open_external',
  /** Access to TV input device (remote control) */
  TV_INPUT = 'tv_input',
  /** Access to filesystem for plugin data */
  FILESYSTEM = 'filesystem',
}

/**
 * Capabilities a plugin can declare.
 */
export enum PluginCapability {
  /** Plugin supports user login */
  AUTH_LOGIN = 'auth_login',
  /** Plugin supports search functionality */
  SEARCH = 'search',
  /** Plugin supports episode navigation for TV series */
  EPISODES = 'episodes',
  /** Plugin can recover from expired sessions */
  SESSION_RECOVERY = 'session_recovery',
  /** Plugin provides a home/landing page */
  HOME_PAGE = 'home_page',
  /** Plugin supports multiple user profiles */
  PROFILES = 'profiles',
  /** Plugin supports deep linking to specific content */
  DEEP_LINK = 'deep_link',
}

/**
 * Health check result returned by plugins.
 */
export interface HealthStatus {
  /** Whether the plugin considers itself healthy */
  ok: boolean;
  /** Optional message describing current state */
  message?: string;
  /** Timestamp of the health check */
  timestamp: number;
  /** Optional metrics from the plugin */
  metrics?: Record<string, number>;
}

// ─── Communication ──────────────────────────────────────────────────

/**
 * Message types for core-plugin communication bridge.
 */
export enum BridgeMessageType {
  REQUEST = 'request',
  RESPONSE = 'response',
  EVENT = 'event',
  ERROR = 'error',
}

/**
 * Envelope for all communication between core and plugins.
 */
export interface BridgeMessage {
  /** Message type defining the interaction pattern */
  type: BridgeMessageType;
  /** Sender identifier ('core' or 'plugin.<id>') */
  source: string;
  /** Recipient identifier ('core' or 'plugin.<id>') */
  target: string;
  /** Method or event name for routing */
  method?: string;
  /** Arbitrary payload data */
  payload?: unknown;
  /** Unique message ID for request-response correlation */
  id: string;
  /** Unix timestamp of message creation */
  timestamp: number;
}

// ─── Authentication ─────────────────────────────────────────────────

/**
 * Credential information for plugin login.
 */
export interface Credentials {
  /** Username or email */
  username?: string;
  /** Password */
  password?: string;
  /** Optional authentication token */
  token?: string;
  /** Cookie jar for session restoration */
  cookies?: Cookie[];
}

/**
 * Represents a single HTTP cookie.
 */
export interface Cookie {
  /** Cookie name */
  name: string;
  /** Cookie value */
  value: string;
  /** Cookie domain */
  domain: string;
  /** Cookie path */
  path: string;
  /** Expiration date (ISO string) */
  expires?: string;
  /** Secure flag */
  secure?: boolean;
  /** HTTP-only flag */
  httpOnly?: boolean;
  /** SameSite policy */
  sameSite?: 'strict' | 'lax' | 'none';
}

// ─── Storage ─────────────────────────────────────────────────────────

/**
 * Storage backends ordered by preference.
 */
export enum StorageBackend {
  TIZEN_FILESYSTEM = 'tizen_filesystem',
  LOCAL_STORAGE = 'local_storage',
  MEMORY = 'memory',
}

/**
 * Request-response pattern for storage operations.
 */
export interface StorageEntry<T = unknown> {
  /** Unique key for the entry */
  key: string;
  /** Stored value */
  value: T;
  /** Version for format migration */
  version: number;
  /** Last modified timestamp */
  updatedAt: number;
}

// ─── Network ────────────────────────────────────────────────────────

/**
 * Current network state information.
 */
export interface NetworkState {
  /** Whether the device has network connectivity */
  connected: boolean;
  /** Connection type if available */
  type: 'wifi' | 'ethernet' | 'cellular' | 'none' | 'unknown';
  /** Device IP address if available */
  ipAddress?: string;
  /** Signal strength percentage (0-100) for WiFi */
  signalStrength?: number;
}

// ─── UI / Navigation ───────────────────────────────────────────────

/**
 * Represents a focusable element in the navigation system.
 */
export interface FocusNode {
  /** Unique identifier for this node */
  id: string;
  /** Reference to the DOM element (null if virtual) */
  element: HTMLElement | null;
  /** Bounding rectangle for distance calculations */
  rect: DOMRect;
  /** Explicit focus target when navigating up */
  up?: string;
  /** Explicit focus target when navigating down */
  down?: string;
  /** Explicit focus target when navigating left */
  left?: string;
  /** Explicit focus target when navigating right */
  right?: string;
  /** Parent focus layer ID */
  parentLayer?: string;
  /** Action to execute when Enter/Select is pressed */
  onEnter: () => void;
  /** Action to execute when Back is pressed */
  onBack?: () => void;
  /** Optional data payload associated with this node */
  data?: unknown;
}

/**
 * A focus layer groups related FocusNodes together.
 * Only one layer is active at a time.
 */
export interface FocusLayer {
  /** Unique layer identifier */
  id: string;
  /** Priority (higher = takes precedence) */
  priority: number;
  /** Nodes in this layer */
  nodes: Map<string, FocusNode>;
}

// ─── Configuration ──────────────────────────────────────────────────

/**
 * Application settings persisted across sessions.
 */
export interface AppSettings {
  /** ID of the default plugin to launch on startup */
  defaultPluginId: string | null;
  /** Whether to auto-launch the default plugin on startup */
  autoLaunch: boolean;
  /** Theme variant */
  theme: 'dark' | 'light';
  /** Whether developer mode is enabled */
  developerMode: boolean;
  /** Plugin enable/disable map */
  pluginEnabled: Record<string, boolean>;
  /** Whether to restore last session on startup */
  restoreLastSession: boolean;
}

/**
 * Default application settings.
 */
export const DEFAULT_SETTINGS: AppSettings = {
  defaultPluginId: null,
  autoLaunch: true,
  theme: 'dark',
  developerMode: false,
  pluginEnabled: {},
  restoreLastSession: true,
};
