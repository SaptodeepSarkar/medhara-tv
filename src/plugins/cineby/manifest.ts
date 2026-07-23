/**
 * Cineby Plugin — Manifest
 *
 * Metadata and configuration for the Cineby streaming plugin.
 * Cineby is a free, browser-based streaming platform for movies and TV shows.
 * It requires no account for basic access but may use cookies for preferences
 * and session management.
 *
 * Current active domains (as of 2026-07):
 * - cineby.ws
 * - cineby.to
 * - cineby.dev
 *
 * The plugin will attempt each domain in the failover list until one works.
 */

import { PluginManifest } from '../../core/interfaces';
import { PluginPermission, PluginCapability } from '../../core/types';

export const manifest: PluginManifest = {
  /** Unique identifier */
  id: 'cineby',

  /** Display name */
  name: 'Cineby',

  /** Plugin version (independent of core version) */
  version: '1.0.0',

  /** Short description */
  description: 'Free movies & TV shows streaming in HD and 4K. No account required.',

  /** Plugin author */
  author: 'Medhāra TV Team',

  /** Primary website URL */
  website: 'https://cineby.ws',

  /** Plugin API version compatibility */
  apiVersion: 1,

  /** Entry point module (relative to this directory) */
  entryPoint: 'index.ts',

  /** Required permissions */
  permissions: [
    PluginPermission.COOKIES,
    PluginPermission.TV_INPUT,
    PluginPermission.FILESYSTEM,
  ],

  /** Declared capabilities */
  capabilities: [
    PluginCapability.HOME_PAGE,
    PluginCapability.SEARCH,
    PluginCapability.EPISODES,
  ],

  /** Default plugin configuration */
  config: {
    /** Primary domain to try first */
    primaryDomain: 'https://cineby.ws',
    /** Fallback domains in order */
    fallbackDomains: [
      'https://cineby.to',
      'https://cineby.dev',
    ],
    /** Navigation selectors for DOM interaction */
    selectors: {
      searchInput: 'input[type="text"], input[placeholder*="search" i], input[placeholder*="Search" i]',
      searchButton: 'button[type="submit"], button.search, .search-btn',
      movieCard: '.movie-card, .film-item, .poster-card, article',
      watchButton: '.play-btn, .watch-btn, a[href*="/watch/"]',
      loginForm: 'form[action*="login"], .login-form',
      usernameInput: 'input[type="email"], input[name="email"], input[name="username"]',
      passwordInput: 'input[type="password"]',
      loginSubmit: 'button[type="submit"]',
      userMenu: '.user-menu, .profile-menu, .account-dropdown',
      logoutButton: 'a[href*="logout"], button.logout, .logout-btn',
    },
    /** Whether to attempt auto-login (Cineby typically doesn't require login) */
    autoLogin: false,
    /** Default language */
    language: 'en',
  },
};
