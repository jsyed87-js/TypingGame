'use strict';

/**
 * @fileoverview Game 2: Pyramid Dungeon Crawl!
 * - Ancient Egyptian Pyramid setting with torches, hieroglyphs, and stone corridor.
 * - 20 levels, 3 lives. Hit by any trap => -1 life; 0 lives => KO (restart Level 1).
 * - 5 Traps (shuffled randomly, reused cleanly): Swinging Axe, Spikes, Pit Trap, Quicksand, Big Rolling Stone Ball.
 * - Type the next correct letter to dodge/clear each trap and advance.
 * - Complete the word => move straight to next level (no re-typing).
 * - Level 20 finish => unlock the Pharaoh's Golden Treasure Chest!
 */
(function (global) {
  const TG = global.TypingGame;
  const { assertOneOf } = TG.Core.Contracts;

  const EASY_MAX_LEVEL = 20;
  const HARD_MAX_LEVEL = 5;
  const MAX_LIVES = 3;
  const TRAP_TYPES = ['axe', 'spikes', 'pit', 'quicksand', 'boulder'];
  const TRAP_LABELS = {
    axe: 'Swinging Axe',
    spikes: 'Floor Spikes',
    pit: 'Pit Trap',
    quicksand: 'Quicksand',
    boulder: 'Rolling Stone Ball'
  };

  class PyramidDungeonCrawl {
    /**
     * @param {Object} opts
     * @param {'easy'|'hard'} opts.difficulty
     * @param {'sir_harrington'|'ninja'|'sanan'} opts.characterId
     * @param {boolean} [opts.reducedMotion=false]
     * @param {Function} [opts.onFinish]
     * @param {Function} [opts.rng]
     */
    constructor(opts) {
      assertOneOf(opts.difficulty, ['easy', 'hard', 'ultra'], 'dungeon difficulty');
      this.gameId = 'dungeon';
      this.difficulty = opts.difficulty;
      this.characterId = opts.characterId || 'sir_harrington';
      this.reducedMotion = Boolean(opts.reducedMotion);
      this.onFinish = typeof opts.onFinish === 'function' ? opts.onFinish : null;
      this._rng = opts.rng || Math.random;

      this.maxLevel = (this.difficulty === 'hard' || this.difficulty === 'ultra') ? HARD_MAX_LEVEL : EASY_MAX_LEVEL;
      this.maxLives = this.difficulty === 'ultra' ? 1 : MAX_LIVES;
      this.lives = this.maxLives;
      this.words = TG.Game.WordBank.generateRunWords(this.maxLevel, this.difficulty, this._rng, 'dungeon');
      this.metrics = new TG.Game.TypingMetrics();

      this.time = 0;
      this.level = 1;
      /** @type {'running'|'level_clear'|'treasure'|'ko'|'victory'} */
      this.phase = 'running';
      this.word = '';
      this.charIndex = 0;

      // Active closing-in trap state (shuffled bag so traps are never in fixed order)
      this.trapType = 'axe';
      this.trapDuration = 4.0;
      this.trapProgress = 0; // 0 (far) -> 1 (reaches hero = hit!)
      this._trapBag = [];
      this._lastTrap = null;

      // Hero & corridor animation
      this.scrollX = 0;
      this._dodgeAnim = 0;
      this._hurtAnim = 0;
      this._shakeTimer = 0;
      this._transitionTimer = 0;
      this._finishReported = false;
      this._particles = [];

      this._startLevel(1);
    }

    _startLevel(levelNum) {
      this.level = levelNum;
      this.word = this.words[levelNum - 1];
      this.charIndex = 0;
      this.phase = 'running';
      this._dodgeAnim = 0;
      this._hurtAnim = 0;

      // Trap closing speed scales across Easy (20 levels), Hard (5 sentence levels), and super-fast Ultra (5 sentence levels, 1-Hit KO!)
      const isUltra = this.difficulty === 'ultra';
      const isHard = this.difficulty === 'hard';
      const baseDur = isUltra ? 1.85 : (isHard ? 2.85 : 4.4);
      const ramp = (levelNum - 1) * (isUltra ? 0.14 : (isHard ? 0.22 : 0.085));
      const minDur = isUltra ? 1.25 : (isHard ? 1.65 : 2.5);
      this.trapDuration = Math.max(minDur, baseDur - ramp);

      this._spawnNextTrap();
    }

    _refillTrapBag() {
      const bag = TRAP_TYPES.slice();
      // Fisher-Yates shuffle so traps never appear in fixed sequential order
      for (let i = bag.length - 1; i > 0; i--) {
        const j = Math.floor(this._rng() * (i + 1));
        const tmp = bag[i];
        bag[i] = bag[j];
        bag[j] = tmp;
      }
      // Avoid repeating the exact same trap back-to-back across bag refills
      if (this._lastTrap && bag[bag.length - 1] === this._lastTrap && bag.length > 1) {
        const swap = bag[0];
        bag[0] = bag[bag.length - 1];
        bag[bag.length - 1] = swap;
      }
      this._trapBag = bag;
    }

    _spawnNextTrap() {
      if (this._trapBag.length === 0) {
        this._refillTrapBag();
      }
      this.trapType = this._trapBag.pop();
      this._lastTrap = this.trapType;
      this.trapProgress = 0;
    }

    _spawnBurst(x, y, color, count) {
      for (let i = 0; i < count; i++) {
        const ang = Math.random() * Math.PI * 2;
        const spd = 50 + Math.random() * 140;
        this._particles.push({
          x,
          y,
          vx: Math.cos(ang) * spd,
          vy: Math.sin(ang) * spd - 40,
          life: 0.35 + Math.random() * 0.25,
          maxLife: 0.6,
          color,
          size: 3 + Math.random() * 4
        });
      }
    }

    /**
     * Apply a trap hit (-1 life). At 0 lives => KO!
     */
    _takeTrapHit() {
      if (this.phase !== 'running') return;
      this.lives = Math.max(0, this.lives - 1);
      this._hurtAnim = 0.42;
      this._shakeTimer = 0.28;
      this._spawnBurst(220, 355, '#ef4444', 14);

      if (this.lives <= 0) {
        this.phase = 'ko';
        TG.Core.audio.playDungeonKO();
        this._reportFinish(false);
      } else {
        TG.Core.audio.playTrapHit();
        // Push the trap back so the player has a fair recovery window
        this.trapProgress = 0;
      }
    }

    /**
     * Handle a single typed letter.
     * @param {string} ch
     * @returns {{hit: boolean, ignored?: boolean}}
     */
    handleChar(ch) {
      if (this.phase !== 'running') {
        return { hit: false, ignored: true };
      }
      const lower = String(ch || '').toLowerCase();
      if (!/^[a-z ]$/.test(lower)) {
        return { hit: false, ignored: true };
      }

      const expected = this.word[this.charIndex];
      if (lower === expected) {
        this.metrics.recordCorrect();
        this.charIndex += 1;
        this._dodgeAnim = 0.34;
        TG.Core.audio.playDodge();
        TG.Core.audio.playKeyHit(this.charIndex);
        this._spawnBurst(250, 370, '#facc15', 10);

        if (this.charIndex >= this.word.length) {
          this.metrics.recordWordComplete();
          if (this.level >= this.maxLevel) {
            this.phase = 'treasure';
            this._transitionTimer = 1.3;
            TG.Core.audio.playVictory();
            this._spawnBurst(650, 350, '#facc15', 30);
          } else {
            this.phase = 'level_clear';
            this._transitionTimer = 0.85;
            TG.Core.audio.playLevelClear();
          }
        } else {
          this._spawnNextTrap();
        }
        return { hit: true };
      }

      // Wrong letter => trap hits you (-1 life)!
      this.metrics.recordWrong();
      this._takeTrapHit();
      return { hit: false };
    }

    _reportFinish(victory) {
      if (this._finishReported) return;
      this._finishReported = true;
      if (this.onFinish) {
        const snap = this.metrics.getSnapshot();
        this.onFinish(Object.assign(snap, {
          gameId: this.gameId,
          difficulty: this.difficulty,
          characterId: this.characterId,
          victory: Boolean(victory),
          levelReached: this.level,
          maxLevel: this.maxLevel
        }));
      }
    }

    /**
     * Advance simulation by rawDt seconds.
     * @param {number} rawDt
     */
    update(rawDt) {
      const dt = Math.min(0.05, Math.max(0, rawDt));
      this.time += dt;

      if (this._dodgeAnim > 0) this._dodgeAnim = Math.max(0, this._dodgeAnim - dt);
      if (this._hurtAnim > 0) this._hurtAnim = Math.max(0, this._hurtAnim - dt);
      if (this._shakeTimer > 0) this._shakeTimer = Math.max(0, this._shakeTimer - dt);

      for (let i = this._particles.length - 1; i >= 0; i--) {
        const p = this._particles[i];
        p.life -= dt;
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        p.vy += 320 * dt;
        if (p.life <= 0) this._particles.splice(i, 1);
      }

      if (this.phase === 'running') {
        this.metrics.tick(dt);
        this.scrollX += (this._dodgeAnim > 0 ? 320 : 120) * dt;
        this.trapProgress += dt / this.trapDuration;
        if (this.trapProgress >= 1) {
          this.trapProgress = 1;
          this._takeTrapHit();
        }
      } else if (this.phase === 'level_clear') {
        this.scrollX += 200 * dt;
        this._transitionTimer -= dt;
        if (this._transitionTimer <= 0) {
          this._startLevel(this.level + 1);
        }
      } else if (this.phase === 'treasure') {
        this._transitionTimer -= dt;
        if (this._transitionTimer <= 0) {
          this.phase = 'victory';
          this._reportFinish(true);
        }
      }
    }

    getHudState() {
      return {
        level: this.level,
        maxLevel: this.maxLevel,
        word: this.word,
        charIndex: this.charIndex,
        nextChar: this.phase === 'running' ? (this.word[this.charIndex] || null) : null,
        phase: this.phase,
        lives: this.lives,
        maxLives: this.maxLives,
        trapType: this.trapType,
        bannerText:
          this.phase === 'running'
            ? (this.difficulty === 'ultra' ? 'ULTRA (1-HIT KO!) • Super-Fast ' : 'Watch out: ') +
              TRAP_LABELS[this.trapType] + '! Type the next letter to dodge!'
            : (this.phase === 'ko' ? 'TRAP HIT! KNOCKED OUT!' : (this.phase === 'treasure' ? 'PHARAOH TREASURE UNLOCKED!' : 'Pyramid Chamber Clear!')),
        bannerUrgent: (this.trapProgress > 0.72 || this.difficulty === 'ultra') && this.phase === 'running',
        wpm: this.metrics.getWpm(),
        accuracy: this.metrics.getAccuracy()
      };
    }

    /**
     * Render the Ancient Pyramid corridor, torches, hero, and active trap.
     * @param {CanvasRenderingContext2D} ctx
     */
    render(ctx, viewW) {
      const W = Math.max(1120, viewW || 1120);
      const H = 520;
      const floorY = 408;
      const offsetX = Math.round((W - 1120) / 2);
      const heroX = 250 + offsetX;

      ctx.save();
      if (this._shakeTimer > 0 && !this.reducedMotion) {
        const mag = 7 * (this._shakeTimer / 0.28);
        ctx.translate((Math.random() - 0.5) * mag * 2, (Math.random() - 0.5) * mag * 2);
      }

      // 1. Pyramid Sandstone Wall Background
      const bg = ctx.createLinearGradient(0, 0, 0, H);
      bg.addColorStop(0, '#2a1c0e');
      bg.addColorStop(0.6, '#5c3c1e');
      bg.addColorStop(1, '#3b2512');
      ctx.fillStyle = bg;
      ctx.fillRect(0, 0, W, H);

      // Scrolling sandstone brick blocks
      const brickW = 96;
      const brickH = 44;
      const shiftX = Math.floor(this.scrollX * 0.55) % brickW;
      ctx.strokeStyle = 'rgba(28, 16, 6, 0.45)';
      ctx.lineWidth = 2;
      for (let row = 0; row < 9; row++) {
        const y = row * brickH + 24;
        const rowOffset = (row % 2) * (brickW / 2);
        for (let x = -brickW; x < W + brickW; x += brickW) {
          ctx.strokeRect(x - shiftX + rowOffset, y, brickW, brickH);
        }
      }

      // Hieroglyph decorative band across pyramid wall
      ctx.fillStyle = 'rgba(217, 160, 72, 0.22)';
      ctx.fillRect(0, 128, W, 38);
      ctx.fillStyle = 'rgba(250, 204, 21, 0.32)';
      const glyphShift = Math.floor(this.scrollX * 0.55) % 90;
      for (let gx = -90; gx < W + 90; gx += 90) {
        const x = gx - glyphShift;
        // Little pyramid + eye + wave pixel symbols
        ctx.fillRect(x + 20, 148, 18, 4);
        ctx.fillRect(x + 24, 142, 10, 6);
        ctx.fillRect(x + 27, 138, 4, 4);
        ctx.fillRect(x + 56, 140, 12, 12);
        ctx.fillStyle = '#5c3c1e';
        ctx.fillRect(x + 60, 144, 4, 4);
        ctx.fillStyle = 'rgba(250, 204, 21, 0.32)';
      }

      // Flickering Wall Torches
      const torchSpacing = 260;
      const torchOffset = Math.floor(this.scrollX * 0.7) % torchSpacing;
      for (let tx = -torchSpacing; tx < W + torchSpacing; tx += torchSpacing) {
        const x = tx - torchOffset + 130;
        const flicker = Math.sin(this.time * 18 + x) * 3;
        // Torch glow
        const glow = ctx.createRadialGradient(x, 215, 6, x, 215, 78 + flicker);
        glow.addColorStop(0, 'rgba(251, 146, 60, 0.45)');
        glow.addColorStop(1, 'rgba(251, 146, 60, 0)');
        ctx.fillStyle = glow;
        ctx.beginPath();
        ctx.arc(x, 215, 82, 0, Math.PI * 2);
        ctx.fill();
        // Torch holder + flame
        ctx.fillStyle = '#44403c';
        ctx.fillRect(x - 4, 224, 8, 26);
        ctx.fillStyle = '#f97316';
        ctx.fillRect(x - 7, 206 + flicker * 0.4, 14, 18);
        ctx.fillStyle = '#fef08a';
        ctx.fillRect(x - 4, 210 + flicker * 0.3, 8, 12);
      }

      // 2. Pyramid Stone Floor
      ctx.fillStyle = '#785028';
      ctx.fillRect(0, floorY, W, H - floorY);
      ctx.fillStyle = '#a16d36';
      ctx.fillRect(0, floorY, W, 10);
      const tileShift = Math.floor(this.scrollX) % 64;
      ctx.fillStyle = '#4c3015';
      for (let fx = -64; fx < W + 64; fx += 64) {
        ctx.fillRect(fx - tileShift, floorY + 10, 3, H - floorY);
      }

      // 3. Draw Active Trap closing in from the right toward heroX!
      const trapX = TG.Util.lerp(960 + offsetX, heroX + 46, this.trapProgress);
      if (this.phase === 'running') {
        this._drawTrap(ctx, this.trapType, trapX, floorY);

        // Danger timer bar above the trap
        const barW = 92;
        const bx = Math.round(trapX - barW / 2);
        const by = floorY - 128;
        ctx.fillStyle = 'rgba(0,0,0,0.6)';
        ctx.fillRect(bx, by, barW, 10);
        const remain = TG.Util.clamp(1 - this.trapProgress, 0, 1);
        ctx.fillStyle = remain > 0.4 ? '#facc15' : '#ef4444';
        ctx.fillRect(bx + 2, by + 2, Math.round((barW - 4) * remain), 6);
      }

      // Draw Pharaoh's Golden Treasure Chest on Level 20!
      if (this.level === this.maxLevel) {
        const chestX = (this.phase === 'treasure' || this.phase === 'victory' ? 620 : 1015) + offsetX;
        TG.Game.Sprites.drawTreasureChest(ctx, chestX, floorY, this.time);
      }

      // 4. Draw Hero (leaps smoothly when dodging!)
      let heroY = floorY;
      let pose = 'run';
      if (this.phase === 'ko') {
        pose = 'ko';
      } else if (this.phase === 'treasure' || this.phase === 'victory' || this.phase === 'level_clear') {
        pose = 'victory';
      } else if (this._hurtAnim > 0) {
        pose = 'hurt';
      } else if (this._dodgeAnim > 0) {
        pose = 'jump';
        const arcT = 1 - this._dodgeAnim / 0.34;
        heroY = floorY - Math.sin(arcT * Math.PI) * 76;
      }

      TG.Game.Sprites.drawHero(ctx, this.characterId, heroX, heroY, {
        scale: 3.4,
        pose,
        time: this.time,
        facing: 1
      });

      // Particles
      for (let i = 0; i < this._particles.length; i++) {
        const p = this._particles[i];
        ctx.globalAlpha = TG.Util.clamp(p.life / p.maxLife, 0, 1);
        ctx.fillStyle = p.color;
        ctx.fillRect(Math.round(p.x), Math.round(p.y), Math.round(p.size), Math.round(p.size));
      }
      ctx.globalAlpha = 1;

      // 5. Hearts (3 Lives) drawn crisply inside top-left of canvas
      this._drawHearts(ctx, 22, 20);

      // Level Clear / Treasure Banner
      if (this.phase === 'level_clear') {
        ctx.fillStyle = 'rgba(15, 23, 42, 0.72)';
        ctx.fillRect(W / 2 - 180, H / 2 - 36, 360, 72);
        ctx.fillStyle = '#facc15';
        ctx.font = 'bold 28px monospace';
        ctx.textAlign = 'center';
        ctx.fillText('CHAMBER ' + this.level + ' CLEARED!', W / 2, H / 2 + 10);
      } else if (this.phase === 'treasure') {
        ctx.fillStyle = 'rgba(15, 23, 42, 0.78)';
        ctx.fillRect(W / 2 - 230, H / 2 - 38, 460, 76);
        ctx.fillStyle = '#fde047';
        ctx.font = 'bold 26px monospace';
        ctx.textAlign = 'center';
        ctx.fillText('TREASURE CHEST CLAIMED!', W / 2, H / 2 + 10);
      }

      ctx.restore();
    }

    _drawHearts(ctx, startX, y) {
      for (let i = 0; i < this.maxLives; i++) {
        const hx = startX + i * 38;
        const alive = i < this.lives;
        const c = alive ? '#ef4444' : '#475569';
        const hi = alive ? '#fca5a5' : '#64748b';
        // Crisp pixel heart
        ctx.fillStyle = c;
        ctx.fillRect(hx + 4, y + 2, 8, 8);
        ctx.fillRect(hx + 16, y + 2, 8, 8);
        ctx.fillRect(hx + 2, y + 6, 24, 10);
        ctx.fillRect(hx + 6, y + 16, 16, 6);
        ctx.fillRect(hx + 10, y + 22, 8, 4);
        ctx.fillStyle = hi;
        ctx.fillRect(hx + 6, y + 5, 4, 4);
      }
    }

    /**
     * Render each of the 5 Pyramid Dungeon Traps!
     */
    _drawTrap(ctx, type, x, floorY) {
      const rx = Math.round(x);
      ctx.save();

      if (type === 'axe') {
        // Swinging Pendulum Axe hanging from ceiling!
        const swing = Math.sin(this.time * 7) * 0.42;
        ctx.translate(rx, 80);
        ctx.rotate(swing);
        // Iron chain/shaft
        ctx.fillStyle = '#94a3b8';
        ctx.fillRect(-4, 0, 8, floorY - 125);
        // Gleaming double-crescent steel axe blade
        const by = floorY - 135;
        ctx.fillStyle = '#cbd5e1';
        ctx.fillRect(-36, by - 14, 72, 30);
        ctx.fillStyle = '#f8fafc';
        ctx.fillRect(-38, by + 10, 76, 8);
        ctx.fillStyle = '#ef4444';
        ctx.fillRect(-6, by - 18, 12, 34);
      } else if (type === 'spikes') {
        // Metallic Floor Spikes thrusting upward!
        const pop = Math.min(1, 0.45 + Math.sin(this.time * 9) * 0.35 + this.trapProgress * 0.4);
        const h = Math.round(52 * pop);
        ctx.fillStyle = '#334155';
        ctx.fillRect(rx - 44, floorY - 8, 88, 10);
        for (let i = -32; i <= 32; i += 16) {
          ctx.fillStyle = '#cbd5e1';
          ctx.beginPath();
          ctx.moveTo(rx + i - 8, floorY - 6);
          ctx.lineTo(rx + i, floorY - 6 - h);
          ctx.lineTo(rx + i + 8, floorY - 6);
          ctx.closePath();
          ctx.fill();
          ctx.fillStyle = '#f8fafc';
          ctx.fillRect(rx + i - 1, floorY - 4 - h, 2, h - 4);
        }
      } else if (type === 'pit') {
        // Crumbling Dark Pit Trap chasm!
        ctx.fillStyle = '#09070a';
        ctx.fillRect(rx - 48, floorY - 2, 96, 114);
        // Jagged crumbling stone edges
        ctx.fillStyle = '#785028';
        ctx.fillRect(rx - 52, floorY - 2, 12, 18);
        ctx.fillRect(rx + 40, floorY - 2, 12, 18);
        // Faint eerie pit warning stripes
        ctx.fillStyle = '#ef4444';
        ctx.fillRect(rx - 48, floorY - 6, 96, 4);
        ctx.fillStyle = '#1e1b2e';
        ctx.fillRect(rx - 36, floorY + 18, 72, 90);
      } else if (type === 'quicksand') {
        // Swirling Golden Quicksand Pit!
        ctx.fillStyle = '#d97706';
        ctx.fillRect(rx - 54, floorY - 4, 108, 28);
        ctx.fillStyle = '#f59e0b';
        ctx.fillRect(rx - 46, floorY - 2, 92, 18);
        // Swirling sand ripples & bubbles
        for (let i = 0; i < 4; i++) {
          const offset = ((this.time * 40 + i * 24) % 88) - 44;
          ctx.fillStyle = '#fef3c7';
          ctx.fillRect(Math.round(rx + offset), floorY + 2 + (i % 2) * 6, 14, 4);
        }
        ctx.fillStyle = '#92400e';
        ctx.beginPath();
        ctx.ellipse(rx, floorY + 7, 26, 6, 0, 0, Math.PI * 2);
        ctx.fill();
      } else {
        // Big Rolling Stone Ball (giant rotating boulder!)
        const r = 46;
        const cy = floorY - r;
        ctx.translate(rx, cy);
        ctx.rotate(-this.time * 7.5);
        // Main boulder body
        ctx.fillStyle = '#57534e';
        ctx.beginPath();
        ctx.arc(0, 0, r, 0, Math.PI * 2);
        ctx.fill();
        // Pixel stone facets & cracks
        ctx.fillStyle = '#78716c';
        ctx.fillRect(-30, -24, 24, 18);
        ctx.fillRect(8, -14, 22, 22);
        ctx.fillRect(-18, 12, 26, 16);
        ctx.fillStyle = '#292524';
        ctx.fillRect(-8, -36, 6, 28);
        ctx.fillRect(10, 4, 20, 6);
        ctx.fillRect(-34, 4, 22, 6);
      }

      ctx.restore();
    }
  }

  PyramidDungeonCrawl.TRAP_TYPES = TRAP_TYPES;
  TG.Game.PyramidDungeonCrawl = PyramidDungeonCrawl;
})(window);
