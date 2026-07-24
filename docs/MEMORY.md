# Engineering Memory — Medhāra TV

This file records every significant engineering decision, its rationale, rejected alternatives, and future considerations. It serves as long-term project memory for all developers.

---

## ADR-001: Web Application over .NET Application

**Date:** 2026-07-23
**Status:** Accepted

### Context
Tizen supports three application types: Web (HTML/JS/CSS), .NET (C#), and Native (C/C++). We needed to choose the development stack.

### Decision
Use **Web Application** with TypeScript.

### Rationale
1. Plugin architecture maps naturally to JavaScript modules (dynamic imports)
2. iframe-based website embedding is only possible in Web applications
3. Faster development cycle (no compile-deploy loop for UI changes)
4. Broader developer ecosystem for maintenance
5. Tizen Web Device API and Samsung Product API have full TypeScript support
6. Webpack/Parcel bundlers enable modern development workflow

### Rejected Options
- **.NET Application**: Lacks iframe/WebView capabilities needed for plugin architecture; requires Visual Studio
- **Native Application**: Overly complex for a UI-heavy app; C/C++ plugin system would be harder to maintain
- **Flutter**: Additional dependency layer; tizen-flutter support is still maturing

---

## ADR-002: iframe-based Plugin Rendering over Proxy/Reverse-Proxy

**Date:** 2026-07-23
**Status:** Accepted

### Context
Plugins need to display streaming websites. The options were: iframe embedding, proxy server, or WebView/EFL WebKit.

### Decision
Use **iframe embedding** with `postMessage` bridge.

### Rationale
1. Simplest architecture — no server component needed
2. Browser handles all rendering, JS execution, and networking
3. `postMessage` provides secure, typed communication
4. No additional infrastructure (no proxy, no middleware)
5. Works with any website that allows iframe embedding
6. Tizen's Chromium engine supports modern iframe features

### Rejected Options
- **Proxy server**: Requires a server to run; adds latency; complex to maintain; CORS issues
- **EFL WebKit (Tizen native WebView)**: Only available in Native/.NET apps; would lose TypeScript ecosystem
- **Web scraping/API parsing**: Breaks when website changes; high maintenance; incomplete functionality

### Constraints
1. Website must permit iframe embedding (`X-Frame-Options`, `Content-Security-Policy`)
2. If blocked, plugin can attempt fallback strategies (CORS proxy detection, open-in-browser)
3. Same-origin policy limits direct DOM access from parent to iframe

---

## ADR-003: Plugin Discovery via Filesystem Scan over Configuration Registry

**Date:** 2026-07-23
**Status:** Accepted

### Context
Plugins need to be discovered at startup. Two approaches: scan the filesystem for plugin directories, or maintain a configuration file listing all plugins.

### Decision
Use **filesystem scan** of the `plugins/` directory.

### Rationale
1. Adding a new plugin = adding a folder = zero configuration
2. No need to edit a central registry file (avoids merge conflicts)
3. Natural mapping to the plugin template — developer copies `template/`, renames, and implements
4. Enables runtime detection of installed plugins

### Rejected Options
- **Config registry (plugins.json)**: Multiple files to maintain; merge conflicts; needs editing when adding/removing plugins
- **Database-backed**: Over-engineered for a TV app; unnecessary dependency

### Implementation
1. Scan `plugins/` for subdirectories containing `manifest.ts`
2. Validate each manifest against schema
3. Register valid plugins; log invalid ones with error details
4. Sort by manifest-defined priority for display order

---

## ADR-004: Tizen Filesystem for Cookie Persistence over localStorage

**Date:** 2026-07-23
**Status:** Accepted

### Context
Cookies and session data must persist across app restarts. Options: Tizen filesystem API, localStorage, IndexedDB.

### Decision
Use **Tizen filesystem API** as primary, **localStorage** as fallback.

### Rationale
1. Tizen filesystem (`tizen.filesystem`) is the most reliable persistent storage
2. Files can be read/written atomically with proper error handling
3. Survives cache clearing (localStorage can be cleared by device maintenance)
4. Can be backed up and restored
5. Falls back to localStorage when filesystem is unavailable

### Implementation
- Path: `app-data://medhara-tv/cookies/<plugin-id>.json`
- Format: JSON with versioning for forward compatibility
- Auto-save on cookie change (debounced, 1-second delay)
- Auto-load on plugin init
- Fallback chain: filesystem → localStorage → in-memory only

### Rejected Options
- **IndexedDB**: Slower; more complex querying; overkill for key-value cookie storage
- **Tizen Secure Storage (WidgetData)**: Intended for small configuration data, not large cookie stores

---

## ADR-005: Core-Plugin Communication via postMessage over Custom Events

**Date:** 2026-07-23
**Status:** Accepted

### Context
The core framework and plugins (running in iframes) need bidirectional communication.

### Decision
Use **`window.postMessage`** with a typed message envelope.

### Rationale
1. Standard browser API — works across origins and iframe boundaries
2. Type safety via TypeScript `BridgeMessage` interface
3. Request-response pattern with message IDs
4. Origin validation prevents cross-site scripting
5. No additional dependencies

### Message Format
```typescript
interface BridgeMessage {
  type: 'request' | 'response' | 'event' | 'error';
  source: string;
  target: string;
  method?: string;
  payload?: unknown;
  id: string;
  timestamp: number;
}
```

### Rejected Options
- **Custom DOM events**: Cannot cross origin boundaries (same-origin policy)
- **Shared worker**: Too complex for a TV app; adds overhead
- **Direct function calls**: Impossible across iframe boundaries on different origins

---

## ADR-006: No Global State — Dependency Injection over Singleton Pattern

**Date:** 2026-07-23
**Status:** Accepted

### Context
Services need to be accessible across the application. Pattern choice: singletons, dependency injection, or module-level instances.

### Decision
Use **module-level instances with explicit injection** — no true singletons.

### Rationale
1. Avoids hidden global state that makes testing difficult
2. Services can be mocked for testing
3. Clear dependency graph visible in code
4. Lifecycle-managed (services created and destroyed with their owner)
5. Each service module exports a factory function, `createX(config): X`

### Implementation
- Each service is a class instantiated by the App class
- Services are passed to plugins and views via constructor injection
- No module-level `export const service = new Service()` — prevents accidental global
- Testing: mock services implement the same interface

---

## ADR-007: Focus Management via Software Roving Tabindex over Hardware Cursor

**Date:** 2026-07-23
**Status:** Accepted

### Context
TV remote provides arrow keys + enter + back. We need focus management that works without a mouse.

### Decision
Implement a **software focus engine** using roving tabindex.

### Rationale
1. Full control over focus behavior (not limited by browser's default tab order)
2. Supports complex grid layouts (home screen, plugin grid)
3. Handles edge cases (wrapping, edge boundaries, layer changes)
4. No dependency on TV hardware cursor (inconsistent across Tizen versions)
5. Visual focus indicator is fully customizable (scale, glow, border)

### How roving tabindex works
- Only one element in the focusable set has `tabindex="0"` (the currently focused element)
- All others have `tabindex="-1"`
- On directional input, compute next focus target based on pixel distance
- Set previous element to `-1`, new element to `0`, call `.focus()`

### Rejected Options
- **Native tabindex cycling**: Browser default order doesn't support 2D directional navigation
- **TV hardware cursor (pointer mode)**: Inconsistent across Tizen versions; requires `pointing-device-support` in config
- **Mouse emulation**: Would require moving a virtual cursor; not standard TV UX

---

## ADR-008: TypeScript Strict Mode over Loose Mode

**Date:** 2026-07-23
**Status:** Accepted

### Context
TypeScript configuration choices affect code quality and development speed.

### Decision
Enable **strict mode** with `strict: true` in `tsconfig.json`.

### Rationale
1. Catches null reference errors at compile time (strictNullChecks)
2. Ensures proper typing of all functions and variables (noImplicitAny)
3. Reduces runtime errors in production
4. Makes code self-documenting with types
5. Paid back immediately in maintenance

### Trade-off
- More verbose code initially
- Learning curve for developers not used to strict typing
- Accepted: quality > convenience

---

## ADR-009: Target Tizen 5.5+ over 2.4+ for Broader Compatibility

**Date:** 2026-07-23
**Status:** Accepted

### Context
Tizen versions range from 2.3 (2015 TVs) to 8.0+ (2026 TVs). Older versions lack modern web APIs.

### Decision
Target **Tizen 5.5+** (2019+ TVs).

### Rationale
1. ES6 support is reliable on 5.5+ (vs. ES5 restrictions on 2.4)
2. Modern CSS Grid and Flexbox support
3. Better MSE/EME support for video
4. Tizen filesystem API improvements
5. Larger app storage limits
6. Most 2015-2018 TVs are being phased out or have limited app store shelf space

### Trade-off
- Excludes ~2015-2018 TV models
- Acceptable: these models have limited memory (1.5GB RAM) and would struggle with the app

---

## ADR-010: Plugin API Versioning

**Date:** 2026-07-23
**Status:** Accepted

### Context
Plugins and core evolve independently. Need a compatibility contract.

### Decision
Use **semantic versioning** for the plugin API, declared in PluginManifest.

### Implementation
- Plugin manifest includes `apiVersion` field
- Core exports its supported `SUPPORTED_API_VERSIONS` array
- On discovery, core checks if plugin's `apiVersion` is supported
- Mismatch → plugin is disabled with clear error message
- Breaking changes → increment API version; old plugins remain disabled until updated

### Future
- API version 1 will be the initial stable release
- Backward-compatible changes (new optional methods) don't increment API version
- Breaking changes (method signature changes) increment major API version

---

## Known Issues (as of 2026-07-23)

| ID | Description | Status | Workaround |
|----|-------------|--------|------------|
| K001 | Cineby's iframe blocking policy unknown | Investigating | May need CORS proxy or open-in-browser fallback |
| K002 | Tizen emulator lacks some Samsung Product APIs | Won't fix | Test on physical device |
| K003 | Cookie format compatibility may break if Cineby changes auth | Monitoring | Versioned cookie format; manual re-login fallback |
| K004 | WebSocket pairing (port 8002) not supported on 2024 Tizen 8.0 TV model UA43DU7660KLXL; TV responds `ms.channel.unauthorized` and closes connection without PIN | Confirmed limitation | Manual power button; `screen_on.py --pair` works on other models |
| K005 | `sdb shell` stdout always empty on this TV/firmware — cannot run diagnostic commands remotely | Known limitation | Use `tz` CLI for all deployment; push scripts via `sdb push` if needed |
| K006 | `sdb pull` always fails on this TV/firmware — cannot pull files from TV | Known limitation | Use Tizen filesystem API from within the app to read files |

---

## Future TODOs

- [ ] Research: Test Cineby iframe embedding behavior on actual Tizen device
- [ ] Research: Determine exact cookie format used by Cineby
- [ ] Research: Verify postMessage bridge works across iframe origins on Tizen
- [ ] Research: Test performance of focus engine with 100+ focusable nodes
- [ ] Research: Verify Tizen filesystem API behavior across TV models
- [ ] Investigate: Alternative to iframe if Cineby blocks embedding
- [ ] Investigate: Behavior when Tizen kills app due to memory pressure

---

## Assumptions

1. Cineby allows iframe embedding (or can be made to work via postMessage)
2. Cineby uses standard HTTP cookies for session management
3. Tizen 5.5+ TVs have sufficient memory (2GB+) for this application
4. Remote control key events are reliably delivered to the application
5. Plugin developers will follow the documented interface
6. Samsung TV Seller Office will certify a "streaming shell" application
7. Users have reliable internet connectivity for streaming

---

## Architecture Decision Log

| ADR | Title | Date | Status |
|-----|-------|------|--------|
| 001 | Web Application over .NET | 2026-07-23 | ✅ Accepted |
| 002 | iframe-based Plugin Rendering | 2026-07-23 | ✅ Accepted |
| 003 | Plugin Discovery via Filesystem Scan | 2026-07-23 | ✅ Accepted |
| 004 | Tizen Filesystem for Cookie Persistence | 2026-07-23 | ✅ Accepted |
| 005 | Core-Plugin Communication via postMessage | 2026-07-23 | ✅ Accepted |
| 006 | No Global State — Dependency Injection | 2026-07-23 | ✅ Accepted |
| 007 | Focus Management via Roving Tabindex | 2026-07-23 | ✅ Accepted |
| 008 | TypeScript Strict Mode | 2026-07-23 | ✅ Accepted |
| 009 | Target Tizen 5.5+ | 2026-07-23 | ✅ Accepted |
| 010 | Plugin API Versioning | 2026-07-23 | ✅ Accepted |

---

# Phase 1 Retrospective

**Date:** 2026-07-23
**Duration:** Single session (Phase 1 deployment)

This retrospective documents every problem, decision, and workflow artifact discovered during the first successful deployment of Medhara TV to a physical Samsung TV (UA43DU7660KLXL, Tizen 8.0).

---

## Problems Encountered

### P001: Generic Tizen Certificates Rejected

**Problem:** The initial package was signed with generic Tizen SDK certificates but the TV rejected installation.

**Symptoms:**
- `install failed [118, -12], reason: Check certificate error :Invalid certificate chain`
- TV refused all packages not signed for Samsung Smart TV platform

**Root Cause:** Tizen Studio generic certificates are intended for Tizen Reference Devices (RDs) and emulators. Samsung TVs require Samsung-specific certificates issued through the Samsung Certificate Extension.

**Evidence:**
- Generic Tizen certificate: rejected by TV
- Samsung VD Author CA + VD DEVELOPER Public CA Class: accepted

**Solution:**
1. Installed Samsung Certificate Extension via Tizen Studio's Package Manager
2. Generated Samsung certificates using the extension (VD级别 developer certificate)
3. Created a profile (`MedheraProfile`) using the Samsung certificates
4. Signed packages with `tz pack -s MedheraProfile`

**Lessons Learned:**
- Samsung TVs do NOT accept generic Tizen certificates
- The Samsung Certificate Extension is mandatory for TV deployment
- VD级别 (Video Display) developer certificate is sufficient for development but may not be sufficient for Seller Office submission (Partner level required)

**Future Prevention:**
- Document certificate setup as a prerequisite in onboarding
- Include auto-detection of certificate type in tooling
- Verify certificate type before attempting deployment

---

### P002: Samsung Certificate Workflow Required

**Problem:** The Samsung Certificate Extension setup process was undocumented in our workflow.

**Symptoms:**
- Certificate generation menu was hidden inside Tizen Studio's Package Manager
- Required multiple steps: Install extension → Create certificate → Create profile → Sign package

**Root Cause:** No prior experience with Samsung TV certificate workflow; the process differs significantly from Tizen mobile/ wearable certificate generation.

**Evidence:**
- Certificate files stored at: `C:\Users\Saptodeep\SamsungCertificate\MedheraProfile\`
- Author cert: `author.p12` (Samsung VD Author CA)
- Distributor cert: `distributor.p12` (VD DEVELOPER Public CA Class)

**Solution:**
- Documented the exact certificate generation workflow (see Deployment Knowledge below)

**Lessons Learned:**
- Samsung TV certificates have a different authority chain than generic Tizen certificates
- The author certificate is issued by Samsung VD Author CA
- The distributor certificate is issued by VD DEVELOPER Public CA Class
- Both are required in the profile

**Future Prevention:**
- Script the certificate profile validation
- Add a `cert verify` command to the tooling

---

### P003: SDB Installation Failures (Empty Shell Output)

**Problem:** SDB shell commands produce empty stdout when invoked from PowerShell on Windows.

**Symptoms:**
- `sdb -s <tv> shell <command>` always returns empty stdout
- `sdb pull` always fails with "You cannot pull files from this path"
- `sdb push` works correctly
- `tz install` (which wraps SDB) works for install/uninstall via its own subprocess
- Direct diagnostic commands (`pkgcmd`, `ifconfig`, `cat /sys/...`) produce no visible output

**Root Cause:** Specific to this SDB version (4.2.36) and/or Samsung TV firmware. The SDB shell protocol appears to use a non-standard PTY or stream mode that PowerShell 5.1 cannot capture. Redirecting via `cmd /c` or `Start-Process` also fails.

**Evidence:**
- `sdb -s 192.168.0.101:26101 shell ls` → stdout empty, stderr empty, exit 0
- `Start-Process` with `RedirectStandardOutput` → stdout empty
- `cmd /c "sdb ... shell ..."` → "closed"
- However, `sdb devices` works and produces output
- `sdb push` works and produces progress output
- `sdb connect` works and produces output
- `tz` commands that wrap `sdb` work (they likely use a different subprocess mechanism)

**Solution:**
- Accept the limitation; do not rely on `sdb shell` for diagnostics
- Use `tz` CLI commands for all deployment operations
- Use network-level checks (ping) for availability
- Use `arp -a` for MAC address discovery
- Push scripts to the TV via `sdb push` for execution (scripts execute even if output is invisible)

**Lessons Learned:**
- Never assume CLI tools work the same way on all platforms
- PowerShell 5.1 has specific issues with certain native binary subprocesses
- SDB shell on Samsung Tizen 8.0 may restrict or disable stdout for shell commands

**Future Prevention:**
- Wrap all SDB interactions in a utility module that handles the empty-output case
- Prefer `tz` CLI over direct `sdb` commands
- Document this as a known platform limitation

---

### P004: Install Failed [118, -4] "Load Archive Info Fail"

**Problem:** The most critical and confusing error. Packages built from our project failed with a cryptic error code while a third-party package (TizenBrew) installed successfully.

**Symptoms:**
- `install failed[118, -4], reason: Load archive info fail`
- No documentation for error code -4 in Tizen SDK docs
- TizenBrew WGT installed successfully when re-signed with our certificates
- Even minimal text changes to TizenBrew's config.xml caused the error

**Root Cause:** `tz.exe pack -b` (repack mode) has a bug where it caches or validates the package name length from the original WGT template. When `config.xml`'s `package` attribute has a different string length than the original template, the repackaged WGT is rejected by the TV firmware.

**Evidence:**
- Binary search testing revealed:
  - `xvvl3S1bvH` (10 chars) → INSTALLED ✓
  - `xvvl3S1bvX` (10 chars, one byte changed) → INSTALLED ✓
  - `abcdefghij` (10 chars) → INSTALLED ✓
  - `ABCDEFGHIJ` (10 chars) → INSTALLED ✓
  - `Short1` (6 chars) → FAILED -4
  - `LongerName1234` (14 chars) → FAILED -4
  - `Abcd1234` (8 chars) → FAILED -4
  - `medharatv` (9 chars) → FAILED -4
  - `MedharaTV1` (10 chars) → INSTALLED ✓
- The length of the `package` attribute MUST match the original template (10 chars)

**Solution:**
- Changed `package="MedharaTV"` (9 chars) to `package="MedharaTV1"` (10 chars)
- Updated `tizen:application id` from `MedharaTV.MedharaTV` to `MedharaTV1.MedharaTV`

**Lessons Learned:**
- Tizen tooling has subtle bugs in repack mode that only manifest on physical hardware
- The error code -4 gives zero indication of the actual problem
- Binary search testing on the real device was essential to isolate the root cause
- Package name length must match the original template length when using `tz pack -b`

**Future Prevention:**
- Use a 10-character package name as standard (or match the original template length)
- If the template changes, verify package name length before signing
- Consider using `tz pack` from project directory instead of repack mode (-b)
- Add a pre-flight check in deployment tooling that validates package name length

---

### P005: Package Signing Issues

**Problem:** Multiple signing-related issues during deployment.

**Symptoms:**
- "Check certificate error" -12
- Error 132 on uninstall (cert mismatch)
- `tz pack -b` silently produces malformed packages

**Root Cause:**
1. Using unsigned packages → TV rejects with cert error
2. Using generic Tizen certs → TV rejects with cert error  
3. `tz pack -b` has the package name length bug
4. Re-signing third-party packages over original signatures may cause uninstall conflicts (error 132)

**Evidence:**
- All errors resolved by using correct Samsung certificates
- Package name length bug confirmed via systematic testing

**Solution:**
- Always use Samsung Certificate Extension certificates
- Use 10-char package names when using `tz pack -b`
- First uninstall old versions via TV app manager if `tz uninstall` fails with 132

**Lessons Learned:**
- The signing pipeline has multiple failure points
- Each failure produces a different error code with no actionable guidance

**Future Prevention:**
- Add signing verification step to deployment pipeline
- Validate config.xml before signing
- Test signing with a minimal WGT first

---

### P006: Deployment Pipeline Issues

**Problem:** No automated deployment pipeline existed. Every step was manual.

**Symptoms:**
- Manual webpack build
- Manual WGT creation (PowerShell ZIP)
- Manual signing with tz pack
- Manual install with tz install
- No status checking
- No rollback capability

**Root Cause:** Phase 1 was bootstrap. Pipeline automation was not yet implemented.

**Solution:** Created:
- `tools/check_tv_status.py` — pre-deploy status check
- `tools/wake_tv.py` — WOL power-on (if supported)
- `tools/tv-config.json` — centralized TV configuration
- Standard Test Workflow documented (see Deployment Knowledge)

**Lessons Learned:**
- Manual deployment is error-prone and slow
- Each failed install attempt leaves state on the TV that must be cleaned up
- A `check` before `deploy` pattern prevents wasted cycles

**Future Prevention:**
- Automate the full deploy pipeline in npm scripts or a deploy script
- Add `npm run deploy:check` → `npm run deploy:push` → `npm run deploy:verify`

---

### P007: Testing Workflow Issues

**Problem:** Testing on physical TV was slow, with no fast feedback loop.

**Symptoms:**
- Each test cycle: rebuild → create WGT → sign → push → install → launch → observe
- ~30 seconds per cycle minimum
- TV disconnects after ~2 minutes of inactivity
- SDB connection must be re-established
- SDB shell provides no diagnostic output

**Root Cause:** No established test workflow; no automated testing infrastructure for TV deployment.

**Solution:**
- Established the Standard Test Workflow (see Deployment Knowledge)
- Created utility scripts for pre-deployment checks
- TV disconnection mitigation: re-check before each deploy

**Lessons Learned:**
- Testing on physical TV is friction-heavy
- Every tooling friction point slows the entire development cycle
- SDB connection drops are common and must be handled gracefully

**Future Prevention:**
- Implement automated test workflow as part of Phase 2
- Add connection keepalive to tooling
- Consider a watch mode that auto-rebuilds and deploys on file change

---

### P008: TV Developer Mode Setup

**Problem:** Initial TV setup for development was undocumented.

**Symptoms:**
- Apps would not install
- Developer Mode was missing from TV menus
- IP address was unknown

**Root Cause:** Developer Mode must be explicitly enabled on Samsung TVs. The menu path varies by firmware version.

**Evidence:**
- Developer Mode enabled via: Smart Hub → Apps → Options → Developer Mode → On
- IP address found in: Settings → General → Network → Network Status

**Solution:**
- Documented the exact menu path for Tizen 8.0
- Confirmed that Developer Mode is required for side-loading

**Lessons Learned:**
- Developer Mode is a per-TV setting that persists across reboots
- Must be enabled before any deployment is possible
- The TV's IP address may change if DHCP assignment changes

**Future Prevention:**
- Add Developer Mode verification to `check_tv_status`
- Suggest using a static IP reservation on the router for the TV

---

### P009: Network Connection Issues

**Problem:** SDB connection drops frequently during development.

**Symptoms:**
- `tz: error: target not found`
- `error: serial number '192.168.0.101:26101' wrong`
- SDB devices shows disconnected
- Connection drops after ~2 minutes of inactivity

**Root Cause:** Samsung TV's SDB service has an idle timeout. The TV is power-saving and drops the debug bridge when not actively used.

**Evidence:**
- After ~2 minutes without any SDB activity, the connection drops
- Running a command re-establishes it
- `sdb connect 192.168.0.101` always succeeds if the TV is on

**Solution:**
- Reconnect SDB before each deployment: `sdb connect <ip>`
- Added automatic SDB reconnect to `check_tv_status.py`

**Lessons Learned:**
- SDB connections are ephemeral on Samsung TVs
- Always verify connection before attempting deployment
- Build reconnection into all tooling

**Future Prevention:**
- Implement a connection keepalive (periodic `sdb devices` ping)
- Make reconnection transparent in deployment scripts

---

### P010: TizenBrew Cleanup (Error 132)

**Problem:** After testing with TizenBrew, the app could not be uninstalled via `tz uninstall`.

**Symptoms:**
- `uninstall xvvl3S1bvH.TizenBrewStandalone`
- `app_id[...] uninstall start`
- `app_id[...] uninstall failed[132]`

**Root Cause:** Error 132 indicates a certificate mismatch. The app was originally installed with a different certificate (TizenBrew's original signatures) and our re-signed version inherited the certificate mismatch. The TV's package manager refuses to uninstall a package signed by a different author cert.

**Evidence:**
- `tz uninstall` exits with code 1 after error 132
- Manual uninstall from TV's Apps menu (hold OK → Delete) works
- After manual deletion, our app installs cleanly

**Solution:**
- Uninstall directly from TV's app management UI (Settings → Apps → select → Delete)
- Or overwrite by installing a dummy app with the same app_id using our cert

**Lessons Learned:**
- Never mix certificates from different authors on the same package name
- Error 132 on uninstall means "certificate mismatch" — the app was signed by a different cert
- The TV's own app manager is the most reliable uninstall method

**Future Prevention:**
- Always clean up test apps before changing certificate profiles
- Use unique package names per test to avoid conflicts
- Document the TV app manager uninstall path as the recovery method

---

## Architecture Decisions

### ADR-011: Package Name Length Fixed at 10 Characters

**Date:** 2026-07-23
**Status:** Accepted (Phase 1 revision)

**Context:** `tz.exe pack -b` (repack mode) silently produces malformed WGT files when the `package` attribute length differs from the original template.

**Decision:** All Medhara TV package names MUST be exactly 10 characters long.

**Why it changed:** The original `package="MedharaTV"` was 9 characters and triggered `[118, -4] "Load archive info fail"` on the TV.

**Why the previous approach failed:** The 9-character name was chosen without knowledge of the `tz pack -b` constraint. The constraint is undocumented.

**Why the current approach is better:** 10 characters (`MedharaTV1`) works reliably. The constraint is now known and documented.

**Confidence Level:** High (confirmed via 8+ systematic install tests with varying lengths; only 10-char names succeeded)

---

### ADR-012: Samsung Certificate Extension as Mandatory Dependency

**Date:** 2026-07-23
**Status:** Accepted (Phase 1 revision)

**Context:** Generic Tizen certificates are rejected by Samsung TVs.

**Decision:** The Samsung Certificate Extension is a mandatory prerequisite. No deployment is attempted without Samsung-issued certificates.

**Why it changed:** Initially attempted deployment with generic Tizen SDK certificates (which work for emulators but not physical Samsung TVs).

**Why the previous approach failed:** Generic Tizen certificates lack the Samsung-specific authority chain required by TV firmware.

**Why the current approach is better:** Samsung VD Author CA + VD DEVELOPER Public CA Class certificates are the minimum required for TV deployment.

**Confidence Level:** Very High (confirmed by successful install of 10+ packages signed with Samsung certs)

---

### ADR-013: TV Status Check Before Every Deployment

**Date:** 2026-07-23
**Status:** Accepted (Phase 1 revision)

**Context:** TV connection drops frequently. Deployments fail silently when the TV is unreachable.

**Decision:** Every deployment MUST begin with `check_tv_status`. If the result is OFF or UNKNOWN, deployment stops.

**Why it changed:** Previously deployed without checking, resulting in wasted cycles on failed push/install attempts.

**Why the previous approach failed:** `tz install` fails with unhelpful "target not found" when the TV is disconnected. The failure is only detected after the push phase.

**Why the current approach is better:** Early detection saves ~10 seconds per failed cycle. Clear status messages tell the user what to do.

**Confidence Level:** Very High (standard industry pattern for device-dependent deployment)

---

### ADR-014: Use `tz` CLI Over Direct `sdb` Commands

**Date:** 2026-07-23
**Status:** Accepted (Phase 1 revision)

**Context:** `sdb shell` produces empty stdout on this TV/firmware combination, making direct SDB commands unreliable for automation.

**Decision:** Use `tz.exe` commands for all deployment operations (pack, install, uninstall, run). Use `sdb` only for `connect`, `devices`, and `push`.

**Why it changed:** Initially attempted to use `sdb shell` for diagnostics and pkgcmd operations.

**Why the previous approach failed:** `sdb shell` stdout is always empty. `sdb pull` always fails.

**Why the current approach is better:** `tz` wraps SDB in a way that works correctly. `tz install/uninstall/run` all function properly.

**Confidence Level:** High (confirmed through dozens of successful `tz` operations)

---

## Deployment Knowledge

### Prerequisites

1. **Samsung TV Developer Mode** enabled:
   - Remote: Home → Apps → Options (gear icon) → Developer Mode → On
   - Enter TV's IP address when prompted

2. **Samsung Certificate Extension** installed in Tizen Studio:
   - Open Tizen Studio → Package Manager → Samsung Certificate Extension → Install
   - Tools → Certificate Manager → Samsung → Create New → Fill in details
   - Create profile: Tools → Certificate Manager → Profiles → Add → Select Samsung certs

3. **SDB connection** established:
   ```powershell
   sdb connect 192.168.0.101
   sdb devices   # verify: should show "device"
   ```

4. **TV configuration** in `tools/tv-config.json`:
   - IP address, port, model, DUID, MAC address
   - Paths to `sdb.exe`, `tz.exe`
   - Certificate profile name

### TV Status Check

Always run before deployment:

```powershell
python tools/check_tv_status.py
# Output: ON / OFF / UNKNOWN
```

Machine-readable:
```powershell
python tools/check_tv_status.py --json
```

### Standard Test Workflow

```
1. python tools/check_tv_status.py
   │
   ├─ ON → continue to step 2
   │
   ├─ OFF → python tools/wake_tv.py   (if WOL supported)
   │        └─ python tools/check_tv_status.py
   │           ├─ ON → continue
   │           └─ OFF → print USER ACTION REQUIRED → STOP
   │
   └─ UNKNOWN → STOP, debug why
```

### Build & Deploy

```powershell
# 1. Build webpack
cd medhara-tv
npm run build

# 2. Create unsigned WGT
#    (use System.IO.Compression.ZipArchive in PowerShell)
#    Files: config.xml, index.html, medhara.min.js, icon.png

# 3. Sign with Samsung certificate
tz pack -t wgt -s MedheraProfile -o output_signed.wgt -b unsigned.wgt

# 4. Install on TV
tz install -p output_signed.wgt -e 192.168.0.101:26101

# 5. Launch
tz run -p MedharaTV1 -e 192.168.0.101:26101
```

### WGT Package Structure

```
output_signed.wgt
├── config.xml              (application manifest)
├── index.html              (entry point)
├── medhara.min.js          (bundled application)
├── icon.png                (app icon)
├── author-signature.xml    (added by tz pack)
└── signature1.xml          (added by tz pack)
```

### Config.xml Requirements

Critical fields for Samsung TV deployment:

| Field | Required | Notes |
|-------|----------|-------|
| `widget id` | Yes | Any unique URL |
| `version` | Yes | Semantic version |
| `viewmodes` | Yes | Use `maximized` (not `fullscreen`) |
| `tizen:application package` | Yes | **Exactly 10 characters** |
| `tizen:application id` | Yes | `{package}.{app_id}` format |
| `tizen:application required_version` | Yes | `2.3` minimum for Tizen 5.5+ |
| `tizen:profile` | Yes | `tv-samsung` |
| `tizen:setting encryption` | Yes | `disable` for development |
| `tizen:privilege` | As needed | Include `tv.log` for debugging |

### Certificate Files

```
C:\Users\<user>\SamsungCertificate\<ProfileName>\
├── author.p12              (Samsung VD Author CA)
├── distributor.p12         (VD DEVELOPER Public CA Class)
├── author-signature.xml    (signature output)
├── signature1.xml          (signature output)
└── profile.xml             (certificate profile)
```

### Common Errors & Recovery

| Error | Code | Cause | Solution |
|-------|------|-------|----------|
| `Check certificate error` | -12 | Wrong/missing certificate | Use Samsung Certificate Extension |
| `Load archive info fail` | -4 | Package name length mismatch | Use 10-char package name |
| `Parsing error` | -19 | Invalid config.xml | Validate XML syntax and encoding |
| `uninstall failed[132]` | 132 | Certificate mismatch on uninstall | Delete from TV app manager |
| `target not found` | - | SDB disconnected | Reconnect: `sdb connect <ip>` |
| `was get app info failed` | - | Trying to uninstall non-existent app | Ignore (install proceeds after) |
| `failed to uninstall` | 1 | Uninstall prerequisite failed | Uninstall old version first |

### SDB Limitations (Specific to this TV/Firmware)

| Operation | Status |
|-----------|--------|
| `sdb connect` | ✅ Works |
| `sdb devices` | ✅ Works |
| `sdb push` | ✅ Works |
| `sdb shell` | ❌ stdout always empty |
| `sdb pull` | ❌ always fails |
| `tz pack` | ✅ Works |
| `tz install` | ✅ Works |
| `tz uninstall` | ✅ Works (if cert matches) |
| `tz run` | ✅ Works |

### TV MAC Address Discovery

```powershell
arp -a 192.168.0.101
# Physical Address: 20-15-de-3d-04-c4
```

Or from TV: Settings → General → Network → Network Status → IP Settings

### Wake-on-LAN Support

**Model: UA43DU7660KLXL (Tizen 8.0)**
- WOL is supported
- Setting: Settings → General → Network → Expert Settings → Power On with Mobile
- MAC: `20:15:de:3d:04:c4`
- Tool: `python tools/wake_tv.py`
- WOL works when TV is in standby (plugged in, not fully off)
- Uses standard magic packet on UDP ports 7 and 9

### Cleanup Protocol

When test apps accumulate on the TV:

1. Try `tz uninstall -p <app_id> -e <tv_ip>:<port>`
2. If error 132: use TV app manager (Home → Apps → find app → hold OK → Delete)
3. If `tz install` fails on uninstall step: uninstall the old version first
4. To uninstall all test packages with a given prefix: iterate through known app_ids

---

## Standard Test Workflow (TASK 4)

This workflow MUST be followed for every deployment that requires hardware validation.

### Pre-Deployment

```python
# In automation scripts or manual execution:

status = check_tv_status()

if status == "ON":
    proceed_with_deployment()

elif status == "OFF":
    if wake_on_lan_supported():
        wake_tv()
        status = check_tv_status()
        if status == "ON":
            proceed_with_deployment()
        else:
            print("=== USER ACTION REQUIRED ===")
            print("The TV is currently unavailable.")
            print("Please turn the television on.")
            print("Then wait.")
            STOP

elif status == "UNKNOWN":
    print("=== CANNOT PROCEED ===")
    print("TV status could not be determined.")
    print("Debug: check network connectivity and SDB.")
    STOP
```

### Deployment Steps

1. `python tools/check_tv_status.py` → must return ON
2. Build: `npm run build`
3. Package: Create unsigned WGT
4. Sign: `tz pack -t wgt -s MedheraProfile -o <signed>.wgt -b <unsigned>.wgt`
5. Install: `tz install -p <signed>.wgt -e <tv>:<port>`
6. Launch: `tz run -p <package_name> -e <tv>:<port>`
7. Verify: Observe app behavior on physical TV

### Post-Deployment

- If install fails: note the error code, check the Common Errors table, fix, and retry
- If install succeeds but app doesn't render: check config.xml values (viewmodes, privileges, profile)
- If app crashes on launch: check JavaScript console via Tizen Studio or sdb dlog
- If SDB drops during deployment: reconnect and retry

### Never Do

- ❌ Skip `check_tv_status` before deploying
- ❌ Assume the TV is connected without verifying
- ❌ Deploy without checking error output
- ❌ Assume desktop browser behavior matches TV behavior
- ❌ Use emulator-only without physical TV validation
- ❌ Mix certificate profiles on the same package name

---

---

## ADR-013: Iterative Development Strategy for Phase 2

**Date:** 2026-07-23
**Status:** Accepted

### Context

Phase 1 completed the foundation (build, sign, deploy, launch). Phase 2 must deliver working functionality. Early attempts during Phase 1 stacked multiple features (WebSocket pairing, screen wake, focus engine, settings, developer mode) without testing each on the physical TV, leading to untested code.

### Decision

All Phase 2 development follows a strict **iterative engineering workflow**:

1. **ONE objective per iteration** — no feature stacking
2. Deploy to physical TV → Test → Analyze → Fix → Document
3. Never move to the next iteration until the current one is confirmed working on real hardware
4. Physical TV is the source of truth — desktop browser behavior is not trusted
5. Each iteration produces a documented report (bug descriptions include Problem, Root Cause, Evidence, Solution, Prevention)
6. After each completed iteration: update MEMORY.md, CHANGELOG.md, SYSTEMARCH.md

### Rationale

- Multiple untested features compound debugging complexity
- TV deployment cycle is slow (~30s per deploy) — debugging stacked features multiplies cycle count
- Physical TV behavior differs from desktop browser (focus, keys, rendering)
- Small, verified increments build reliable foundation for later features

### Rejected Options

- **Feature-branch development**: Still stacks features; delays hardware validation
- **Waterfall (spec → implement → test all at once)**: Too long before first hardware feedback

### Iteration Order (Tentative)

| Iteration | Goal | Dependencies |
|-----------|------|-------------|
| 1 | Remote control functional | None |
| 2 | Cineby loads in iframe | Iteration 1 (navigation to select Cineby) |
| 3 | Cookie persistence | Iteration 2 (can load Cineby) |
| 4 | Session management | Iteration 3 (cookies persist) |
| 5 | Full streaming workflow | Iteration 4 (session works) |

---

## GitHub Repository

- **URL:** https://github.com/SaptodeepSarkar/medhara-tv
- **Note:** The repo name has NO leading dash — it's `medhara-tv`, not `-medhara-tv`
- **Remote:** `origin https://github.com/SaptodeepSarkar/medhara-tv.git`
- **Branch:** `main`
- **Initial commit contents:** 37 files, 18,972 lines (Phase 1 foundation + Phase 2 core services)

---

## Phase 2 Implementation (Legacy — Built Before Iterative Strategy)

**Note:** The Phase 2 code below (focus-engine, storage-service, network-service, app.ts rewrite) was written before the iterative strategy was adopted. These files exist but have NOT been validated on physical TV. They will be re-tested, adjusted, or replaced as part of Iteration 1+.

### Files created (pre-iterative)

| File | Description |
|------|-------------|
| `src/services/storage-service.ts` | Tiered persistent storage: Tizen filesystem → localStorage → in-memory; versioned entries, namespace prefixes, debounced writes |
| `src/services/focus-engine.ts` | TV remote navigation: roving tabindex with pixel-distance heuristic for grid layouts; focus layers (home/settings/developer); auto-detects direction candidates by bounding rect comparison |
| `src/services/network-service.ts` | Connectivity monitoring via browser `online`/`offline` events + polling probe; integrates Tizen SystemInfo API |
| `docs/PHASE2_PLAN.md` | Detailed implementation plan (superseded by iterative strategy) |

### Files modified (pre-iterative)

| File | Changes |
|------|---------|
| `src/core/app.ts` | Fully rewritten — integrates all 3 services; settings view, developer view, focus layers, key handling, toast notifications, shutdown lifecycle |
| `tools/screen_on.py` | Bug fix: `--pair` runs before early `ALREADY_ON` return |

### TypeScript Build Fixes

- Fixed Tizen type conflicts (`globalThis.File` vs `tizen.File`) by using `any` casts for Tizen filesystem operations
- Fixed null safety issue in `app.ts` line 949 (`string | undefined` → `string` via `?? ''`)
- Both `build:dev` and `build:prod` compile with zero errors

---

## Iteration 1 — TV Remote Functional

**Status:** ✅ Complete

**Goal:** Make the Samsung TV remote fully functional. Nothing else. Ignore Cineby, plugins, auth, streaming.

### Result

The remote control test screen was deployed (pid 2476) and confirmed working by the user:
- All key events (Arrow keys, Enter, Back, Exit, Play/Pause, Volume, Channel, Color keys) are detected and shown in the debug panel
- Focus movement works correctly with Arrow keys
- Key registration (29 non-mandatory keys) succeeds via `tizen.tvinputdevice.registerKeyBatch()`
- Clean hand-crafted UI (dark theme, GitHub-style) accepted by user over Stitch-generated UI
- The app "works fine and shows all the data about keys and key press"

### Files Created/Modified

- `src/remote-test.ts` — Remote control test screen (key registration, focus management, debug panel)
- `src/index.ts` — Set to import `./remote-test` during Iteration 1
- `tools/REMOTE_TEST_REPORT.md` — Test results template
- `dist/medhara.min.js` — 8.44KB minimized production bundle (no external dependencies)

---

## Phase 2 Preparation

The following infrastructure is now in place for Phase 2 (superseded — Phase 2 code is complete):

- [x] `tools/check_tv_status.py` — TV availability checker
- [x] `tools/wake_tv.py` — Wake-on-LAN utility
- [x] `tools/tv-config.json` — Centralized TV configuration
- [x] Standard Test Workflow — Documented above
- [x] Package name constraint (10 chars) — Known and documented
- [x] Certificate workflow — Known and documented
- [x] Deployment pipeline — Manual but documented
- [x] Known issues documented — SDB shell, pull limitations
- [x] Recovery procedures — Error 132, connection drops, uninstall failures

---

## Iteration 2 — Cineby Iframe Embedding

**Status:** ⏳ In Progress

**Goal:** Determine if Cineby can load in an iframe on the physical Samsung TV. Check CSP, frame-busting, cookies, and navigation.

### Pre-Research Findings (Web Fetch)

1. **Frame-busting script detected:** Cineby injects `<script>if(window.top!==window.self){window.top.location.href=window.location.href;}</script>` — this prevents iframe embedding by redirecting the parent page
2. **Mitigation strategy:** Use `sandbox` attribute on the iframe WITHOUT `allow-top-navigation`. This prevents the frame-busting script from redirecting the top window
3. **Primary domain:** `https://cineby.ws` (fallbacks: `cineby.to`, `cineby.dev`)
4. **Cineby does NOT require login** — anonymous cookie-based sessions
5. **Existing Cineby plugin** (`src/plugins/cineby/`) already has sandbox-iframe code but was never deployed/tested

### Implementation

Create a minimal test screen (`src/cineby-test.ts`):
- Loads Cineby in an iframe with sandbox attribute
- Debug panel showing: status, domain, sandbox on/off, load time, cookies, focus, key count
- Buttons: Load, Toggle Sandbox, Cycle Domain, Home
- Remote control navigation (arrow keys, Enter, Back)

### Testing

1. Deploy to physical TV
2. Wait for user feedback on:
   - Does Cineby load in the iframe?
   - Does sandbox prevent frame-busting?
   - Are there CSP errors?
   - Are cookies stored?
   - Do links/navigation work?

### Files for Iteration 2

- `src/cineby-test.ts` — Cineby iframe test screen
- `src/index.ts` — Set to import `./cineby-test`
- `dist/medhara.min.js` — 13.2KB production bundle
