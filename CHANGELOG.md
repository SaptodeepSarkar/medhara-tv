# Changelog — Medhāra TV

All notable changes to this project are documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.0.0/),
and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

---

## [0.1.0] — 2026-07-23 — Project Initialization

### Added

- Project scaffolding and directory structure
- `README.md` — Project overview, goals, architecture summary, build instructions
- `docs/PRD.md` — Product Requirements Document with user stories, features, milestones
- `docs/SYSTEMARCH.md` — Complete system architecture with diagrams and component design
- `docs/MEMORY.md` — Engineering decision log (10 ADRs), assumptions, known issues
- `CHANGELOG.md` — This file
- Architecture design for plugin-based streaming shell
- Plugin interface definition (`StreamingPlugin`)
- Core framework design (App Lifecycle Manager, Plugin Registry, Plugin Loader)
- Service layer design (Storage, Network, Focus Engine)
- UI component hierarchy and theming
- Authentication flow design (auto-login, session recovery, cookie persistence)
- Error handling strategy and security considerations
- Performance targets and measurement approach
- Tizen 5.5+ targeting decision

### Design Decisions

- **Web Application** over .NET or Native (ADR-001)
- **iframe-based** plugin rendering over proxy (ADR-002)
- **Filesystem scan** for plugin discovery over config registry (ADR-003)
- **Tizen filesystem** for cookie persistence over localStorage (ADR-004)
- **postMessage** bridge for core-plugin communication (ADR-005)
- **Dependency injection** over global singletons (ADR-006)
- **Roving tabindex** focus engine over hardware cursor (ADR-007)
- **TypeScript strict mode** (ADR-008)
- **Tizen 5.5+** target (ADR-009)
- **Semantic versioning** for plugin API (ADR-010)

---

## [0.2.0] — 2026-07-23 — Phase 1 Complete + Phase 2 Start

### Phase 1 Complete — Foundation & Deployment

- **Package name constraint discovered**: `tz.exe pack -b` requires exactly 10-char `package` attribute in `config.xml`; error `[118, -4]` otherwise. Changed `MedharaTV` (9) → `MedharaTV1` (10).
- **Samsung Certificate Extension setup**: Installed VD-level certificates (Samsung VD Author CA + VD DEVELOPER Public CA Class) for TV deployment.
- **config.xml finalized**: `viewmodes="maximized"`, `profile="tv-samsung"`, `required_version="2.3"`, `feature="screen.size.normal.1080.1920"`, added `tv.log` privilege.
- **Webpack + TypeScript build pipeline**: `build:dev` (source maps, no minify) and `build:prod` (minified, tree-shaken) both working.
- **Deployment pipeline**: `tz pack -t wgt --sign MedharaProfile` + `tz install` — installs and launches on physical Samsung UA43DU7660KLXL.
- **Tooling created**: `check_tv_status.py`, `wake_tv.py`, `screen_on.py`, `tv_api.py`, `tv-config.json`.
- **SDB limitations documented**: `sdb shell` stdout empty, `sdb pull` fails on this TV/firmware.
- **WebSocket pairing investigation**: Tizen 8.0 TV model does not support WebSocket pairing (no PIN issued, `ms.channel.unauthorized`). User will press power button manually.
- **`screen_on.py --pair` bug fixed**: flag checked before power state check.

### Added — Phase 2 Core Services (Code Complete, Not Yet Deployed)

- `src/services/storage-service.ts` — Tiered persistent storage (Tizen fs → localStorage → memory); versioned entries, namespace prefixes, debounced writes.
- `src/services/focus-engine.ts` — TV remote navigation via roving tabindex with pixel-distance heuristic; focus layers (home/settings/developer).
- `src/services/network-service.ts` — Connectivity monitoring via browser events + polling probe; Tizen SystemInfo API integration.
- `src/core/app.ts` fully rewritten — integrates all 3 services; settings view (plugin toggles, theme, dev mode toggle, about); developer view (plugin inspector, log console, network/storage diagnostics); focus layers; key handler (Back/Escape/F8/F4); toast notifications; clean shutdown lifecycle.

### Changed — Phase 2 Strategy (Iterative Development)

From this point forward, development follows an **iterative engineering workflow**:

1. **ONE objective per iteration**
2. Deploy → Test → Analyze → Fix → Document
3. Never stack multiple untested features
4. Physical TV is the source of truth
5. Each iteration documented in MEMORY.md and CHANGELOG.md

### Iteration 1 (Current) — TV Remote Functional

**Goal:** Make the Samsung TV remote fully functional. Nothing else.

**Objectives:**
- Research Samsung Tizen TV remote input system (keys, privileges, APIs, key registration)
- Create minimal test screen with 4 focusable buttons and debug overlay
- Deploy and test on physical TV
- Generate `REMOTE_TEST_REPORT.md`

### Planned (Post Iteration 1)

- Iteration 2: Cineby integration (loading, iframe, CSP, cookies)
- Iteration 3+: Session management, auto-login, plugin communication
- Iteration 4+: Full streaming workflow
