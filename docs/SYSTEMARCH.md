# System Architecture — Medhāra TV

**Version:** 1.0
**Date:** 2026-07-23
**Status:** Draft

---

## 1. Architecture Overview

Medhāra TV follows a **layered microkernel architecture** with a plugin-based extension system.

```
┌─────────────────────────────────────────────────────────────────┐
│                        TV SHELL (UI)                             │
│  ┌──────────┐  ┌──────────────┐  ┌──────────┐  ┌────────────┐  │
│  │  Home    │  │  Settings    │  │ Developer│  │  Plugin    │  │
│  │  Screen  │  │  Panel       │  │  Mode    │  │  Launcher  │  │
│  └──────────┘  └──────────────┘  └──────────┘  └────────────┘  │
├─────────────────────────────────────────────────────────────────┤
│                      CORE FRAMEWORK                              │
│  ┌──────────────┐  ┌──────────────┐  ┌──────────────────────┐   │
│  │ App Lifecycle│  │ Plugin       │  │ Focus Manager        │   │
│  │ Manager      │  │ Registry     │  │ (Navigation System)  │   │
│  └──────────────┘  └──────────────┘  └──────────────────────┘   │
├─────────────────────────────────────────────────────────────────┤
│                     PLUGIN LAYER                                  │
│  ┌──────────┐  ┌──────────┐  ┌──────────┐  ┌────────────────┐   │
│  │ Cineby   │  │ HydraHD  │  │ Braflix  │  │ Future Plugin  │   │
│  │ Plugin   │  │ Plugin   │  │ Plugin   │  │ (Template)     │   │
│  └──────────┘  └──────────┘  └──────────┘  └────────────────┘   │
├─────────────────────────────────────────────────────────────────┤
│                      SERVICE LAYER                                │
│  ┌──────────┐  ┌──────────┐  ┌──────────┐  ┌────────────────┐   │
│  │ Storage  │  │ Network  │  │ Focus    │  │ Cookie Manager │   │
│  │ Service  │  │ Monitor  │  │ Engine   │  │                │   │
│  └──────────┘  └──────────┘  └──────────┘  └────────────────┘   │
├─────────────────────────────────────────────────────────────────┤
│                      TIZEN PLATFORM                               │
│  ┌──────────────┐  ┌──────────────┐  ┌──────────────────────┐   │
│  │ Tizen Web    │  │ Samsung      │  │ AVPlay / MSE / EME   │   │
│  │ Device API   │  │ Product API  │  │ (Video Playback)     │   │
│  └──────────────┘  └──────────────┘  └──────────────────────┘   │
└─────────────────────────────────────────────────────────────────┘
```

---

## 2. Core Framework

### 2.1 App Lifecycle Manager (`src/core/app.ts`)

The `App` class is the singleton entry point. It manages:

1. **Bootstrap sequence**: Configuration loading → Service init → Plugin discovery → View mounting
2. **State machine**: UNINITIALIZED → LOADING → READY → ACTIVE → SUSPENDED → DESTROYED
3. **Background handling**: Tizen `visibilitychange` events → auto-suspend plugin state
4. **Deep link handling**: Parse incoming `appcontrol` URIs → route to correct plugin

```
State Machine:

    UNINITIALIZED
         │
         ▼
      LOADING ───→ ERROR (if config or critical service fails)
         │
         ▼
      READY ─────→ SETTINGS (user opens settings)
         │
         ▼
      ACTIVE ────→ SUSPENDED (app goes to background)
         │              │
         │              ▼
         │          RESUMING (app comes to foreground)
         │              │
         └──────────────┘
         │
         ▼
    DESTROYED (app termination)
```

### 2.2 Plugin Registry (`src/core/plugin-registry.ts`)

The registry maintains an in-memory map of all discovered plugins:

```typescript
interface PluginRegistryEntry {
  id: string;                    // Unique plugin ID
  manifest: PluginManifest;      // Parsed manifest
  instance: StreamingPlugin;     // Instantiated plugin (null until initialized)
  status: PluginStatus;          // DISCOVERED | LOADING | READY | ERROR | DISABLED
  error?: PluginError;           // Last error if in ERROR state
}
```

**Discovery Flow:**

1. On startup, scan `plugins/` for subdirectories
2. Look for `manifest.ts` in each subdirectory
3. Validate manifest against schema (`PluginManifestSchema`)
4. Register valid plugins; skip invalid with warning
5. On activation, instantiate plugin class
6. Call `initialize()` → wait for resolve → set status to READY

### 2.3 Plugin Loader (`src/core/plugin-loader.ts`)

Handles dynamic import and sandboxed execution:

```typescript
class PluginLoader {
  async loadPlugin(manifest: PluginManifest): Promise<StreamingPlugin>;
  async unloadPlugin(pluginId: string): Promise<void>;
  getLoadedPlugins(): Map<string, StreamingPlugin>;
  getPluginStatus(pluginId: string): PluginStatus;
}
```

