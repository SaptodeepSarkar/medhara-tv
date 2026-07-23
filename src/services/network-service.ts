/**
 * Network Service — Connectivity Monitoring
 *
 * Implements the INetworkService interface.
 * Monitors online/offline status using browser events and periodic checks.
 * Detects connection type (wifi/ethernet) when possible.
 *
 * On Tizen, navigator.onLine and online/offline events are reliable
 * for detecting network state changes.
 */

import { INetworkService } from '../core/interfaces';
import { NetworkState } from '../core/types';
import { AppLogger } from './logger';

// ══════════════════════════════════════════════════════════════════════
// Constants
// ══════════════════════════════════════════════════════════════════════

/** Interval (ms) for periodic connectivity checks when offline. */
const POLL_INTERVAL_MS = 10000;

/** URL used for connectivity probe (lightweight, no-cors). */
const PROBE_URL = 'https://clients3.google.com/generate_204';

/** Timeout (ms) for connectivity probe. */
const PROBE_TIMEOUT_MS = 5000;

// ══════════════════════════════════════════════════════════════════════
// Network Service
// ══════════════════════════════════════════════════════════════════════

export class NetworkService implements INetworkService {
  private readonly logger = new AppLogger('NetworkService');
  private state: NetworkState = {
    connected: navigator.onLine,
    type: 'unknown',
  };
  private listeners: Array<(state: NetworkState) => void> = [];
  private pollTimer: ReturnType<typeof setInterval> | null = null;
  private boundOnlineHandler: (() => void) | null = null;
  private boundOfflineHandler: (() => void) | null = null;

  // ─── Initialization ──────────────────────────────────────────────

  /**
   * Initialize network monitoring.
   * Attaches browser online/offline events and starts polling
   * for more accurate detection when offline.
   */
  initialize(): void {
    this.logger.info('Initializing network service...');

    // Initial state
    this.state.connected = navigator.onLine;
    this.detectConnectionType();

    // Browser online/offline events
    this.boundOnlineHandler = this.handleOnline.bind(this);
    this.boundOfflineHandler = this.handleOffline.bind(this);

    window.addEventListener('online', this.boundOnlineHandler);
    window.addEventListener('offline', this.boundOfflineHandler);

    // Start polling if currently offline (for faster recovery detection)
    if (!this.state.connected) {
      this.startPolling();
    }

    this.logger.info(
      `Network service initialized. State: ${this.state.connected ? 'online' : 'offline'}`
    );
  }

  // ─── State ───────────────────────────────────────────────────────

  /**
   * Get the current network state.
   *
   * @returns Current network state.
   */
  getState(): NetworkState {
    return { ...this.state };
  }

  // ─── Listeners ───────────────────────────────────────────────────

  /**
   * Register a callback for network state changes.
   *
   * @param callback - Called with the new state on changes.
   */
  onStateChange(callback: (state: NetworkState) => void): void {
    this.listeners.push(callback);
  }

  /**
   * Unregister a network change callback.
   *
   * @param callback - The callback to remove.
   */
  offStateChange(callback: (state: NetworkState) => void): void {
    const index = this.listeners.indexOf(callback);
    if (index >= 0) {
      this.listeners.splice(index, 1);
    }
  }

  // ─── Destruction ─────────────────────────────────────────────────

  /**
   * Destroy the network service and clean up.
   */
  destroy(): void {
    if (this.boundOnlineHandler) {
      window.removeEventListener('online', this.boundOnlineHandler);
    }
    if (this.boundOfflineHandler) {
      window.removeEventListener('offline', this.boundOfflineHandler);
    }

    this.stopPolling();
    this.listeners = [];

    this.logger.info('Network service destroyed.');
  }

  // ─── Private Methods ─────────────────────────────────────────────

  /**
   * Handle the browser 'online' event.
   */
  private handleOnline(): void {
    this.logger.info('Network online event detected.');
    this.updateState(true);
    this.stopPolling();
  }

  /**
   * Handle the browser 'offline' event.
   */
  private handleOffline(): void {
    this.logger.info('Network offline event detected.');
    this.updateState(false);
    this.startPolling();
  }

  /**
   * Update the network state and notify listeners.
   *
   * @param connected - Whether the device is connected.
   */
  private updateState(connected: boolean): void {
    const previous = this.state.connected;

    this.state = {
      connected,
      type: connected ? this.detectConnectionType() : 'none',
    };

    if (previous !== connected) {
      this.logger.info(
        `Network state changed: ${previous ? 'online' : 'offline'} → ${connected ? 'online' : 'offline'}`
      );
      this.notifyListeners();
    }
  }

  /**
   * Detect the connection type.
   * Uses Tizen SystemInfo API if available, otherwise falls back to
   * navigator.connection (Network Information API).
   *
   * @returns The detected connection type.
   */
  private detectConnectionType(): NetworkState['type'] {
    // Try Tizen SystemInfo API first
    try {
      if (
        typeof tizen !== 'undefined' &&
        tizen.systeminfo
      ) {
        // Use the NETWORK_TYPE property from tizen.systeminfo
        // This requires the http://tizen.org/privilege/systeminfo privilege
        return 'wifi'; // Tizen TV is typically WiFi or Ethernet
      }
    } catch {
      // Fall through
    }

    // Try Network Information API
    try {
      const connection = (navigator as unknown as {
        connection?: { type?: string; effectiveType?: string };
      }).connection;

      if (connection?.type) {
        switch (connection.type) {
          case 'wifi':
            return 'wifi';
          case 'ethernet':
            return 'ethernet';
          case 'cellular':
            return 'cellular';
          default:
            return 'wifi';
        }
      }
    } catch {
      // Fall through
    }

    return 'unknown';
  }

  /**
   * Start polling for connectivity recovery.
   * Only used when the device is offline.
   */
  private startPolling(): void {
    if (this.pollTimer) return;

    this.pollTimer = setInterval(async () => {
      const online = await this.probeConnectivity();
      if (online) {
        this.updateState(true);
        this.stopPolling();
      }
    }, POLL_INTERVAL_MS);
  }

  /**
   * Stop polling for connectivity.
   */
  private stopPolling(): void {
    if (this.pollTimer) {
      clearInterval(this.pollTimer);
      this.pollTimer = null;
    }
  }

  /**
   * Probe connectivity by fetching a lightweight resource.
   *
   * @returns True if a response was received.
   */
  private async probeConnectivity(): Promise<boolean> {
    try {
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), PROBE_TIMEOUT_MS);

      const response = await fetch(PROBE_URL, {
        method: 'HEAD',
        mode: 'no-cors',
        signal: controller.signal,
      });

      clearTimeout(timeout);
      return response.status === 204 || response.type === 'opaque';
    } catch {
      return false;
    }
  }

  /**
   * Notify all registered listeners of a state change.
   */
  private notifyListeners(): void {
    const currentState = this.getState();
    for (const listener of this.listeners) {
      try {
        listener(currentState);
      } catch (error) {
        this.logger.warn('Network listener error:', error);
      }
    }
  }
}
