/**
 * Focus Engine — TV Remote Navigation via Roving Tabindex
 *
 * Implements the IFocusEngine interface using the roving tabindex pattern:
 * - Only one element has tabindex="0" (the currently focused element)
 * - All others have tabindex="-1"
 * - On directional input (arrow keys), compute the next focus target
 *   using pixel-distance heuristics when no explicit direction is set
 * - Supports layered focus contexts (e.g., home grid, settings list, plugin iframe)
 *
 * ADR-007: Focus Management via Software Roving Tabindex over Hardware Cursor
 *
 * Design decisions:
 * - Pixel-distance fallback when no explicit up/down/left/right targets are set
 *   allows elements to be arranged in any CSS layout (grid, flex, absolute)
 * - Focus layers allow the plugin iframe to have its own navigation context
 *   separate from the shell UI
 * - Visual focus indicator is managed via CSS class (.focus-highlight)
 *   applied to the currently focused element
 */

import { IFocusEngine } from '../core/interfaces';
import { FocusNode, FocusLayer } from '../core/types';
import { AppLogger } from './logger';

// ══════════════════════════════════════════════════════════════════════
// Constants
// ══════════════════════════════════════════════════════════════════════

/** CSS class applied to the currently focused element. */
const FOCUS_CLASS = 'focus-highlight';

/** Minimum edge distance (px) to consider an element as "in the direction".
 *  Used to prevent elements that are far off-axis from being selected. */
const MIN_EDGE_DISTANCE = 10;

// ══════════════════════════════════════════════════════════════════════
// Focus Engine
// ══════════════════════════════════════════════════════════════════════

export class FocusEngine implements IFocusEngine {
  private readonly logger = new AppLogger('FocusEngine');

  /** All registered focus nodes, keyed by ID. */
  private nodes: Map<string, FocusNode> = new Map();

  /** Focus layers stack. The topmost layer is active. */
  private layers: FocusLayer[] = [];

  /** ID of the currently focused node. */
  private currentFocusId: string | null = null;

  /** Keyboard event handler bound to this instance (for cleanup). */
  private boundKeyHandler: ((event: KeyboardEvent) => void) | null = null;

  // ─── Initialization ──────────────────────────────────────────────

  /**
   * Initialize the focus engine and attach keyboard event listeners.
   */
  initialize(): void {
    this.logger.info('Initializing focus engine...');

    // Remove existing listener if re-initializing
    if (this.boundKeyHandler) {
      document.removeEventListener('keydown', this.boundKeyHandler);
    }

    this.boundKeyHandler = this.handleKeyEvent.bind(this);
    document.addEventListener('keydown', this.boundKeyHandler);

    this.logger.info('Focus engine initialized.');
  }

  // ─── Node Registration ───────────────────────────────────────────

  /**
   * Register a focusable node.
   * If it's the first node in its layer, it's auto-focused.
   *
   * @param node - The node to register.
   */
  registerNode(node: FocusNode): void {
    if (this.nodes.has(node.id)) {
      this.logger.warn(`Node "${node.id}" already registered — updating.`);
    }

    this.nodes.set(node.id, node);

    // Apply tabindex
    if (node.element) {
      node.element.setAttribute('tabindex', '-1');
    }

    // If this is the first node in the active layer, auto-focus it
    const activeLayer = this.getActiveLayer();
    if (activeLayer && node.parentLayer === activeLayer.id) {
      if (!this.currentFocusId) {
        this.setFocus(node.id);
      }
    }

    this.logger.debug(`Node registered: ${node.id}`);
  }

