'use strict';

/**
 * @fileoverview Optional mini color-coded US QWERTY keyboard hint strip
 * to help kids (ages 10-15) learn finger zones while playing.
 */
(function (global) {
  const TG = global.TypingGame;

  const ROWS = [
    ['q', 'w', 'e', 'r', 't', 'y', 'u', 'i', 'o', 'p'],
    ['a', 's', 'd', 'f', 'g', 'h', 'j', 'k', 'l'],
    ['z', 'x', 'c', 'v', 'b', 'n', 'm']
  ];

  // Finger zone color classes for learning touch typing
  const FINGER_ZONES = {
    q: 'z-pinky-l', a: 'z-pinky-l', z: 'z-pinky-l',
    w: 'z-ring-l', s: 'z-ring-l', x: 'z-ring-l',
    e: 'z-mid-l', d: 'z-mid-l', c: 'z-mid-l',
    r: 'z-idx-l', f: 'z-idx-l', v: 'z-idx-l', t: 'z-idx-l', g: 'z-idx-l', b: 'z-idx-l',
    y: 'z-idx-r', h: 'z-idx-r', n: 'z-idx-r', u: 'z-idx-r', j: 'z-idx-r', m: 'z-idx-r',
    i: 'z-mid-r', k: 'z-mid-r',
    o: 'z-ring-r', l: 'z-ring-r',
    p: 'z-pinky-r'
  };

  class KeyboardHint {
    /**
     * @param {HTMLElement} container
     */
    constructor(container) {
      this._container = container;
      /** @type {Object<string, HTMLElement>} */
      this._keyEls = Object.create(null);
      this._activeKey = null;
      this._build();
    }

    _build() {
      this._container.textContent = '';
      for (let r = 0; r < ROWS.length; r++) {
        const rowEl = document.createElement('div');
        rowEl.className = 'kb-row';
        for (let k = 0; k < ROWS[r].length; k++) {
          const ch = ROWS[r][k];
          const keyEl = document.createElement('span');
          keyEl.className = 'kb-key ' + (FINGER_ZONES[ch] || '');
          keyEl.textContent = ch.toUpperCase();
          if (ch === 'f' || ch === 'j') {
            keyEl.classList.add('kb-home');
          }
          rowEl.appendChild(keyEl);
          this._keyEls[ch] = keyEl;
        }
        this._container.appendChild(rowEl);
      }

      // Spacebar row for multi-word final sentences!
      const spaceRow = document.createElement('div');
      spaceRow.className = 'kb-row';
      const spaceEl = document.createElement('span');
      spaceEl.className = 'kb-key kb-space';
      spaceEl.textContent = 'SPACE';
      spaceRow.appendChild(spaceEl);
      this._keyEls[' '] = spaceEl;
      this._container.appendChild(spaceRow);
    }

    /**
     * Show or hide the keyboard hint bar.
     * @param {boolean} visible
     */
    setVisible(visible) {
      this._container.classList.toggle('hidden', !visible);
    }

    /**
     * Highlight the next target letter.
     * @param {string|null} ch
     */
    highlight(ch) {
      if (this._activeKey && this._keyEls[this._activeKey]) {
        this._keyEls[this._activeKey].classList.remove('is-target');
      }
      const lower = ch ? String(ch).toLowerCase() : null;
      this._activeKey = lower;
      if (lower && this._keyEls[lower]) {
        this._keyEls[lower].classList.add('is-target');
      }
    }
  }

  TG.UI.KeyboardHint = KeyboardHint;
})(window);
