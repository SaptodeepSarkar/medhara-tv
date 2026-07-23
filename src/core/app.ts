/**
 * Application — top-level lifecycle manager for Medhāra TV.
 *
 * Responsibilities:
 * 1. Bootstrap: Load config → Init services → Discover plugins → Mount UI
 * 2. State machine: Manage AppState transitions
 * 3. Background handling: Respond to Tizen visibility changes
 * 4. Error boundary: Prevent single plugin failure from crashing the app
 *
 * This is the single entry point and orchestration hub.
 * All major subsystems are created and wired here.
 */

import { AppState, PluginStatus, AppErrorCode, AppError, AppSettings, DEFAULT_SETTINGS, FocusLayer } from './types';
import { PluginRegistry } from './plugin-registry';
import { PluginLoader } from './plugin-loader';
import { AppLogger, LogLevel } from '../services/logger';
import { StorageService } from '../services/storage-service';
import { FocusEngine } from '../services/focus-engine';
import { NetworkService } from '../services/network-service';

// ══════════════════════════════════════════════════════════════════════
// Constants
// ══════════════════════════════════════════════════════════════════════

/** Key used for persisting settings in storage. */
const SETTINGS_STORAGE_KEY = 'core.settings';

/** Key used for persisting last active plugin ID. */
const LAST_PLUGIN_KEY = 'core.lastPluginId';

/** ID of the home focus layer. */
const LAYER_HOME = 'home';

/** ID of the settings focus layer. */
const LAYER_SETTINGS = 'settings';

/** ID of the developer focus layer. */
const LAYER_DEVELOPER = 'developer';

// ══════════════════════════════════════════════════════════════════════
// App Class
// ══════════════════════════════════════════════════════════════════════

export class App {
  // ─── State ───────────────────────────────────────────────────
  private state: AppState = AppState.UNINITIALIZED;
  private settings: AppSettings = { ...DEFAULT_SETTINGS };

  // ─── Services ────────────────────────────────────────────────
  private readonly logger = new AppLogger('App');
  private readonly registry = new PluginRegistry();
  private readonly storage = new StorageService();
  private readonly focusEngine = new FocusEngine();
  private readonly networkService = new NetworkService();
  private pluginLoader!: PluginLoader;

  // ─── UI References (set during mount) ────────────────────────
  private rootElement: HTMLElement | null = null;
  private splashElement: HTMLElement | null = null;

  // ─── Bootstrap ───────────────────────────────────────────────

  /**
   * Bootstrap the application.
   *
   * @param rootElement - The root DOM element to mount the app into.
   */
  async bootstrap(rootElement: HTMLElement): Promise<void> {
    this.logger.info('Medhāra TV bootstrapping...');
    this.transitionTo(AppState.LOADING);
    this.rootElement = rootElement;

    try {
      // 0. Set up splash screen reference
      this.splashElement = rootElement.querySelector('#splash');

      // 1. Initialize storage (needed immediately for settings)
      await this.storage.initialize();
      this.logger.info(`Storage backend: ${this.storage.getBackendName()}`);

      // 2. Load settings
      await this.loadSettings();

      // 3. Configure logging
      if (this.settings.developerMode) {
        AppLogger.setLevel(LogLevel.DEBUG);
        this.logger.info('Developer mode active — debug logging enabled.');
      }

      // 4. Initialize services
      await this.initializeServices();

      // 5. Discover and register plugins
      await this.discoverPlugins();

      // 6. Mount the user interface
      this.mountUI();

      // 7. Handle auto-launch
      await this.handleAutoLaunch();

      // 8. Set up lifecycle listeners
      this.setupLifecycleListeners();

      this.transitionTo(AppState.READY);
      this.logger.info('Medhāra TV bootstrap complete.');
    } catch (error) {
      const appError: AppError = {
        code: AppErrorCode.UNKNOWN,
        message: `Bootstrap failed: ${error instanceof Error ? error.message : String(error)}`,
        details: error,
        source: 'core',
        timestamp: Date.now(),
        recoverable: false,
      };

      this.logger.error('Bootstrap failed:', appError);
      this.showFatalError(appError);
    }
  }

  // ─── Settings ────────────────────────────────────────────────

