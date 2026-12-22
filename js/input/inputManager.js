// Unified Mouse, Touch, and Full Mobile+Desktop Keyboard Controller
// Enables 100% playable Bloons TD with keyboard-only (e.g. phone/tablet + Bluetooth keyboard),
// touch-only, or mouse+keyboard without ever hijacking text inputs!

import { WORLD_WIDTH, WORLD_HEIGHT } from '../config/maps.js?v=1.4';
import { TOWER_LIST } from '../config/towers.js?v=1.4';

export class InputManager {
  constructor(canvas, renderer, callbacks) {
    this.canvas = canvas;
    this.renderer = renderer;
    this.cb = callbacks;

    this.cursorX = WORLD_WIDTH * 0.5;
    this.cursorY = WORLD_HEIGHT * 0.5;
    this.keysHeld = new Set();
    this.lastInputMode = 'mouse'; // 'mouse' | 'touch' | 'keyboard'
    this.isTouchDragging = false;
    this.activeTouchId = null;
    this.cursorSpeed = 360; // logical px/sec

    this.onKeyDown = this.handleKeyDown.bind(this);
    this.onKeyUp = this.handleKeyUp.bind(this);
    this.onWindowBlur = () => this.keysHeld.clear();

    this.bindEvents();
  }

  isTypingInInput(target) {
    if (!target) return false;
    const tag = target.tagName;
    return (
      tag === 'INPUT' ||
      tag === 'TEXTAREA' ||
      tag === 'SELECT' ||
      target.isContentEditable
    );
  }

  bindEvents() {
    window.addEventListener('keydown', this.onKeyDown, { passive: false });
    window.addEventListener('keyup', this.onKeyUp);
    window.addEventListener('blur', this.onWindowBlur);
    document.addEventListener('visibilitychange', this.onWindowBlur);

    // Mouse / pointer on canvas
    this.canvas.addEventListener('pointermove', (e) => {
      if (e.pointerType === 'touch') return;
      this.lastInputMode = 'mouse';
      const pos = this.renderer.clientToWorld(e.clientX, e.clientY);
      this.cursorX = pos.x;
      this.cursorY = pos.y;
      this.cb.onCursorMove?.(this.cursorX, this.cursorY, false);
    });

    this.canvas.addEventListener('pointerdown', (e) => {
      if (e.pointerType === 'touch') return;
      if (e.button === 2) {
        this.cb.onCancel?.();
        return;
      }
      if (e.button !== 0) return;
      this.lastInputMode = 'mouse';
      const pos = this.renderer.clientToWorld(e.clientX, e.clientY);
      this.cursorX = pos.x;
      this.cursorY = pos.y;
      this.cb.onPrimaryAction?.(this.cursorX, this.cursorY);
    });

    this.canvas.addEventListener('contextmenu', (e) => {
      e.preventDefault();
      this.cb.onCancel?.();
    });

    // Dedicated ergonomic touch handling (floating upward offset when placing so thumb doesn't hide tower)
    this.canvas.addEventListener(
      'touchstart',
      (e) => {
        if (e.touches.length === 0) return;
        e.preventDefault();
        this.lastInputMode = 'touch';
        const touch = e.changedTouches[0];
        this.activeTouchId = touch.identifier;
        const raw = this.renderer.clientToWorld(touch.clientX, touch.clientY);
        const placing = this.cb.isPlacing?.();
        this.cursorX = raw.x;
        this.cursorY = placing ? Math.max(24, raw.y - 36) : raw.y;
        this.isTouchDragging = Boolean(placing);
        this.cb.onCursorMove?.(this.cursorX, this.cursorY, false);
        if (!placing) {
          this.cb.onPrimaryAction?.(this.cursorX, this.cursorY);
        }
      },
      { passive: false }
    );

    this.canvas.addEventListener(
      'touchmove',
      (e) => {
        if (this.activeTouchId === null) return;
        const touch = Array.from(e.touches).find((t) => t.identifier === this.activeTouchId);
        if (!touch) return;
        e.preventDefault();
        const raw = this.renderer.clientToWorld(touch.clientX, touch.clientY);
        const placing = this.cb.isPlacing?.();
        this.cursorX = raw.x;
        this.cursorY = placing ? Math.max(24, raw.y - 36) : raw.y;
        this.cb.onCursorMove?.(this.cursorX, this.cursorY, false);
      },
      { passive: false }
    );

    this.canvas.addEventListener(
      'touchend',
      (e) => {
        const touch = Array.from(e.changedTouches).find((t) => t.identifier === this.activeTouchId);
        if (!touch) return;
        e.preventDefault();
        this.activeTouchId = null;
        if (this.isTouchDragging && this.cb.isPlacing?.()) {
          this.isTouchDragging = false;
          this.cb.onPrimaryAction?.(this.cursorX, this.cursorY);
        }
      },
      { passive: false }
    );

    this.canvas.addEventListener('touchcancel', () => {
      this.activeTouchId = null;
      this.isTouchDragging = false;
    });
  }

