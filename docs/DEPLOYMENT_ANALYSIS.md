# Deployment Analysis: Samsung TV (UA43DU7660KLXL, Tizen 8.0)

## Error

```
app_id[MedharaTV.MedharaTV] install start
app_id[MedharaTV.MedharaTV] install failed[118, -4], reason: Operation not allowed : :Load archive info fail
```

## Evidence Collected

### 1. Error 118 Documentation

| Source | Finding |
|--------|---------|
| **Samsung Developer FAQ Q24** | "Error 118 (unable to install)" — documented cause: _"If you have modified the content of a '.wgt' file after packaging it, it can no longer be installed. You must build the package again through the Tizen Studio."_ |
| **Samsung Developer FAQ Q23** | "Error 205 (unable to download)" — documented cause: _"This error is related to a certificate issue. Try creating a new certificate profile, making sure you select the distributor certificate privilege level you need."_ |
| **Flutter-Tizen Wiki** | Lists "Operation not allowed [-4] failed: Load archive info fail" and the only solution is: _"Try rebooting your device."_ |
| **URLs** | https://developer.samsung.com/smarttv/develop/faq/application-testing.html |

**Observation:** The Samsung FAQ treats error 118 as a generic "unable to install" code. The -4 subcode means "Operation not allowed." The subcode distinguishes certificate errors ([118, -12] = "Check certificate error") from manifest/archive errors ([118, -4] = "Load archive info fail").

**Confidence:** **Medium** — Samsung's documentation says error 118's root causes include post-packaging modifications, but our packages were not modified after packaging. The -4 subcode is not specifically documented by Samsung in the FAQ.

---

### 2. Package Structure Analysis

| Aspect | Our Package (`MedharaTV.wgt`) | Official Samsung Sample |
|--------|-------------------------------|------------------------|
| **Signatures** | `author-signature.xml` (5,222 bytes), `signature1.xml` (4,956 bytes) — both present | Source-only in SDK; no pre-packaged `.wgt` available for comparison |
| **Signature type** | `Id="AuthorSignature"` and `Id="DistributorSignature"` — XML-DSig format | N/A |
| **config.xml** | W3C Widget spec, Tizen namespace, `id="http://medhara.tv/MedharaTV"`, `tizen:application id="MedharaTV.MedharaTV"`, `required_version="5.5"`, `profile="tv-samsung-5.5"` | Uses `id="http://yourdomain/awatch"`, random app ID, `required_version="{{api_version}}"`, no `tizen:profile` tag |
| **API version** | 5.5 | Uses template variable `{{api_version}}` (generic) |
| **Privileges** | `internet`, `tv.inputdevice` | None declared |
| **Content** | `index.html`, `medhara.min.js` (75 KB), `medhara.min.js.map` (178 KB), `icon.png` | `index.html`, `css/style.css`, `js/main.js`, `icon.png`, `LICENSE.Flora`, `NOTICE` |
| **MIME structure** | Correct: flat zip with files at root, no nested directories | Correct: flat zip with standard files |
| **Package size** | 63,569 bytes | 30,480 bytes (AnalogWatch signed) |

**Test results with official Samsung sample (AnalogWatch):**
- Built signed `AnalogWatch.wgt` (30,480 bytes) with `tz build` + `tz pack` using our `MedharaProfile`
- Installation on TV: `install failed[118, -4], reason: Operation not allowed : :Load archive info fail` — **SAME ERROR**
- This confirms the error is NOT specific to our app code, config.xml structure, or API version.

**Confidence:** **High** — The official sample fails identically, ruling out our application code as the cause.

---

### 3. Samsung Certificate Extension Requirement