  /**
   * Load application settings from persistent storage.
   * Falls back to defaults if no saved settings exist.
   */
  private async loadSettings(): Promise<void> {
    try {
      const saved = await this.storage.get<string>(SETTINGS_STORAGE_KEY);
      if (saved) {
        this.settings = { ...DEFAULT_SETTINGS, ...JSON.parse(saved) };
        this.logger.info('Settings loaded from storage.');
      } else {
        this.settings = { ...DEFAULT_SETTINGS };
        this.logger.info('No saved settings found — using defaults.');
      }
    } catch (error) {
      this.logger.warn('Failed to load settings, using defaults:', error);
      this.settings = { ...DEFAULT_SETTINGS };
    }
  }

  /**
   * Save current settings to persistent storage.
   */
  async saveSettings(): Promise<void> {
    try {
      await this.storage.set(SETTINGS_STORAGE_KEY, JSON.stringify(this.settings));
      this.logger.debug('Settings saved.');
    } catch (error) {
      this.logger.error('Failed to save settings:', error);
    }
  }

  /**
   * Update a single settings value and persist.
   */
  async updateSetting<K extends keyof AppSettings>(
    key: K,
    value: AppSettings[K]
  ): Promise<void> {
    this.settings[key] = value;
    await this.saveSettings();

    // Apply setting changes immediately
    if (key === 'developerMode') {
      AppLogger.setLevel(value ? LogLevel.DEBUG : LogLevel.INFO);
      this.logger.info(`Developer mode ${value ? 'enabled' : 'disabled'}.`);
    }
  }

  /**
   * Get current settings (read-only snapshot).
   */
  getSettings(): AppSettings {
    return { ...this.settings };
  }

  // ─── Services ────────────────────────────────────────────────

  /**
   * Initialize all core services.
   */
  private async initializeServices(): Promise<void> {
    this.logger.info('Initializing services...');

    // Network Service
    this.networkService.initialize();

    // Focus Engine — initialized after UI mount, registered later
    this.focusEngine.initialize();

    this.logger.info('Services initialized.');
  }

  /**
   * Get the storage service (for settings view).
   */
  getStorage(): StorageService {
    return this.storage;
  }

  /**
   * Get the focus engine (for view focus management).
   */
  getFocusEngine(): FocusEngine {
    return this.focusEngine;
  }

  /**
   * Get the network service (for diagnostics).
   */
  getNetworkService(): NetworkService {
    return this.networkService;
  }

  // ─── Plugins ─────────────────────────────────────────────────

  /**
   * Discover and register all available plugins.
   */
  private async discoverPlugins(): Promise<void> {
    this.logger.info('Discovering plugins...');
    this.pluginLoader = new PluginLoader(this.registry);
    await this.pluginLoader.discoverPlugins();
    this.logger.info(`Discovered ${this.registry.count} plugin(s).`);
  }

  /**
   * Get the plugin registry for external access.
   */
  getRegistry(): PluginRegistry {
    return this.registry;
  }

  // ─── UI ──────────────────────────────────────────────────────

  /**
   * Mount the application user interface.
   * Replaces the splash screen with the main UI shell.
   */
  private mountUI(): void {
    if (!this.rootElement) {
      this.logger.error('Cannot mount UI: root element is null.');
      return;
    }

    this.logger.info('Mounting UI...');

    // Remove splash screen
    if (this.splashElement) {
      this.splashElement.remove();
      this.splashElement = null;
    }

    // Create main app shell structure
    const shell = document.createElement('div');
    shell.id = 'app-shell';
    shell.innerHTML = `
      <header id="app-topbar" class="topbar">
        <span id="app-title" class="topbar-title">Medhāra TV</span>
        <span id="app-status" class="topbar-status"></span>
      </header>
      <main id="app-content" class="content">
        <div id="app-home" class="view view-active">
          <h2 class="view-heading">Streaming Plugins</h2>
          <div id="plugin-grid" class="plugin-grid"></div>
        </div>
        <div id="app-plugin-container" class="view">
          <div id="plugin-iframe-container" class="iframe-container"></div>
        </div>
        <div id="app-settings" class="view">
          <div id="settings-content"></div>
        </div>
        <div id="app-developer" class="view">
          <div id="developer-content"></div>
        </div>
      </main>
      <footer id="app-bottombar" class="bottombar">
        <span id="nav-hints" class="bottombar-hints">
          ▲▼◀▶ Navigate  ·  OK Select  ·  ◀ Back  ·  EXIT Quit
        </span>
      </footer>
    `;

    this.rootElement.appendChild(shell);

    // Populate plugin grid
    this.renderPluginGrid();

    // Set up home focus layer
    this.setupHomeFocusLayer();

    this.logger.info('UI mounted.');
  }