Each plugin runs in a controlled environment:
- DOM access is limited to its assigned iframe
- No direct access to other plugin instances
- Communication via the bridge interface
- Storage access scoped to plugin namespace

---

## 3. Plugin Architecture

### 3.1 Plugin Interface

Every plugin must implement:

```typescript
interface StreamingPlugin {
  // Metadata
  readonly id: string;
  readonly name: string;
  readonly version: string;
  readonly description: string;
  readonly website: string;

  // Lifecycle
  initialize(): Promise<void>;
  destroy(): Promise<void>;

  // Navigation
  launch(): Promise<void>;
  home(): Promise<void>;
  search(query?: string): Promise<void>;
  navigate(url: string): Promise<void>;

  // Content
  play(identifier: string): Promise<void>;
  episode(showId: string, season: number, episode: number): Promise<void>;

  // Authentication
  checkLogin(): Promise<boolean>;
  login(credentials?: Credentials): Promise<boolean>;
  logout(): Promise<void>;
  recoverSession(): Promise<boolean>;

  // Health
  healthCheck(): Promise<HealthStatus>;
}
```

### 3.2 Plugin Manifest

Located at `plugins/<plugin-id>/manifest.ts`:

```typescript
interface PluginManifest {
  id: string;                    // Unique identifier (e.g., "cineby")
  name: string;                  // Display name (e.g., "Cineby")
  version: string;               // Semver (e.g., "1.0.0")
  description: string;           // Short description
  author: string;                // Plugin author
  website: string;               // Base URL of streaming site
  apiVersion: number;            // Plugin API version (currently 1)
  entryPoint: string;            // Plugin class module path
  permissions: PluginPermission[]; // Required permissions
  capabilities: PluginCapability[]; // What this plugin can do
  config: PluginConfig;          // Default configuration
}
```

### 3.3 Plugin Lifecycle Diagram

```
                    DISCOVERED
                        │
                   [validate manifest]
                   ┌──────┴──────┐
                   │              │
                VALID         INVALID
                   │              │
              [instantiate]    [skip + warn]
                   │
                LOADING
                   │
            [initialize()]
                   │
              ┌────┴────┐
              │         │
            READY     ERROR
              │         │
         [launch()] [show error]
              │
           ACTIVE
              │
        [user navigates]
              │
        ┌─────┴─────┐
        │           │
   [suspend()]  [destroy()]
        │           │
    SUSPENDED    DESTROYED
        │
    [resume()]
        │
      ACTIVE
```

### 3.4 Communication Model

```
┌───────────────────────────┐      ┌─────────────────────────────┐
│     Medhāra Core          │      │     Plugin (in iframe)      │
│                           │      │                             │
│  ┌─────────────────┐      │      │  ┌───────────────────────┐  │
│  │  Plugin Bridge   │◄────┼──────┼──►│  BridgeClient        │  │
│  │  (postMessage)   │      │      │  │  (postMessage)       │  │
│  └─────────────────┘      │      │  └───────────────────────┘  │
│         │                  │      │         │                   │
│         ▼                  │      │         ▼                   │
│  ┌─────────────────┐      │      │  ┌───────────────────────┐  │
│  │  Focus Manager   │      │      │  │  Site Controller     │  │
│  │  (remote input)  │      │      │  │  (DOM interaction)   │  │
│  └─────────────────┘      │      │  └───────────────────────┘  │
└───────────────────────────┘      └─────────────────────────────┘
```

**Communication Protocol:**

- Core ↔ Plugin: `window.postMessage` with typed message envelopes
- Plugin ↔ Website: Injected JavaScript + DOM event simulation
- Messages include: `type`, `source`, `target`, `payload`, `timestamp`, `id`

```typescript
interface BridgeMessage {
  type: 'request' | 'response' | 'event' | 'error';
  source: string;          // Sender plugin ID or 'core'
  target: string;          // Recipient plugin ID or 'core'
  method?: string;         // Method name for requests
  payload?: unknown;       // Method arguments or response data
  id: string;              // Unique message ID for request-response matching
  timestamp: number;       // Unix timestamp
}
```

---

## 4. Authentication System

### 4.1 Auth Flow

