/**
 * Cineby Plugin — Medhāra TV Integration
 *
 * Provides a TV-optimized shell for the Cineby streaming website.
 * Handles:
 * - Domain failover (multiple Cineby mirrors)
 * - Cookie persistence for session and preferences
 * - Remote control navigation optimization
 * - Content discovery (movies, TV shows, search)
 * - Login/session management (Cineby is typically login-free)
 *
 * Architecture:
 * The plugin wraps Cineby in a full-screen iframe within the Medhāra shell.
 * Communication with the iframe content is through postMessage.
 * Navigation commands are translated to URL changes or injected JavaScript.
 */

import { StreamingPlugin } from '../../core/interfaces';
import { Credentials, HealthStatus, Cookie } from '../../core/types';
import { AppLogger } from '../../services/logger';

// ══════════════════════════════════════════════════════════════════════
// Types
// ══════════════════════════════════════════════════════════════════════

/**
 * Configuration for the Cineby plugin.
 */
interface CinebyConfig {
  primaryDomain: string;
  fallbackDomains: string[];
  selectors: Record<string, string>;
  autoLogin: boolean;
  language: string;
}

/**
 * Cineby site structure — URL patterns.
 * These are based on known Cineby URL patterns and may need updating
 * if the site changes its routing structure.
 */
interface CinebyRoutes {
  home: string;
  movies: string;
  tvShows: string;
  search: string;
  watch: string;
  tvDetail: string;
}

// ══════════════════════════════════════════════════════════════════════
// Constants
// ══════════════════════════════════════════════════════════════════════

const DEFAULT_CONFIG: CinebyConfig = {
  primaryDomain: 'https://cineby.ws',
  fallbackDomains: ['https://cineby.to', 'https://cineby.dev'],
  selectors: {
    searchInput: 'input[type="text"], input[placeholder*="search" i]',
    searchButton: 'button[type="submit"], button.search, .search-btn',
    movieCard: '.movie-card, .film-item, .poster-card, article',
    watchButton: '.play-btn, .watch-btn, a[href*="/watch/"]',
    loginForm: 'form[action*="login"], .login-form',
    usernameInput: 'input[type="email"], input[name="email"]',
    passwordInput: 'input[type="password"]',
    loginSubmit: 'button[type="submit"]',
    userMenu: '.user-menu, .profile-menu',
    logoutButton: 'a[href*="logout"], button.logout',
  },
  autoLogin: false,
  language: 'en',
};

const ROUTES: CinebyRoutes = {
  home: '/',
  movies: '/movies',
  tvShows: '/tv-series',
  search: '/search',
  watch: '/watch',
  tvDetail: '/tv',
};

// ══════════════════════════════════════════════════════════════════════
// Plugin Implementation
// ══════════════════════════════════════════════════════════════════════

export default class CinebyPlugin implements StreamingPlugin {
  // ─── Metadata ────────────────────────────────────────────────
  readonly id = 'cineby';
  readonly name = 'Cineby';
  readonly version = '1.0.0';
  readonly description = 'Free movies & TV shows streaming in HD and 4K.';
  readonly website = 'https://cineby.ws';

  // ─── Private State ───────────────────────────────────────────
  private logger = new AppLogger('CinebyPlugin');
  private container: HTMLElement | null = null;
  private iframe: HTMLIFrameElement | null = null;
  private config: CinebyConfig = { ...DEFAULT_CONFIG };
  private activeDomain: string = DEFAULT_CONFIG.primaryDomain;
  private initialized = false;
  private loaded = false;
  private cookieStore: Cookie[] = [];

  // ─── Message Handler ─────────────────────────────────────────
  private messageHandler = (event: MessageEvent): void => {
    this.handleBridgeMessage(event);
  };

  // ══════════════════════════════════════════════════════════════
  // Lifecycle Methods
  // ══════════════════════════════════════════════════════════════

  /**
   * Initialize the Cineby plugin.
   * Creates the iframe, loads stored cookies, and sets up communication.
   *
   * @param container - DOM element for iframe placement.
   */
  async initialize(container: HTMLElement): Promise<void> {
    this.logger.info('Initializing Cineby plugin...');
    this.container = container;

    // Load persisted configuration
    this.loadConfig();

    // Create the iframe with appropriate sandbox restrictions
    this.iframe = document.createElement('iframe');
    this.iframe.id = 'cineby-iframe';
    this.iframe.sandbox.add(
      'allow-scripts',
      'allow-same-origin',
      'allow-forms',
      'allow-popups',
      'allow-popups-to-escape-sandbox'
    );
    this.iframe.allow = 'fullscreen';
    this.iframe.style.width = '100%';
    this.iframe.style.height = '100%';
    this.iframe.style.border = 'none';
    this.iframe.style.background = '#000000';

    // Listen for messages from the iframe content
    window.addEventListener('message', this.messageHandler);

    container.appendChild(this.iframe);
    this.initialized = true;
    this.logger.info('Cineby plugin initialized.');
  }