  /**
   * Unregister a focusable node.
   *
   * @param nodeId - The ID of the node to remove.
   */
  unregisterNode(nodeId: string): void {
    const node = this.nodes.get(nodeId);
    if (node?.element) {
      node.element.removeAttribute('tabindex');
      node.element.classList.remove(FOCUS_CLASS);
    }

    this.nodes.delete(nodeId);

    // If the removed node was focused, try to focus another node
    if (this.currentFocusId === nodeId) {
      this.currentFocusId = null;
      const activeLayer = this.getActiveLayer();
      if (activeLayer && activeLayer.nodes.size > 0) {
        // Focus the first remaining node
        const firstNode = activeLayer.nodes.values().next().value;
        if (firstNode) {
          this.setFocus(firstNode.id);
        }
      }
    }

    this.logger.debug(`Node unregistered: ${nodeId}`);
  }

  // ─── Movement ────────────────────────────────────────────────────

  /**
   * Move focus up.
   *
   * @returns The newly focused node, or null if no movement was possible.
   */
  moveUp(): FocusNode | null {
    return this.moveDirection('up');
  }

  /**
   * Move focus down.
   *
   * @returns The newly focused node, or null if no movement was possible.
   */
  moveDown(): FocusNode | null {
    return this.moveDirection('down');
  }

  /**
   * Move focus left.
   *
   * @returns The newly focused node, or null if no movement was possible.
   */
  moveLeft(): FocusNode | null {
    return this.moveDirection('left');
  }

  /**
   * Move focus right.
   *
   * @returns The newly focused node, or null if no movement was possible.
   */
  moveRight(): FocusNode | null {
    return this.moveDirection('right');
  }

  /**
   * Execute the currently focused node's `onEnter` action.
   */
  enter(): void {
    const current = this.getCurrentFocus();
    if (current) {
      this.logger.debug(`Enter on node: ${current.id}`);
      current.onEnter();
    }
  }

  /**
   * Execute the currently focused node's `onBack` action, or pop the focus layer.
   */
  back(): void {
    const current = this.getCurrentFocus();

    // If the current node has a back handler, call it
    if (current?.onBack) {
      this.logger.debug(`Back on node: ${current.id}`);
      current.onBack();
      return;
    }

    // Otherwise, pop the current layer if there's more than one
    if (this.layers.length > 1) {
      const popped = this.popLayer();
      if (popped) {
        this.logger.debug(`Popped layer: ${popped.id}`);
      }
    }
  }

  // ─── Focus Management ────────────────────────────────────────────

  /**
   * Set focus to a specific node by ID.
   *
   * @param nodeId - The ID of the node to focus.
   */
  setFocus(nodeId: string): void {
    const node = this.nodes.get(nodeId);
    if (!node) {
      this.logger.warn(`Cannot set focus: node "${nodeId}" not found.`);
      return;
    }

    // Remove focus from the current node
    this.clearCurrentFocus();

    // Set focus on the new node
    this.currentFocusId = nodeId;

    if (node.element) {
      node.element.setAttribute('tabindex', '0');
      node.element.classList.add(FOCUS_CLASS);
      node.element.focus();
    }

    this.logger.debug(`Focus set: ${nodeId}`);
  }

  /**
   * Get the currently focused node.
   *
   * @returns The focused node, or null if nothing is focused.
   */
  getCurrentFocus(): FocusNode | null {
    if (!this.currentFocusId) return null;
    return this.nodes.get(this.currentFocusId) ?? null;
  }

  // ─── Layer Management ────────────────────────────────────────────

  /**
   * Push a new focus layer onto the stack.
   * The new layer becomes the active focus context.
   *
   * @param layer - The layer to push.
   */
  pushLayer(layer: FocusLayer): void {
    this.layers.push(layer);
    this.logger.debug(`Layer pushed: ${layer.id} (depth: ${this.layers.length})`);
  }

