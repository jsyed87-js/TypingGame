'use strict';

/**
 * @fileoverview 100% offline Seasons & Holidays visual atmosphere system.
 * Automatically detects the current season or holiday from the local system clock,
 * or lets players pick any season/holiday manually from the Theme menu.
 */
(function (global) {
  const TG = global.TypingGame;

  /**
   * All selectable themes (4 seasons + 5 holidays + auto + classic off).
   */
  const THEMES = [
    { id: 'auto', name: 'Auto (Today)', category: 'mode', desc: 'Matches today\'s real season or holiday automatically!' },
    { id: 'winter', name: 'Winter Snow', category: 'season', desc: 'Falling pixel snowflakes + fluffy snow on top of the word bar!' },
    { id: 'spring', name: 'Spring Blossoms', category: 'season', desc: 'Drifting pink cherry petals & fresh spring sparkles!' },
    { id: 'summer', name: 'Summer Sunshine', category: 'season', desc: 'Warm golden sunbeams & glowing floating fireflies!' },
    { id: 'fall', name: 'Fall Leaves', category: 'season', desc: 'Tumbling orange, red & golden autumn leaves!' },
    { id: 'halloween', name: 'Halloween', category: 'holiday', desc: 'Floating mini pumpkins, pixel bats & spooky purple glow!' },
    { id: 'thanksgiving', name: 'Thanksgiving', category: 'holiday', desc: 'Warm harvest autumn leaves & golden celebration sparkles!' },
    { id: 'winter_holiday', name: 'Winter Holidays', category: 'holiday', desc: 'Falling snow + twinkling festive string lights on the bars!' },
    { id: 'new_year', name: 'New Year\'s', category: 'holiday', desc: 'Sparkling golden & neon pixel confetti fireworks!' },
    { id: 'valentines', name: 'Valentine\'s Day', category: 'holiday', desc: 'Floating pink & crimson pixel hearts!' },
    { id: 'none', name: 'Classic (Off)', category: 'mode', desc: 'Clean arcade mode with no seasonal overlay.' }
  ];

  const VALID_THEME_IDS = THEMES.map((t) => t.id);

  /**
   * Pure date-to-theme detector (100% deterministic for automated tests).
   * Checks major holidays first, then falls back to meteorological/calendar seasons.
   *
   * @param {Date} [date]
   * @returns {string} Resolved concrete theme ID
   */
  function detectThemeForDate(date) {
    const d = date instanceof Date ? date : new Date();
    const month = d.getMonth() + 1; // 1..12
    const day = d.getDate();        // 1..31

    // Holidays first!
    if ((month === 12 && day >= 30) || (month === 1 && day <= 3)) return 'new_year';
    if (month === 2 && day >= 10 && day <= 16) return 'valentines';
    if (month === 10 && day >= 15 && day <= 31) return 'halloween';
    if (month === 11 && day >= 18 && day <= 30) return 'thanksgiving';
    if (month === 12 && day >= 15 && day <= 29) return 'winter_holiday';

    // 4 Seasons
    if (month === 12 || month === 1 || month === 2) return 'winter';
    if (month >= 3 && month <= 5) return 'spring';
    if (month >= 6 && month <= 8) return 'summer';
    return 'fall';
  }

  /**
   * Resolve a user preference ('auto' or explicit theme ID) to a concrete active theme.
   * @param {string} pref
   * @param {Date} [date]
   * @returns {string}
   */
  function resolveTheme(pref, date) {
    if (!pref || pref === 'auto') {
      return detectThemeForDate(date);
    }
    if (VALID_THEME_IDS.includes(pref)) {
      return pref;
    }
    return detectThemeForDate(date);
  }

  function getThemeMeta(id) {
    return THEMES.find((t) => t.id === id) || THEMES[0];
  }

  class SeasonEffects {
    /**
     * @param {HTMLCanvasElement} canvas Full-viewport pointer-events:none overlay canvas
     */
    constructor(canvas) {
      this._canvas = canvas;
      this._ctx = canvas ? canvas.getContext('2d') : null;
      this._activeTheme = 'none';
      this._reducedMotion = false;
      this._particles = [];
      this._rafId = null;
      this._lastTs = 0;
      this._w = 1280;
      this._h = 720;

      if (this._canvas) {
        this._resize();
        global.addEventListener('resize', () => this._resize());
      }
    }

    _resize() {
      if (!this._canvas) return;
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      this._w = Math.max(320, global.innerWidth || 1280);
      this._h = Math.max(240, global.innerHeight || 720);
      this._canvas.width = Math.round(this._w * dpr);
      this._canvas.height = Math.round(this._h * dpr);
      this._ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    }

    /**
     * Apply a resolved concrete theme ID + reduced motion flag.
     * @param {string} pref 'auto' | themeId
     * @param {boolean} reducedMotion
     * @returns {string} Resolved active theme ID
     */
    apply(pref, reducedMotion) {
      const resolved = resolveTheme(pref);
      const changed = resolved !== this._activeTheme || Boolean(reducedMotion) !== this._reducedMotion;
      this._activeTheme = resolved;
      this._reducedMotion = Boolean(reducedMotion);

      if (document.body) {
        if (resolved === 'none') {
          document.body.removeAttribute('data-season');
        } else {
          document.body.setAttribute('data-season', resolved);
        }
      }

      if (!this._canvas) return resolved;

      if (resolved === 'none' || this._reducedMotion) {
        this._stopLoop();
        this._ctx.clearRect(0, 0, this._w, this._h);
        return resolved;
      }

      if (changed || !this._rafId) {
        this._seedParticles(resolved);
        this._startLoop();
      }
      return resolved;
    }

    _seedParticles(theme) {
      this._particles = [];
      const count = theme === 'winter' || theme === 'winter_holiday' ? 48 : 30;
      for (let i = 0; i < count; i++) {
        this._particles.push(this._makeParticle(theme, true));
      }
    }

    _makeParticle(theme, randomY) {
      const x = Math.random() * this._w;
      const y = randomY ? Math.random() * this._h : -16;
      const p = {
        x,
        y,
        phase: Math.random() * Math.PI * 2,
        rot: Math.random() * Math.PI * 2,
        rotSpeed: (Math.random() - 0.5) * 2.4,
        size: 4 + Math.random() * 5,
        vy: 26 + Math.random() * 44,
        vx: (Math.random() - 0.5) * 22,
        kind: theme,
        color: '#ffffff'
      };

      if (theme === 'winter' || theme === 'winter_holiday') {
        p.size = 3 + Math.random() * 4.5;
        p.vy = 24 + Math.random() * 42;
        p.color = Math.random() > 0.25 ? '#f8fafc' : '#bae6fd';
      } else if (theme === 'fall' || theme === 'thanksgiving') {
        const cols = theme === 'thanksgiving'
          ? ['#f59e0b', '#ea580c', '#dc2626', '#facc15', '#b45309']
          : ['#f97316', '#ef4444', '#facc15', '#d97706'];
        p.color = cols[Math.floor(Math.random() * cols.length)];
        p.size = 6 + Math.random() * 5;
        p.vy = 28 + Math.random() * 34;
      } else if (theme === 'spring') {
        const cols = ['#fbcfe8', '#f9a8d4', '#f472b6', '#fef08a'];
        p.color = cols[Math.floor(Math.random() * cols.length)];
        p.size = 5 + Math.random() * 4;
        p.vy = 22 + Math.random() * 30;
      } else if (theme === 'summer') {
        const cols = ['#fde047', '#facc15', '#38bdf8', '#fef9c3'];
        p.color = cols[Math.floor(Math.random() * cols.length)];
        p.size = 3 + Math.random() * 4;
        p.vy = -(16 + Math.random() * 26); // Floating fireflies / sunlit motes rise gently!
        if (!randomY) p.y = this._h + 14;
      } else if (theme === 'halloween') {
        p.kind = Math.random() > 0.45 ? 'bat' : 'pumpkin';
        p.size = 7 + Math.random() * 4;
        p.vy = 20 + Math.random() * 28;
        p.color = p.kind === 'pumpkin' ? '#f97316' : '#c084fc';
      } else if (theme === 'valentines') {
        const cols = ['#fb7185', '#f43f5e', '#f472b6', '#fda4af'];
        p.color = cols[Math.floor(Math.random() * cols.length)];
        p.size = 6 + Math.random() * 4;
        p.vy = -(22 + Math.random() * 30); // Hearts float upward!
        if (!randomY) p.y = this._h + 14;
      } else if (theme === 'new_year') {
        const cols = ['#facc15', '#38bdf8', '#f472b6', '#4ade80', '#ffffff'];
        p.color = cols[Math.floor(Math.random() * cols.length)];
        p.size = 5 + Math.random() * 4;
        p.vy = 36 + Math.random() * 48;
      }
      return p;
    }

    _startLoop() {
      if (this._rafId) cancelAnimationFrame(this._rafId);
      this._lastTs = performance.now();
      const step = (ts) => {
        if (this._activeTheme === 'none' || this._reducedMotion) {
          this._rafId = null;
          return;
        }
        const dt = Math.min(0.05, Math.max(0.001, (ts - this._lastTs) / 1000));
        this._lastTs = ts;
        this._updateAndDraw(dt, ts / 1000);
        this._rafId = requestAnimationFrame(step);
      };
      this._rafId = requestAnimationFrame(step);
    }

    _stopLoop() {
      if (this._rafId) {
        cancelAnimationFrame(this._rafId);
        this._rafId = null;
      }
    }

    _updateAndDraw(dt, timeSec) {
      const ctx = this._ctx;
      const W = this._w;
      const H = this._h;
      ctx.clearRect(0, 0, W, H);

      for (let i = 0; i < this._particles.length; i++) {
        const p = this._particles[i];
        p.phase += dt * 2.1;
        p.rot += p.rotSpeed * dt;
        p.x += (p.vx + Math.sin(p.phase) * 18) * dt;
        p.y += p.vy * dt;

        // Wrap smoothly around screen edges
        if (p.vy > 0 && p.y > H + 18) {
          this._particles[i] = this._makeParticle(this._activeTheme, false);
          continue;
        }
        if (p.vy < 0 && p.y < -18) {
          this._particles[i] = this._makeParticle(this._activeTheme, false);
          continue;
        }
        if (p.x < -20) p.x = W + 16;
        if (p.x > W + 20) p.x = -16;

        this._drawParticle(ctx, p, timeSec);
      }
    }

    _drawParticle(ctx, p, timeSec) {
      ctx.save();
      ctx.translate(Math.round(p.x), Math.round(p.y));
      ctx.globalAlpha = 0.72;

      if (p.kind === 'winter' || p.kind === 'winter_holiday') {
        const s = Math.round(p.size);
        ctx.fillStyle = p.color;
        ctx.fillRect(-s / 2, -s / 2, s, s);
        if (s >= 5) {
          ctx.fillRect(-s, -1, s * 2, 2);
          ctx.fillRect(-1, -s, 2, s * 2);
        }
      } else if (p.kind === 'valentines') {
        // Crisp mini pixel heart
        ctx.fillStyle = p.color;
        ctx.fillRect(-4, -3, 3, 3);
        ctx.fillRect(1, -3, 3, 3);
        ctx.fillRect(-5, -1, 10, 4);
        ctx.fillRect(-3, 3, 6, 2);
        ctx.fillRect(-1, 5, 2, 2);
      } else if (p.kind === 'pumpkin') {
        // Mini pixel jack-o'-lantern
        ctx.fillStyle = '#22c55e';
        ctx.fillRect(-1, -6, 2, 3);
        ctx.fillStyle = '#f97316';
        ctx.fillRect(-5, -3, 10, 8);
        ctx.fillStyle = '#fef08a';
        ctx.fillRect(-3, -1, 2, 2);
        ctx.fillRect(1, -1, 2, 2);
      } else if (p.kind === 'bat') {
        const flap = Math.sin(timeSec * 14 + p.phase) > 0 ? -2 : 1;
        ctx.fillStyle = '#a855f7';
        ctx.fillRect(-7, flap, 5, 3);
        ctx.fillRect(2, flap, 5, 3);
        ctx.fillStyle = '#1e1b4b';
        ctx.fillRect(-2, -1, 4, 4);
      } else if (p.kind === 'summer') {
        const glow = 0.4 + Math.sin(timeSec * 5 + p.phase) * 0.35;
        ctx.globalAlpha = Math.max(0.15, glow);
        ctx.fillStyle = p.color;
        ctx.fillRect(-p.size / 2, -p.size / 2, p.size, p.size);
      } else {
        // Tumbling pixel leaves, cherry petals, or New Year's confetti
        ctx.rotate(p.rot);
        ctx.fillStyle = p.color;
        ctx.fillRect(-p.size / 2, -p.size / 3, p.size, p.size * 0.65);
      }

      ctx.restore();
    }
  }

  TG.UI.Seasons = {
    THEMES,
    VALID_THEME_IDS,
    detectThemeForDate,
    resolveTheme,
    getThemeMeta,
    SeasonEffects
  };
})(window);
