/**
 * Medhāra TV — Entry Point
 *
 * This is the first module executed when the application starts.
 * It waits for the DOM to be ready, creates the App instance,
 * and initiates the bootstrap sequence.
 *
 * The entry point is intentionally minimal — all initialization
 * logic lives in the App class.
 */

import { App } from './core/app';
import './ui/styles/main.css';

// ─── Bootstrap ──────────────────────────────────────────────────────

/**
 * Boot function called when the DOM is ready.
 * Creates the App instance and starts the bootstrap sequence.
 */
function boot(): void {
  const rootElement = document.getElementById('app');

  if (!rootElement) {
    // eslint-disable-next-line no-console
    console.error(
      '[Medhāra] Fatal: Root element #app not found in the DOM.'
    );
    return;
  }

  // Create the application instance
  const app = new App();

  // Store app reference globally for developer console access
  (window as unknown as Record<string, unknown>).__medhara = app;

  // Bootstrap the application
  app.bootstrap(rootElement).catch((error) => {
    // eslint-disable-next-line no-console
    console.error('[Medhāra] Bootstrap failed:', error);
  });
}

// ─── DOM Ready ──────────────────────────────────────────────────────

// On Tizen TVs, the DOM is available when the script executes at the end of <body>.
// The index.html loads this script at the end, so DOM is ready.
// Add a fallback for safety:

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', boot);
} else {
  boot();
}
