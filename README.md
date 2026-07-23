# Medhāra TV

**A native Samsung Tizen application providing a TV-first streaming shell for browser-based streaming websites.**

Medhāra TV is NOT a web browser. It is NOT a Netflix clone. It is a purpose-built streaming shell that wraps existing streaming websites in a TV-optimized, remote-friendly interface with plugin-based extensibility.

The name **Medhāra** (मेधार) means "intelligent" or "wisdom-bearing" — reflecting the application's intelligent architecture, auto-login capabilities, and session-aware design.

---

## Project Overview

| Attribute | Value |
|-----------|-------|
| **Platform** | Samsung Tizen TV (Web Application) |
| **Language** | TypeScript (strict mode) |
| **Bundle** | Webpack + ts-loader |
| **Package Format** | `.wgt` (W3C Widget) |
| **Min Tizen Version** | 5.5 |
| **Input** | Remote control (focus-based navigation) |

### What Medhāra TV Does

- Launches directly into a streaming website (e.g., Cineby) with a TV-optimized shell
- Provides auto-login and persistent session recovery
- Hides browser chrome and generic UI elements
- Implements remote-control-optimized navigation
- Supports multiple streaming sites through a plugin architecture
- Maintains cookies and sessions across application restarts

### What Medhāra TV Does NOT Do

- Render HTML or execute JavaScript (browser engine handles this)
- Reimplement video players (HLS.js, Shaka, Video.js, JWPlayer — already exist)
- Bypass DRM or enable piracy
- Reimplement existing streaming site features (Continue Watching, subtitles, quality selection)
- Replace the Tizen browser engine

---

## Architecture Overview

```
medhara-tv/
├── config.xml                 # Tizen application manifest
├── index.html                 # Application entry point
├── package.json               # Dependencies and scripts
├── tsconfig.json              # TypeScript configuration
├── webpack.config.js          # Bundler configuration
├── src/
│   ├── core/                  # Core framework (framework-agnostic)
│   │   ├── app.ts             # Application lifecycle manager
│   │   ├── plugin-loader.ts   # Dynamic plugin discovery and loading
│   │   ├── plugin-registry.ts # Plugin registration and enumeration
│   │   ├── interfaces.ts      # Plugin interface definitions
│   │   └── types.ts           # Shared type definitions
│   ├── plugins/               # Streaming site plugins
│   │   ├── cineby/            # Cineby plugin implementation
│   │   │   ├── index.ts       # Plugin entry point
│   │   │   ├── auth.ts        # Authentication logic
│   │   │   ├── navigation.ts  # Site-specific navigation
│   │   │   └── manifest.ts    # Plugin metadata
│   │   └── template/          # Plugin development template
│   ├── ui/                    # TV-optimized user interface
│   │   ├── components/        # Reusable UI components
│   │   ├── styles/            # CSS/Stylesheets
│   │   └── navigation/        # Focus management system
│   ├── services/              # Shared infrastructure services
│   │   ├── storage/           # Cookie and session persistence
│   │   ├── network/           # Network monitoring
│   │   └── focus/             # Focus state manager
│   ├── views/                 # Top-level application views
│   │   ├── home/              # Home/launcher screen
│   │   ├── settings/          # Settings panel
│   │   ├── developer/         # Developer mode tools
│   │   └── player/            # Plugin proxy view
│   └── config/                # Application configuration
│       └── settings.ts        # Default settings and constants
```

---

## Plugin Architecture

Every streaming site is a self-contained plugin. The core never needs modification to add a new site.

### Plugin Interface

```typescript
interface StreamingPlugin {
  readonly id: string;
  readonly name: string;
  readonly version: string;
  readonly description: string;
  readonly website: string;

  initialize(): Promise<void>;
  destroy(): Promise<void>;

  launch(): Promise<void>;
  home(): Promise<void>;
  search(query?: string): Promise<void>;
  play(url: string): Promise<void>;

  checkLogin(): Promise<boolean>;
  login(credentials?: Credentials): Promise<boolean>;
  logout(): Promise<void>;
  recoverSession(): Promise<boolean>;

  healthCheck(): Promise<HealthStatus>;
}
```