  handleKeyDown(e) {
    // Allow Escape inside chat/inputs to smoothly return focus to the game
    if (this.isTypingInInput(e.target)) {
      if (e.key === 'Escape') {
        e.target.blur();
        this.cb.onCloseModals?.();
      }
      return;
    }

    // Do not intercept browser shortcuts (Cmd/Ctrl+R, Cmd+L, etc.)
    if (e.metaKey || e.ctrlKey || e.altKey) return;

    const code = e.code || '';
    const key = (e.key || '').toLowerCase();

    // Always allow Escape to close Help / Pause / Chat modals cleanly
    if (key === 'escape' && !e.repeat) {
      if (this.cb.isAnyModalOpen?.()) {
        e.preventDefault();
        this.cb.onCloseModals?.();
        return;
      }
    }

    // Only drive gameplay hotkeys when gameplay screen is active
    if (!this.cb.isGameActive?.()) return;

    // Movement keys (Arrow keys & WASD)
    const moveKeys = new Set([
      'ArrowUp',
      'ArrowDown',
      'ArrowLeft',
      'ArrowRight',
      'KeyW',
      'KeyA',
      'KeyS',
      'KeyD',
    ]);
    if (moveKeys.has(code) || ['arrowup', 'arrowdown', 'arrowleft', 'arrowright', 'w', 'a', 's', 'd'].includes(key)) {
      e.preventDefault();
      this.lastInputMode = 'keyboard';
      this.keysHeld.add(code || key);
      this.cb.onKeyboardActive?.();
      return;
    }

    if (code === 'ShiftLeft' || code === 'ShiftRight' || key === 'shift') {
      this.keysHeld.add('Shift');
      return;
    }

    // Prevent key repeat on discrete action triggers
    if (e.repeat) return;

    // 1..8 Tower hotkeys
    if (/^[1-8]$/.test(key)) {
      e.preventDefault();
      this.lastInputMode = 'keyboard';
      const idx = Number(key) - 1;
      const towerId = TOWER_LIST[idx];
      if (towerId) {
        this.cb.onSelectShopTower?.(towerId);
      }
      return;
    }

    // Confirm / Place / Select / Start Round
    if (key === 'enter' || code === 'Space' || key === ' ') {
      e.preventDefault();
      this.lastInputMode = 'keyboard';
      if (key === 'enter') {
        this.cb.onKeyboardConfirm?.(this.cursorX, this.cursorY);
      } else {
        this.cb.onSpaceAction?.(this.cursorX, this.cursorY);
      }
      return;
    }

    if (key === 'escape' || key === 'backspace') {
      e.preventDefault();
      this.cb.onCancel?.();
      return;
    }

    if (key === 'n') {
      e.preventDefault();
      this.cb.onStartRound?.();
      return;
    }

    if (key === 'f') {
      e.preventDefault();
      this.cb.onToggleSpeed?.();
      return;
    }

    if (key === 'p') {
      e.preventDefault();
      this.cb.onTogglePause?.();
      return;
    }

    if (key === 'm') {
      e.preventDefault();
      this.cb.onToggleMute?.();
      return;
    }

    if (key === 'q' || key === ',') {
      e.preventDefault();
      this.cb.onUpgradeSelected?.('a');
      return;
    }

    if (key === 'e' || key === '.') {
      e.preventDefault();
      this.cb.onUpgradeSelected?.('b');
      return;
    }

    if (key === 't') {
      e.preventDefault();
      this.cb.onCycleTarget?.();
      return;
    }

    if (key === 'x' || key === 'delete') {
      e.preventDefault();
      this.cb.onSellSelected?.();
      return;
    }

    if (key === 'tab' || key === '[' || key === ']') {
      e.preventDefault();
      this.lastInputMode = 'keyboard';
      const dir = (key === '[' || (key === 'tab' && e.shiftKey)) ? -1 : 1;
      this.cb.onCycleTowerSelection?.(dir);
      return;
    }

    if (key === 'g') {
      e.preventDefault();
      this.cb.onQuickSendCash?.();
      return;
    }

    if (key === 'v') {
      e.preventDefault();
      this.cb.onPingMap?.(this.cursorX, this.cursorY);
      return;
    }

    if (key === 'c') {
      e.preventDefault();
      this.cb.onFocusChat?.();
      return;
    }

    if (key === '?' || key === 'h' || key === '/') {
      e.preventDefault();
      this.cb.onToggleHelp?.();
    }
  }

