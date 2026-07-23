# Phase 2 Plan — Core Implementation

**Date:** 2026-07-23
**Status:** In Progress

## Objective

Implement the three foundational services and two views that make Medhāra TV actually usable on a physical TV. Phase 1 established the architecture and deployment pipeline. Phase 2 builds the working application.

---

## Work Items

### FOCUS-ENGINE — TV Navigation System

**Status:** PENDING
**Files:**
- `src/services/focus-engine.ts` (NEW)
- `src/core/app.ts` (MODIFY — inject focus engine)
- `src/core/interfaces.ts` (MODIFY — minor IFocusEngine updates if needed)

**What it does:**
- Implements roving tabindex for arrow-key navigation
- Manages focus layers (home layer, settings layer, plugin layer)
- Handles wrapping at grid boundaries
- Computes best next-focus by pixel distance when no explicit direction target exists
- Visual focus highlight via CSS class toggle

**Success criteria:**
- [ ] Arrow keys move focus between plugin cards on home screen
- [ ] Focus wraps at row/column boundaries
- [ ] Enter activates the focused card (launches plugin)
- [ ] Back returns from plugin view to home
- [ ] Settings items are focusable and navigable

---

### STORAGE-SERVICE — Persistent Storage

**Status:** PENDING
**Files:**
- `src/services/storage-service.ts` (NEW)
- `src/core/app.ts` (MODIFY — inject storage service)
- `src/core/interfaces.ts` (MODIFY — clean up IStorageService)

**What it does:**
- Implements IStorageService from interfaces.ts
- Tizen filesystem as primary backend
- localStorage as fallback
- Automatic fallback chain
- Versioned entries for forward compatibility
- Namespacing per plugin/service

**Success criteria:**
- [ ] `storage.get<T>(key)` returns saved value or default
- [ ] `storage.set<T>(key, value)` persists to Tizen fs
- [ ] localStorage fallback works when Tizen fs is unavailable
- [ ] Values survive app restart on physical TV
- [ ] Settings load from storage on bootstrap

---

### NETWORK-SERVICE — Connectivity Monitoring

**Status:** PENDING
**Files:**
- `src/services/network-service.ts` (NEW)

**What it does:**
- Monitors online/offline status
- Detects connection type (wifi/ethernet)
- Provides change callbacks
- Simple polling or event-based detection

**Success criteria:**
- [ ] `network.getState()` returns correct state
- [ ] Callbacks fire on connectivity change
- [ ] Works on Tizen TV (no CORS issues with detection method)

---

### SETTINGS-VIEW — Settings Panel

**Status:** PENDING
**Files:**
- `src/views/settings-view.ts` (NEW)
- `src/ui/styles/main.css` (MODIFY — settings styles already exist)
- `src/core/app.ts` (MODIFY — wire settings navigation)

**What it does:**
- Plugin manager: enable/disable individual plugins with toggle switches
- Display settings: theme toggle (dark/light)
- Developer mode: on/off toggle
- Default plugin: selector for auto-launch
- Network diagnostics: show connection info
- About screen: version, licenses

**Success criteria:**
- [ ] Settings accessible from home screen
- [ ] Theme toggle works (body class changes)
- [ ] Plugin enable/disable persists
- [ ] Developer mode toggle works
- [ ] About section shows correct version info

---

### DEVELOPER-MODE — Dev Tools

**Status:** PENDING
**Files:**
- `src/views/developer-view.ts` (NEW)
- `src/ui/styles/main.css` (MODIFY — dev console styles already exist)

**What it does:**
- Plugin inspector: show all plugins with status, version, capabilities
- On-screen log viewer: show AppLogger history in real-time
- Cookie viewer: inspect stored cookies per plugin
- Session management: manual login/logout/refresh

**Success criteria:**
- [ ] Plugin inspector lists all registered plugins with status
- [ ] Log viewer shows log entries with filter by level
- [ ] Cookie viewer shows stored cookies per plugin
- [ ] Only accessible when developer mode is enabled

---

### WIRE-UP — Connect Everything

**Status:** PENDING
**Files:**
- `src/core/app.ts` (MODIFY — integrate all services and views)

**What it does:**
- Inject FocusEngine into App
- Inject StorageService into App (replace ad-hoc localStorage calls)
- Inject NetworkService into App
- Wire settings key (e.g., F8 or long-press EXIT) to open settings
- Wire developer mode key (e.g., F4 or debug shortcut)
- Update bootstrap to initialize all services

**Success criteria:**
- [ ] App bootstraps all three services
- [ ] Focus engine handles all D-pad navigation
- [ ] Settings can be opened, changed, and saved
- [ ] Developer mode can be toggled

---

## Implementation Order

1. **Storage Service** — Needed by everything else for persistence
2. **Focus Engine** — Needed for navigation to work at all
3. **Settings View** — Most visible missing feature
4. **Wire Focus Engine** — Connect to home screen plugin grid
5. **Developer Mode** — Important for TV debugging
6. **Network Service** — Lower priority, standalone
7. **Build and deploy** — Verify on physical TV

## Architecture Diagram (Updated)

```
App
├── StorageService     ← Tizen filesystem + localStorage fallback
├── FocusEngine        ← Roving tabindex + pixel-distance navigation
├── NetworkService     ← online/offline monitoring
├── PluginRegistry
│   └── PluginLoader
├── HomeView           ← Plugin grid + focus
├── SettingsView       ← Plugin manager, theme, dev toggle
└── DeveloperView      ← Inspector, console, cookie viewer
```

## Phase 2 Retrospective Notes

(to be filled after implementation)
