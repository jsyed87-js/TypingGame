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
      this._boundKeyDown = this._onKeyDown.bind(this);
      global.addEventListener('keydown', this._boundKeyDown);
    }

    /**
     * Register a gameplay key listener.
     * @param {Function|null} handler Receives { key, code, rawEvent }
     */
    setGameplayHandler(handler) {
      this._activeHandler = typeof handler === 'function' ? handler : null;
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
          lower: event.key.toLowerCase(),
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