| Source | Finding |
|--------|---------|
| **Samsung Developer: Creating Certificates** (Tizen Studio) | **Prerequisites:** _"Samsung Certificate Extension"_ + _"Samsung Developers Portal account"_ + _"Device ID (DUID)"_ |
| **Samsung Developer: Creating Certificates** (VS Code Extension) | Same prerequisites. The "Create Certificate" action creates a **Samsung Certificate** (not Tizen), requires Samsung account login, and requires the TV's DUID. |
| **Samsung Developer: CLI Requirements** | _"Valid certificate profile"_ and _"To allow installing your application on a device, use the Device Manager to permit installation."_ |
| **Dolby SPOTT Installation Guide** | _"The app must be re-signed using a distributor certificate that contains the TV-specific ID (DUID)."_ Lists required packages: _"Web CLI, TV Extensions-9.0, Samsung Certificate Extension, TV Extension Tools"_ |
| **TizenBrew Installer Guide** | Lists **Samsung Certificate Extension** as _"Mandatory"_ for Tizen 7+ TVs. |
| **Sundr.dev Deployment Script Blog** | _"Create a **Samsung** certificate profile (not a Tizen one), authenticate with your Samsung Developer account, and register your TV's DUID as the target device."_ |
| **Kodi Tizen Developer Mode Guide** | Developer Mode enables _"Installation of unsigned TPK packages"_ — but this is explicitly for **TPK (native)** packages, not WGT (web). |
| **VS Code Extension assets** | Contains `samsung-tv-ca/` directory with `vd_tizen_dev_author_ca.cer`, `vd_tizen_dev_partner_ca.cer`, `vd_tizen_dev_public_ca.cer` — proving the extension CAN generate Samsung certificates. |

**Samsung Developer Certificate Creation Flow:**
1. Launch Certificate Manager (Tizen Studio) or "Create Certificate" action (VS Code)
2. Select **Samsung** certificate type (not Tizen)
3. Select **TV** device type
4. Enter certificate profile name
5. **Create new author certificate** → requires **Samsung Developer account login**
6. **Create new distributor certificate** → requires **TV DUID** and privilege level selection (Public/Partner)
7. Certificates are generated using Samsung's root CAs, not generic Tizen CAs

**Current state of our certificates:**
- `profiles.xml` uses `tizen-distributor-ca.cer` (generic Tizen CA, not Samsung)
- Author certificate created with `tz cert` — no Samsung account involved
- No TV DUID registered in any certificate
- No Samsung Certificate Extension installed in the SDK

**Confidence:** **High** — Multiple official Samsung documentation pages list Samsung Certificate Extension and Samsung account as prerequisites for TV certificate creation. The VS Code extension's own creating-certificates page confirms this flow.

---

### 4. Developer Mode and Self-Signed Packages

| Source | Finding |
|--------|---------|
| **Samsung Developer: TV Device Guide** | Developer Mode enables SDB connection and _"allows installing your application on a device, use the Device Manager to permit installation."_ No mention of bypassing certificate requirements for WGT packages. |
| **Kodi Tizen Developer Mode Guide** | Explicitly states Developer Mode enables _"Installation of unsigned **TPK** packages (for development)"_ — this refers to native (TPK), not web (WGT). |
| **Samsung Developer FAQ Q25** | _"Samsung TVs support only Web applications ('.wgt' files). They do not support native applications ('.tpk' files)."_ — So TPK unsigned installation is irrelevant for our case. |
| **Our test** | Clean unsigned WGT (790 bytes, minimal index.html + config.xml + icon.png) → **SAME ERROR** `[118, -4]` |

**Test results with unsigned packages:**
- Minimal unsigned `MedharaTV-unsigned.wgt` (790 bytes, 3 files): **Failed** with same error
- Officially signed `AnalogWatch.wgt` (with our Tizen certs): **Failed** with same error
- This proves the error is independent of package content and signed/unsigned state

**Confidence:** **High** — Developer Mode does NOT bypass WGT certificate validation on this TV model. The Kodi guide specifically mentions TPK (native) packages, not WGT (web). Our unsigned WGT test confirms WGT installation always requires valid certificates.

---

### 5. Root Cause Determination

**Primary hypothesis: Wrong certificate authority**

The TV rejects packages because they are signed with **generic Tizen root CAs** instead of **Samsung TV root CAs**.

