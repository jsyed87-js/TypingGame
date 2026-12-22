'use strict';

/**
 * @fileoverview Root namespace and static configuration for Sanan's Typing Game.
 * Zero-build IIFE module pattern compatible with both file:// and HTTP hosting.
 */
(function (global) {
  /**
   * @typedef {'platformer' | 'dungeon' | 'fighter' | 'shooter' | 'dash' | 'boss3d'} GameId
   * @typedef {'easy' | 'hard' | 'ultra' | 'godly'} DifficultyId
   * @typedef {'sir_harrington' | 'ninja' | 'sanan' | 'luffy' | 'luffy_g5' | 'black_nika' | 'zoro' | 'sanji' | 'chopper' | 'cody' | 'ronaldo' | 'link' | 'lil_timmy' | 'custom'} CharacterId
   */

  const TypingGame = global.TypingGame || {};

  TypingGame.VERSION = 'v1.2';
  TypingGame.APP_TITLE = "Sanan's Typing Game";
  TypingGame.SCHEMA_VERSION = 1;
  TypingGame.DEBUG = false;

  /**
   * Canonical script load order used by index.html, test-runner.html, and dev/verify.ps1.
   * @type {string[]}
   */
  TypingGame.SCRIPT_MANIFEST = [
    'js/core/namespace.js',
    'js/core/contracts.js',
    'js/core/event-bus.js',
    'js/core/storage.js',
    'js/core/leaderboard.js',
    'js/core/audio.js',
    'js/core/music.js',
    'js/core/input.js',
    'js/game/word-bank.js',
    'js/game/typing-metrics.js',
    'js/game/characters.js',
    'js/game/sprites.js',
    'js/game/platformer.js',
    'js/game/dungeon.js',
    'js/game/fighter.js',
    'js/game/shooter.js',
    'js/game/dash.js',
    'js/game/boss3d.js',
    'js/ui/keyboard-hint.js',
    'js/ui/carousel.js',
    'js/ui/seasons.js',
    'js/ui/screens.js',
    'js/main.js'
  ];

  TypingGame.Core = TypingGame.Core || {};
  TypingGame.Game = TypingGame.Game || {};
  TypingGame.UI = TypingGame.UI || {};

  /**
   * Utility helpers shared across modules.
   */
  TypingGame.Util = {
    /**
     * Clamp a numeric value between min and max.
     * @param {number} value
     * @param {number} min
     * @param {number} max
     * @returns {number}
     */
    clamp(value, min, max) {
      if (value < min) return min;
      if (value > max) return max;
      return value;
    },

    /**
     * Linear interpolation.
     * @param {number} a
     * @param {number} b
     * @param {number} t
     * @returns {number}
     */
    lerp(a, b, t) {
      return a + (b - a) * t;
    },

    /**
     * Format seconds into M:SS or X.Xs.
     * @param {number} sec
     * @returns {string}
     */
    formatSeconds(sec) {
      const safe = Math.max(0, Number.isFinite(sec) ? sec : 0);
      if (safe < 60) {
        return safe.toFixed(1) + 's';
      }
      const m = Math.floor(safe / 60);
      const s = Math.floor(safe % 60);
      return m + ':' + String(s).padStart(2, '0');
    },

    /**
     * Generate a short unique local ID without external dependencies.
     * @param {string} [prefix='id']
     * @returns {string}
     */
    uid(prefix) {
      const p = prefix || 'id';
      return p + '_' + Date.now().toString(36) + '_' + Math.random().toString(36).slice(2, 7);
    }
  };

  global.TypingGame = TypingGame;
})(window);
