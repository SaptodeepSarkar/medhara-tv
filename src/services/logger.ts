/**
 * Simple structured logger for Medhāra TV.
 *
 * Log levels: DEBUG, INFO, WARN, ERROR.
 * In developer mode, DEBUG messages are shown in the on-screen console.
 * All messages include timestamp and source module.
 */

export enum LogLevel {
  DEBUG = 0,
  INFO = 1,
  WARN = 2,
  ERROR = 3,
}

export interface LogEntry {
  timestamp: number;
  level: LogLevel;
  source: string;
  message: string;
  data?: unknown;
}

/**
 * Application logger.
 * Each module creates its own instance with a source name.
 */
export class AppLogger {
  private static minLevel: LogLevel = LogLevel.INFO;
  private static history: LogEntry[] = [];
  private static readonly MAX_HISTORY = 500;
  private static listeners: Array<(entry: LogEntry) => void> = [];

  /**
   * Set the minimum log level globally.
   * Messages below this level are suppressed.
   */
  static setLevel(level: LogLevel): void {
    AppLogger.minLevel = level;
  }

  /**
   * Subscribe to all log entries (for on-screen console, etc.).
   */
  static onLog(callback: (entry: LogEntry) => void): void {
    AppLogger.listeners.push(callback);
  }

  /**
   * Unsubscribe a log listener.
   */
  static offLog(callback: (entry: LogEntry) => void): void {
    const index = AppLogger.listeners.indexOf(callback);
    if (index >= 0) {
      AppLogger.listeners.splice(index, 1);
    }
  }

  /**
   * Get the full log history.
   */
  static getHistory(): ReadonlyArray<LogEntry> {
    return AppLogger.history;
  }

  /**
   * Clear the log history.
   */
  static clearHistory(): void {
    AppLogger.history = [];
  }

  /**
   * Create a logger for a specific source module.
   *
   * @param source - Module or component name (e.g., "PluginRegistry", "CinebyPlugin").
   */
  constructor(private readonly source: string) {}

  debug(message: string, data?: unknown): void {
    this.log(LogLevel.DEBUG, message, data);
  }

  info(message: string, data?: unknown): void {
    this.log(LogLevel.INFO, message, data);
  }

  warn(message: string, data?: unknown): void {
    this.log(LogLevel.WARN, message, data);
  }

  error(message: string, data?: unknown): void {
    this.log(LogLevel.ERROR, message, data);
  }

  private log(level: LogLevel, message: string, data?: unknown): void {
    if (level < AppLogger.minLevel) {
      return;
    }

    const entry: LogEntry = {
      timestamp: Date.now(),
      level,
      source: this.source,
      message,
      data,
    };

    // Add to history ring buffer
    AppLogger.history.push(entry);
    if (AppLogger.history.length > AppLogger.MAX_HISTORY) {
      AppLogger.history.shift();
    }

    // Console output
    const prefix = `[${this.source}]`;
    switch (level) {
      case LogLevel.DEBUG:
        // eslint-disable-next-line no-console
        console.debug(prefix, message, data ?? '');
        break;
      case LogLevel.INFO:
        // eslint-disable-next-line no-console
        console.info(prefix, message, data ?? '');
        break;
      case LogLevel.WARN:
        // eslint-disable-next-line no-console
        console.warn(prefix, message, data ?? '');
        break;
      case LogLevel.ERROR:
        // eslint-disable-next-line no-console
        console.error(prefix, message, data ?? '');
        break;
    }

    // Notify listeners
    for (const listener of AppLogger.listeners) {
      try {
        listener(entry);
      } catch {
        // Prevent listener errors from breaking logging
      }
    }
  }
}
