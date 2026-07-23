/**
 * Plugin Template — Manifest
 *
 * Copy this template directory to create a new plugin.
 * Rename `template` to your plugin ID (e.g., `hydrahd`).
 * Update the manifest fields below.
 *
 * Required changes:
 * 1. Rename this directory to your plugin ID
 * 2. Update manifest fields (id, name, version, etc.)
 * 3. Implement StreamingPlugin interface in index.ts
 * 4. Register in src/plugins/index.ts
 */

import { PluginManifest } from '../../core/interfaces';
import { PluginPermission, PluginCapability } from '../../core/types';

export const manifest: PluginManifest = {
  /** Unique identifier — kebab-case, lowercase */
  id: 'template',

  /** Display name shown in the UI */
  name: 'Plugin Template',

  /** Semantic version */
  version: '0.1.0',

  /** Short description */
  description: 'Template for creating new Medhāra TV plugins.',

  /** Plugin author */
  author: 'Medhāra TV Team',

  /** Base URL of the streaming website */
  website: 'https://example.com',

  /** Plugin API version (must match core SUPPORTED_API_VERSIONS) */
  apiVersion: 1,

  /** Entry point module (relative to this directory) */
  entryPoint: 'index.ts',

  /** Required permissions */
  permissions: [
    PluginPermission.COOKIES,
    PluginPermission.TV_INPUT,
  ],

  /** Declared capabilities */
  capabilities: [
    PluginCapability.HOME_PAGE,
    PluginCapability.SEARCH,
    PluginCapability.EPISODES,
  ],

  /** Default configuration */
  config: {
    autoLogin: true,
    language: 'en',
  },
};