  /**
   * Render the plugin grid on the home screen.
   */
  private renderPluginGrid(): void {
    const grid = document.getElementById('plugin-grid');
    if (!grid) {
      this.logger.error('Plugin grid element not found.');
      return;
    }

    const plugins = this.registry.getAllPlugins();

    if (plugins.length === 0) {
      grid.innerHTML = `
        <div class="plugin-grid-empty">
          <p>No plugins installed.</p>
          <p class="plugin-grid-hint">Add plugins to the <code>plugins/</code> directory.</p>
        </div>
      `;
      return;
    }

    for (const plugin of plugins) {
      const card = document.createElement('div');
      card.className = 'plugin-card';
      card.dataset.pluginId = plugin.id;
      card.setAttribute('tabindex', '-1');
      card.setAttribute('role', 'button');
      card.setAttribute('aria-label', `Launch ${plugin.name}`);

      card.innerHTML = `
        <div class="plugin-card-icon">${plugin.name.charAt(0).toUpperCase()}</div>
        <div class="plugin-card-name">${plugin.name}</div>
        <div class="plugin-card-version">v${plugin.version}</div>
        <div class="plugin-card-status status-${plugin.status.toLowerCase()}">${plugin.status}</div>
      `;

      card.addEventListener('click', () => {
        this.launchPlugin(plugin.id);
      });

      grid.appendChild(card);
    }
  }

  /**
   * Set up the home screen focus layer with plugin cards.
   */
  private setupHomeFocusLayer(): void {
    const pluginCards = document.querySelectorAll<HTMLElement>('.plugin-card');
    if (pluginCards.length === 0) return;

    const nodes = new Map<string, import('../core/types').FocusNode>();

    pluginCards.forEach((card) => {
      const pluginId = card.dataset.pluginId;
      if (!pluginId) return;

      const rect = card.getBoundingClientRect();
      const nodeId = `plugin-card-${pluginId}`;

      nodes.set(nodeId, {
        id: nodeId,
        element: card,
        rect,
        parentLayer: LAYER_HOME,
        onEnter: () => {
          this.launchPlugin(pluginId);
        },
        onBack: () => {
          // On the home screen, back does nothing (or could open settings)
          this.openSettings();
        },
      });
    });

    const homeLayer: FocusLayer = {
      id: LAYER_HOME,
      priority: 0,
      nodes,
    };

    this.focusEngine.pushLayer(homeLayer);

    // Register each node
    for (const [, node] of nodes) {
      this.focusEngine.registerNode(node);
    }

    this.logger.info(`Home focus layer set up with ${nodes.size} cards.`);
  }

  // ─── Plugin Launch ───────────────────────────────────────────

  /**
   * Launch a plugin by its ID.
   *
   * @param pluginId - The plugin to launch.
   */
  async launchPlugin(pluginId: string): Promise<void> {
    this.logger.info(`Launching plugin: ${pluginId}`);

    const container = document.getElementById('plugin-iframe-container');
    if (!container) {
      this.logger.error('Plugin container element not found.');
      return;
    }

    try {
      // Initialize the plugin if not already initialized
      const instance = this.registry.getInstance(pluginId);
      if (!instance) {
        await this.pluginLoader.initializePlugin(pluginId, container);
      }

      // Switch to plugin view
      this.showView('app-plugin-container');

      // Launch the plugin
      const plugin = this.registry.getInstance(pluginId);
      if (plugin) {
        await plugin.launch();
        this.registry.updateStatus(pluginId, PluginStatus.ACTIVE);
        this.transitionTo(AppState.ACTIVE);

        // Update top bar title
        const titleEl = document.getElementById('app-title');
        if (titleEl) {
          const entry = this.registry.getEntry(pluginId);
          titleEl.textContent = entry?.manifest.name ?? pluginId;
        }

        // Save as last plugin
        await this.storage.set(LAST_PLUGIN_KEY, pluginId);
      }
    } catch (error) {
      this.logger.error(`Failed to launch plugin "${pluginId}":`, error);
      this.showToast(`Plugin error: ${error instanceof Error ? error.message : 'Unknown error'}`);
    }
  }