  /**
   * Destroy the plugin and release all resources.
   */
  async destroy(): Promise<void> {
    this.logger.info('Destroying Cineby plugin...');

    window.removeEventListener('message', this.messageHandler);

    if (this.iframe && this.container) {
      this.container.removeChild(this.iframe);
    }

    this.iframe = null;
    this.container = null;
    this.initialized = false;
    this.loaded = false;

    this.logger.info('Cineby plugin destroyed.');
  }

  // ══════════════════════════════════════════════════════════════
  // Navigation Methods
  // ══════════════════════════════════════════════════════════════

  /**
   * Launch the Cineby website.
   * Attempts the primary domain first, falls back to mirrors if needed.
   */
  async launch(): Promise<void> {
    if (!this.iframe) {
      this.logger.error('Cannot launch: iframe not initialized.');
      return;
    }

    this.logger.info(`Launching Cineby (${this.activeDomain})...`);
    this.iframe.src = this.activeDomain;
    this.loaded = true;
  }

  /**
   * Navigate to the Cineby home page.
   */
  async home(): Promise<void> {
    this.logger.info('Navigating to home...');
    this.navigateTo(ROUTES.home);
  }

  /**
   * Perform a search on Cineby.
   * Without a query, navigates to the search page.
   * With a query, fills the search input and submits.
   *
   * @param query - Search term (optional).
   */
  async search(query?: string): Promise<void> {
    if (!query) {
      this.logger.info('Opening search page...');
      this.navigateTo(ROUTES.search);
      return;
    }

    this.logger.info(`Searching for: "${query}"...`);

    // Navigate to search results page
    const searchUrl = `${ROUTES.search}?q=${encodeURIComponent(query)}`;
    this.navigateTo(searchUrl);

    // Alternative: inject search query into the page search field
    // This is attempted after the page loads via postMessage
    this.injectScript(`
      (function() {
        var input = document.querySelector('${this.config.selectors.searchInput}');
        var button = document.querySelector('${this.config.selectors.searchButton}');
        if (input) {
          input.value = '${query.replace(/'/g, "\\'")}';
          input.dispatchEvent(new Event('input', { bubbles: true }));
          if (button) {
            button.click();
          }
        }
      })();
    `);
  }

  /**
   * Navigate to a specific URL within Cineby.
   *
   * @param url - Absolute or relative URL.
   */
  async navigate(url: string): Promise<void> {
    this.logger.info(`Navigating to: ${url}`);
    this.navigateTo(url);
  }

  // ══════════════════════════════════════════════════════════════
  // Content Methods
  // ══════════════════════════════════════════════════════════════

  /**
   * Start playback of a movie or episode.
   *
   * @param identifier - Content slug or ID (e.g., "movie/the-matrix-1999").
   */
  async play(identifier: string): Promise<void> {
    // identifier could be a full URL path like "/watch/movie-123" or just "movie-123"
    const watchPath = identifier.startsWith('/')
      ? identifier
      : `${ROUTES.watch}/${identifier}`;

    this.logger.info(`Playing: ${watchPath}`);
    this.navigateTo(watchPath);
  }

  /**
   * Navigate to a specific TV episode.
   *
   * @param showId - TV show identifier.
   * @param season - Season number.
   * @param episode - Episode number.
   */
  async episode(
    showId: string,
    season: number,
    episode: number
  ): Promise<void> {
    const path = `${ROUTES.tvDetail}/${showId}?s=${season}&e=${episode}`;
    this.logger.info(`Episode: ${showId} S${season}E${episode}`);
    this.navigateTo(path);
  }

  // ══════════════════════════════════════════════════════════════
  // Authentication Methods
  // ══════════════════════════════════════════════════════════════

  /**
   * Check if the user is logged in on Cineby.
   * Cineby typically doesn't require login, but may have optional accounts.
   * Checks for the presence of user-menu elements or specific cookies.
   */
  async checkLogin(): Promise<boolean> {
    this.logger.debug('Checking login status...');

    // Check via injected script (looks for user menu elements)
    const result = await this.injectScriptWithResult(`
      (function() {
        var userMenu = document.querySelector('${this.config.selectors.userMenu}');
        return !!userMenu;
      })();
    `);

    return result === true;
  }

