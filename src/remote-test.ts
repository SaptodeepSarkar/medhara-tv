/**
 * Medhāra TV — Iteration 1: Remote Control Test Screen
 *
 * Clean, TV-optimized remote test UI.
 * Key handling follows Samsung Tizen TV documentation.
 * No external dependencies — pure CSS + TypeScript.
 */

// ─── Key Name Map ───────────────────────────────────────────────────────

const KEY_NAMES: Record<number, string> = {
  13: 'Enter', 18: 'Menu', 19: 'MediaPause',
  37: 'ArrowLeft', 38: 'ArrowUp', 39: 'ArrowRight', 40: 'ArrowDown',
  48: '0', 49: '1', 50: '2', 51: '3', 52: '4',
  53: '5', 54: '6', 55: '7', 56: '8', 57: '9',
  189: 'Minus',
  403: 'ColorRed', 404: 'ColorGreen', 405: 'ColorYellow', 406: 'ColorBlue',
  412: 'MediaRewind', 413: 'MediaStop', 415: 'MediaPlay', 416: 'MediaRecord',
  417: 'MediaFastForward',
  427: 'ChannelUp', 428: 'ChannelDown',
  447: 'VolumeUp', 448: 'VolumeDown', 449: 'VolumeMute',
  457: 'Info', 458: 'Guide',
  10009: 'Back', 10072: 'Source', 10073: 'ChannelList',
  10135: 'Tools', 10140: 'PictureSize', 10146: 'EManual',
  10182: 'Exit', 10190: 'PreviousChannel', 10195: 'MTS', 10199: '3D',
  10200: 'Teletext', 10221: 'Caption', 10225: 'Search',
  10228: 'Soccer', 10232: 'MediaTrackPrevious', 10233: 'MediaTrackNext',
  10252: 'MediaPlayPause', 10253: 'Extra',
};

const KEYS_TO_REGISTER: string[] = [
  'Exit', 'MediaPlayPause', 'MediaPlay', 'MediaPause', 'MediaStop',
  'MediaRewind', 'MediaFastForward', 'MediaTrackPrevious', 'MediaTrackNext',
  'MediaRecord', 'VolumeUp', 'VolumeDown', 'VolumeMute',
  'ChannelUp', 'ChannelDown', 'ChannelList', 'PreviousChannel',
  'ColorF0Red', 'ColorF1Green', 'ColorF2Yellow', 'ColorF3Blue',
  'Menu', 'Tools', 'Info', 'Source', 'Caption', 'Search', 'Guide',
  'PictureSize', 'Extra',
];

// ─── State ──────────────────────────────────────────────────────────────

let focusIndex = 0;
let keyCount = 0;
let lastKeyCode: number | null = null;
let lastKeyName = '—';
let lastEventKey = '—';
let registeredCount = 0;
let registrationErrors: string[] = [];

// ─── Key Registration ───────────────────────────────────────────────────

function registerKeys(): void {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const tizenAny = (window as any).tizen;
  if (!tizenAny?.tvinputdevice) {
    console.warn('[RemoteTest] tizen.tvinputdevice not available');
    return;
  }
  const device = tizenAny.tvinputdevice;

  if (typeof device.registerKeyBatch === 'function') {
    try {
      device.registerKeyBatch(KEYS_TO_REGISTER, () => {
        registeredCount = KEYS_TO_REGISTER.length;
        updateRegStatus();
      }, (err: Error) => {
        console.warn('[RemoteTest] Batch failed:', err);
        registerKeysIndividually(device);
      });
      return;
    } catch { /* fall through */ }
  }
  registerKeysIndividually(device);
}

function registerKeysIndividually(device: { registerKey: (name: string) => void }): void {
  let count = 0;
  for (const keyName of KEYS_TO_REGISTER) {
    try { device.registerKey(keyName); count++; }
    catch (e) { registrationErrors.push(`${keyName}: ${e}`); }
  }
  registeredCount = count;
  updateRegStatus();
}

function updateRegStatus(): void {
  const el = document.getElementById('reg-status');
  if (!el) return;
  if (registrationErrors.length > 0) {
    el.textContent = `⚠ ${registeredCount}/${KEYS_TO_REGISTER.length} keys`;
  } else {
    el.textContent = `✓ ${registeredCount} keys registered`;
  }
}

// ─── HTML ───────────────────────────────────────────────────────────────

