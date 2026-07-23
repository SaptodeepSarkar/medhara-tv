#!/usr/bin/env python3
"""
Medhara TV — Wake-on-LAN TV Power-On Utility

Sends a Wake-on-LAN magic packet to the Samsung TV.

Prerequisites:
    - TV must have Wake-on-LAN enabled:
      Settings > General > Network > Expert Settings > Power On with Mobile
      (or Control Panel > System > Power > Wake-on-LAN (WOL))
    - TV must be in standby mode (plugged in, not fully disconnected)
    - TV's MAC address must be configured in tv-config.json
    - The sending machine must be on the same subnet

Output:
    If WOL is enabled in config:
        Waking TV at <MAC> on <interface>...
        Sent magic packet to <broadcast>.
        + Wait for network: <duration>s
        + Wait for SDB: <duration>s
        Status: OK / FAIL

    If WOL is NOT configured:
        Wake-on-LAN is not configured.
        To enable: add the TV's MAC address to tv-config.json
        (found via TV Settings > Network > Status or 'arp -a <TV_IP>')

Exit codes:
    0  — OK (WOL packet sent and TV responded)
    1  — FAIL (WOL packet sent but TV did not respond within timeout)
    2  — Not configured
    3  — Error
"""

from __future__ import annotations

import json
import socket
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
        "mac": "",
        "sdb_path": "",
        "tz_path": "",
    }
}

# How long to wait for the TV to wake up
PING_TIMEOUT = 30       # seconds to wait for network response
SDB_TIMEOUT = 15        # seconds to wait for SDB connection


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


def send_magic_packet(mac: str) -> None:
    """
    Send WOL magic packet.

    The magic packet is 6 bytes of 0xFF followed by the MAC address
    repeated 16 times. It is sent as a UDP broadcast to port 9.
    """
    # Parse MAC
    mac_bytes = bytes.fromhex(mac.replace(":", "").replace("-", ""))
    if len(mac_bytes) != 6:
        raise ValueError(f"Invalid MAC address: {mac}")

    # Build magic packet: 0xFF * 6 + MAC * 16
    magic = b"\xff" * 6 + mac_bytes * 16

    # Send via UDP broadcast on port 7 (discard) and 9 (WOL standard)
    for port in (7, 9):
        sock = socket.socket(socket.AF_INET, socket.SOCK_DGRAM)
        sock.setsockopt(socket.SOL_SOCKET, socket.SO_BROADCAST, 1)
        sock.settimeout(3)
        try:
            sock.sendto(magic, ("255.255.255.255", port))
            sock.sendto(magic, ("<broadcast>", port))
        finally:
            sock.close()


def wait_for_ping(ip: str, timeout: int) -> bool:
    """Wait until the TV responds to ping, or timeout."""
    start = time.monotonic()
    while time.monotonic() - start < timeout:
        try:
            cmd = ["ping", "-n", "1", "-w", "2000", ip]
            result = subprocess.run(cmd, capture_output=True, text=True, timeout=5)
            if result.returncode == 0:
                return True
        except Exception:
            pass
        time.sleep(1)
    return False


def wait_for_sdb(sdb_path: str, ip: str, port: str, timeout: int) -> bool:
    """Wait until SDB shows the TV as connected, or timeout."""
    start = time.monotonic()
    while time.monotonic() - start < timeout:
        try:
            result = subprocess.run(
                [sdb_path, "devices"],
                capture_output=True, text=True, timeout=10,
            )
            marker = f"{ip}:{port}"
            for line in result.stdout.splitlines():
                if marker in line and "device" in line:
                    return True
        except Exception:
            pass
        time.sleep(1)
    return False


# ---------------------------------------------------------------------------
# Main
# ---------------------------------------------------------------------------

def main() -> int:
    cfg = load_config()
    tv = cfg.get("tv", DEFAULTS["tv"])
    mac = tv.get("mac", "").strip()
    ip = tv.get("ip", DEFAULTS["tv"]["ip"])
    port = tv.get("port", DEFAULTS["tv"]["port"])
    sdb_path = tv.get("sdb_path") or find_sdb()

    # --- Check if WOL is configured ---
    if not mac:
        print("Wake-on-LAN is not configured.")
        print()
        print("To enable: add the TV's MAC address to tv-config.json")
        print("(found via TV Settings > Network > Status or 'arp -a <TV_IP>')")
        return 2

    # --- Send magic packet ---
    print(f"Waking TV at {mac} on {ip}:{port}...")
    try:
        send_magic_packet(mac)
        print("Sent magic packet (UDP ports 7, 9).")
    except Exception as e:
        print(f"Error sending magic packet: {e}", file=sys.stderr)
        return 3

    # --- Wait for network ---
    ping_start = time.monotonic()
    print(f"+ Wait for network: ", end="", flush=True)
    ping_ok = wait_for_ping(ip, PING_TIMEOUT)
    ping_duration = time.monotonic() - ping_start
    print(f"{ping_duration:.0f}s -> {'OK' if ping_ok else 'TIMEOUT'}")

    if not ping_ok:
        print()
        print("Status: FAIL")
        print("TV did not respond to ping within the timeout.")
        print("Possible causes:")
        print("  - WOL is disabled in TV settings")
        print("  - TV is unplugged or in deep power-off")
        print("  - MAC address is incorrect")
        print("  - Network does not forward broadcasts between subnets")
        return 1

    # --- Wait for SDB ---
    sdb_start = time.monotonic()
    print(f"+ Wait for SDB: ", end="", flush=True)
    sdb_ok = wait_for_sdb(sdb_path, ip, port, SDB_TIMEOUT)
    sdb_duration = time.monotonic() - sdb_start
    print(f"{sdb_duration:.0f}s -> {'OK' if sdb_ok else 'TIMEOUT'}")

    if sdb_ok:
        print()
        print("Status: OK")
        print(f"TV is ON and SDB connected ({ip}:{port}).")
        return 0
    else:
        print()
        print("Status: FAIL")
        print("TV responded to ping but SDB did not connect.")
        print("Try: sdb connect 192.168.0.101")
        return 1


if __name__ == "__main__":
    sys.exit(main())
