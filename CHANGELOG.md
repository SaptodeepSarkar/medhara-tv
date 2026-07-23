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

## [Unreleased]

### Planned

- Core framework implementation (App, Plugin Registry, Plugin Loader)
- Home screen with plugin grid
- Settings panel (theme, default plugin, network diagnostics)
- Developer mode (plugin inspector, console viewer, cookie editor)
- Plugin manager (enable/disable individual plugins)
- Plugin template for future plugin development
- Cineby plugin (launch, navigation, session persistence)
- Auto-login and session recovery
- Build pipeline (dev, prod, package scripts)
- Tizen config.xml with required privileges
- Webpack + TypeScript configuration
- Initial unit tests for core framework