const UI_HTML = `
<div id="rt-root">
  <div id="rt-bg"></div>

  <header id="rt-header">
    <h1 id="rt-title">Remote Control Test</h1>
    <div id="rt-underline"></div>
  </header>

  <main id="rt-main">
    <div id="rt-buttons">
      <button class="rt-btn" id="btn-0" data-index="0" tabindex="-1">
        <span class="rt-btn-icon">◉</span>
        <span class="rt-btn-label">Button 1</span>
      </button>
      <button class="rt-btn" id="btn-1" data-index="1" tabindex="-1">
        <span class="rt-btn-icon">◉</span>
        <span class="rt-btn-label">Button 2</span>
      </button>
      <button class="rt-btn" id="btn-2" data-index="2" tabindex="-1">
        <span class="rt-btn-icon">◉</span>
        <span class="rt-btn-label">Button 3</span>
      </button>
      <button class="rt-btn" id="btn-3" data-index="3" tabindex="-1">
        <span class="rt-btn-icon">◉</span>
        <span class="rt-btn-label">Button 4</span>
      </button>
    </div>
  </main>

  <footer id="rt-debug">
    <div class="rt-debug-line">
      <span class="rt-dl">KEY CODE</span>
      <span class="rt-dv" id="kc">—</span>
      <span class="rt-ds">|</span>
      <span class="rt-dl">KEY NAME</span>
      <span class="rt-dv" id="kn">—</span>
      <span class="rt-ds">|</span>
      <span class="rt-dl">event.key</span>
      <span class="rt-dv" id="ek">—</span>
    </div>
    <div class="rt-debug-line">
      <span class="rt-dl">FOCUS</span>
      <span class="rt-dv" id="fi">0</span>
      <span class="rt-ds">|</span>
      <span class="rt-dl">COUNT</span>
      <span class="rt-dv" id="kcnt">0</span>
      <span class="rt-ds">|</span>
      <span class="rt-dl" style="color:#888">REG</span>
      <span class="rt-dv" id="reg-status" style="color:#22c55e">—</span>
    </div>
  </footer>

  <div id="rt-hint">Arrow keys to navigate  ·  OK to select  ·  Back to exit</div>
</div>

<style>
  * { margin: 0; padding: 0; box-sizing: border-box; }

  #rt-root {
    width: 100%; height: 100%;
    display: flex; flex-direction: column;
    background: #0d1117;
    color: #e6edf3;
    font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif;
    position: relative; overflow: hidden;
    user-select: none;
  }

  #rt-bg {
    position: fixed; inset: 0;
    background:
      radial-gradient(ellipse 600px 400px at 50% 30%, rgba(56,139,253,0.08), transparent),
      radial-gradient(ellipse 400px 300px at 80% 70%, rgba(56,139,253,0.04), transparent);
    pointer-events: none;
    z-index: 0;
  }

  /* ─── Header ─── */
  #rt-header {
    position: relative; z-index: 1;
    text-align: center;
    padding: 48px 0 0;
  }
  #rt-title {
    font-size: 40px; font-weight: 300; letter-spacing: 6px;
    color: #58a6ff;
  }
  #rt-underline {
    width: 60px; height: 3px;
    background: #58a6ff; border-radius: 2px;
    margin: 12px auto 0;
    box-shadow: 0 0 12px rgba(88,166,255,0.3);
  }

  /* ─── Buttons ─── */
  #rt-main {
    flex: 1; display: flex; align-items: center; justify-content: center;
    position: relative; z-index: 1;
  }
  #rt-buttons {
    display: flex; gap: 32px;
  }
  .rt-btn {
    width: 220px; height: 200px;
    display: flex; flex-direction: column;
    align-items: center; justify-content: center;
    gap: 12px;
    background: #161b22;
    border: 2px solid #30363d;
    border-radius: 16px;
    cursor: default; outline: none;
    transition: all 0.2s ease;
    font-family: inherit;
    color: #8b949e;
  }
  .rt-btn-icon {
    font-size: 40px; line-height: 1;
    transition: transform 0.2s ease;
  }
  .rt-btn-label {
    font-size: 22px; font-weight: 500;
  }

  /* Focus state */
  .rt-btn.focused {
    border-color: #58a6ff;
    background: #1c2333;
    color: #e6edf3;
    transform: scale(1.06);
    box-shadow: 0 0 24px rgba(56,139,253,0.25);
  }
  .rt-btn.focused .rt-btn-icon {
    transform: scale(1.15);
  }

  /* Activated state */
  .rt-btn.activated {
    border-color: #22c55e;
    background: #132b1a;
    color: #22c55e;
    box-shadow: 0 0 24px rgba(34,197,94,0.25);
  }

  /* ─── Debug Panel ─── */
  #rt-debug {
    position: relative; z-index: 1;
    margin: 0 48px 24px;
    background: rgba(13,17,23,0.9);
    border: 1px solid #21262d;
    border-radius: 10px;
    padding: 16px 24px;
    font-family: 'SFMono-Regular', 'Menlo', 'Consolas', monospace;
    font-size: 15px;
  }
  .rt-debug-line {
    display: flex; align-items: center; gap: 8px;
    margin: 4px 0;
  }
  .rt-dl {
    color: #484f58;
    text-transform: uppercase;
    font-size: 12px; letter-spacing: 0.5px;
  }
  .rt-dv {
    color: #58a6ff;
    font-weight: 600;
  }
  .rt-ds {
    color: #21262d;
    margin: 0 8px;
  }

  /* ─── Hint ─── */
  #rt-hint {
    position: relative; z-index: 1;
    text-align: center;
    padding-bottom: 20px;
    font-size: 14px; color: #484f58;
    letter-spacing: 0.5px;
  }
</style>
`;