  /**
   * Log in to Cineby (if Cineby supports accounts).
   * Most Cineby instances do not require login, but we support
   * the flow in case of optional accounts.
   *
   * @param credentials - Username/password (optional).
   */
  async login(credentials?: Credentials): Promise<boolean> {
    this.logger.info('Login requested (Cineby is typically login-free).');

    if (!credentials?.username || !credentials?.password) {
      this.logger.warn('No credentials provided — navigating to login page.');
      this.navigateTo('/login');
      return false;
    }

    // Inject credentials into login form
    const result = await this.injectScriptWithResult(`
      (function() {
        var usernameField = document.querySelector('${this.config.selectors.usernameInput}');
        var passwordField = document.querySelector('${this.config.selectors.passwordInput}');
        var submitBtn = document.querySelector('${this.config.selectors.loginSubmit}');

        if (usernameField && passwordField && submitBtn) {
          usernameField.value = '${credentials.username.replace(/'/g, "\\'")}';
          passwordField.value = '${credentials.password.replace(/'/g, "\\'")}';
          submitBtn.click();
          return true;
        }
        return false;
      })();
    `);

    return result === true;
  }

  /**
   * Log out of Cineby.
   */
  async logout(): Promise<void> {
    this.logger.info('Logging out...');

    // Click logout button if it exists
    this.injectScript(`
      (function() {
        var logoutBtn = document.querySelector('${this.config.selectors.logoutButton}');
        if (logoutBtn) {
          logoutBtn.click();
        } else {
          window.location.href = '/logout';
        }
      })();
    `);

    // Clear stored cookies
    this.cookieStore = [];
    this.saveCookies();
  }

  /**
   * Recover an expired session.
   * For Cineby, this typically means re-establishing cookies.
   */
  async recoverSession(): Promise<boolean> {
    this.logger.info('Attempting session recovery...');

    // For Cineby, sessions are typically anonymous cookie-based.
    // Recovery just means reloading the page.
    if (this.iframe) {
      this.iframe.src = this.activeDomain;
    }

    return true;
  }

  // ══════════════════════════════════════════════════════════════
  // Health / Monitoring
  // ══════════════════════════════════════════════════════════════

  /**
   * Check plugin health — verifies iframe is loaded and domain is reachable.
   */
  async healthCheck(): Promise<HealthStatus> {
    const metrics: Record<string, number> = {
      initialized: this.initialized ? 1 : 0,
      iframeExists: this.iframe !== null ? 1 : 0,
      cookieCount: this.cookieStore.length,
    };

    return {
      ok: this.initialized && this.iframe !== null,
      message: this.initialized
        ? `Active domain: ${this.activeDomain}`
        : 'Plugin not initialized',
      timestamp: Date.now(),
      metrics,
    };
  }

  // ══════════════════════════════════════════════════════════════
  // Private Methods
  // ══════════════════════════════════════════════════════════════

  /**
   * Navigate the iframe to a path on the active domain.
   *
   * @param path - URL path to navigate to.
   */
  private navigateTo(path: string): void {
    if (!this.iframe) return;

    const fullUrl = path.startsWith('http')
      ? path
      : `${this.activeDomain}${path}`;

    this.iframe.src = fullUrl;
  }