```
┌──────────┐    ┌──────────┐    ┌───────────┐    ┌──────────┐
│   User    │    │  Plugin  │    │  Auth      │    │  Website │
│           │    │  Layer   │    │  Manager   │    │          │
└─────┬─────┘   └─────┬─────┘   └─────┬──────┘   └─────┬────┘
      │                │                │                │
      │  Launch App    │                │                │
      │───────────────►│                │                │
      │                │  checkLogin()  │                │
      │                │───────────────►│                │
      │                │                │  Check cookies │
      │                │                │────────────────►│
      │                │                │◄────────────────│
      │                │◄───────────────│                │
      │                │  Logged In?   │                │
      │                │  ──── OR ───  │                │
      │                │  Needs Login  │                │
      │                │                │                │
      │  [If !logged]  │                │                │
      │◄───────────────│                │                │
      │                │                │                │
      │  Auto-login    │                │                │
      │  (stored creds)│                │                │
      │───────────────►│  login()       │                │
      │                │───────────────►│  POST /login   │
      │                │                │────────────────►│
      │                │                │◄────────────────│
      │                │◄───────────────│                │
      │◄───────────────│                │                │
      │                │                │                │
```

### 4.2 Cookie/Session Persistence

Cookies are stored in Tizen's secure filesystem:

```typescript
interface CookieStore {
  pluginId: string;
  cookies: Cookie[];
  lastUpdated: number;
  version: number;
}
```

**Storage backends (tried in order):**

1. `tizen.filesystem` — Direct file storage (preferred)
2. `localStorage` — Web storage (fallback)
3. `indexedDB` — Structured storage (tertiary)

**Storage path:** `app-data://medhara-tv/cookies/<plugin-id>.json`

### 4.3 Session Recovery

When a plugin detects session expiry (401 response, redirect to login page, or DOM marker):

1. Plugin fires `session-expired` event to core
2. Core shows "Session expired — attempting recovery" overlay
3. Plugin's `recoverSession()` reads stored credentials
4. Plugin re-authenticates with stored credentials
5. On success: refresh cookies, hide overlay, restore navigation
6. On failure: show login prompt or error

---

## 5. UI Architecture

### 5.1 Component Hierarchy

```
App Shell
├── Top Bar
│   ├── Plugin Name
│   ├── Connection Status
│   └── Clock (Tizen system time)
├── Content Area
│   ├── Home Screen (plugin grid)
│   ├── Plugin View (iframe container)
│   │   ├── Loading Overlay
│   │   ├── Plugin Toolbar (minimal)
│   │   └── iframe (sandboxed)
│   ├── Settings
│   └── Developer Mode
├── Bottom Bar
│   ├── Navigation Hints
│   └── Plugin Status
└── Overlays
    ├── Toast Notifications
    ├── Loading Spinner
    └── Error Dialog
```

### 5.2 Focus System

The focus manager (`src/services/focus-engine.ts`) implements a TV-optimized navigation system:

```typescript
class FocusEngine {
  private focusStack: FocusNode[];
  private currentFocus: FocusNode | null;

  // Directional navigation
  moveUp(): FocusNode | null;
  moveDown(): FocusNode | null;
  moveLeft(): FocusNode | null;
  moveRight(): FocusNode | null;

  // Actions
  enter(): void;
  back(): void;

  // Focus management
  setFocus(nodeId: string): void;
  registerNode(node: FocusNode): void;
  unregisterNode(nodeId: string): void;

  // State
  getCurrentFocus(): FocusNode | null;
  pushLayer(layer: FocusLayer): void;
  popLayer(): FocusLayer | null;
}

interface FocusNode {
  id: string;
  element: HTMLElement;
  rect: DOMRect;
  up?: string;
  down?: string;
  left?: string;
  right?: string;
  parent?: string;
  onEnter: () => void;
  onBack?: () => void;
}
```

**Focus algorithm:**

1. Register all focusable elements as `FocusNode`s
2. On directional input, find nearest node in that direction (by pixel distance)
3. Apply visual focus indicator (glow, scale, or border)
4. On Enter, call node's `onEnter`
5. On Back, pop focus layer or call plugin back handler

### 5.3 Theming

```css
:root {
  /* Dark theme (default) */
  --color-bg-primary: #0a0a0a;
  --color-bg-secondary: #1a1a1a;
  --color-bg-tertiary: #2a2a2a;
  --color-text-primary: #ffffff;
  --color-text-secondary: #a0a0a0;
  --color-accent: #4a9eff;
  --color-focus: #4a9eff;
  --color-error: #ff4444;
  --color-success: #44ff44;

  --spacing-unit: 8px;
  --border-radius: 12px;
  --focus-scale: 1.05;

  --font-family: 'Samsung One', sans-serif;
  --font-size-body: 24px;
  --font-size-title: 36px;
  --font-size-caption: 18px;
}
```

---

## 6. Storage Architecture

```
┌────────────────────────────────────────────────────┐
│                  Storage Manager                     │
├──────────┬──────────┬──────────┬───────────────────┤
│ Cookies  │ Settings │ Session  │ Plugin Data       │
│ Store    │ Store    │ State    │ (per plugin)      │
├──────────┴──────────┴──────────┴───────────────────┤
│                  Backend Abstraction                 │
├──────────┬──────────┬──────────────────────────────┤
│ Tizen    │ Tizen    │ localStorage (fallback)      │
│ Filesys  │ Secure   │                              │
│          │ Storage  │                              │
└──────────┴──────────┴──────────────────────────────┘
```