  /**
   * Return to the home screen.
   */
  async goHome(): Promise<void> {
    // If a plugin is active, suspend it
    const activePlugins = this.registry.getEnabledPlugins();
    for (const descriptor of activePlugins) {
      if (descriptor.status === PluginStatus.ACTIVE) {
        this.registry.updateStatus(descriptor.id, PluginStatus.READY);
      }
    }

    this.showView('app-home');

    // Restore home focus layer
    const homeLayer = this.focusEngine['layers']?.find(
      (l: FocusLayer) => l.id === LAYER_HOME
    );
    if (!homeLayer) {
      this.setupHomeFocusLayer();
    }

    this.transitionTo(AppState.READY);

    const titleEl = document.getElementById('app-title');
    if (titleEl) {
      titleEl.textContent = 'Medhāra TV';
    }
  }

  // ─── Settings ────────────────────────────────────────────────

  /**
   * Open the settings view.
   */
  async openSettings(): Promise<void> {
    this.logger.info('Opening settings...');
    this.showView('app-settings');

    const content = document.getElementById('settings-content');
    if (!content) return;

    // Lazy-render settings content
    content.innerHTML = this.renderSettingsHTML();

    // Set up settings focus layer
    this.setupSettingsFocusLayer();

    this.transitionTo(AppState.READY);
  }

  /**
   * Render settings view HTML.
   */
  private renderSettingsHTML(): string {
    const plugins = this.registry.getAllPlugins();
    const pluginItems = plugins
      .map((p) => {
        const enabled = this.settings.pluginEnabled[p.id] !== false;
        return `
          <div class="plugin-manager-item" data-plugin-id="${p.id}" tabindex="-1">
            <div class="plugin-manager-info">
              <div class="plugin-manager-name">${p.name}</div>
              <div class="plugin-manager-version">v${p.version} — ${p.description}</div>
            </div>
            <div class="plugin-manager-toggle${enabled ? ' active' : ''}" 
                 id="toggle-${p.id}" tabindex="-1">
            </div>
          </div>
        `;
      })
      .join('');

    return `
      <h2 class="view-heading">Settings</h2>

      <div class="settings-group">
        <div class="settings-group-title">Plugins</div>
        ${pluginItems}
      </div>

      <div class="settings-group">
        <div class="settings-group-title">Display</div>
        <div class="settings-item" id="setting-theme" tabindex="-1">
          <span class="settings-item-label">Theme</span>
          <span class="settings-item-value">${this.settings.theme === 'dark' ? 'Dark' : 'Light'}</span>
        </div>
      </div>

      <div class="settings-group">
        <div class="settings-group-title">Developer</div>
        <div class="settings-item" id="setting-dev-mode" tabindex="-1">
          <span class="settings-item-label">Developer Mode</span>
          <span class="settings-item-value">${this.settings.developerMode ? 'On' : 'Off'}</span>
        </div>
        ${this.settings.developerMode ? `
          <div class="settings-item" id="setting-dev-console" tabindex="-1">
            <span class="settings-item-label">Open Developer Console</span>
            <span class="settings-item-value">→</span>
          </div>
        ` : ''}
      </div>

      <div class="settings-group">
        <div class="settings-group-title">About</div>
        <div class="settings-item" tabindex="-1">
          <span class="settings-item-label">Version</span>
          <span class="settings-item-value">0.1.0</span>
        </div>
        <div class="settings-item" tabindex="-1">
          <span class="settings-item-label">Storage Backend</span>
          <span class="settings-item-value">${this.storage.getBackendName()}</span>
        </div>
      </div>
    `;
  }

  /**
   * Set up the settings view focus layer.
   */
  private setupSettingsFocusLayer(): void {
    const items = document.querySelectorAll<HTMLElement>(
      '#settings-content [tabindex="-1"]'
    );
    if (items.length === 0) return;

    const nodes = new Map<string, import('../core/types').FocusNode>();

    items.forEach((item) => {
      const itemId = item.id || `settings-item-${Math.random().toString(36).slice(2, 8)}`;
      if (!item.id) item.id = itemId;

      const rect = item.getBoundingClientRect();

      nodes.set(itemId, {
        id: itemId,
        element: item,
        rect,
        parentLayer: LAYER_SETTINGS,
        onEnter: () => this.handleSettingsAction(itemId),
        onBack: () => {
          this.goHome();
        },
      });
    });

    const settingsLayer: FocusLayer = {
      id: LAYER_SETTINGS,
      priority: 1,
      nodes,
    };

    this.focusEngine.pushLayer(settingsLayer);

    for (const [, node] of nodes) {
      this.focusEngine.registerNode(node);
    }
  }

