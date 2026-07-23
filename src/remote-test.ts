/**
 * Medhāra TV — Iteration 1: Remote Control Test Screen
 *
 * Minimal test screen to verify Samsung TV remote input works correctly.
 * This file replaces the normal app entry point during testing.
 *
 * Test layout:
 *   ┌──────────┐
 *   │  Button  │  (top)
 *   │    1     │
 *   └──────────┘
 *   ┌──────────┐  ┌──────────┐  ┌──────────┐
 *   │  Button  │  │  Button  │  │  Button  │
 *   │    2     │  │    3     │  │    4     │
 *   └──────────┘  └──────────┘  └──────────┘
 *
 * Debug overlay at bottom shows:
 *   - Last key pressed (keyCode + key name)
 *   - Current focused element index
 *   - Registered keys list
 */

// ─── Constants ──────────────────────────────────────────────────────────

const KEY_NAMES: Record<number, string> = {
  13: 'Enter',
  18: 'Menu',
  19: 'MediaPause',
  37: 'ArrowLeft',
  38: 'ArrowUp',
  39: 'ArrowRight',
  40: 'ArrowDown',
  48: '0',
  49: '1',
  50: '2',
  51: '3',
  52: '4',
  53: '5',
  54: '6',
  55: '7',
  56: '8',
  57: '9',
  189: 'Minus',
  403: 'ColorRed',
  404: 'ColorGreen',
  405: 'ColorYellow',
  406: 'ColorBlue',
  412: 'MediaRewind',
  413: 'MediaStop',
  415: 'MediaPlay',
  416: 'MediaRecord',
  417: 'MediaFastForward',
  427: 'ChannelUp',
  428: 'ChannelDown',
  447: 'VolumeUp',
  448: 'VolumeDown',
  449: 'VolumeMute',
  457: 'Info',
  458: 'Guide',
  10009: 'Back',
  10072: 'Source',
  10073: 'ChannelList',
  10135: 'Tools',
  10140: 'PictureSize',
  10146: 'EManual',
  10182: 'Exit',
  10190: 'PreviousChannel',
  10195: 'MTS',
  10199: '3D',
  10200: 'Teletext',
  10221: 'Caption',
  10225: 'Search',
  10228: 'Soccer',
  10232: 'MediaTrackPrevious',
  10233: 'MediaTrackNext',
  10252: 'MediaPlayPause',
  10253: 'Extra',
};

/** Keys to register via tizen.tvinputdevice.registerKey(). Mandatory keys excluded. */
const KEYS_TO_REGISTER: string[] = [
  'Exit',
  'MediaPlayPause',
  'MediaPlay',
  'MediaPause',
  'MediaStop',
  'MediaRewind',
  'MediaFastForward',
  'MediaTrackPrevious',
  'MediaTrackNext',
  'MediaRecord',
  'VolumeUp',
  'VolumeDown',
  'VolumeMute',
  'ChannelUp',
  'ChannelDown',
  'ChannelList',
  'PreviousChannel',
  'ColorF0Red',
  'ColorF1Green',
  'ColorF2Yellow',
  'ColorF3Blue',
  'Menu',
  'Tools',
  'Info',
  'Source',
  'Caption',
  'Search',
  'Guide',
  'PictureSize',
  'Extra',
];

// ─── State ──────────────────────────────────────────────────────────────

interface DebugState {
  lastKeyCode: number | null;
  lastKeyName: string;
  lastKeyEventKey: string;
  lastTimestamp: number;
  keyCount: number;
  focusIndex: number;
  registeredKeys: number;
  registrationErrors: string[];
}

const state: DebugState = {
  lastKeyCode: null,
  lastKeyName: '—',
  lastKeyEventKey: '—',
  lastTimestamp: 0,
  keyCount: 0,
  focusIndex: 0,
  registeredKeys: 0,
  registrationErrors: [],
};

const BUTTON_COUNT = 4;

// ─── Key Registration ───────────────────────────────────────────────────

function registerKeys(): void {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const tizenAny = (window as any).tizen;

  if (!tizenAny || !tizenAny.tvinputdevice) {
    console.warn('[RemoteTest] tizen.tvinputdevice not available — skipping registration');
    return;
  }

  const device = tizenAny.tvinputdevice;

  // Try batch registration first (supported on 2016+ models)
  if (typeof device.registerKeyBatch === 'function') {
    try {
      device.registerKeyBatch(
        KEYS_TO_REGISTER,
        () => {
          console.log(`[RemoteTest] Batch registered ${KEYS_TO_REGISTER.length} keys`);
          state.registeredKeys = KEYS_TO_REGISTER.length;
        },
        (error: Error) => {
          console.warn('[RemoteTest] Batch registration failed, trying individual:', error);
          registerKeysIndividually(device);
        }
      );
      return;
    } catch (e) {
      console.warn('[RemoteTest] Batch registration threw, trying individually');
    }
  }

  registerKeysIndividually(device);
}

