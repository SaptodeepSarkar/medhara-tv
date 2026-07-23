/**
 * Plugin Index — Central Registration Point
 *
 * This file is the build-time manifest of all available plugins.
 * Each plugin is statically imported here and registered with the core.
 * This avoids dynamic import issues with webpack bundling.
 *
 * To add a new plugin:
 * 1. Create a new directory under `src/plugins/<plugin-id>/`
 * 2. Implement the StreamingPlugin interface
 * 3. Create a manifest.ts with plugin metadata
 * 4. Add imports and registration here
 */

import type { PluginManifest } from '../core/interfaces';
import type { StreamingPlugin } from '../core/interfaces';
import { AppLogger } from '../services/logger';

// ══════════════════════════════════════════════════════════════════════
// Plugin Imports
// ══════════════════════════════════════════════════════════════════════
// Each plugin exports:
//   - `manifest: PluginManifest`   — metadata and configuration
//   - `default class implements StreamingPlugin` — plugin implementation

// Cineby Plugin
import { manifest as cinebyManifest } from './cineby/manifest';
import CinebyPlugin from './cineby/index';

// Template Plugin (development reference only)
// import { manifest as templateManifest } from './template/manifest';
// import TemplatePlugin from './template/index';

// Future Plugin Imports (add as created):
// import { manifest as hydrahdManifest } from './hydrahd/manifest';
// import HydraHDPlugin from './hydrahd/index';
//
// import { manifest as braflixManifest } from './braflix/manifest';
// import BraflixPlugin from './braflix/index';

// ══════════════════════════════════════════════════════════════════════
// Static Registration
// ══════════════════════════════════════════════════════════════════════

const logger = new AppLogger('PluginIndex');

/**
 * Registered plugin descriptor pairing a manifest with its constructor.
 * This map is used by the PluginLoader to instantiate plugins.
 */
export interface PluginRegistration {
  manifest: PluginManifest;
  constructor: new () => StreamingPlugin;
}

/**
 * Registry of all available plugins.
 * Add new plugin registrations here.
 */
const PLUGIN_REGISTRATIONS: PluginRegistration[] = [
  {
    manifest: cinebyManifest,
    constructor: CinebyPlugin,
  },
  // Future registrations:
  // { manifest: hydrahdManifest, constructor: HydraHDPlugin },
  // { manifest: braflixManifest, constructor: BraflixPlugin },
  // { manifest: templateManifest, constructor: TemplatePlugin },
];

// ─── Public API ──────────────────────────────────────────────────────

/**
 * Get all registered plugin manifests.
 * Used by PluginLoader during discovery.
 */
export function getAllPluginManifests(): PluginManifest[] {
  return PLUGIN_REGISTRATIONS.map((reg) => reg.manifest);
}

/**
 * Get a plugin constructor by manifest ID.
 *
 * @param pluginId - The plugin's unique identifier.
 * @returns The constructor function, or undefined if not found.
 */
export function getPluginConstructor(
  pluginId: string
): (new () => StreamingPlugin) | undefined {
  const registration = PLUGIN_REGISTRATIONS.find(
    (reg) => reg.manifest.id === pluginId
  );
  return registration?.constructor;
}

/**
 * Get the total number of registered plugins.
 */
export function getPluginCount(): number {
  return PLUGIN_REGISTRATIONS.length;
}

// ══════════════════════════════════════════════════════════════════════
// Plugin ID Constants
// ══════════════════════════════════════════════════════════════════════

export const PLUGIN_IDS = {
  CINEBY: 'cineby',
  // HYDRATV: 'hydrahd',
  // BRAFLIX: 'braflix',
  // MOVIEBOX: 'moviebox',
} as const;

export type PluginId = (typeof PLUGIN_IDS)[keyof typeof PLUGIN_IDS];

logger.info(
  `Plugin index initialized with ${PLUGIN_REGISTRATIONS.length} plugin(s).`
);