  /**
   * Pop the current focus layer and restore the previous one.
   *
   * @returns The popped layer, or null if only one layer remains.
   */
  popLayer(): FocusLayer | null {
    if (this.layers.length <= 1) {
      this.logger.debug('Cannot pop the last layer.');
      return null;
    }

    const popped = this.layers.pop()!;

    // Restore focus to the previous layer's last focused node
    const restoredLayer = this.getActiveLayer();
    if (restoredLayer && restoredLayer.nodes.size > 0) {
      // Try to find the node that was focused in this layer
      const firstNode = restoredLayer.nodes.values().next().value;
      if (firstNode) {
        this.setFocus(firstNode.id);
      }
    }

    this.logger.debug(`Layer popped: ${popped.id} (depth: ${this.layers.length})`);
    return popped;
  }

  /**
   * Get the currently active (topmost) focus layer.
   *
   * @returns The active layer, or the default layer if none exists.
   */
  private getActiveLayer(): FocusLayer | null {
    if (this.layers.length === 0) return null;
    return this.layers[this.layers.length - 1];
  }

  // ─── Destruction ─────────────────────────────────────────────────

  /**
   * Destroy the focus engine and clean up all listeners.
   */
  destroy(): void {
    if (this.boundKeyHandler) {
      document.removeEventListener('keydown', this.boundKeyHandler);
      this.boundKeyHandler = null;
    }

    this.clearCurrentFocus();
    this.nodes.clear();
    this.layers = [];
    this.currentFocusId = null;

    this.logger.info('Focus engine destroyed.');
  }

  // ─── Private Methods ─────────────────────────────────────────────

  /**
   * Clear focus from the currently focused node.
   */
  private clearCurrentFocus(): void {
    if (this.currentFocusId) {
      const current = this.nodes.get(this.currentFocusId);
      if (current?.element) {
        current.element.setAttribute('tabindex', '-1');
        current.element.classList.remove(FOCUS_CLASS);
      }
      this.currentFocusId = null;
    }
  }

  /**
   * Move focus in a given direction.
   *
   * @param direction - The direction to move.
   * @returns The newly focused node, or null.
   */
  private moveDirection(
    direction: 'up' | 'down' | 'left' | 'right'
  ): FocusNode | null {
    const current = this.getCurrentFocus();
    if (!current) return null;

    const activeLayer = this.getActiveLayer();
    if (!activeLayer) return null;

    // 1. Check for explicit direction target
    const explicitTargetId = current[direction];
    if (explicitTargetId) {
      const explicitTarget = this.nodes.get(explicitTargetId);
      if (explicitTarget && explicitTarget.parentLayer === activeLayer.id) {
        this.setFocus(explicitTarget.id);
        return explicitTarget;
      }
    }

    // 2. Fall back to pixel-distance heuristic
    const candidates = this.findCandidatesInDirection(
      current,
      direction,
      activeLayer
    );
    const best = this.findClosestNode(current, direction, candidates);

    if (best) {
      this.setFocus(best.id);
    }

    return best ?? null;
  }

  /**
   * Find candidate nodes in the given direction from the current node.
   * Only considers nodes in the same focus layer.
   *
   * @param current - The current focus node.
   * @param direction - The direction to search.
   * @param layer - The active focus layer.
   * @returns Array of candidate nodes.
   */
  private findCandidatesInDirection(
    current: FocusNode,
    direction: 'up' | 'down' | 'left' | 'right',
    layer: FocusLayer
  ): FocusNode[] {
    const currentRect = current.rect;
    const candidates: FocusNode[] = [];

    for (const [, node] of layer.nodes) {
      if (node.id === current.id) continue;
      if (!node.element) continue;

      // Update the node's rect in case the DOM has changed
      node.rect = node.element.getBoundingClientRect();
      const nodeRect = node.rect;

      // Check direction using edge intersection
      let inDirection = false;

      switch (direction) {
        case 'down':
          inDirection =
            nodeRect.top >= currentRect.bottom - MIN_EDGE_DISTANCE;
          break;
        case 'up':
          inDirection =
            nodeRect.bottom <= currentRect.top + MIN_EDGE_DISTANCE;
          break;
        case 'right':
          inDirection =
            nodeRect.left >= currentRect.right - MIN_EDGE_DISTANCE;
          break;
        case 'left':
          inDirection =
            nodeRect.right <= currentRect.left + MIN_EDGE_DISTANCE;
          break;
      }

      if (inDirection) {
        candidates.push(node);
      }
    }

    return candidates;
  }