function registerKeysIndividually(device: { registerKey: (name: string) => void }): void {
  let count = 0;
  for (const keyName of KEYS_TO_REGISTER) {
    try {
      device.registerKey(keyName);
      count++;
    } catch (error) {
      state.registrationErrors.push(`${keyName}: ${error}`);
    }
  }
  state.registeredKeys = count;
  console.log(`[RemoteTest] Registered ${count}/${KEYS_TO_REGISTER.length} keys`);
}

// ─── UI Creation ────────────────────────────────────────────────────────

function createUI(root: HTMLElement): void {
  root.innerHTML = `
    <div id="rt-container">
      <div id="rt-title">REMOTE CONTROL TEST</div>

      <div id="rt-grid">
        <div id="rt-btn-0" class="rt-btn" tabindex="-1" data-index="0">Button 1</div>
        <div id="rt-btn-1" class="rt-btn" tabindex="-1" data-index="1">Button 2</div>
        <div id="rt-btn-2" class="rt-btn" tabindex="-1" data-index="2">Button 3</div>
        <div id="rt-btn-3" class="rt-btn" tabindex="-1" data-index="3">Button 4</div>
      </div>

      <div id="rt-debug">
        <div class="rt-debug-row">
          <span class="rt-label">Last Key:</span>
          <span id="rt-keycode" class="rt-value">—</span>
          <span class="rt-sep">|</span>
          <span id="rt-keyname" class="rt-value">—</span>
          <span class="rt-sep">|</span>
          <span class="rt-label">event.key:</span>
          <span id="rt-eventkey" class="rt-value">—</span>
        </div>
        <div class="rt-debug-row">
          <span class="rt-label">Focus:</span>
          <span id="rt-focus" class="rt-value">Button 1</span>
          <span class="rt-sep">|</span>
          <span class="rt-label">Index:</span>
          <span id="rt-focusidx" class="rt-value">0</span>
          <span class="rt-sep">|</span>
          <span class="rt-label">Key Count:</span>
          <span id="rt-keycount" class="rt-value">0</span>
        </div>
        <div class="rt-debug-row">
          <span class="rt-label">Registered Keys:</span>
          <span id="rt-registered" class="rt-value">0</span>
          <span class="rt-sep">|</span>
          <span class="rt-label">Errors:</span>
          <span id="rt-regerrors" class="rt-value">0</span>
        </div>
        <div id="rt-lasterror" class="rt-debug-error" style="display:none"></div>
      </div>

      <div id="rt-instructions">
        Press arrow keys to move focus. Press OK/Enter to activate.
        <br>Back = 10009 | Exit = 10182
      </div>
    </div>

    <style id="rt-styles">
      #rt-container {
        width: 100%;
        height: 100%;
        display: flex;
        flex-direction: column;
        align-items: center;
        justify-content: center;
        background: linear-gradient(135deg, #0a0a0a 0%, #1a1a2e 100%);
        color: #ffffff;
        font-family: 'Samsung One', 'Malgun Gothic', sans-serif;
        position: relative;
      }
      #rt-title {
        font-size: 32px;
        font-weight: 200;
        letter-spacing: 6px;
        color: #4a9eff;
        margin-bottom: 60px;
        text-align: center;
      }
      #rt-grid {
        display: flex;
        gap: 40px;
        align-items: center;
        justify-content: center;
        margin-bottom: 60px;
      }
      .rt-btn {
        width: 200px;
        height: 120px;
        display: flex;
        align-items: center;
        justify-content: center;
        font-size: 28px;
        font-weight: 400;
        background: #1a1a2e;
        border: 3px solid #333;
        border-radius: 16px;
        cursor: default;
        transition: transform 0.15s ease, border-color 0.15s ease, box-shadow 0.15s ease;
        outline: none;
        color: #ccc;
      }
      .rt-btn.rt-focused {
        border-color: #4a9eff;
        box-shadow: 0 0 30px rgba(74, 158, 255, 0.4);
        transform: scale(1.05);
        color: #ffffff;
        background: #1a2a4e;
      }
      .rt-btn.rt-activated {
        border-color: #44ff44;
        box-shadow: 0 0 30px rgba(68, 255, 68, 0.4);
        background: #1a3a1a;
      }
      #rt-debug {
        position: absolute;
        bottom: 80px;
        left: 50%;
        transform: translateX(-50%);
        background: rgba(0, 0, 0, 0.85);
        border: 1px solid #333;
        border-radius: 12px;
        padding: 16px 24px;
        min-width: 700px;
        font-size: 20px;
        font-family: 'Consolas', 'Courier New', monospace;
      }
      .rt-debug-row {
        margin: 6px 0;
        white-space: nowrap;
      }
      .rt-label {
        color: #888;
      }
      .rt-value {
        color: #4a9eff;
        font-weight: bold;
      }
      .rt-sep {
        color: #444;
        margin: 0 12px;
      }
      .rt-debug-error {
        color: #ff4444;
        font-size: 16px;
        margin-top: 6px;
        word-break: break-all;
      }
      #rt-instructions {
        position: absolute;
        bottom: 24px;
        font-size: 16px;
        color: #555;
        text-align: center;
        line-height: 1.6;
      }
    </style>
  `;
}