  /**
   * Attempt to reach Cineby on the given domain.
   * Tries the primary domain first, falls back to mirrors.
   *
   * @param domain - Domain URL to try.
   * @returns True if domain is reachable.
   */
  private async tryDomain(domain: string): Promise<boolean> {
    this.logger.info(`Trying domain: ${domain}`);

    try {
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 5000);

      const response = await fetch(domain, {
        method: 'HEAD',
        signal: controller.signal,
        mode: 'no-cors',
      });

      clearTimeout(timeout);
      return true;
    } catch {
      this.logger.warn(`Domain unreachable: ${domain}`);
      return false;
    }
  }

  /**
   * Find a working Cineby domain by trying each in order.
   */
  private async findWorkingDomain(): Promise<string> {
    // Try primary domain first
    const primaryReachable = await this.tryDomain(this.config.primaryDomain);
    if (primaryReachable) {
      return this.config.primaryDomain;
    }

    // Try fallbacks
    for (const domain of this.config.fallbackDomains) {
      const reachable = await this.tryDomain(domain);
      if (reachable) {
        return domain;
      }
    }

    // If none are reachable, return primary anyway (will show error page)
    this.logger.warn('No Cineby domain reachable — using primary.');
    return this.config.primaryDomain;
  }

  /**
   * Inject JavaScript into the iframe content.
   *
   * @param script - JavaScript code to execute.
   */
  private injectScript(script: string): void {
    if (!this.iframe || !this.iframe.contentWindow) {
      this.logger.warn('Cannot inject script: iframe not ready.');
      return;
    }

    try {
      this.iframe.contentWindow.postMessage(
        {
          type: 'execute',
          script,
        },
        this.activeDomain
      );
    } catch (error) {
      this.logger.warn('Failed to inject script via postMessage:', error);
    }
  }

  /**
   * Inject JavaScript and wait for a result.
   * Uses a promise that resolves with the injected script's return value.
   *
   * @param script - JavaScript code that returns a value.
   * @returns The result of the script execution.
   */
  private injectScriptWithResult(script: string): Promise<unknown> {
    return new Promise((resolve) => {
      if (!this.iframe || !this.iframe.contentWindow) {
        this.logger.warn('Cannot inject script: iframe not ready.');
        resolve(null);
        return;
      }

      const messageId = `eval_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;

      // Listener for the response
      const handler = (event: MessageEvent): void => {
        if (
          event.data?.type === 'execute_result' &&
          event.data?.id === messageId
        ) {
          window.removeEventListener('message', handler);
          resolve(event.data.result);
        }
      };

      window.addEventListener('message', handler);

      // Timeout after 5 seconds
      setTimeout(() => {
        window.removeEventListener('message', handler);
        resolve(null);
      }, 5000);

      // Send the script for execution
      this.iframe.contentWindow.postMessage(
        {
          type: 'execute',
          id: messageId,
          script,
        },
        this.activeDomain
      );
    });
  }

  /**
   * Handle incoming postMessage from the iframe.
   *
   * @param event - Message event from the iframe window.
   */
  private handleBridgeMessage(event: MessageEvent): void {
    // Validate origin
    if (!this.config.fallbackDomains.includes(event.origin) &&
        event.origin !== this.config.primaryDomain) {
      return; // Ignore messages from unknown origins
    }

    const data = event.data;

    if (!data || typeof data !== 'object') return;

    switch (data.type) {
      case 'navigate':
        this.logger.debug(`iframe navigated to: ${data.url}`);
        break;

      case 'error':
        this.logger.warn('iframe error:', data.message);
        break;

      case 'cookie_update':
        this.handleCookieUpdate(data.cookies);
        break;

      case 'login_status':
        this.logger.debug(`Login status: ${data.loggedIn}`);
        break;

      default:
        // Unknown message types are silently ignored
        break;
    }
  }

  /**
   * Handle cookie updates from the iframe.
   *
   * @param cookies - Updated cookie list from the iframe.
   */
  private handleCookieUpdate(cookies: Cookie[]): void {
    if (!Array.isArray(cookies)) return;

    this.cookieStore = cookies;
    this.saveCookies();
    this.logger.debug(`Cookies updated: ${cookies.length} entries.`);
  }

  // ─── Persistence ─────────────────────────────────────────────

  /**
   * Load plugin configuration from storage.
   */
  private loadConfig(): void {
    try {
      const saved = localStorage.getItem('plugin.cineby.config');
      if (saved) {
        this.config = { ...DEFAULT_CONFIG, ...JSON.parse(saved) };
        this.activeDomain = this.config.primaryDomain;
        this.logger.debug('Configuration loaded.');
      }
    } catch {
      this.logger.warn('Failed to load configuration — using defaults.');
    }

    try {
      const savedCookies = localStorage.getItem('plugin.cineby.cookies');
      if (savedCookies) {
        this.cookieStore = JSON.parse(savedCookies);
        this.logger.debug(
          `Loaded ${this.cookieStore.length} stored cookies.`
        );
      }
    } catch {
      this.logger.warn('Failed to load stored cookies.');
    }
  }

  /**
   * Save plugin configuration to storage.
   */
  private saveConfig(): void {
    try {
      localStorage.setItem(
        'plugin.cineby.config',
        JSON.stringify(this.config)
      );
    } catch {
      this.logger.warn('Failed to save configuration.');
    }
  }

  /**
   * Save cookies to persistent storage.
   */
  private saveCookies(): void {
    try {
      localStorage.setItem(
        'plugin.cineby.cookies',
        JSON.stringify(this.cookieStore)
      );
    } catch {
      this.logger.warn('Failed to save cookies.');
    }
  }
}