  /**
   * Handle a settings action based on element ID.
   */
  private handleSettingsAction(elementId: string): void {
    switch (elementId) {
      case 'setting-theme':
        this.toggleTheme();
        break;
      case 'setting-dev-mode':
        this.toggleDevMode();
        break;
      case 'setting-dev-console':
        this.openDeveloperView();
        break;
      default:
        // Check if it's a plugin toggle
        if (elementId.startsWith('toggle-')) {
          const pluginId = elementId.replace('toggle-', '');
          this.togglePlugin(pluginId);
        }
        break;
    }
  }

  /**
   * Toggle between dark and light theme.
   */
  private toggleTheme(): void {
    const newTheme = this.settings.theme === 'dark' ? 'light' : 'dark';
    document.body.classList.toggle('theme-light', newTheme === 'light');
    document.body.classList.toggle('theme-dark', newTheme === 'dark');
    this.updateSetting('theme', newTheme);

    // Refresh settings display
    const valueEl = document.querySelector('#setting-theme .settings-item-value');
    if (valueEl) {
      valueEl.textContent = newTheme === 'dark' ? 'Dark' : 'Light';
    }
  }

  /**
   * Toggle developer mode.
   */
  private toggleDevMode(): void {
    const newValue = !this.settings.developerMode;
    this.updateSetting('developerMode', newValue);

    // Refresh settings display
    const valueEl = document.querySelector('#setting-dev-mode .settings-item-value');
    if (valueEl) {
      valueEl.textContent = newValue ? 'On' : 'Off';
    }

    // Refresh entire settings view to show/hide dev options
    this.openSettings();
  }

  /**
   * Toggle a plugin's enabled state.
   */
  private togglePlugin(pluginId: string): void {
    const current = this.settings.pluginEnabled[pluginId] !== false;
    this.settings.pluginEnabled[pluginId] = !current;
    this.saveSettings();

    // Update toggle visual
    const toggle = document.querySelector(`#toggle-${pluginId}`);
    if (toggle) {
      toggle.classList.toggle('active');
    }

    // Update registry status
    if (!current) {
      this.registry.updateStatus(pluginId, PluginStatus.READY);
    } else {
      this.registry.updateStatus(pluginId, PluginStatus.DISABLED);
    }

    this.showToast(`${!current ? 'Enabled' : 'Disabled'} ${pluginId}`);
  }

  // ─── Developer View ──────────────────────────────────────────

  /**
   * Open the developer view.
   */
  private async openDeveloperView(): Promise<void> {
    if (!this.settings.developerMode) {
      this.showToast('Developer mode is off.');
      return;
    }

    this.logger.info('Opening developer view...');
    this.showView('app-developer');

    const content = document.getElementById('developer-content');
    if (!content) return;

    content.innerHTML = this.renderDeveloperHTML();

    // Set up developer focus layer
    this.setupDeveloperFocusLayer();
  }