// ─── Focus Management ──────────────────────────────────────────────────

function getButtons(): HTMLElement[] {
  const buttons: HTMLElement[] = [];
  for (let i = 0; i < BUTTON_COUNT; i++) {
    const btn = document.getElementById(`rt-btn-${i}`);
    if (btn) buttons.push(btn);
  }
  return buttons;
}

function setFocus(index: number): void {
  const buttons = getButtons();
  if (index < 0) index = buttons.length - 1;
  if (index >= buttons.length) index = 0;

  // Remove focus from all
  buttons.forEach((btn) => {
    btn.classList.remove('rt-focused');
    btn.setAttribute('tabindex', '-1');
  });

  // Set focus on target
  buttons[index].classList.add('rt-focused');
  buttons[index].setAttribute('tabindex', '0');
  buttons[index].focus();

  state.focusIndex = index;
  updateDebug();
}

function activateButton(index: number): void {
  const buttons = getButtons();
  if (index < 0 || index >= buttons.length) return;

  const btn = buttons[index];
  btn.classList.add('rt-activated');
  setTimeout(() => btn.classList.remove('rt-activated'), 300);

  // Update debug with activation feedback
  const focusEl = document.getElementById('rt-focus');
  if (focusEl) focusEl.textContent = `${btn.textContent} ✦`;
  setTimeout(() => {
    if (focusEl) focusEl.textContent = btn.textContent || '';
  }, 1000);
}

// ─── Key Handler ────────────────────────────────────────────────────────

function handleKeyDown(event: KeyboardEvent): void {
  const keyCode = event.keyCode;
  const keyName = KEY_NAMES[keyCode] || `Unknown(${keyCode})`;
  const eventKey = event.key;

  // Update state
  state.lastKeyCode = keyCode;
  state.lastKeyName = keyName;
  state.lastKeyEventKey = eventKey;
  state.lastTimestamp = Date.now();
  state.keyCount++;

  // Update debug display
  updateDebug();

  // Handle navigation keys
  switch (keyCode) {
    case 37: // ArrowLeft
      event.preventDefault();
      setFocus(state.focusIndex - 1);
      break;

    case 38: // ArrowUp
      event.preventDefault();
      setFocus(state.focusIndex - 1);
      break;

    case 39: // ArrowRight
      event.preventDefault();
      setFocus(state.focusIndex + 1);
      break;

    case 40: // ArrowDown
      event.preventDefault();
      setFocus(state.focusIndex + 1);
      break;

    case 13: // Enter
      event.preventDefault();
      activateButton(state.focusIndex);
      break;

    case 10009: // Back
      event.preventDefault();
      console.log('[RemoteTest] Back pressed');
      break;

    case 10182: // Exit
      event.preventDefault();
      console.log('[RemoteTest] Exit pressed');
      break;

    default: {
      // Log unhandled keys for debugging
      console.log(`[RemoteTest] Unhandled key: code=${keyCode}, key="${eventKey}"`);
      break;
    }
  }
}

// ─── Debug UI Update ────────────────────────────────────────────────────

function updateDebug(): void {
  const setText = (id: string, text: string) => {
    const el = document.getElementById(id);
    if (el) el.textContent = text;
  };

  const keyCodeStr = state.lastKeyCode !== null ? String(state.lastKeyCode) : '—';
  setText('rt-keycode', keyCodeStr);
  setText('rt-keyname', state.lastKeyName);
  setText('rt-eventkey', state.lastKeyEventKey);
  setText('rt-focus', `Button ${state.focusIndex + 1}`);
  setText('rt-focusidx', String(state.focusIndex));
  setText('rt-keycount', String(state.keyCount));
  setText('rt-registered', String(state.registeredKeys));

  const errCount = state.registrationErrors.length;
  setText('rt-regerrors', String(errCount));

  const errorEl = document.getElementById('rt-lasterror');
  if (errorEl) {
    if (errCount > 0) {
      errorEl.textContent = `Last error: ${state.registrationErrors[errCount - 1]}`;
      errorEl.style.display = 'block';
    } else {
      errorEl.style.display = 'none';
    }
  }
}

// ─── Boot ───────────────────────────────────────────────────────────────

function boot(): void {
  console.log('[RemoteTest] Starting remote control test...');

  const root = document.getElementById('app');
  if (!root) {
    console.error('[RemoteTest] Root element #app not found');
    return;
  }

  // Create the test UI
  createUI(root);

  // Register non-mandatory keys
  registerKeys();

  // Set initial focus on Button 1
  setTimeout(() => {
    setFocus(0);
  }, 100);

  // Attach key handler
  document.addEventListener('keydown', handleKeyDown);

  // Log that setup is done
  const regCount = state.registrationErrors.length;
  console.log(
    `[RemoteTest] Ready. Registered ${state.registeredKeys} keys. ` +
    `${regCount > 0 ? `${regCount} registration errors.` : 'No registration errors.'}`
  );
}

// ─── Start ──────────────────────────────────────────────────────────────

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', boot);
} else {
  boot();
}
