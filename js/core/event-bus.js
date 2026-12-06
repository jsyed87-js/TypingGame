'use strict';

/**
 * @fileoverview Lightweight decoupled pub/sub event bus.
 */
(function (global) {
  const TG = global.TypingGame;
  const { assertType } = TG.Core.Contracts;

  class EventBus {
    constructor() {
      /** @type {Object<string, Array<Function>>} */
      this._listeners = Object.create(null);
    }

    /**
     * Subscribe to an event. Returns an unsubscribe function.
     * @param {string} eventName
     * @param {Function} handler
     * @returns {Function}
     */
    on(eventName, handler) {
      assertType(eventName, 'string', 'eventName');
      assertType(handler, 'function', 'handler');
      if (!this._listeners[eventName]) {
        this._listeners[eventName] = [];
      }
      this._listeners[eventName].push(handler);
      return () => this.off(eventName, handler);
    }

    /**
     * Unsubscribe a handler from an event.
     * @param {string} eventName
     * @param {Function} handler
     */
    off(eventName, handler) {
      const list = this._listeners[eventName];
      if (!list) return;
      const idx = list.indexOf(handler);
      if (idx !== -1) {
        list.splice(idx, 1);
      }
    }

    /**
     * Emit an event with an optional payload.
     * @param {string} eventName
     * @param {*} [payload]
     */
    emit(eventName, payload) {
      const list = this._listeners[eventName];
      if (!list || list.length === 0) return;
      // Copy to prevent mutation bugs if a handler unsubscribes during emit.
      const snapshot = list.slice();
      for (let i = 0; i < snapshot.length; i++) {
        snapshot[i](payload);
      }
    }
  }

  TG.Core.EventBus = EventBus;
  TG.Core.bus = new EventBus();
})(window);
