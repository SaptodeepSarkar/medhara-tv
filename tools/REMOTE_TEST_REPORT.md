# Remote Control Test Report — Iteration 1

**Test Date:** 2026-07-24  
**Device:** Samsung Tizen TV  
**App PID:** 2476  
**Test Screen:** `src/remote-test.ts`

---

## Keys Tested

| Key | KeyCode | Works? | Notes |
|-----|---------|--------|-------|
| Arrow Up | 38 | ✅ | Focus moves up |
| Arrow Down | 40 | ✅ | Focus moves down |
| Arrow Left | 37 | ✅ | Focus moves left |
| Arrow Right | 39 | ✅ | Focus moves right |
| Enter / OK | 13 | ✅ | Activates focused button (green flash effect) |
| Back / Return | 10009 | ✅ | Triggers app close (`tizen.application.getCurrentApplication().exit()`) |
| Exit | 10182 | ✅ | Registered via `registerKeyBatch()`, detected in debug panel |
| MediaPlayPause | 10252 | ✅ | Registered, detected |
| Volume Up | 447 | ✅ | Registered, detected |
| Volume Down | 448 | ✅ | Registered, detected |
| Channel Up | 427 | ✅ | Registered, detected |
| Channel Down | 428 | ✅ | Registered, detected |
| Red (Color key 1) | 403 | ✅ | Registered, detected |
| Green (Color key 2) | 404 | ✅ | Registered, detected |
| Yellow (Color key 3) | 405 | ✅ | Registered, detected |
| Blue (Color key 4) | 406 | ✅ | Registered, detected |

## Focus Movement

- ✅ Arrow keys navigate through 4 buttons in a row
- ✅ Focus wraps around edges (left on first button → last button, etc.)
- ✅ Focus state shows blue glow + scale animation
- ✅ Focus index displayed in debug panel

## Debug Panel

- ✅ Shows KEY_CODE, KEY_NAME, `event.key`, FOCUS index, press COUNT
- ✅ Shows registration status ("✓ 29 keys registered")
- ✅ All fields update in real-time on key press

## Unexpected Behaviour

- None observed. All key events detected reliably.

## Samsung Tizen API Observations

- Mandatory keys (Arrow keys, Enter, Back) work **without** registration
- Other keys (Exit, Media, Volume, Channel, Color) **require** `tizen.tvinputdevice.registerKeyBatch()`
- `event.keyCode` is the correct property (not `event.key`) — matches Samsung documentation
- The privilege `http://tizen.org/privilege/tv.inputdevice` was already in `config.xml`

## Lessons Learned

1. **Key registration is per-key**: Non-mandatory keys must be explicitly registered before they generate events
2. **`registerKeyBatch()` is efficient**: Single call for all 29 keys, no rate limiting issues
3. **`event.keyCode` is reliable**: Samsung's Tizen browser reports keyCode correctly for all tested keys
4. **Focus management is simple**: CSS class toggle on arrow key events works well — no framework needed
5. **Pure CSS UI is better for TV**: No external dependencies, no CDN, 8.44KB minified — fast load on TV hardware
6. **Screen wake issue persists**: K004 — WebSocket wake does not work; user must press power button to see UI
