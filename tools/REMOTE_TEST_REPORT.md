# Remote Control Test Report — Iteration 1

**Date:** 2026-07-23
**TV Model:** UA43DU7660KLXL (Tizen 8.0)
**Remote Type:** Samsung Smart Remote
**App Version:** 0.2.0 (Remote Test Mode)
**Test Lead:** (awaiting user feedback)

---

## Test Results

| Key | keyCode | Expected Behavior | Actual Behavior | Working? |
|-----|---------|-------------------|-----------------|----------|
| Arrow Up | 38 | Move focus up/previous | | ⬜ |
| Arrow Down | 40 | Move focus down/next | | ⬜ |
| Arrow Left | 37 | Move focus left | | ⬜ |
| Arrow Right | 39 | Move focus right | | ⬜ |
| OK/Enter | 13 | Activate button (green flash) | | ⬜ |
| Back | 10009 | Log "Back pressed" | | ⬜ |
| Exit (Back long-press) | 10182 | Log "Exit pressed" | | ⬜ |
| Media Play/Pause | 10252 | Log to console | | ⬜ |
| Volume Up | 447 | Log to console | | ⬜ |
| Volume Down | 448 | Log to console | | ⬜ |
| Channel Up | 427 | Log to console | | ⬜ |
| Channel Down | 428 | Log to console | | ⬜ |
| Menu | 18 | Log to console | | ⬜ |
| Info | 457 | Log to console | | ⬜ |
| Search | 10225 | Log to console | | ⬜ |

---

## Debug Information

- **Registered Keys:** (fill after test)
- **Registration Errors:** (fill after test)
- **event.key values observed:** (fill after test — what does `event.key` return for each key?)

---

## Focus Movement

| Action | Expected | Actual |
|--------|----------|--------|
| Initial focus on Button 1 | Yes | |
| Arrow Right from Button 1 → Button 2 | Yes | |
| Arrow Right from Button 2 → Button 3 | Yes | |
| Arrow Right from Button 3 → Button 4 | Yes | |
| Arrow Right from Button 4 → wraps to Button 1 | Yes | |
| Arrow Left from Button 1 → wraps to Button 4 | Yes | |
| OK on Button 3 → green flash | Yes | |
| Visual focus indicator visible? | Blue glow border | |

---

## Key Registration

| Key Name | Registration Successful? |
|----------|------------------------|
| Exit | |
| MediaPlayPause | |
| MediaPlay | |
| MediaPause | |
| MediaStop | |
| MediaRewind | |
| MediaFastForward | |
| MediaTrackPrevious | |
| MediaTrackNext | |
| MediaRecord | |
| VolumeUp | |
| VolumeDown | |
| VolumeMute | |
| ChannelUp | |
| ChannelDown | |
| ChannelList | |
| PreviousChannel | |
| ColorF0Red | |
| ColorF1Green | |
| ColorF2Yellow | |
| ColorF3Blue | |
| Menu | |
| Tools | |
| Info | |
| Source | |
| Caption | |
| Search | |
| Guide | |
| PictureSize | |
| Extra | |

---

## Observations

(Add any unexpected behavior here)

---

## Samsung API Usage

- Privilege: `http://tizen.org/privilege/tv.inputdevice` — **in config.xml**
- Key registration: `tizen.tvinputdevice.registerKey()` / `registerKeyBatch()`
- Key detection: `event.keyCode` (per Samsung docs)
- Mandatory keys (no registration needed): Arrow keys, Enter, Back

---

## Lessons Learned

(To be filled after test)
