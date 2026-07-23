#!/usr/bin/env python3
"""
Medhara TV — TV Status Checker

Determines whether the Samsung TV is on, in standby, off, or unknown.

Output (stdout only):
    ON       — Screen is lit, TV fully active, SDB connected
    STANDBY  — TV system is powered but screen is off (needs wake)
    OFF      — TV does not respond (off, unreachable, or deep sleep)
    UNKNOWN  — Status could not be determined

Exit codes:
    0  — ON
    1  — OFF
    2  — UNKNOWN
    3  — STANDBY

Usage:
    python check_tv_status.py
    python check_tv_status.py --json   (machine-readable JSON output)
"""

from __future__ import annotations

import json
import subprocess
import sys
import time
from pathlib import Path

# ---------------------------------------------------------------------------
# Config
# ---------------------------------------------------------------------------

CONFIG_FILE = Path(__file__).resolve().parent / "tv-config.json"

DEFAULTS = {
    "tv": {
        "ip": "192.168.0.101",
        "port": "26101",
        "sdb_path": "",
    }
}


def load_config() -> dict:
    if CONFIG_FILE.exists():
        try:
            return json.loads(CONFIG_FILE.read_text(encoding="utf-8"))
        except (json.JSONDecodeError, OSError):
            pass
    return dict(DEFAULTS)


def find_sdb() -> str:
    candidates = [
        r"C:\Users\Saptodeep\.tizen-extension-platform\server\sdktools\data\tools\sdb.exe",
        r"C:\tizen-studio\tools\sdb.exe",
        r"C:\Program Files\Samsung\Tizen\tools\sdb.exe",
    ]
    for p in candidates:
        if Path(p).exists():
            return p
    try:
        result = subprocess.run(["where", "sdb"], capture_output=True, text=True, timeout=10)
        if result.returncode == 0 and result.stdout.strip():
            return result.stdout.strip().splitlines()[0]
    except Exception:
        pass
    return "sdb"


def check_ping(ip: str, timeout_sec: int = 5) -> bool:
    try:
        cmd = ["ping", "-n", "1", "-w", str(timeout_sec * 1000), ip]
        result = subprocess.run(cmd, capture_output=True, text=True, timeout=timeout_sec + 2)
        return result.returncode == 0
    except (subprocess.TimeoutExpired, Exception):
        return False


def check_sdb_connected(sdb_path: str, ip: str, port: str) -> bool:
    try:
        result = subprocess.run(
            [sdb_path, "devices"], capture_output=True, text=True, timeout=15,
        )
        if result.returncode != 0:
            return False
        marker = f"{ip}:{port}"
        for line in result.stdout.splitlines():
            if marker in line and "device" in line:
                return True
        return False
    except Exception:
        return False


def check_sdb_connect(sdb_path: str, ip: str, port: str) -> bool:
    try:
        target = f"{ip}:{port}"
        result = subprocess.run(
            [sdb_path, "connect", target], capture_output=True, text=True, timeout=15,
        )
        return result.returncode == 0
    except Exception:
        return False


def check_power_state(ip: str) -> str | None:
    """
    Query the Samsung TV REST API for power state.
    Returns: "on", "standby", "off", or None if unknown.
    """
    import urllib.request

    try:
        req = urllib.request.Request(
            f"http://{ip}:8001/api/v2/",
            method="GET",
            headers={"Accept": "application/json"},
        )
        with urllib.request.urlopen(req, timeout=5) as resp:
            data = json.loads(resp.read().decode("utf-8"))
            return data.get("device", {}).get("PowerState", "").lower() or None
    except Exception:
        return None


# ---------------------------------------------------------------------------
# Main
# ---------------------------------------------------------------------------

def main() -> int:
    cfg = load_config()
    tv = cfg.get("tv", DEFAULTS["tv"])
    ip = tv.get("ip", DEFAULTS["tv"]["ip"])
    port = tv.get("port", DEFAULTS["tv"]["port"])
    sdb_path = tv.get("sdb_path") or find_sdb()

    use_json = "--json" in sys.argv

    # --- Step 1: Network check ---
    ping_ok = check_ping(ip)

    # --- Step 2: SDB check ---
    sdb_ok = check_sdb_connected(sdb_path, ip, port)
    if not sdb_ok and ping_ok:
        sdb_ok = check_sdb_connect(sdb_path, ip, port)
        if sdb_ok:
            time.sleep(1)
            sdb_ok = check_sdb_connected(sdb_path, ip, port)

    # --- Step 3: Power state from Samsung API ---
    power_state = check_power_state(ip)

    # --- Determine status ---
    # Priority: API power state > SDB + ping heuristics
    if power_state == "on":
        status = "ON"
        exit_code = 0
    elif power_state == "standby":
        status = "STANDBY"
        exit_code = 3
    elif power_state == "off":
        status = "OFF"
        exit_code = 1
    elif ping_ok and sdb_ok:
        # TV responds but API didn't give power state — assume ON
        status = "ON"
        exit_code = 0
    elif ping_ok and not sdb_ok:
        # Ping works but no SDB — TV may be on but SDB service down
        status = "UNKNOWN"
        exit_code = 2
    else:
        status = "OFF"
        exit_code = 1

    # --- Output ---
    if use_json:
        output = {
            "status": status,
            "exit_code": exit_code,
            "checks": {
                "ping": ping_ok,
                "sdb_connected": sdb_ok,
                "power_state_api": power_state,
                "ip": ip,
                "port": port,
            },
        }
        print(json.dumps(output))
    else:
        print(status)

    return exit_code


if __name__ == "__main__":
    sys.exit(main())