// ─── Focus ──────────────────────────────────────────────────────────────

function getButtons(): HTMLElement[] {
  const arr: HTMLElement[] = [];
  for (let i = 0; i < 4; i++) {
    const b = document.getElementById(`btn-${i}`);
    if (b) arr.push(b);
  }
  return arr;
}

function setFocus(idx: number): void {
  const btns = getButtons();
  if (btns.length === 0) return;
  if (idx < 0) idx = btns.length - 1;
  if (idx >= btns.length) idx = 0;

  btns.forEach((b, i) => {
    b.classList.remove('focused', 'activated');
    b.setAttribute('tabindex', '-1');
    if (i === idx) {
      b.classList.add('focused');
      b.setAttribute('tabindex', '0');
      b.focus();
    }
  });

  focusIndex = idx;
  const fi = document.getElementById('fi');
  if (fi) fi.textContent = String(idx);
}

function activate(idx: number): void {
  const btns = getButtons();
  if (idx < 0 || idx >= btns.length) return;
  const btn = btns[idx];
  btn.classList.remove('focused');
  btn.classList.add('activated');
  setTimeout(() => {
    btn.classList.remove('activated');
    btn.classList.add('focused');
  }, 400);
}

// ─── Debug ──────────────────────────────────────────────────────────────

function updateDebug(): void {
  const s = (id: string, v: string) => {
    const el = document.getElementById(id);
    if (el) el.textContent = v;
  };
  s('kc', lastKeyCode !== null ? String(lastKeyCode) : '—');
  s('kn', lastKeyName);
  s('ek', lastEventKey);
  s('kcnt', String(keyCount));
}

// ─── Key Handler ────────────────────────────────────────────────────────

function handleKeyDown(e: KeyboardEvent): void {
  const code = e.keyCode;
  lastKeyCode = code;
  lastKeyName = KEY_NAMES[code] || `Unknown(${code})`;
  lastEventKey = e.key;
  keyCount++;
  updateDebug();

  switch (code) {
    case 37: case 38: e.preventDefault(); setFocus(focusIndex - 1); break;
    case 39: case 40: e.preventDefault(); setFocus(focusIndex + 1); break;
    case 13: e.preventDefault(); activate(focusIndex); break;
    case 10009: e.preventDefault(); console.log('[RemoteTest] Back'); break;
    case 10182: e.preventDefault(); console.log('[RemoteTest] Exit'); break;
    default:
      console.log(`[RemoteTest] code=${code} key="${e.key}" name=${lastKeyName}`);
      break;
  }
}

// ─── Boot ───────────────────────────────────────────────────────────────

function boot(): void {
  const root = document.getElementById('app');
  if (!root) { console.error('[RemoteTest] #app not found'); return; }

  root.innerHTML = UI_HTML;
  registerKeys();
  updateRegStatus();

  setTimeout(() => setFocus(0), 100);
  document.addEventListener('keydown', handleKeyDown);

  console.log('[RemoteTest] Ready.');
}

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', boot);
} else {
  boot();
}