  /**
   * Render developer view HTML.
   */
  private renderDeveloperHTML(): string {
    const plugins = this.registry.getAllPlugins();
    const pluginRows = plugins
      .map(
        (p) => `
        <div class="settings-item" tabindex="-1">
          <span class="settings-item-label">${p.name}</span>
          <span class="settings-item-value status-${p.status.toLowerCase()}">${p.status}</span>
        </div>
      `
      )
      .join('');

    const logHistory = AppLogger.getHistory();
    const logLines = logHistory
      .slice(-50)
      .map(
        (entry) =>
          `<div class="dev-console-line dev-console-line-${LogLevel[entry.level].toLowerCase()}">
            [${entry.source}] ${entry.message}
          </div>`
      )
      .join('');

    const network = this.networkService.getState();

    return `
      <h2 class="view-heading">Developer Mode</h2>

      <div class="settings-group">
        <div class="settings-group-title">Plugins (${plugins.length})</div>
        ${pluginRows}
      </div>

      <div class="settings-group">
        <div class="settings-group-title">Log Console</div>
        <div class="dev-console" style="display:flex;position:relative;bottom:auto;height:200px;">
          <div class="dev-console-output" style="flex:1;overflow-y:auto;padding:8px 16px;">
            ${logLines}
          </div>
        </div>
      </div>

      <div class="settings-group">
        <div class="settings-group-title">Network</div>
        <div class="settings-item" tabindex="-1">
          <span class="settings-item-label">Status</span>
          <span class="settings-item-value">${network.connected ? 'Connected' : 'Disconnected'}</span>
        </div>
        <div class="settings-item" tabindex="-1">
          <span class="settings-item-label">Type</span>
          <span class="settings-item-value">${network.type}</span>
        </div>
      </div>

      <div class="settings-group">
        <div class="settings-group-title">Storage</div>
        <div class="settings-item" tabindex="-1">
          <span class="settings-item-label">Backend</span>
          <span class="settings-item-value">${this.storage.getBackendName()}</span>
        </div>
      </div>
    `;
  }

  /**
   * Set up the developer view focus layer.
   */
  private setupDeveloperFocusLayer(): void {
    const items = document.querySelectorAll<HTMLElement>(
      '#developer-content [tabindex="-1"]'
    );
    if (items.length === 0) return;

    const nodes = new Map<string, import('../core/types').FocusNode>();

    items.forEach((item) => {
      const itemId =
        item.id || `dev-item-${Math.random().toString(36).slice(2, 8)}`;
      if (!item.id) item.id = itemId;

      const rect = item.getBoundingClientRect();

      nodes.set(itemId, {
        id: itemId,
        element: item,
        rect,
        parentLayer: LAYER_DEVELOPER,
        onEnter: () => {},
        onBack: () => this.openSettings(),
      });
    });

    const devLayer: FocusLayer = {
      id: LAYER_DEVELOPER,
      priority: 2,
      nodes,
    };

    this.focusEngine.pushLayer(devLayer);

    for (const [, node] of nodes) {
      this.focusEngine.registerNode(node);
    }
  }

  // ─── View Management ─────────────────────────────────────────

  /**
   * Show a specific view, hiding all others.
   *
   * @param viewId - The ID of the view element to show.
   */
  private showView(viewId: string): void {
    const views = document.querySelectorAll('.view');
    views.forEach((view) => view.classList.remove('view-active'));

    const target = document.getElementById(viewId);
    if (target) {
      target.classList.add('view-active');
    }
  }

  // ─── Lifecycle ───────────────────────────────────────────────

  /**
   * Set up visibility change and other lifecycle listeners.
   */
  private setupLifecycleListeners(): void {
    // Tizen visibility change (app goes to background/foreground)
    document.addEventListener('visibilitychange', () => {
      if (document.hidden) {
        this.onSuspend();
      } else {
        this.onResume();
      }
    });

    // Remote control key events for app-level shortcuts
    document.addEventListener('keydown', (event: KeyboardEvent) => {
      this.handleKeyEvent(event);
    });

    this.logger.info('Lifecycle listeners registered.');
  }

  /**
   * Handle app going to background.
   */
  private onSuspend(): void {
    this.logger.info('App suspended.');
    this.transitionTo(AppState.SUSPENDED);

    // Save settings and session state
    this.saveSettings();
  }

  /**
   * Handle app returning to foreground.
   */
  private onResume(): void {
    this.logger.info('App resumed.');
    this.transitionTo(AppState.READY);
  }

  // ─── Key Handling ────────────────────────────────────────────

