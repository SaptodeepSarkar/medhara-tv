#!/usr/bin/env python3
"""
Medhara TV — Screen Wake Utility

When the Samsung TV is powered but the screen is off (standby),
this script wakes it by sending a KEY_POWER command via the
Samsung TV WebSocket remote control API.

Pairing (first-time setup with screen on):
    1. Ensure TV screen is ON and on the Home screen.
    2. Run: python screen_on.py --pair
    3. A PIN will appear on the TV screen.
    4. The script will prompt you to enter the PIN.
    5. Token is saved for future use.

Subsequent usage:
    python screen_on.py
    (uses saved token, no user interaction needed)

Output:
    SCREEN_ON  — Screen was turned on successfully
    ALREADY_ON — Screen was already on
    FAIL       — Could not wake screen
    NO_TOKEN   — No saved token; run --pair first

Exit codes:
    0  — Screen on or already on
    1  — Failed
    2  — Needs pairing
"""

from __future__ import annotations

import json
import subprocess
import sys
import time
from pathlib import Path

from tv_api import RemoteControlAuth, get_power_state, send_key

# ---------------------------------------------------------------------------
# Config
# ---------------------------------------------------------------------------

CONFIG_FILE = Path(__file__).resolve().parent / "tv-config.json"


def load_config() -> dict:
    if CONFIG_FILE.exists():
        try:
            return json.loads(CONFIG_FILE.read_text(encoding="utf-8"))
        except (json.JSONDecodeError, OSError):
            pass
    return {"tv": {"ip": "192.168.0.101", "port": "26101"}}


def find_tz() -> str:
    candidates = [
        r"C:\Users\Saptodeep\.tizen-extension-platform\server\sdktools\data\tools\tizen-core\tz.exe",
        r"C:\tizen-studio\tools\tizen\tz.exe",
        r"C:\Program Files\Samsung\Tizen\tools\tizen\tz.exe",
    ]
    for p in candidates:
        if Path(p).exists():
            return p
    return ""  # tz not required for screen_on


# ---------------------------------------------------------------------------
# WOL fallback
# ---------------------------------------------------------------------------

def send_wol(mac: str) -> bool:
    """Send WOL magic packet as a fallback wake mechanism."""
    import socket

    try:
        mac_bytes = bytes.fromhex(mac.replace(":", "").replace("-", ""))
        if len(mac_bytes) != 6:
            return False
        magic = b"\xff" * 6 + mac_bytes * 16
        for port in (7, 9):
            sock = socket.socket(socket.AF_INET, socket.SOCK_DGRAM)
            sock.setsockopt(socket.SOL_SOCKET, socket.SO_BROADCAST, 1)
            sock.sendto(magic, ("255.255.255.255", port))
            sock.close()
        return True
    except Exception:
        return False


# ---------------------------------------------------------------------------
# Main
# ---------------------------------------------------------------------------

def main() -> int:
    use_json = "--json" in sys.argv

    # --- Mode: Pairing (--pair flag) ---
    # Check BEFORE state check so --pair works even when screen is on
    if "--pair" in sys.argv:
        print("Pairing mode: Connecting to TV...")
        print("  (TV screen must be ON and on the Home screen.)")
        auth = RemoteControlAuth()
        if not auth.connect():
            print("  Failed: Could not establish WebSocket connection.")
            state = get_power_state()
            if state == "standby":
                print("  TV is in standby (screen off). Press power on remote to turn on.")
                print("  Then run --pair again.")
            elif state == "off":
                print("  TV is off. Turn it on and try again.")
            else:
                print("  Check TV is on and on the Home screen, then try again.")
            return 1

        if not auth.needs_pairing:
            print("  Already paired! Token is saved and working.")
            return 0

        print()
        print("  A PIN should appear on your TV screen.")
        pin = input("  Enter the PIN displayed on TV: ").strip()
        if auth.pair(pin):
            if use_json:
                print(json.dumps({"status": "PAIRED", "message": "Token saved."}))
            else:
                print("PAIRED")
            return 0
        else:
            print("  Pairing failed. Check the PIN and try again.")
            return 1

    # --- Normal (no --pair): Check state and optionally wake screen ---
    state = get_power_state()
    if state == "on":
        if use_json:
            print(json.dumps({"status": "ALREADY_ON", "message": "Screen is already on."}))
        else:
            print("ALREADY_ON")
        return 0

    # --- Wake screen ---
    if use_json:
        result = {"status": "UNKNOWN", "message": ""}

    # Method 1: WebSocket remote control
    auth = RemoteControlAuth()
    ws_ok = auth.connect()

    if ws_ok and auth.connected and not auth.needs_pairing:
        if not use_json:
            print("Sending KEY_POWER to wake screen...")
        auth.send_key("KEY_POWER")
        auth.close()
        time.sleep(3)

        # Check if screen woke up
        state = get_power_state()
        if state == "on":
            if use_json:
                result = {"status": "SCREEN_ON", "method": "websocket"}
            else:
                print("SCREEN_ON")
            return 0

    elif auth.needs_pairing:
        if use_json:
            result = {"status": "NEEDS_PAIRING", "message": "Run with --pair to complete setup."}
            print(json.dumps(result))
        else:
            print("NEEDS_PAIRING")
            print("Run: python screen_on.py --pair")
            print("(Requires TV screen to be ON for first-time setup.)")
        return 2

    # Method 2: WOL fallback
    if not use_json:
        print("WS failed, trying WOL fallback...")
    cfg = load_config()
    mac = cfg.get("tv", {}).get("mac", "")
    if mac and send_wol(mac):
        time.sleep(5)
        state = get_power_state()
        if state == "on":
            if use_json:
                result = {"status": "SCREEN_ON", "method": "wol"}
            else:
                print("SCREEN_ON")
            return 0

    # Failed
    if use_json:
        result = {
            "status": "FAIL",
            "message": "Could not wake screen. Try pressing the power button on the remote.",
        }
        print(json.dumps(result))
    else:
        print("FAIL")
        print("Could not wake screen.")
        print("Press the power button on the TV remote to wake it.")
    return 1


if __name__ == "__main__":
    sys.exit(main())
