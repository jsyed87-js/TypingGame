'use strict';

/**
 * @fileoverview Application bootstrap entry point for Sanan's Typing Game.
 */
(function (global) {
  const TG = global.TypingGame;

  function boot() {
    TG.app = new TG.UI.AppController();
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', boot);
  } else {
    boot();
  }
})(window);