  /**
   * Find the closest node in a given direction using pixel distance.
   * Uses the perpendicular distance to prioritize nodes that are
   * most aligned with the direction axis.
   *
   * @param current - The current focus node.
   * @param direction - The direction to search.
   * @param candidates - Array of candidate nodes to evaluate.
   * @returns The closest node, or null if no candidates.
   */
  private findClosestNode(
    current: FocusNode,
    direction: 'up' | 'down' | 'left' | 'right',
    candidates: FocusNode[]
  ): FocusNode | null {
    if (candidates.length === 0) return null;

    const currentRect = current.rect;
    const currentCenter = this.getCenter(currentRect);

    let bestNode: FocusNode | null = null;
    let bestScore = Infinity;

    for (const node of candidates) {
      const nodeRect = node.rect;
      const nodeCenter = this.getCenter(nodeRect);

      let parallelDistance: number;
      let perpendicularDistance: number;

      switch (direction) {
        case 'up':
        case 'down':
          // Parallel: vertical distance
          parallelDistance = Math.abs(nodeCenter.y - currentCenter.y);
          // Perpendicular: horizontal distance (off-axis penalty)
          perpendicularDistance = Math.abs(nodeCenter.x - currentCenter.x);
          break;
        case 'left':
        case 'right':
          // Parallel: horizontal distance
          parallelDistance = Math.abs(nodeCenter.x - currentCenter.x);
          // Perpendicular: vertical distance (off-axis penalty)
          perpendicularDistance = Math.abs(nodeCenter.y - currentCenter.y);
          break;
      }

      // Score: prefer nodes with smaller perpendicular distance
      // and smaller parallel distance (closer is better)
      // Perpendicular has higher weight to keep focus on the same row/column
      const score = perpendicularDistance * 3 + parallelDistance;

      if (score < bestScore) {
        bestScore = score;
        bestNode = node;
      }
    }

    return bestNode;
  }

  /**
   * Get the center point of a DOM rectangle.
   */
  private getCenter(rect: DOMRect): { x: number; y: number } {
    return {
      x: rect.left + rect.width / 2,
      y: rect.top + rect.height / 2,
    };
  }

  // ─── Key Event Handler ───────────────────────────────────────────

  /**
   * Handle keyboard (remote control) key events.
   * This is attached to `document.keydown` during initialize.
   *
   * @param event - The keyboard event.
   */
  private handleKeyEvent(event: KeyboardEvent): void {
    // Process only if the event target is within our app
    const app = document.getElementById('app');
    if (!app || !app.contains(event.target as Node)) {
      return;
    }

    switch (event.key) {
      case 'ArrowUp':
        event.preventDefault();
        this.moveUp();
        break;

      case 'ArrowDown':
        event.preventDefault();
        this.moveDown();
        break;

      case 'ArrowLeft':
        event.preventDefault();
        this.moveLeft();
        break;

      case 'ArrowRight':
        event.preventDefault();
        this.moveRight();
        break;

      case 'Enter':
        event.preventDefault();
        this.enter();
        break;

      case 'Back':
      case 'Escape':
        // Back is handled in app.ts at the app level
        // Focus engine handles back only if there's a layer stack to pop
        if (this.layers.length > 1 && !this.isPluginLayer()) {
          event.preventDefault();
          this.back();
        }
        break;

      default:
        // Unhandled keys pass through to app.ts
        break;
    }
  }

  /**
   * Check if the active focus layer is a plugin layer.
   * Plugin layers have IDs starting with 'plugin-'.
   */
  private isPluginLayer(): boolean {
    const active = this.getActiveLayer();
    return active?.id.startsWith('plugin-') ?? false;
  }
}
