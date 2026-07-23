#!/usr/bin/env python3
"""
Medhara TV — Shared Samsung TV API Module

Provides functions for interacting with the Samsung TV API:
- Checking power state via REST API (port 8001)
- Sending remote control commands via WebSocket API (port 8002, WSS)
- Token-based authentication (saved between sessions)

Usage (from other scripts):
    from tv_api import get_power_state, send_key, RemoteControlAuth
"""

from __future__ import annotations

import base64
import json
import os
import ssl
import time
from pathlib import Path
from typing import Optional

import websocket

# ---------------------------------------------------------------------------
# Config
# ---------------------------------------------------------------------------

CONFIG_FILE = Path(__file__).resolve().parent / "tv-config.json"
TOKEN_FILE = Path(__file__).resolve().parent / ".tv_token.json"

TV_IP = "192.168.0.101"
TV_PORT = 26101
API_PORT = 8001
WS_PORT = 8002
APP_NAME = "MedharaTV"


def load_config() -> dict:
    if CONFIG_FILE.exists():
        try:
            return json.loads(CONFIG_FILE.read_text(encoding="utf-8"))
        except (json.JSONDecodeError, OSError):
            pass
    return {"tv": {"ip": TV_IP, "port": str(TV_PORT)}}


def _get_ip() -> str:
    cfg = load_config()
    return cfg.get("tv", {}).get("ip", TV_IP)


def _load_token() -> Optional[str]:
    """Load saved authentication token."""
    if TOKEN_FILE.exists():
        try:
            data = json.loads(TOKEN_FILE.read_text(encoding="utf-8"))
            return data.get("token")
        except (json.JSONDecodeError, OSError):
            pass
    return None


def _save_token(token: str) -> None:
    """Save authentication token for future sessions."""
    TOKEN_FILE.write_text(
        json.dumps({"token": token, "ip": _get_ip(), "saved_at": time.time()}),
        encoding="utf-8",
    )


# ---------------------------------------------------------------------------
# Power State Detection
# ---------------------------------------------------------------------------

def get_power_state() -> str:
    """
    Query the TV's REST API for current power state.

    Returns one of:
        "on"       — Screen is on, TV is fully active
        "standby"  — TV is powered but screen is off (system running)
        "off"      — TV does not respond (off or unreachable)
        "unknown"  — API responded but state unrecognized
    """
    import urllib.request

    ip = _get_ip()
    try:
        req = urllib.request.Request(
            f"http://{ip}:{API_PORT}/api/v2/",
            method="GET",
            headers={"Accept": "application/json"},
        )
        with urllib.request.urlopen(req, timeout=5) as resp:
            data = json.loads(resp.read().decode("utf-8"))
            power = data.get("device", {}).get("PowerState", "").lower()
            if power == "on":
                return "on"
            elif power == "standby":
                return "standby"
            else:
                return f"unknown:{power}"
    except (urllib.error.URLError, urllib.error.HTTPError, OSError, json.JSONDecodeError):
        return "off"


# ---------------------------------------------------------------------------
# Remote Control (WebSocket API)
# ---------------------------------------------------------------------------