  /**
   * Handle remote control key events for app-level shortcuts.
   * Directional navigation and Enter are handled by FocusEngine.
   */
  private handleKeyEvent(event: KeyboardEvent): void {
    switch (event.key) {
      case 'Back':
      case 'Escape':
        // Return to home from plugin view
        {
          const pluginView = document.getElementById('app-plugin-container');
          if (pluginView?.classList.contains('view-active')) {
            event.preventDefault();
            this.goHome();
          }
        }
        // Return to settings from developer view
        {
          const devView = document.getElementById('app-developer');
          if (devView?.classList.contains('view-active')) {
            event.preventDefault();
            this.openSettings();
          }
        }
        // Return to home from settings
        {
          const settingsView = document.getElementById('app-settings');
          if (settingsView?.classList.contains('view-active')) {
            event.preventDefault();
            this.goHome();
          }
        }
        break;

      case 'Home':
      case 'Exit':
        event.preventDefault();
        this.goHome();
        break;

      // Settings shortcut: F8 or key code 119
      case 'F8':
      case 'Settings':
        event.preventDefault();
        this.openSettings();
        break;

      // Developer shortcut: F4
      case 'F4':
        event.preventDefault();
        this.openDeveloperView();
        break;

      default:
        // Arrow keys and Enter are handled by FocusEngine via its own listener
        break;
    }
  }

  // ─── Auto-Launch ─────────────────────────────────────────────

  /**
   * Handle auto-launch logic based on settings.
   */
  private async handleAutoLaunch(): Promise<void> {
    if (!this.settings.autoLaunch) {
      this.logger.info('Auto-launch disabled.');
      return;
    }

    // Check for a default plugin
    let pluginId = this.settings.defaultPluginId;

    // If no default, try last used plugin
    if (!pluginId && this.settings.restoreLastSession) {
      try {
        pluginId = await this.storage.get<string>(LAST_PLUGIN_KEY, '') ?? '';
      } catch {
        // Ignore read errors
      }
    }

    if (pluginId) {
      const plugin = this.registry.getEntry(pluginId);
      if (plugin && plugin.status !== PluginStatus.DISABLED) {
        this.logger.info(`Auto-launching plugin: ${pluginId}`);
        await this.launchPlugin(pluginId);
      } else {
        this.logger.info(`Auto-launch plugin "${pluginId}" not available.`);
      }
    }
  }

  // ─── Utility Methods ─────────────────────────────────────────

  /**
   * Transition the application state machine.
   */
  private transitionTo(newState: AppState): void {
    const previous = this.state;
    this.state = newState;
    this.logger.debug(`State: ${previous} → ${newState}`);

    // Update status indicator if present
    const statusEl = document.getElementById('app-status');
    if (statusEl) {
      statusEl.textContent = newState;
    }
  }

  /**
   * Show a fatal error overlay when the app cannot recover.
   */
  private showFatalError(error: AppError): void {
    if (!this.rootElement) return;

    // Remove splash and any existing content
    this.rootElement.innerHTML = '';

    const errorOverlay = document.createElement('div');
    errorOverlay.id = 'fatal-error';
    errorOverlay.className = 'fatal-error';
    errorOverlay.innerHTML = `
      <div class="fatal-error-content">
        <h1>Startup Error</h1>
        <p>${error.message}</p>
        <p class="fatal-error-code">${error.code}</p>
        <p class="fatal-error-hint">Please restart the application.</p>
      </div>
    `;

    this.rootElement.appendChild(errorOverlay);
  }

  /**
   * Show a toast notification.
   */
  showToast(message: string): void {
    let toast = document.getElementById('app-toast');
    if (!toast) {
      toast = document.createElement('div');
      toast.id = 'app-toast';
      toast.className = 'toast';
      this.rootElement?.appendChild(toast);
    }

    toast.textContent = message;
    toast.classList.add('toast-visible');

    // Auto-hide after 3 seconds
    setTimeout(() => {
      toast?.classList.remove('toast-visible');
    }, 3000);
  }

  // ─── Cleanup ─────────────────────────────────────────────────

  /**
   * Clean shutdown of the application.
   */
  async shutdown(): Promise<void> {
    this.logger.info('Shutting down...');

    // Save settings
    await this.saveSettings();

    // Destroy services
    this.focusEngine.destroy();
    this.networkService.destroy();

    // Destroy all plugins
    const plugins = this.registry.getAllPlugins();
    for (const plugin of plugins) {
      if (plugin.status !== PluginStatus.DESTROYED) {
        try {
          await this.pluginLoader.destroyPlugin(plugin.id);
        } catch (error) {
          this.logger.error(`Error destroying plugin "${plugin.id}":`, error);
        }
      }
    }

    this.transitionTo(AppState.DESTROYED);
    this.logger.info('Shutdown complete.');
  }
}

// Re-export types needed by consumers
export { AppState } from './types';
export { PluginStatus } from './types';