  handleKeyUp(e) {
    const code = e.code || '';
    const key = (e.key || '').toLowerCase();
    this.keysHeld.delete(code);
    this.keysHeld.delete(key);
    if (code === 'ShiftLeft' || code === 'ShiftRight' || key === 'shift') {
      this.keysHeld.delete('Shift');
    }
  }

  /**
   * Called every animation frame for silky-smooth keyboard cursor movement.
   */
  update(realDt) {
    if (!this.cb.isGameActive?.()) return;

    let dx = 0;
    let dy = 0;
    const has = (a, b) => this.keysHeld.has(a) || this.keysHeld.has(b);

    if (has('ArrowLeft', 'KeyA') || this.keysHeld.has('a') || this.keysHeld.has('arrowleft')) dx -= 1;
    if (has('ArrowRight', 'KeyD') || this.keysHeld.has('d') || this.keysHeld.has('arrowright')) dx += 1;
    if (has('ArrowUp', 'KeyW') || this.keysHeld.has('w') || this.keysHeld.has('arrowup')) dy -= 1;
    if (has('ArrowDown', 'KeyS') || this.keysHeld.has('s') || this.keysHeld.has('arrowdown')) dy += 1;

    if (dx !== 0 || dy !== 0) {
      const len = Math.hypot(dx, dy);
      dx /= len;
      dy /= len;
      const precisionMult = this.keysHeld.has('Shift') ? 0.35 : 1.0;
      const speed = this.cursorSpeed * precisionMult;
      this.cursorX = Math.max(16, Math.min(WORLD_WIDTH - 16, this.cursorX + dx * speed * realDt));
      this.cursorY = Math.max(16, Math.min(WORLD_HEIGHT - 16, this.cursorY + dy * speed * realDt));
      this.cb.onCursorMove?.(this.cursorX, this.cursorY, true);
    }
  }

  setCursor(x, y) {
    this.cursorX = Math.max(16, Math.min(WORLD_WIDTH - 16, x));
    this.cursorY = Math.max(16, Math.min(WORLD_HEIGHT - 16, y));
  }

  nudgeCursor(dx, dy) {
    this.lastInputMode = 'keyboard';
    this.setCursor(this.cursorX + dx, this.cursorY + dy);
    this.cb.onCursorMove?.(this.cursorX, this.cursorY, true);
  }
}