class RemoteControlAuth:
    """
    Manages WebSocket authentication for Samsung TV remote control.

    First-time setup (requires screen):
        1. auth = RemoteControlAuth()
        2. auth.connect()
        3. Check auth.needs_pairing — if True, a PIN is displayed on the TV
        4. auth.pair(pin) — send the PIN the user sees on TV
        5. Token is saved automatically for future use

    Subsequent usage:
        1. auth = RemoteControlAuth()
        2. auth.connect()
        3. If auth.connected — ready to send commands
    """

    def __init__(self):
        self.ip = _get_ip()
        self.ws: Optional[websocket.WebSocket] = None
        self.connected = False
        self.needs_pairing = False
        self.pin_dialog = False
        self._saved_token = _load_token()

    def connect(self) -> bool:
        """Establish WebSocket connection and authenticate."""
        if self.ws:
            return True

        uri = (
            f"wss://{self.ip}:{WS_PORT}/api/v2/channels/samsung.remote.control"
            f"?name={base64.b64encode(APP_NAME.encode()).decode()}"
        )

        try:
            ws = websocket.create_connection(
                uri,
                timeout=15,
                sslopt={"cert_reqs": ssl.CERT_NONE, "check_hostname": False},
            )
            ws.settimeout(10)
        except Exception as e:
            print(f"  [WS] Connection failed: {e}")
            return False

        self.ws = ws

        # Send connect message
        connect_msg = json.dumps({
            "method": "ms.channel.connect",
            "params": {"name": APP_NAME},
        })
        ws.send(connect_msg)
        time.sleep(1)

        # Read responses
        token = None
        for _ in range(6):
            try:
                resp = ws.recv()
                data = json.loads(resp)
            except (websocket.WebSocketTimeoutException, json.JSONDecodeError):
                break
            except Exception:
                break

            event = data.get("event", data.get("data", {}).get("event", ""))

            if event == "ms.channel.connect":
                token = data.get("data", {}).get("token")
                self.connected = True
                break

            elif "ms.channel.authorized" in event or event == "ms.channel.authorized":
                self.connected = True
                break

            elif event == "ms.channel.unauthorized":
                # Try using saved token
                if self._saved_token:
                    auth_msg = json.dumps({
                        "method": "ms.channel.connect",
                        "params": {"name": APP_NAME, "token": self._saved_token},
                    })
                    ws.send(auth_msg)
                    time.sleep(1)
                else:
                    self.needs_pairing = True
                    # Send empty token to trigger PIN dialog
                    ws.send(json.dumps({
                        "method": "ms.channel.connect",
                        "params": {"name": APP_NAME, "token": ""},
                    }))
                    time.sleep(1)

            elif event == "_pedialog":
                # PIN dialog is active — TV is waiting for PIN
                self.pin_dialog = True
                self.needs_pairing = True

            elif event == "ms.error":
                msg = data.get("data", {}).get("message", "")
                if "No Authorized" in msg and not self._saved_token:
                    self.needs_pairing = True

        if token:
            _save_token(token)
            self.connected = True

        return self.connected

    def send_key(self, key: str = "KEY_POWER") -> bool:
        """Send a remote control key command."""
        if not self.ws or not self.connected:
            if not self.connect():
                return False

        msg = json.dumps({
            "method": "ms.remote.control",
            "params": {
                "Cmd": "Click",
                "DataOfCmd": key,
                "Option": "false",
                "TypeOfRemote": "SendRemoteKey",
            },
        })
        try:
            self.ws.send(msg)
            return True
        except Exception:
            return False

    def pair(self, pin: str) -> bool:
        """Send PIN displayed on TV to complete pairing."""
        if not self.ws:
            return False
        try:
            self.ws.send(pin)
            time.sleep(2)
            # Try to read authorization response
            for _ in range(3):
                try:
                    resp = self.ws.recv()
                    data = json.loads(resp)
                    if data.get("event") == "ms.channel.authorized":
                        token = data.get("data", {}).get("token")
                        if token:
                            _save_token(token)
                        self.connected = True
                        self.needs_pairing = False
                        return True
                except (websocket.WebSocketTimeoutException, json.JSONDecodeError):
                    pass
                time.sleep(1)
            return False
        except Exception:
            return False

    def close(self):
        if self.ws:
            try:
                self.ws.close()
            except Exception:
                pass
            self.ws = None
            self.connected = False


def send_key(key: str = "KEY_POWER") -> bool:
    """Convenience: connect and send a key command."""
    auth = RemoteControlAuth()
    if auth.connect():
        return auth.send_key(key)
    return False


# ---------------------------------------------------------------------------
# Self-test
# ---------------------------------------------------------------------------

if __name__ == "__main__":
    print("TV Power State Check")
    print("-" * 40)
    state = get_power_state()
    print(f"  PowerState: {state.upper()}")

    if state == "on":
        print()
        print("TV screen is ON. Testing remote control...")
        auth = RemoteControlAuth()
        if auth.connect():
            if auth.needs_pairing:
                print("  ! Needs pairing. Check TV screen for PIN.")
                print("  ! Run: tv_api.py --pair <PIN>")
            else:
                print("  Remote control: CONNECTED")
                print("  Sending KEY_POWER to toggle screen...")
                if auth.send_key("KEY_POWER"):
                    print("  KEY_POWER sent.")
                auth.close()
        else:
            print("  Remote control: FAILED")
    elif state == "standby":
        print()
        print("Screen is OFF. Use screen_on.py to wake it.")
    elif state == "off":
        print()
        print("TV is OFF or unreachable.")