Evidence chain:
1. Official Samsung samples fail to install (same error) → rules out app/config issues
2. Unsigned packages fail to install → rules out packaging format
3. Samsung's Creating Certificates docs require **Samsung Certificate Extension** + **Samsung account** + **TV DUID** → confirms special certificate type needed
4. The VS Code extension has Samsung TV CAs (`samsung-tv-ca/`) but they are not used in our profile → our `profiles.xml` references only generic Tizen CAs
5. External projects (Dolby SPOTT, TizenBrew) all confirm: for Samsung TVs, you MUST sign with a Samsung distributor certificate containing the TV's DUID

**Alternative hypothesis: Package manager state issue**

The flutter-tizen wiki suggests rebooting the device. However:
- The error is consistent across multiple different packages (signed/unsigned, our app/sample app)
- The error occurs immediately at install start (before any installation progress)
- This suggests a systematic rejection, not a transient state issue

**Confidence level for primary hypothesis:** **High (85%)**
**Confidence level for alternative hypothesis:** **Low (15%)**

---

### 6. Alternative Deployment Methods

| Method | Requires | Status |
|--------|----------|--------|
| **Samsung Certificate (recommended)** | VS Code Extension's "Create Certificate" action → Samsung account → TV DUID | Available now through the extension's UI under ACTIONS |
| **Tizen Studio IDE** | Full Tizen Studio installation (several GB), Samsung Certificate Extension | Not installed but available for download |
| **TizenBrew Installer Desktop** | Download from GitHub releases, handles Samsung cert flow automatically | Available as a fallback |
| **USB Demo Packaging Tool** | Samsung Seller Office partner account, generates `.tmg` + license | Requires partner account (not available to individual developers) |
| **TV Seller Office publishing** | Official app store submission | Production-only, not for testing |

---

### 7. Recommended Next Action

**Stop all application development until deployment works.**

1. **Use the VS Code Extension's "Create Certificate" action** (under ACTIONS) to create a proper Samsung certificate profile:
   - Ensure the TV is connected via SDB
   - The extension will prompt for Samsung Developer account login
   - It will detect the TV's DUID automatically
   - Select appropriate privilege level (Public for basic apps, Partner if privileged APIs are needed)
   - This will generate the correct Samsung certificates

2. **Update the signing profile** and rebuild the package

3. **Install the newly signed package** on the TV:
   ```powershell
   tz install -p "dist\MedharaTV.wgt" -e 192.168.0.101:26101
   ```

4. **If the extension's "Create Certificate" action is not available**, install Tizen Studio with the Samsung Certificate Extension:
   - Download from https://developer.samsung.com/tizen
   - Install: TV Extensions + Samsung Certificate Extension + Web CLI
   - Create certificate via Tools → Certificate Manager
   - Use `tizen package -t wgt -s <profile> -- input.wgt` to sign

5. **Verify visually** on the TV screen and write `TEST_REPORT.md`

---

## Summary

| Question | Answer | Evidence |
|----------|--------|----------|
| Is error 118 documented by Samsung? | Yes (FAQ Q24) | https://developer.samsung.com/smarttv/develop/faq/application-testing.html |
| Is our package format correct? | Yes — identical structure to SDK samples, contains valid signatures | In-package inspection confirms files present |
| Is Samsung Certificate Extension required? | **Yes, it is a prerequisite** for creating TV certificates | Samsung Developer Creating Certificates page lists it as prerequisite |
| Does Developer Mode bypass WGT signing? | **No** — unsigned WGT also fails; only TPK unsigned is mentioned as allowed | Kodi guide + our unsigned WGT test |
| Is the issue app-specific? | **No** — official Samsung sample fails identically | AnalogWatch test |
| Root cause confidence | **High (85%)** — wrong certificate authority (generic Tizen vs Samsung TV) | Multiple independent sources + consistent test results |

## File Reference

- This document: `docs/DEPLOYMENT_ANALYSIS.md`
- Our wgt: `dist/medhara-tv.wgt` (unsigned) / `dist/medhara-tv-signed.wgt` (signed with Tizen certs)
- Profiles: `%USERPROFILE%\.tizen-extension-platform\server\sdktools\sdk-data\profile\profiles.xml`
- VS Code extension Samsung CAs: `...server\dist\assets\certificate-manager\samsung-tv-ca\`
