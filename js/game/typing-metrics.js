'use strict';

/**
 * @fileoverview Pure typing metrics tracker (WPM, accuracy, streaks, keystrokes).
 * Completely independent of DOM/Canvas for deterministic testing.
 */
(function (global) {
  const TG = global.TypingGame;

  class TypingMetrics {
    constructor() {
      this.reset();
    }

    reset() {
      this.correctKeys = 0;
      this.wrongKeys = 0;
      this.wordsCompleted = 0;
      this.currentStreak = 0;
      this.bestStreak = 0;
      this.elapsedSec = 0;
      this._hasStartedTyping = false;
    }

    /**
     * Advance active gameplay timer (excludes paused time).
     * @param {number} dtSec
     */
    tick(dtSec) {
      if (this._hasStartedTyping && dtSec > 0 && Number.isFinite(dtSec)) {
        this.elapsedSec += dtSec;
      }
    }

    recordCorrect() {
      this._hasStartedTyping = true;
      this.correctKeys += 1;
      this.currentStreak += 1;
      if (this.currentStreak > this.bestStreak) {
        this.bestStreak = this.currentStreak;
      }
    }

    recordWrong() {
      this._hasStartedTyping = true;
      this.wrongKeys += 1;
      this.currentStreak = 0;
    }

    recordWordComplete() {
      this.wordsCompleted += 1;
    }

    /** @returns {number} Total keystrokes attempted */
    getTotalKeys() {
      return this.correctKeys + this.wrongKeys;
    }

    /**
     * Standard net typing speed: (correctChars / 5) / minutes.
     * Uses a 1-second floor so early spikes don't show 9999 WPM.
     * @returns {number}
     */
    getWpm() {
      if (this.correctKeys === 0) return 0;
      const minutes = Math.max(this.elapsedSec, 1.0) / 60;
      return Math.round((this.correctKeys / 5) / minutes);
    }

    /**
     * Typing accuracy percentage (0-100).
     * @returns {number}
     */
    getAccuracy() {
      const total = this.getTotalKeys();
      if (total === 0) return 100;
      return Math.round((this.correctKeys / total) * 100);
    }

    /**
     * Return a plain snapshot for UI / storage logging.
     */
    getSnapshot() {
      return {
        correctKeys: this.correctKeys,
        wrongKeys: this.wrongKeys,
        totalKeys: this.getTotalKeys(),
        wordsCompleted: this.wordsCompleted,
        currentStreak: this.currentStreak,
        bestStreak: this.bestStreak,
        wpm: this.getWpm(),
        accuracy: this.getAccuracy(),
        durationSec: Number(this.elapsedSec.toFixed(2))
      };
    }
  }

  TG.Game.TypingMetrics = TypingMetrics;
})(window);
