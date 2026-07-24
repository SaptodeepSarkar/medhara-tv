/**
 * Medhāra TV — Cineby Iframe Test (Iteration 2)
 *
 * Minimal test screen to determine:
 * - Can Cineby load in an iframe?
 * - Does sandbox attribute prevent frame-busting?
 * - Are CSP headers blocking the iframe?
 * - Are cookies stored?
 * - Does navigation work?
 *
 * Iteration 2 strategy: FIRST determine if Cineby can load at all,
 * THEN implement full plugin functionality.
 */

// Wrap in IIFE to avoid global scope conflicts with other test scripts
(() => {

// ═════════════════════════════════════════════════════════════════════
// Constants
// ═════════════════════════════════════════════════════════════════════

const CINEBY_DOMAINS = [
  'https://cineby.ws',
  'https://cineby.to',
  'https://cineby.dev',
] as const;

type TestStatus =
  | 'idle'
  | 'loading'
  | 'loaded'
  | 'error'
  | 'redirected'
  | 'blocked';

// ═════════════════════════════════════════════════════════════════════
// State
// ═════════════════════════════════════════════════════════════════════

let state: {
  activeDomain: string;
  status: TestStatus;
  loadTime: number;
  errors: string[];
  keyCount: number;
  lastKey: string;
  focusIndex: number;
  sandboxEnabled: boolean;
} = {
  activeDomain: CINEBY_DOMAINS[0],
  status: 'idle',
  loadTime: 0,
  errors: [],
  keyCount: 0,
  lastKey: '-',
  focusIndex: 0,
  sandboxEnabled: true,
};

// ═════════════════════════════════════════════════════════════════════
// DOM References
// ═════════════════════════════════════════════════════════════════════

let iframe: HTMLIFrameElement | null = null;
let rootEl: HTMLElement | null = null;

// ═════════════════════════════════════════════════════════════════════
// UI Creation
// ═════════════════════════════════════════════════════════════════════

function createUI(): HTMLElement {
  const root = document.createElement('div');
  root.id = 'ct-root';
  root.innerHTML = `
    <style>
      #ct-root {
        width: 100%; height: 100%;
        display: flex; flex-direction: column;
        background: #0d1117;
        color: #e6edf3;
        font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif;
        position: relative; overflow: hidden;
      }
      #ct-bg {
        position: fixed; inset: 0;
        background:
          radial-gradient(ellipse 600px 400px at 50% 30%, rgba(56,139,253,0.08), transparent),
          radial-gradient(ellipse 400px 300px at 80% 70%, rgba(56,139,253,0.04), transparent);
        pointer-events: none; z-index: 0;
      }

      /* ── Top Bar ── */
      #ct-topbar {
        position: relative; z-index: 2;
        display: flex; align-items: center; gap: 12px;
        padding: 8px 16px;
        background: rgba(13,17,23,0.95);
        border-bottom: 1px solid #21262d;
      }
      #ct-title {
        font-size: 18px; font-weight: 500; color: #58a6ff;
        letter-spacing: 1px; white-space: nowrap;
      }
      #ct-domain {
        flex: 1; font-size: 13px;
        font-family: 'SFMono-Regular', 'Menlo', 'Consolas', monospace;
        color: #8b949e;
        padding: 4px 10px;
        background: #161b22;
        border: 1px solid #30363d;
        border-radius: 6px;
        overflow: hidden; text-overflow: ellipsis; white-space: nowrap;
      }
      #ct-status {
        font-size: 12px; font-weight: 600;
        padding: 4px 10px; border-radius: 12px;
        text-transform: uppercase; letter-spacing: 0.5px;
        white-space: nowrap;
      }
      #ct-status.idle    { background: #21262d; color: #8b949e; }
      #ct-status.loading { background: #1c2333; color: #58a6ff; }
      #ct-status.loaded  { background: #132b1a; color: #22c55e; }
      #ct-status.error,
      #ct-status.blocked,
      #ct-status.redirected { background: #2d1215; color: #f85149; }

      /* ── Toolbar buttons ── */
      .ct-btn {
        padding: 6px 14px; font-size: 13px; font-weight: 500;
        background: #21262d; color: #c9d1d9;
        border: 1px solid #30363d; border-radius: 6px;
        cursor: default; font-family: inherit;
        transition: all 0.15s ease;
      }
      .ct-btn.focused {
        border-color: #58a6ff;
        background: #1c2333; color: #e6edf3;
        outline: 2px solid rgba(88,166,255,0.4);
      }
      .ct-btn.activated {
        border-color: #22c55e; background: #132b1a; color: #22c55e;
      }
      .ct-btn:disabled { opacity: 0.4; }

      /* ── Iframe Container ── */
      #ct-frame-wrap {
        flex: 1; position: relative; z-index: 1;
        background: #000;
      }
      #ct-frame-wrap iframe {
        width: 100%; height: 100%; border: none;
      }
      #ct-frame-overlay {
        position: absolute; inset: 0;
        display: flex; align-items: center; justify-content: center;
        background: #0d1117;
        z-index: 1;
        transition: opacity 0.4s ease;
      }
      #ct-frame-overlay.hidden { opacity: 0; pointer-events: none; }
      #ct-loading-text { font-size: 18px; color: #8b949e; }
      #ct-loading-spinner {
        width: 32px; height: 32px;
        border: 3px solid #21262d; border-top-color: #58a6ff;
        border-radius: 50%;
        animation: ct-spin 0.8s linear infinite;
        margin-bottom: 12px;
      }
      @keyframes ct-spin { to { transform: rotate(360deg); } }
      #ct-error-text { font-size: 14px; color: #f85149; max-width: 500px; text-align: center; line-height: 1.6; }

      /* ── Bottom Debug Bar ── */
      #ct-debug {
        position: relative; z-index: 2;
        background: rgba(13,17,23,0.95);
        border-top: 1px solid #21262d;
        padding: 8px 16px;
        font-family: 'SFMono-Regular', 'Menlo', 'Consolas', monospace;
        font-size: 13px;
      }
      .ct-dbg-row { display: flex; align-items: center; gap: 12px; flex-wrap: wrap; }
      .ct-dbg-item { display: inline-flex; align-items: center; gap: 4px; }
      .ct-dbg-lbl { color: #484f58; text-transform: uppercase; font-size: 11px; letter-spacing: 0.5px; }
      .ct-dbg-val { color: #58a6ff; font-weight: 600; }
      .ct-dbg-val.green { color: #22c55e; }
      .ct-dbg-val.red { color: #f85149; }
      .ct-dbg-sep { color: #21262d; margin: 0 4px; }

      /* ── Hint ── */
      #ct-hint {
        position: absolute; bottom: 48px; left: 50%; transform: translateX(-50%);
        z-index: 3;
        font-size: 12px; color: #484f58;
        letter-spacing: 0.5px;
        background: rgba(13,17,23,0.85);
        padding: 4px 12px; border-radius: 8px;
        pointer-events: none;
      }
    </style>

    <div id="ct-bg"></div>

    <!-- Top Bar -->
    <div id="ct-topbar">
      <span id="ct-title">⏵ Cineby</span>
      <span id="ct-domain">${state.activeDomain}</span>
      <span id="ct-status" class="idle">IDLE</span>
      <button class="ct-btn" id="btn-load" tabindex="-1">⟳ Load</button>
      <button class="ct-btn" id="btn-sandbox" tabindex="-1">⛓ Sandbox</button>
      <button class="ct-btn" id="btn-domain" tabindex="-1">⇄ Domain</button>
      <button class="ct-btn" id="btn-home" tabindex="-1">⌂ Home</button>
    </div>

    <!-- Iframe Area -->
    <div id="ct-frame-wrap">
      <div id="ct-frame-overlay">
        <div style="text-align:center;">
          <div id="ct-loading-spinner"></div>
          <div id="ct-loading-text">Loading Cineby…</div>
          <div id="ct-error-text" style="display:none;"></div>
        </div>
      </div>
    </div>

    <!-- Debug Bar -->
    <div id="ct-debug">
      <div class="ct-dbg-row">
        <span class="ct-dbg-item">
          <span class="ct-dbg-lbl">Status</span>
          <span class="ct-dbg-val" id="db-status">idle</span>
        </span>
        <span class="ct-dbg-sep">|</span>
        <span class="ct-dbg-item">
          <span class="ct-dbg-lbl">Domain</span>
          <span class="ct-dbg-val" id="db-domain">${state.activeDomain}</span>
        </span>
        <span class="ct-dbg-sep">|</span>
        <span class="ct-dbg-item">
          <span class="ct-dbg-lbl">Sandbox</span>
          <span class="ct-dbg-val green" id="db-sandbox">on</span>
        </span>
        <span class="ct-dbg-sep">|</span>
        <span class="ct-dbg-item">
          <span class="ct-dbg-lbl">Load Time</span>
          <span class="ct-dbg-val" id="db-loadtime">—</span>
        </span>
        <span class="ct-dbg-sep">|</span>
        <span class="ct-dbg-item">
          <span class="ct-dbg-lbl">Cookies</span>
          <span class="ct-dbg-val" id="db-cookies">—</span>
        </span>
        <span class="ct-dbg-sep">|</span>
        <span class="ct-dbg-item">
          <span class="ct-dbg-lbl">Focus</span>
          <span class="ct-dbg-val" id="db-focus">0</span>
        </span>
        <span class="ct-dbg-sep">|</span>
        <span class="ct-dbg-item">
          <span class="ct-dbg-lbl">Keys</span>
          <span class="ct-dbg-val" id="db-keys">0</span>
        </span>
        <span class="ct-dbg-sep">|</span>
        <span class="ct-dbg-item">
          <span class="ct-dbg-lbl">Last Key</span>
          <span class="ct-dbg-val" id="db-lastkey">—</span>
        </span>
      </div>
    </div>

    <div id="ct-hint">Tab / Arrow keys to navigate · OK to select</div>
  `;

  return root;
}

// ═════════════════════════════════════════════════════════════════════
// Iframe Management
// ═════════════════════════════════════════════════════════════════════

function createIframe(src: string, sandboxOn: boolean): HTMLIFrameElement {
  const el = document.createElement('iframe');
  el.src = src;
  if (sandboxOn) {
    // IMPORTANT: No 'allow-top-navigation' — this prevents Cineby's
    // frame-busting script from redirecting the top window.
    el.setAttribute(
      'sandbox',
      'allow-scripts allow-same-origin allow-forms allow-popups allow-popups-to-escape-sandbox'
    );
  }
  el.setAttribute('allow', 'fullscreen');
  return el;
}

function loadCineby(domain: string): void {
  const wrap = document.getElementById('ct-frame-wrap');
  if (!wrap) return;

  // Remove old iframe
  const oldFrame = wrap.querySelector('iframe');
  if (oldFrame) oldFrame.remove();

  // Reset overlay
  const overlay = document.getElementById('ct-frame-overlay');
  if (overlay) {
    overlay.classList.remove('hidden');
    const spinner = document.getElementById('ct-loading-spinner');
    const loadingText = document.getElementById('ct-loading-text');
    const errorText = document.getElementById('ct-error-text');
    if (spinner) spinner.style.display = 'block';
    if (loadingText) { loadingText.style.display = 'block'; loadingText.textContent = `Loading ${domain}…`; }
    if (errorText) { errorText.style.display = 'none'; errorText.textContent = ''; }
  }

  state.activeDomain = domain;
  state.status = 'loading';
  state.loadTime = 0;
  state.errors = [];
  updateDebug();

  const startTime = performance.now();

  // Create new iframe
  iframe = createIframe(domain, state.sandboxEnabled);
  iframe.style.width = '100%';
  iframe.style.height = '100%';

  // Listen for load event
  iframe.addEventListener('load', () => {
    state.loadTime = Math.round(performance.now() - startTime);
    state.status = 'loaded';
    updateDebug();
    updateOverlay();

    // Try to detect if Cineby loaded successfully or if we got redirected
    try {
      // @ts-ignore — contentWindow may not be accessible due to sandbox
      const iframeDoc = iframe?.contentDocument || iframe?.contentWindow?.document;
      if (iframeDoc) {
        const title = iframeDoc.title || '';
        const hasCineby = title.includes('Cineby') || iframeDoc.body?.innerHTML?.includes('cineby');
        if (!hasCineby) {
          state.status = 'redirected';
          state.errors.push('Page loaded but Cineby content not detected — may be blocked/redirected');
          updateDebug();
        }
      }
    } catch {
      // Cross-origin access blocked by sandbox — this is expected
      state.errors.push('Cross-origin iframe — cannot inspect content (expected with sandbox)');
      updateDebug();
    }
  });

  // Error handling
  iframe.addEventListener('error', () => {
    state.status = 'error';
    state.errors.push('Iframe failed to load');
    updateDebug();
    updateOverlay();
  });

  wrap.appendChild(iframe);
}

function updateOverlay(): void {
  const overlay = document.getElementById('ct-frame-overlay');
  if (!overlay) return;
  const spinner = document.getElementById('ct-loading-spinner');
  const loadingText = document.getElementById('ct-loading-text');
  const errorText = document.getElementById('ct-error-text');

  switch (state.status) {
    case 'loaded':
      overlay.classList.add('hidden');
      break;
    case 'error':
    case 'redirected':
    case 'blocked':
      if (spinner) spinner.style.display = 'none';
      if (loadingText) loadingText.style.display = 'none';
      if (errorText) {
        errorText.style.display = 'block';
        errorText.innerHTML = `
          <strong>${state.status.toUpperCase()}</strong><br>
          ${state.errors.join('<br>')}
        `;
      }
      break;
    default:
      overlay.classList.remove('hidden');
  }
}

// ═════════════════════════════════════════════════════════════════════
// Key Registration (Tizen)
// ═════════════════════════════════════════════════════════════════════

function registerTizenKeys(): void {
  try {
    const device = (window as any).tizen?.tvinputdevice;
    if (!device) {
      console.warn('[CinebyTest] tizen.tvinputdevice not available');
      return;
    }
    const keys = [
      'Exit', 'MediaPlayPause', 'MediaStop', 'MediaFastForward', 'MediaRewind',
      'VolumeUp', 'VolumeDown', 'ChannelUp', 'ChannelDown',
      'Red', 'Green', 'Yellow', 'Blue',
      'Number0', 'Number1', 'Number2', 'Number3', 'Number4',
      'Number5', 'Number6', 'Number7', 'Number8', 'Number9',
      'Info', 'Menu', 'Tools',
    ];
    device.registerKeyBatch(keys);
    console.log('[CinebyTest] Registered', keys.length, 'keys');
  } catch (e) {
    console.warn('[CinebyTest] Key registration failed:', e);
  }
}

// ═════════════════════════════════════════════════════════════════════
// Focus Management
// ═════════════════════════════════════════════════════════════════════

const FOCUSABLE_SELECTOR = '.ct-btn';

function getFocusableElements(): HTMLElement[] {
  return Array.from(
    document.querySelectorAll<HTMLElement>(FOCUSABLE_SELECTOR)
  );
}

function updateFocus(index: number): HTMLElement | null {
  const items = getFocusableElements();
  if (items.length === 0) return null;

  // Clamp index
  if (index < 0) index = items.length - 1;
  if (index >= items.length) index = 0;
  state.focusIndex = index;

  items.forEach((el, i) => {
    el.classList.toggle('focused', i === index);
  });

  items[index]?.focus({ preventScroll: true });
  updateDebug();
  return items[index];
}

function activateFocused(): void {
  const items = getFocusableElements();
  const el = items[state.focusIndex];
  if (!el) return;

  el.classList.add('activated');
  setTimeout(() => el.classList.remove('activated'), 200);

  const id = el.id;
  switch (id) {
    case 'btn-load':
      loadCineby(state.activeDomain);
      break;
    case 'btn-sandbox':
      state.sandboxEnabled = !state.sandboxEnabled;
      (document.getElementById('db-sandbox'))!.textContent = state.sandboxEnabled ? 'on' : 'off';
      (document.getElementById('db-sandbox'))!.className = 'ct-dbg-val ' + (state.sandboxEnabled ? 'green' : 'red');
      el.textContent = state.sandboxEnabled ? '⛓ Sandbox' : '⊘ No Sandbox';
      // Reload with new sandbox setting
      loadCineby(state.activeDomain);
      break;
    case 'btn-domain': {
      const currentIdx = CINEBY_DOMAINS.indexOf(state.activeDomain as typeof CINEBY_DOMAINS[number]);
      const nextIdx = (currentIdx + 1) % CINEBY_DOMAINS.length;
      const nextDomain = CINEBY_DOMAINS[nextIdx];
      document.getElementById('ct-domain')!.textContent = nextDomain;
      loadCineby(nextDomain);
      break;
    }
    case 'btn-home':
      loadCineby(state.activeDomain);
      break;
  }
}

// ═════════════════════════════════════════════════════════════════════
// Debug Panel Update
// ═════════════════════════════════════════════════════════════════════

function updateDebug(): void {
  const $ = (id: string) => document.getElementById(id);
  const statusEl = $('db-status');
  const statusClass = $('ct-status');
  if (statusEl) {
    statusEl.textContent = state.status;
    statusEl.className = 'ct-dbg-val ' + state.status;
  }
  if (statusClass) {
    statusClass.textContent = state.status.toUpperCase();
    statusClass.className = state.status;
  }
  setText('db-domain', state.activeDomain);
  setText('db-sandbox', state.sandboxEnabled ? 'on' : 'off');
  const sb = $('db-sandbox');
  if (sb) sb.className = 'ct-dbg-val ' + (state.sandboxEnabled ? 'green' : 'red');
  setText('db-loadtime', state.loadTime > 0 ? `${state.loadTime}ms` : '—');
  setText('db-focus', `${state.focusIndex}`);
  setText('db-keys', `${state.keyCount}`);
  setText('db-lastkey', state.lastKey);
  // Cookies — try to check iframe document.cookie
  updateCookieInfo();
}

function setText(id: string, text: string): void {
  const el = document.getElementById(id);
  if (el) el.textContent = text;
}

function updateCookieInfo(): void {
  const el = document.getElementById('db-cookies');
  if (!el) return;
  try {
    if (iframe?.contentWindow?.document) {
      // @ts-ignore
      const cookies = iframe.contentWindow.document.cookie;
      el.textContent = cookies ? `${cookies.split(';').length} cookies` : 'none';
    } else {
      el.textContent = '—';
    }
  } catch {
    el.textContent = 'blocked';
  }
}

// ═════════════════════════════════════════════════════════════════════
// Key Event Handler
// ═════════════════════════════════════════════════════════════════════

function handleKeyEvent(e: KeyboardEvent): void {
  state.keyCount++;
  state.lastKey = `${e.keyCode} (${e.key || '—'})`;
  updateDebug();

  switch (e.keyCode) {
    case 37: // Arrow Left
      e.preventDefault();
      updateFocus(state.focusIndex - 1);
      break;
    case 38: // Arrow Up
      e.preventDefault();
      updateFocus(state.focusIndex - 1);
      break;
    case 39: // Arrow Right
      e.preventDefault();
      updateFocus(state.focusIndex + 1);
      break;
    case 40: // Arrow Down
      e.preventDefault();
      updateFocus(state.focusIndex + 1);
      break;
    case 13: // Enter / OK
      e.preventDefault();
      activateFocused();
      break;
    case 10009: // Back / Return
      e.preventDefault();
      if (confirm('Exit Medhāra TV?')) {
        try {
          (window as any).tizen?.application?.getCurrentApplication()?.exit();
        } catch {
          window.close();
        }
      }
      break;
  }
}

// ═════════════════════════════════════════════════════════════════════
// Initialization
// ═════════════════════════════════════════════════════════════════════

function init(): void {
  // Inject UI
  rootEl = createUI();
  document.getElementById('app')?.appendChild(rootEl);

  // Register Tizen keys
  registerTizenKeys();

  // Focus first button
  updateFocus(0);

  // Listen for key events
  document.addEventListener('keydown', handleKeyEvent);

  // Auto-load Cineby on startup
  setTimeout(() => loadCineby(state.activeDomain), 800);

  console.log('[CinebyTest] Initialized. Testing iframe embedding for', state.activeDomain);
}

// Run on DOM ready
if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', init);
} else {
  init();
}

})();
