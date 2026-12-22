'use strict';

/**
 * @fileoverview Low-latency US QWERTY keyboard handler.
 * Prevents unwanted browser scrolling during active gameplay while never interfering
 * with form inputs (like creating a player profile).
 */
(function (global) {
  const TG = global.TypingGame;

  class InputController {
    constructor() {
      this._activeHandler = null;
      this._heldKeys = new Set();
      this._boundKeyDown = this._onKeyDown.bind(this);
      this._boundKeyUp = this._onKeyUp.bind(this);
      this._boundBlur = this._onBlur.bind(this);
      global.addEventListener('keydown', this._boundKeyDown);
      global.addEventListener('keyup', this._boundKeyUp);
      global.addEventListener('blur', this._boundBlur);
    }

    /**
     * Register a gameplay key listener.
     * @param {Function|null} handler Receives { key, code, rawEvent }
     */
    setGameplayHandler(handler) {
      this._activeHandler = typeof handler === 'function' ? handler : null;
      this._heldKeys.clear();
    }

    /**
     * Read current normalized 2D movement vector from held Arrow keys or WASD keys.
     * Used by 3D Boss Arena so players can smoothly move while typing!
     * @returns {{dx: number, dz: number}}
     */
    getMoveVector() {
      let dx = 0;
      let dz = 0;
      if (this._heldKeys.has('arrowleft') || this._heldKeys.has('a')) dx -= 1;
      if (this._heldKeys.has('arrowright') || this._heldKeys.has('d')) dx += 1;
      if (this._heldKeys.has('arrowup') || this._heldKeys.has('w')) dz += 1;
      if (this._heldKeys.has('arrowdown') || this._heldKeys.has('s')) dz -= 1;
      return { dx, dz };
    }

    _onKeyUp(event) {
      if (event && event.key) {
        this._heldKeys.delete(event.key.toLowerCase());
      }
    }

    _onBlur() {
      this._heldKeys.clear();
    }

    /**
     * Check whether focus is currently inside a text input/textarea/select element.
     * @param {EventTarget|null} target
     * @returns {boolean}
     */
    _isEditableTarget(target) {
      if (!target || !target.tagName) return false;
      const tag = target.tagName.toUpperCase();
      return tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || Boolean(target.isContentEditable);
    }

    /**
     * @param {KeyboardEvent} event
     */
    _onKeyDown(event) {
      if (!this._activeHandler) return;
      if (this._isEditableTarget(event.target)) return;
      if (event.ctrlKey || event.metaKey || event.altKey) return;

      const lowerKey = event.key ? event.key.toLowerCase() : '';
      if (
        lowerKey === 'arrowup' ||
        lowerKey === 'arrowdown' ||
        lowerKey === 'arrowleft' ||
        lowerKey === 'arrowright'
      ) {
        event.preventDefault();
        this._heldKeys.add(lowerKey);
        return;
      }

      if (lowerKey === 'w' || lowerKey === 'a' || lowerKey === 's' || lowerKey === 'd') {
        this._heldKeys.add(lowerKey);
      }

      // Ignore held-key auto-repeat during typing so kids don't accidentally spam typos.
      if (event.repeat) {
        if (event.key === ' ' || event.key === 'Backspace') {
          event.preventDefault();
        }
        return;
      }

      if (event.key === 'Escape') {
        event.preventDefault();
        this._activeHandler({ type: 'escape', key: 'Escape', rawEvent: event });
        return;
      }

      // Single printable ASCII character (US QWERTY letters, numbers, space, basic symbols)
      if (event.key && event.key.length === 1) {
        if (event.key === ' ') {
          event.preventDefault();
        }
        this._activeHandler({
          type: 'char',
          key: event.key,
          lower: lowerKey,
          rawEvent: event
        });
        return;
      }

      if (event.key === 'Backspace' || event.key === 'Tab') {
        event.preventDefault();
      }
    }
  }

  TG.Core.InputController = InputController;
  TG.Core.input = new InputController();
})(window);
