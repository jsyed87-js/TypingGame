'use strict';

/**
 * @fileoverview Game 1: Volcano Platformer!
 * - 20 levels inside an erupting volcano with 16-bit retro rock platforms & rising lava.
 * - Type the next correct letter of the top word to jump onto the next rock platform.
 * - Wrong letter => hero stumbles + buzz sound, stays on the rock while lava rises.
 * - Finish climbing the word => Speed Re-Type the SAME word within 10s (Easy) or 5s (Hard).
 * - Touching lava or running out of re-type time => KO (restart from Level 1).
 * - Level 20 finish => escape through the Stone Doorway!
 */
(function (global) {
  const TG = global.TypingGame;
  const { assertOneOf } = TG.Core.Contracts;

  const EASY_MAX_LEVEL = 20;
  const HARD_MAX_LEVEL = 5;
  const STEP_HEIGHT = 84;
  const WORLD_W = 1120;
  const WORLD_H = 520;

  /**
   * @typedef {Object} PlatformNode
   * @property {number} x World X (0..900)
   * @property {number} y World Y (goes negative upward)
   * @property {number} w Width
   * @property {string|null} label Letter displayed on this rock
   */

  class VolcanoPlatformer {
    /**
     * @param {Object} opts
     * @param {'easy'|'hard'} opts.difficulty
     * @param {'sir_harrington'|'ninja'|'sanan'} opts.characterId
     * @param {boolean} [opts.reducedMotion=false]
     * @param {Function} [opts.onFinish] Called with run summary on KO or Victory
     * @param {Function} [opts.rng] Optional deterministic RNG for tests
     */
    constructor(opts) {
      assertOneOf(opts.difficulty, ['easy', 'hard', 'ultra'], 'platformer difficulty');
      this.gameId = 'platformer';
      this.difficulty = opts.difficulty;
      this.characterId = opts.characterId || 'sir_harrington';
      this.reducedMotion = Boolean(opts.reducedMotion);
      this.onFinish = typeof opts.onFinish === 'function' ? opts.onFinish : null;
      this._rng = opts.rng || Math.random;

      this.maxLevel = (this.difficulty === 'hard' || this.difficulty === 'ultra') ? HARD_MAX_LEVEL : EASY_MAX_LEVEL;
      this.retypeDuration = (this.difficulty === 'hard' || this.difficulty === 'ultra') ? 5.0 : 10.0;
      this.words = TG.Game.WordBank.generateRunWords(this.maxLevel, this.difficulty, this._rng, 'platformer');
      this.metrics = new TG.Game.TypingMetrics();

      this.time = 0;
      this.level = 1;
      /** @type {'climb'|'retype'|'level_clear'|'escape'|'ko'|'victory'} */
      this.phase = 'climb';
      this.word = '';
      this.charIndex = 0;

      // Platform & hero world state (widescreen canvas coords 1120x520)
      /** @type {PlatformNode[]} */
      this.platforms = [];
      this.currentPlatIdx = 0;
      this.heroX = WORLD_W / 2;
      this.heroY = 0;
      this.heroFacing = 1;

      // Smooth jump interpolation (or Luffy stretchy platform grab & slingshot!)
      this._jumpActive = false;
      this._jumpT = 0;
      this._jumpFromX = WORLD_W / 2;
      this._jumpFromY = 0;
      this._jumpToX = WORLD_W / 2;
      this._jumpToY = 0;
      this._grabLetter = null;

      // Lava world Y (starts below platform 0, moves upward = decreasing Y)
      this.lavaY = 180;
      this.lavaSpeed = 24;
      this._lavaStartRetypeY = 100;

      // Camera tracks hero vertically
      this.cameraY = -120;

      // Timers & feedback
      this.retypeTimer = this.retypeDuration;
      this._stumbleTimer = 0;
      this._transitionTimer = 0;
      this._shakeTimer = 0;
      this._finishReported = false;
      this._particles = [];
      this._embers = this._createEmbers();

      this._startLevel(1);
    }

    _createEmbers() {
      const list = [];
      for (let i = 0; i < 36; i++) {
        list.push({
          x: Math.random() * WORLD_W,
          y: Math.random() * WORLD_H,
          speed: 22 + Math.random() * 44,
          size: 2 + Math.random() * 3,
          drift: (Math.random() - 0.5) * 20
        });
      }
      return list;
    }

    /**
     * Setup a specific level (1..10).
     * @param {number} levelNum
     */
    _startLevel(levelNum) {
      this.level = levelNum;
      this.word = this.words[levelNum - 1];
      this.charIndex = 0;
      this.phase = 'climb';
      // Final Level 20 Hard is a long sentence, so give a fair boss countdown while Levels 1-19 stay strictly 5s!
      this._levelRetypeDuration =
        this.word.includes(' ')
          ? Math.max(this.retypeDuration, Math.round(this.word.length * 0.32))
          : this.retypeDuration;
      this.retypeTimer = this._levelRetypeDuration;
      this._stumbleTimer = 0;
      this._jumpActive = false;

      // Build wide spread-out stone slabs sweeping across BOTH sides of the full volcano cavern!
      this.platforms = [];
      const count = this.word.length;
      const spreadPattern = [230, 890, 360, 770, 210, 910, 440, 680];

      this.platforms.push({ x: WORLD_W / 2, y: 0, w: 170, label: null });
      for (let i = 0; i < count; i++) {
        const isSummit = i === count - 1;
        const x = isSummit ? WORLD_W / 2 : spreadPattern[i % spreadPattern.length];
        const y = -(i + 1) * STEP_HEIGHT;
        const w = isSummit ? 240 : 146;
        const ch = this.word[i];
        this.platforms.push({ x, y, w, label: ch === ' ' ? 'SPACE' : ch.toUpperCase() });
      }

      this.currentPlatIdx = 0;
      this.heroX = this.platforms[0].x;
      this.heroY = this.platforms[0].y;
      this.heroFacing = 1;

      // Lava starts safely below hero; speed scales across Easy (20 levels), Hard (5 sentences), and Ultra (5 sentences, 1 wrong = KO!)
      this.lavaY = 175;
      const baseSpeed = this.difficulty === 'ultra' ? 40 : (this.difficulty === 'hard' ? 35 : 21);
      const levelRamp = (levelNum - 1) * (this.difficulty === 'ultra' ? 5.0 : (this.difficulty === 'hard' ? 4.5 : 0.85));
      this.lavaSpeed = baseSpeed + levelRamp;

      this.cameraY = this.heroY - 260;
    }

    /**
     * Spawn pixel spark/dust particles.
     */
    _spawnBurst(x, y, color, count) {
      for (let i = 0; i < count; i++) {
        const ang = Math.random() * Math.PI * 2;
        const spd = 45 + Math.random() * 140;
        this._particles.push({
          x,
          y,
          vx: Math.cos(ang) * spd,
          vy: Math.sin(ang) * spd - 45,
          life: 0.35 + Math.random() * 0.25,
          maxLife: 0.6,
          color,
          size: 3 + Math.random() * 4
        });
      }
    }

    /**
     * Handle a single typed US QWERTY character.
     * @param {string} ch
     * @returns {{hit: boolean, ignored?: boolean}}
     */
    handleChar(ch) {
      if (this.phase !== 'climb' && this.phase !== 'retype') {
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

        if (this.phase === 'climb') {
          TG.Core.audio.playJump();
          TG.Core.audio.playKeyHit(this.charIndex);
          const nextIdx = Math.min(this.platforms.length - 1, this.currentPlatIdx + 1);
          const fromPlat = this.platforms[this.currentPlatIdx];
          const toPlat = this.platforms[nextIdx];

          this._jumpFromX = this.heroX;
          this._jumpFromY = this.heroY;
          this._jumpToX = toPlat.x;
          this._jumpToY = toPlat.y;
          this._jumpT = 0;
          this._jumpActive = true;
          this._grabLetter = toPlat.label;
          this.heroFacing = toPlat.x >= fromPlat.x ? 1 : -1;
          this.currentPlatIdx = nextIdx;
          this._spawnBurst(toPlat.x, toPlat.y - 6, '#fbbf24', 10);

          // Finished climbing the word -> start Speed Re-Type!
          if (this.charIndex >= this.word.length) {
            this.phase = 'retype';
            this.charIndex = 0;
            this.retypeTimer = this._levelRetypeDuration;
            // Position lava visibly beneath the summit so countdown surge feels thrilling
            const summitY = this.platforms[this.platforms.length - 1].y;
            this.lavaY = Math.max(this.lavaY, summitY + 185);
            this._lavaStartRetypeY = this.lavaY;
            TG.Core.audio.playRetypeAlert();
          }
        } else {
          // Speed Re-Type phase
          TG.Core.audio.playKeyHit(this.charIndex + 4);
          this._spawnBurst(this.heroX, this.heroY - 30, '#38bdf8', 7);

          if (this.charIndex >= this.word.length) {
            this.metrics.recordWordComplete();
            if (this.level >= this.maxLevel) {
              // Level 10 complete -> walk through Stone Doorway and escape volcano!
              this.phase = 'escape';
              this._transitionTimer = 1.25;
              TG.Core.audio.playVictory();
              this._spawnBurst(this.heroX, this.heroY - 35, '#fef08a', 26);
            } else {
              this.phase = 'level_clear';
              this._transitionTimer = 0.85;
              TG.Core.audio.playLevelClear();
              this._spawnBurst(this.heroX, this.heroY - 35, '#4ade80', 18);
            }
          }
        }
        return { hit: true };
      }

      // Wrong letter -> ULTRA mode: 1 wrong letter = instant lava KO!
      // Easy/Hard: hero stumbles, buzz sound, stays on rock while lava keeps rising!
      this.metrics.recordWrong();
      if (this.difficulty === 'ultra') {
        this._triggerKO();
        return { hit: false };
      }
      this._stumbleTimer = 0.28;
      this._shakeTimer = 0.18;
      TG.Core.audio.playStumble();
      this._spawnBurst(this.heroX, this.heroY - 12, '#ef4444', 6);
      return { hit: false };
    }

    /**
     * Trigger KO when lava touches hero or re-type timer reaches 0.
     */
    _triggerKO() {
      if (this.phase === 'ko' || this.phase === 'victory') return;
      this.phase = 'ko';
      this._shakeTimer = 0.35;
      TG.Core.audio.playLavaKO();
      this._spawnBurst(this.heroX, this.heroY - 10, '#f97316', 22);
      this._reportFinish(false);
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
     * Advance simulation by dt seconds (clamped for stability).
     * @param {number} rawDt
     */
    update(rawDt) {
      const dt = Math.min(0.05, Math.max(0, rawDt));
      this.time += dt;

      if (this._stumbleTimer > 0) this._stumbleTimer = Math.max(0, this._stumbleTimer - dt);
      if (this._shakeTimer > 0) this._shakeTimer = Math.max(0, this._shakeTimer - dt);

      // Update floating volcano embers
      for (let i = 0; i < this._embers.length; i++) {
        const e = this._embers[i];
        e.y -= e.speed * dt;
        e.x += e.drift * dt;
        if (e.y < -10) {
          e.y = WORLD_H + 10;
          e.x = Math.random() * WORLD_W;
        }
      }

      // Update burst particles
      for (let i = this._particles.length - 1; i >= 0; i--) {
        const p = this._particles[i];
        p.life -= dt;
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        p.vy += 320 * dt;
        if (p.life <= 0) this._particles.splice(i, 1);
      }

      // Smooth jump arc — OR for Luffy/Gear 5, stretch arm to grab slab first, then slingshot onto it!
      if (this._jumpActive) {
        const isStretchy = TG.Game.Characters.isStretchy(this.characterId);
        this._jumpT = Math.min(1, this._jumpT + dt * (isStretchy ? 4.4 : 5.6));
        const t = this._jumpT;
        if (isStretchy) {
          // 0..0.35: Luffy stays planted while stretchy arm shoots out and grabs the rock + letter!
          // 0.35..1.0: Luffy zips rapidly onto the stone slab along his stretched rubber arm!
          if (t < 0.35) {
            this.heroX = this._jumpFromX;
            this.heroY = this._jumpFromY;
          } else {
            const pull = (t - 0.35) / 0.65;
            const eased = pull * pull * (3 - 2 * pull);
            this.heroX = TG.Util.lerp(this._jumpFromX, this._jumpToX, eased);
            this.heroY = TG.Util.lerp(this._jumpFromY, this._jumpToY, eased) - Math.sin(pull * Math.PI) * 26;
          }
        } else {
          this.heroX = TG.Util.lerp(this._jumpFromX, this._jumpToX, t);
          const arc = Math.sin(t * Math.PI) * 68;
          this.heroY = TG.Util.lerp(this._jumpFromY, this._jumpToY, t) - arc;
        }
        if (t >= 1) {
          this._jumpActive = false;
          this._grabLetter = null;
          this.heroX = this._jumpToX;
          this.heroY = this._jumpToY;
        }
      }

      // Smooth camera tracking
      const targetCamY = this.heroY - 295;
      this.cameraY = TG.Util.lerp(this.cameraY, targetCamY, Math.min(1, dt * 6));

      if (this.phase === 'climb') {
        this.metrics.tick(dt);
        this.lavaY -= this.lavaSpeed * dt;
        // Touching lava = KO!
        const checkY = this._jumpActive ? this._jumpToY : this.heroY;
        if (this.lavaY <= checkY + 4) {
          this.lavaY = checkY;
          this._triggerKO();
        }
      } else if (this.phase === 'retype') {
        this.metrics.tick(dt);
        this.retypeTimer = Math.max(0, this.retypeTimer - dt);
        const summitY = this.platforms[this.platforms.length - 1].y;
        const pctElapsed = 1 - this.retypeTimer / this._levelRetypeDuration;
        this.lavaY = TG.Util.lerp(this._lavaStartRetypeY, summitY, pctElapsed);
        if (this.retypeTimer <= 1e-6) {
          this.retypeTimer = 0;
          this.lavaY = summitY;
          this._triggerKO();
        }
      } else if (this.phase === 'level_clear') {
        this._transitionTimer -= dt;
        if (this._transitionTimer <= 0) {
          this._startLevel(this.level + 1);
        }
      } else if (this.phase === 'escape') {
        // Hero walks triumphantly into the Stone Doorway at Level 20!
        this._transitionTimer -= dt;
        this.heroX = TG.Util.lerp(this.heroX, WORLD_W / 2, Math.min(1, dt * 4));
        if (this._transitionTimer <= 0) {
          this.phase = 'victory';
          this._reportFinish(true);
        }
      }
    }

    /**
     * Read-only HUD snapshot consumed by UI and tests.
     */
    getHudState() {
      const isRetype = this.phase === 'retype';
      const isUltra = this.difficulty === 'ultra';
      const ultraPrefix = isUltra ? 'ULTRA (1 WRONG = KO!) • ' : '';
      return {
        level: this.level,
        maxLevel: this.maxLevel,
        word: this.word,
        charIndex: this.charIndex,
        nextChar: (this.phase === 'climb' || this.phase === 'retype') ? (this.word[this.charIndex] || null) : null,
        phase: this.phase,
        bannerText: isRetype
          ? (this.word.includes(' ')
              ? ultraPrefix + (this.level === this.maxLevel ? 'FINAL BOSS RE-TYPE!' : 'SPEED RE-TYPE!') + ' Finish the sentence in ' + this.retypeTimer.toFixed(1) + 's!'
              : ultraPrefix + 'SPEED RE-TYPE! Type "' + this.word.toUpperCase() + '" in ' + this.retypeTimer.toFixed(1) + 's!')
          : ultraPrefix + (this.level === this.maxLevel ? 'FINAL LEVEL ' + this.maxLevel + '! Reach the Stone Doorway!' : 'Climb the volcano rocks before the lava catches you!'),
        bannerUrgent: isRetype || isUltra,
        timerText: isRetype ? this.retypeTimer.toFixed(1) + 's' : null,
        wpm: this.metrics.getWpm(),
        accuracy: this.metrics.getAccuracy()
      };
    }

    /**
     * Render the Volcano Platformer onto a 1:1 square-pixel logical Canvas (viewW x 520).
     * @param {CanvasRenderingContext2D} ctx
     * @param {number} [viewW=1120]
     */
    render(ctx, viewW) {
      const W = Math.max(WORLD_W, viewW || WORLD_W);
      const H = WORLD_H;
      const offsetX = Math.round((W - WORLD_W) / 2);

      ctx.save();
      if (this._shakeTimer > 0 && !this.reducedMotion) {
        const mag = 6 * (this._shakeTimer / 0.3);
        ctx.translate((Math.random() - 0.5) * mag * 2, (Math.random() - 0.5) * mag * 2);
      }

      // 1. Volcano cavern backdrop
      const bg = ctx.createLinearGradient(0, 0, 0, H);
      bg.addColorStop(0, '#1a0b0e');
      bg.addColorStop(0.55, '#3b1015');
      bg.addColorStop(1, '#7c1d10');
      ctx.fillStyle = bg;
      ctx.fillRect(0, 0, W, H);

      // Jagged volcanic cavern walls (parallax)
      const wallOffset = ((-this.cameraY * 0.35) % 80 + 80) % 80;
      ctx.fillStyle = '#240f12';
      for (let y = -80; y < H + 80; y += 80) {
        const wy = Math.round(y + wallOffset);
        ctx.fillRect(0, wy, 108, 82);
        ctx.fillRect(108, wy + 16, 26, 48);
        ctx.fillRect(W - 108, wy, 108, 82);
        ctx.fillRect(W - 134, wy + 22, 26, 46);
      }
      // Subtle glowing magma veins in walls
      ctx.fillStyle = 'rgba(255, 115, 29, 0.25)';
      ctx.fillRect(92, 0, 6, H);
      ctx.fillRect(W - 98, 0, 6, H);

      // Floating embers across full viewport width
      for (let i = 0; i < this._embers.length; i++) {
        const e = this._embers[i];
        ctx.fillStyle = i % 2 === 0 ? '#fb923c' : '#fde047';
        ctx.fillRect(Math.round((e.x / WORLD_W) * W), Math.round(e.y), Math.round(e.size), Math.round(e.size));
      }

      // 2. World-space layer (centered cleanly inside full width with 1:1 square pixels!)
      ctx.save();
      ctx.translate(offsetX, Math.round(-this.cameraY));

      // Draw Stone Doorway on the Level 10 summit!
      const summit = this.platforms[this.platforms.length - 1];
      if (this.level === this.maxLevel && summit) {
        TG.Game.Sprites.drawStoneDoorway(ctx, summit.x, summit.y, this.time);
      }

      // Draw Rock Platforms
      for (let i = 0; i < this.platforms.length; i++) {
        const p = this.platforms[i];
        const isNextTarget = this.phase === 'climb' && i === this.currentPlatIdx + 1;
        const isSummit = i === this.platforms.length - 1;
        TG.Game.Sprites.drawVolcanoRock(ctx, p.x, p.y, p.w, 22, isNextTarget || (isSummit && this.phase === 'retype'));

        // Draw crisp letter badge on upcoming/next platform
        if (p.label && i > this.currentPlatIdx) {
          ctx.fillStyle = isNextTarget ? '#fde047' : 'rgba(255,255,255,0.6)';
          ctx.font = isNextTarget ? 'bold 18px monospace' : 'bold 14px monospace';
          ctx.textAlign = 'center';
          ctx.fillText(p.label, p.x, p.y - 8);
        }
      }

      // Draw Hero (for Black Nika, stretch his shadow tail from behind to coil onto the platform;
      // for Luffy & Gear 5, connect their stretched front arm cleanly out of their sleeve!)
      const isStretchy = TG.Game.Characters.isStretchy(this.characterId);
      const stretchingNow = isStretchy && this._jumpActive;
      const isNikaTailGrab = this.characterId === 'black_nika';

      let pose = 'idle';
      if (this.phase === 'ko') pose = 'ko';
      else if (this.phase === 'level_clear' || this.phase === 'victory') pose = 'victory';
      else if (this.phase === 'escape') pose = 'run';
      else if (this._stumbleTimer > 0) pose = 'hurt';
      else if (this._jumpActive) pose = isStretchy ? (isNikaTailGrab ? 'jump' : 'idle') : 'jump';

      const reachPct = stretchingNow ? (this._jumpT < 0.35 ? TG.Util.clamp(this._jumpT / 0.25, 0.15, 1) : 1) : 0;

      // Draw Black Nika's stretched shadow tail BEHIND him anchoring at his lower back!
      if (stretchingNow && isNikaTailGrab) {
        const tailBaseX = this.heroX - (this.heroFacing * 15);
        const tailBaseY = this.heroY - 22;
        const tipX = TG.Util.lerp(tailBaseX, this._jumpToX, reachPct);
        const tipY = TG.Util.lerp(tailBaseY, this._jumpToY + 4, reachPct);
        TG.Game.Sprites.drawStretchyArm(ctx, tailBaseX, tailBaseY, tipX, tipY, {
          variant: 'black_nika',
          isGrab: true,
          isTail: true
        });
        if (this._grabLetter && reachPct >= 0.85) {
          ctx.fillStyle = '#fde047';
          ctx.font = 'bold 20px monospace';
          ctx.textAlign = 'center';
          ctx.fillText(this._grabLetter, tipX, tipY - 16);
        }
      }

      TG.Game.Sprites.drawHero(ctx, this.characterId, this.heroX, this.heroY, {
        scale: 3.1,
        pose,
        time: this.time,
        facing: this.heroFacing,
        hideFrontArm: stretchingNow && !isNikaTailGrab,
        hideTail: stretchingNow && isNikaTailGrab
      });

      if (stretchingNow && !isNikaTailGrab) {
        const shX = this.heroX + (this.heroFacing * 17);
        const shY = this.heroY - 34;
        const handX = TG.Util.lerp(shX, this._jumpToX, reachPct);
        const handY = TG.Util.lerp(shY, this._jumpToY + 4, reachPct);
        TG.Game.Sprites.drawStretchyArm(ctx, shX, shY, handX, handY, {
          variant: this.characterId,
          isGrab: true
        });
        if (this._grabLetter && reachPct >= 0.85) {
          ctx.fillStyle = '#fde047';
          ctx.font = 'bold 20px monospace';
          ctx.textAlign = 'center';
          ctx.fillText(this._grabLetter, handX, handY - 14);
        }
      }

      // Burst particles
      for (let i = 0; i < this._particles.length; i++) {
        const p = this._particles[i];
        ctx.globalAlpha = TG.Util.clamp(p.life / p.maxLife, 0, 1);
        ctx.fillStyle = p.color;
        ctx.fillRect(Math.round(p.x), Math.round(p.y), Math.round(p.size), Math.round(p.size));
      }
      ctx.globalAlpha = 1;

      // 3. Rising Glowing Lava across full viewport width!
      const lavaScreenTop = this.lavaY;
      const lavaGrad = ctx.createLinearGradient(0, lavaScreenTop - 16, 0, lavaScreenTop + 220);
      lavaGrad.addColorStop(0, '#fef08a');
      lavaGrad.addColorStop(0.12, '#f97316');
      lavaGrad.addColorStop(0.45, '#dc2626');
      lavaGrad.addColorStop(1, '#7f1d1d');
      ctx.fillStyle = lavaGrad;
      ctx.fillRect(-offsetX, Math.round(lavaScreenTop), W, 650);

      // Bubbling pixel lava wave crests across full viewport width
      for (let lx = -offsetX; lx < W - offsetX; lx += 24) {
        const wave = Math.sin(this.time * 5 + lx * 0.04) * 5;
        ctx.fillStyle = '#fde047';
        ctx.fillRect(lx, Math.round(lavaScreenTop - 5 + wave), 18, 6);
        ctx.fillStyle = '#fb923c';
        ctx.fillRect(lx + 6, Math.round(lavaScreenTop + 8 + wave * 0.6), 14, 5);
      }

      ctx.restore();

      // Danger glow vignette when lava is close to hero!
      const distToLava = this.lavaY - this.heroY;
      if (distToLava < 120 && (this.phase === 'climb' || this.phase === 'retype')) {
        const danger = TG.Util.clamp(1 - distToLava / 120, 0, 1);
        ctx.strokeStyle = 'rgba(239, 68, 68, ' + (0.25 + danger * 0.55).toFixed(2) + ')';
        ctx.lineWidth = 14;
        ctx.strokeRect(0, 0, W, H);
      }

      // Level Clear / Escape callout
      if (this.phase === 'level_clear') {
        ctx.fillStyle = 'rgba(15, 23, 42, 0.65)';
        ctx.fillRect(W / 2 - 170, H / 2 - 36, 340, 72);
        ctx.fillStyle = '#4ade80';
        ctx.font = 'bold 28px monospace';
        ctx.textAlign = 'center';
        ctx.fillText('LEVEL ' + this.level + ' CLEAR!', W / 2, H / 2 + 10);
      } else if (this.phase === 'escape') {
        ctx.fillStyle = 'rgba(15, 23, 42, 0.72)';
        ctx.fillRect(W / 2 - 220, H / 2 - 38, 440, 76);
        ctx.fillStyle = '#fef08a';
        ctx.font = 'bold 26px monospace';
        ctx.textAlign = 'center';
        ctx.fillText('ESCAPED THE VOLCANO!', W / 2, H / 2 + 10);
      }

      ctx.restore();
    }
  }

  TG.Game.VolcanoPlatformer = VolcanoPlatformer;
})(window);