### Plugin Lifecycle

1. **Discovery** — Plugin loader scans the `plugins/` directory
2. **Registration** — Each plugin's `manifest.ts` is read and registered
3. **Initialization** — Plugin resources are allocated, storage is prepared
4. **Launch** — Website is loaded in the iframe shell
5. **Operation** — User interacts through plugin-controlled navigation
6. **Suspend** — State is saved when app goes to background
7. **Destroy** — Resources are released on plugin switch

---

## Setup & Build Instructions

### Prerequisites

1. **Tizen Studio** (IDE + SDK) — [Download from Samsung](https://developer.samsung.com/smarttv/develop/tools/tizen-studio)
2. **Node.js** 18+ and npm
3. **Samsung Certificate** — Required for device deployment

### Quick Start

```bash
# Clone the repository
cd medhara-tv

# Install dependencies
npm install

# Development build
npm run build:dev

# Production build
npm run build:prod

# Package as .wgt
npm run package

# Deploy to TV (requires Tizen Studio CLI)
tizen install -n medhara-tv.wgt -t <TV_IP>
```

### Available Scripts

| Script | Description |
|--------|-------------|
| `npm run build:dev` | Development build with source maps |
| `npm run build:prod` | Production build (minified) |
| `npm run lint` | Run TypeScript linting |
| `npm run clean` | Clean build artifacts |
| `npm run package` | Create `.wgt` package |
| `npm run analyze` | Bundle size analysis |

---

## Folder Structure Explained

| Directory | Purpose |
|-----------|---------|
| `src/core/` | Framework-agnostic core — app lifecycle, plugin system |
| `src/plugins/` | Streaming site plugins — one folder per site |
| `src/ui/` | TV-optimized UI components and styles |
| `src/services/` | Shared infrastructure (storage, network, focus) |
| `src/views/` | Application views (home, settings, dev tools) |
| `src/config/` | Application configuration and constants |
| `docs/` | Comprehensive documentation |
| `dist/` | Build output |
| `.wgt` | Final packaged application |

---

## Future Roadmap

### Version 1.0 — Foundation
- [x] Plugin architecture designed
- [ ] Home screen with plugin launcher
- [ ] Settings panel (theme, default plugin, network)
- [ ] Developer mode with plugin inspector
- [ ] Plugin manager (enable/disable)
- [ ] Cineby plugin (launch, navigation, session persistence)

### Version 1.1 — Authentication
- [ ] Auto-login framework
- [ ] Cookie persistence across sessions
- [ ] Session recovery on timeout
- [ ] Multi-profile support

### Version 1.2 — Performance
- [ ] Lazy plugin loading
- [ ] Memory usage optimization
- [ ] Startup time reduction
- [ ] Background state management

### Version 2.0 — Ecosystem
- [ ] HydraHD plugin
- [ ] Braflix plugin
- [ ] MovieBox plugin
- [ ] Plugin marketplace
- [ ] Community plugin SDK

---

## Design Principles

- **Dark by default** — TV-friendly dark theme, no eye strain
- **Focus-based navigation** — D-pad only, no mouse assumed
- **Large touch targets** — Minimum 48px focusable elements
- **Minimal chrome** — The content is the hero
- **Fast startup** — < 3 seconds to content
- **Session persistence** — Pick up where you left off
- **No global state** — Everything is injected or passed
- **SOLID principles** — Single responsibility, open/closed, etc.
- **No magic numbers** — Every constant is named and documented

---

## Contributing

See [CONTRIBUTING.md](docs/CONTRIBUTING.md) for development guidelines.

---

## License

MIT — See [LICENSE](LICENSE) for details.

# -medhara-tv