**Data partitioning:**

| Key Prefix | Owner | Persistence |
|------------|-------|-------------|
| `core.settings.*` | Core App | Permanent |
| `core.session.*` | Core App | Until restart |
| `plugin.<id>.cookies.*` | Plugin | Permanent |
| `plugin.<id>.prefs.*` | Plugin | Permanent |
| `plugin.<id>.cache.*` | Plugin | Ephemeral |

---

## 7. Networking

### 7.1 Network Monitoring

```typescript
interface NetworkState {
  connected: boolean;
  type: 'wifi' | 'ethernet' | 'none';
  ipAddress?: string;
  signalStrength?: number;
}
```

The network service monitors:
- Connection state (online/offline) via Tizen `Network` API
- Bandwidth estimation via download test
- Automatic reconnection handling

### 7.2 CORS and Security

Since plugins load external websites in iframes:

1. **Same-origin policy**: If the website allows embedding via `X-Frame-Options` or `Content-Security-Policy`, direct iframe works
2. **No proxy**: Medhāra does not proxy traffic — it loads sites directly
3. **PostMessage bridge**: Communication via `window.postMessage` only
4. **Sandbox attributes**: iframes use appropriate sandbox restrictions
5. **No credential sharing**: Credentials stored per-plugin, never shared

---

## 8. Performance Targets

| Metric | Target | Measurement |
|--------|--------|-------------|
| Cold start | < 3s | `tizen.application.getAppContext()` timestamps |
| Plugin load | < 500ms | `performance.now()` before/after load |
| Navigation response | < 100ms | Key down → focus change |
| Memory (idle) | < 80MB | `tizen.systeminfo.getPropertyValue('MEMORY')` |
| Memory (streaming) | < 150MB | Same |
| Cookie save | < 50ms | Before/after filesystem write |
| Bundle size | < 500KB gzip | Webpack Bundle Analyzer |

---

## 9. Error Handling Strategy

### Error Categories

| Category | Examples | Response |
|----------|----------|----------|
| Plugin error | init failed, crash | Isolate plugin, show error, keep core running |
| Network error | offline, timeout | Show offline indicator, retry with backoff |
| Auth error | expired session, bad credentials | Attempt recovery, show login prompt |
| Storage error | disk full, permission denied | Fallback to localStorage, warn user |
| Platform error | API not supported | Feature detection, graceful degradation |

### Error Object

```typescript
interface AppError {
  code: string;                    // Machine-readable (e.g., "PLUGIN_INIT_FAILED")
  message: string;                 // Human-readable (user-facing)
  details?: unknown;               // Technical details for developer mode
  source: string;                  // Origin ('core', 'plugin.cineby', 'storage')
  timestamp: number;               // When it occurred
  recoverable: boolean;            // Can the system recover automatically?
}
```

---

## 10. Security Considerations

| Concern | Mitigation |
|---------|------------|
| Credential storage | Tizen secure storage API (WidgetData) |
| Plugin isolation | Separate iframe per plugin, no cross-access |
| XSS via plugin communication | Validate all postMessage origins, typed messages |
| Cookie theft | Plugin-scoped cookie namespaces, no global access |
| Malicious plugin | Plugin must be manually installed; manifest validation |
| Network sniffing | HTTPS enforced; certificate validation |
| Remote control injection | Tizen input device API validates key events |

---

## 11. Future Scalability

The architecture supports:

1. **Plugin marketplace**: Remote plugin discovery + download
2. **Unified search**: Cross-plugin search via aggregator plugin
3. **Watch history**: Centralized history service consumed by plugins
4. **SmartThings integration**: Tizen companion API for phone-as-remote
5. **Multi-room sync**: Share session state across devices
6. **Voice control**: Tizen voice input API for search
7. **HDR/Dolby Vision**: Pass-through via AVPlay or MSE/EME

---

## 12. Build & Deployment Pipeline

```
Source (TypeScript)
    │
    ▼
Webpack (ts-loader)
    │
    ├── dev:   Source maps, no minify, HMR-ready
    │
    └── prod:  Minify, tree-shake, bundle analyze
    │
    ▼
dist/ (built files)
    │
    ▼
Tizen Studio Package (.wgt)
    │
    ├── Install via Tizen CLI: tizen install -n package.wgt -t <IP>
    │
    └── Submit to Samsung Seller Office for certification
```

**Key build config:**

```
Tizen target version: 5.5+
Chromium engine: Latest available for target version
TypeScript target: ES6 (Tizen 5.5+ supports ES6)
Module system: CommonJS (bundled by Webpack)
```
