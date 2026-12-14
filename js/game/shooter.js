'use strict';

/**
 * @fileoverview Game 4: Space Starfighter!
 * - Your selected hero pilots a 16-bit starfighter spaceship through deep space!
 * - 20 Levels of escalating alien ships (Scout Saucer, Interceptor, Cruiser, Dreadnought)
 *   leading up to the Level 20 GIANT ALIEN MOTHERSHIP BOSS!
 * - Type each correct letter => fire twin plasma lasers that damage & push back the enemy ship!
 * - Complete the word => massive pixel explosion & next wave!
 * - Modes:
 *   - Easy: 3 shields, gentle enemy speed, +1 shield restored between levels
 *   - Hard: 3 shields, faster alien fleet, +1 shield every 5 levels, Level 20 Boss sentence
 *   - Ultra: 1-Hit KO (1 shield), rapid fleet, Level 20 Boss sentence
 */
(function (global) {
  const TG = global.TypingGame;
  const { assertOneOf } = TG.Core.Contracts;

  const MAX_LEVEL = 20;
  const PLAYER_X = 195;
  const ENEMY_START_X = 955;
  const BOSS_START_X = 915;
  const DANGER_X = 325;
  const BOSS_DANGER_X = 395;

  /**
   * Determine alien ship class by level (1..20).
   * @param {number} level
   * @returns {'saucer'|'interceptor'|'cruiser'|'dreadnought'|'mothership'}
   */
  function getShipClass(level) {
    if (level >= MAX_LEVEL) return 'mothership';
    if (level >= 16) return 'dreadnought';
    if (level >= 11) return 'cruiser';
    if (level >= 6) return 'interceptor';
    return 'saucer';
  }

  /**
   * Draw the player's 16-bit Space Starfighter with the selected hero visible in the cockpit!
   * Exported on SpaceStarfighter for reuse in the Main Menu Game 4 live preview card.
   */
  function drawPlayerStarfighter(ctx, cx, cy, opts) {
    const o = opts || {};
    const charId = o.characterId || 'sir_harrington';
    const time = o.time || 0;
    const scale = o.scale || 1;
    const hitFlash = Boolean(o.hitFlash);
    const shieldPulse = o.shieldPulse || 0;
    const recoil = o.recoil || 0;

    const charMeta = TG.Game.Characters.getById(charId);
    const accent = hitFlash ? '#ef4444' : (charMeta.accentColor || '#38bdf8');
    const secondary = hitFlash ? '#fca5a5' : (charMeta.secondaryColor || '#facc15');

    ctx.save();
    ctx.translate(Math.round(cx - recoil), Math.round(cy));
    ctx.scale(scale, scale);

    // Animated twin hyperdrive thruster flames
    const flameLen = 22 + Math.sin(time * 36) * 8;
    ctx.fillStyle = '#38bdf8';
    ctx.fillRect(-52 - flameLen, -14, flameLen, 9);
    ctx.fillRect(-52 - flameLen, 5, flameLen, 9);
    ctx.fillStyle = '#fef08a';
    ctx.fillRect(-52 - flameLen * 0.55, -12, flameLen * 0.55, 5);
    ctx.fillRect(-52 - flameLen * 0.55, 7, flameLen * 0.55, 5);

    // Swept upper & lower starfighter wings + twin laser cannons
    ctx.fillStyle = '#1e293b';
    ctx.fillRect(-46, -34, 34, 16);
    ctx.fillRect(-46, 18, 34, 16);
    ctx.fillStyle = accent;
    ctx.fillRect(-42, -31, 26, 10);
    ctx.fillRect(-42, 21, 26, 10);

    // Twin wing laser cannon barrels
    ctx.fillStyle = '#cbd5e1';
    ctx.fillRect(-14, -30, 38, 6);
    ctx.fillRect(-14, 24, 38, 6);
    ctx.fillStyle = secondary;
    ctx.fillRect(20, -30, 8, 6);
    ctx.fillRect(20, 24, 8, 6);

    // Main starfighter fuselage
    ctx.fillStyle = '#0f172a';
    ctx.fillRect(-52, -20, 96, 40);
    ctx.fillStyle = '#e2e8f0';
    ctx.fillRect(-48, -16, 86, 32);
    ctx.fillStyle = '#cbd5e1';
    ctx.fillRect(-48, 2, 86, 14);

    // Sleek pointed nose cone
    ctx.fillStyle = '#f8fafc';
    ctx.fillRect(38, -12, 16, 24);
    ctx.fillStyle = accent;
    ctx.fillRect(52, -7, 14, 14);
    ctx.fillStyle = secondary;
    ctx.fillRect(64, -3, 8, 6);

    // Hero accent racing stripe along fuselage
    ctx.fillStyle = accent;
    ctx.fillRect(-44, -4, 78, 8);
    ctx.fillStyle = secondary;
    ctx.fillRect(-44, -1, 66, 2);

    // Glass cockpit bay with your actual selected hero piloting inside!
    ctx.save();
    ctx.beginPath();
    ctx.ellipse(2, -10, 24, 18, 0, Math.PI, 0);
    ctx.lineTo(26, 4);
    ctx.lineTo(-22, 4);
    ctx.closePath();
    ctx.fillStyle = '#0c4a6e';
    ctx.fill();
    ctx.clip();

    // Draw the pilot hero head/shoulders inside the cockpit!
    TG.Game.Sprites.drawHero(ctx, charId, 2, 28, {
      scale: 1.85,
      pose: 'idle',
      time,
      facing: 1
    });

    // Translucent cyan glass canopy glint over pilot
    ctx.fillStyle = 'rgba(125, 211, 252, 0.28)';
    ctx.fillRect(-24, -28, 52, 34);
    ctx.fillStyle = 'rgba(255, 255, 255, 0.45)';
    ctx.fillRect(-10, -23, 18, 4);
    ctx.restore();

    // Cockpit metal rim
    ctx.strokeStyle = '#94a3b8';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.ellipse(2, -10, 24, 18, 0, Math.PI, 0);
    ctx.stroke();

    // Shield hit ripple ring
    if (shieldPulse > 0) {
      ctx.strokeStyle = 'rgba(239, 68, 68, ' + TG.Util.clamp(shieldPulse, 0, 1).toFixed(2) + ')';
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.ellipse(8, 0, 76, 48, 0, 0, Math.PI * 2);
      ctx.stroke();
    }

    ctx.restore();
  }

  /**
   * Draw any of the 5 alien enemy ships (Levels 1-19 + Level 20 Giant Alien Mothership!).
   * Exported on SpaceStarfighter for reuse in the Main Menu preview card.
   */
  function drawEnemyShip(ctx, cx, cy, opts) {
    const o = opts || {};
    const shipClass = o.shipClass || 'saucer';
    const time = o.time || 0;
    const scale = o.scale || 1;
    const hurtFlash = Boolean(o.hurtFlash);
    const hpRatio = typeof o.hpRatio === 'number' ? o.hpRatio : 1;

    ctx.save();
    ctx.translate(Math.round(cx), Math.round(cy));
    ctx.scale(scale, scale);

    if (shipClass === 'mothership') {
      // LEVEL 20 GIANT ALIEN MOTHERSHIP BOSS!
      const glow = 0.45 + Math.sin(time * 8) * 0.25;
      const aura = ctx.createRadialGradient(0, 0, 20, 0, 0, 130);
      aura.addColorStop(0, 'rgba(239, 68, 68, ' + (glow * 0.45).toFixed(2) + ')');
      aura.addColorStop(1, 'rgba(239, 68, 68, 0)');
      ctx.fillStyle = aura;
      ctx.beginPath();
      ctx.arc(0, 0, 130, 0, Math.PI * 2);
      ctx.fill();

      // Rear plasma engines
      const eng = 18 + Math.sin(time * 24) * 6;
      ctx.fillStyle = '#a855f7';
      ctx.fillRect(74, -46, eng, 16);
      ctx.fillRect(74, 30, eng, 16);
      ctx.fillStyle = '#facc15';
      ctx.fillRect(74, -42, eng * 0.55, 8);
      ctx.fillRect(74, 34, eng * 0.55, 8);

      // Massive armored command hull
      ctx.fillStyle = hurtFlash ? '#ffffff' : '#1e1b4b';
      ctx.fillRect(-72, -62, 148, 124);
      ctx.fillStyle = hurtFlash ? '#fca5a5' : '#312e81';
      ctx.fillRect(-64, -52, 132, 104);
      // Forward armored pincers & laser cannons
      ctx.fillStyle = hurtFlash ? '#fecaca' : '#991b1b';
      ctx.fillRect(-104, -54, 36, 20);
      ctx.fillRect(-104, 34, 36, 20);
      ctx.fillStyle = '#facc15';
      ctx.fillRect(-114, -48, 14, 8);
      ctx.fillRect(-114, 40, 14, 8);

      // Glowing bridge domes
      ctx.fillStyle = '#22c55e';
      ctx.fillRect(-40, -74, 80, 14);
      ctx.fillStyle = '#86efac';
      ctx.fillRect(-26, -72, 52, 6);

      // Central Pulsing Reactor Core (shifts crimson as Mothership weakens!)
      const coreColor = hpRatio < 0.35 ? '#ef4444' : '#f43f5e';
      ctx.fillStyle = '#0f172a';
      ctx.fillRect(-38, -28, 62, 56);
      ctx.fillStyle = coreColor;
      ctx.fillRect(-30, -20, 46, 40);
      ctx.fillStyle = '#fef08a';
      const corePulse = Math.round(Math.sin(time * 14) * 3);
      ctx.fillRect(-18 - corePulse, -10 - corePulse, 22 + corePulse * 2, 20 + corePulse * 2);

      // Running lights along outer armor
      for (let i = 0; i < 5; i++) {
        const lit = Math.floor(time * 8 + i) % 2 === 0;
        ctx.fillStyle = lit ? '#facc15' : '#64748b';
        ctx.fillRect(-52 + i * 26, -42, 10, 6);
        ctx.fillRect(-52 + i * 26, 36, 10, 6);
      }

      ctx.restore();
      return;
    }

    if (shipClass === 'dreadnought') {
      // Heavy Dark-Gold Alien Warship
      ctx.fillStyle = '#f97316';
      ctx.fillRect(46, -12, 14 + Math.sin(time * 26) * 5, 24);
      ctx.fillStyle = hurtFlash ? '#ffffff' : '#1e1b4b';
      ctx.fillRect(-44, -34, 92, 68);
      ctx.fillStyle = hurtFlash ? '#fde047' : '#b45309';
      ctx.fillRect(-36, -26, 76, 52);
      ctx.fillStyle = '#facc15';
      ctx.fillRect(-58, -24, 18, 12);
      ctx.fillRect(-58, 12, 18, 12);
      ctx.fillStyle = '#ef4444';
      ctx.fillRect(-18, -12, 24, 24);
      ctx.fillStyle = '#fef08a';
      ctx.fillRect(-12, -6, 12, 12);
      ctx.restore();
      return;
    }

    if (shipClass === 'cruiser') {
      // Cyan-Indigo Plasma Cruiser
      ctx.fillStyle = '#38bdf8';
      ctx.fillRect(44, -18, 14 + Math.sin(time * 26) * 5, 10);
      ctx.fillRect(44, 8, 14 + Math.sin(time * 26) * 5, 10);
      ctx.fillStyle = hurtFlash ? '#ffffff' : '#1e3a8a';
      ctx.fillRect(-42, -26, 86, 52);
      ctx.fillStyle = hurtFlash ? '#bae6fd' : '#0284c7';
      ctx.fillRect(-34, -18, 68, 36);
      ctx.fillStyle = '#38bdf8';
      ctx.fillRect(-56, -8, 20, 16);
      ctx.fillStyle = '#a3e635';
      ctx.fillRect(-16, -10, 26, 20);
      ctx.fillStyle = '#ecfccb';
      ctx.fillRect(-10, -5, 12, 8);
      ctx.restore();
      return;
    }

    if (shipClass === 'interceptor') {
      // Sleek Crimson-Violet Twin-Wing Alien Fighter
      ctx.fillStyle = '#f43f5e';
      ctx.fillRect(36, -6, 14 + Math.sin(time * 30) * 5, 12);
      ctx.fillStyle = hurtFlash ? '#ffffff' : '#701a75';
      ctx.fillRect(-26, -34, 54, 16);
      ctx.fillRect(-26, 18, 54, 16);
      ctx.fillStyle = hurtFlash ? '#fbcfe8' : '#db2777';
      ctx.fillRect(-42, -16, 80, 32);
      ctx.fillStyle = '#facc15';
      ctx.fillRect(-52, -5, 14, 10);
      ctx.fillStyle = '#4ade80';
      ctx.fillRect(-12, -9, 22, 18);
      ctx.restore();
      return;
    }

    // Default: Classic Neon-Green Alien Scout Saucer
    ctx.fillStyle = hurtFlash ? '#ffffff' : '#4c1d95';
    ctx.fillRect(-42, -10, 84, 22);
    ctx.fillStyle = hurtFlash ? '#bbf7d0' : '#7c3aed';
    ctx.fillRect(-34, -16, 68, 12);
    // Glowing green alien cockpit dome
    ctx.fillStyle = '#22c55e';
    ctx.fillRect(-20, -28, 40, 16);
    ctx.fillStyle = '#86efac';
    ctx.fillRect(-12, -24, 20, 6);
    // Blinking rim lights
    for (let i = 0; i < 4; i++) {
      ctx.fillStyle = Math.floor(time * 8 + i) % 2 === 0 ? '#fde047' : '#38bdf8';
      ctx.fillRect(-30 + i * 18, -3, 8, 6);
    }
    ctx.restore();
  }

  class SpaceStarfighter {
    /**
     * @param {Object} opts
     * @param {'easy'|'hard'|'ultra'} opts.difficulty
     * @param {string} opts.characterId
     * @param {boolean} [opts.reducedMotion=false]
     * @param {Function} [opts.onFinish]
     * @param {Function} [opts.rng]
     */
    constructor(opts) {
      assertOneOf(opts.difficulty, ['easy', 'hard', 'ultra'], 'shooter difficulty');
      this.gameId = 'shooter';
      this.difficulty = opts.difficulty;
      this.characterId = opts.characterId || 'sir_harrington';
      this.reducedMotion = Boolean(opts.reducedMotion);
      this.onFinish = typeof opts.onFinish === 'function' ? opts.onFinish : null;
      this._rng = opts.rng || Math.random;

      this.maxLevel = MAX_LEVEL;
      this.maxShields = this.difficulty === 'ultra' ? 1 : 3;
      this.shields = this.maxShields;

      this.words = TG.Game.WordBank.generateRunWords(MAX_LEVEL, this.difficulty, this._rng, 'shooter');
      this.metrics = new TG.Game.TypingMetrics();

      this.time = 0;
      this.level = 1;
      /**
       * State machine:
       * - 'flying': Active laser dogfight
       * - 'ship_explode': Enemy ship destroyed! Explosion before next level
       * - 'player_ko_fall': Player shields hit 0! Starfighter explodes before KO screen
       * - 'ko': KO finished & reported
       * - 'victory': Level 20 Giant Alien Mothership destroyed!
       */
      this.phase = 'flying';
      this.word = '';
      this.charIndex = 0;
      this.combatStarted = false;

      this.playerY = 268;
      this.enemyX = ENEMY_START_X;
      this.enemyY = 268;
      this.enemyBaseY = 268;
      this.enemySpeed = 52;
      this.shipClass = 'saucer';

      this._lasers = [];
      this._enemyBolts = [];
      this._particles = [];
      this._shockwaves = [];
      this._floatTexts = [];
      this._recoil = 0;
      this._enemyHurtTimer = 0;
      this._playerHitTimer = 0;
      this._shakeTimer = 0;
      this._transitionTimer = 0;
      this._finishReported = false;

      // Deterministic multi-layer parallax starfield
      this._stars = [];
      for (let i = 0; i < 64; i++) {
        this._stars.push({
          x: (i * 173 + 29) % 1400,
          y: (i * 89 + 41) % 480 + 20,
          speed: 35 + (i % 3) * 55,
          size: (i % 3) === 0 ? 3 : 2,
          color: i % 5 === 0 ? '#bae6fd' : (i % 7 === 0 ? '#fde68a' : '#ffffff')
        });
      }

      this._startLevel(1, false);
    }

    _startLevel(levelNum, applyBetweenLevelHeal) {
      this.level = levelNum;
      this.word = this.words[levelNum - 1];
      this.charIndex = 0;
      this.phase = 'flying';
      this.combatStarted = false;
      this.shipClass = getShipClass(levelNum);

      const isBoss = levelNum === MAX_LEVEL;
      this.enemyX = isBoss ? BOSS_START_X : ENEMY_START_X;
      this.enemyBaseY = isBoss ? 266 : (210 + ((levelNum * 53) % 130));
      this.enemyY = this.enemyBaseY;
      this._lasers = [];
      this._enemyBolts = [];
      this._enemyHurtTimer = 0;

      // Fair, smoothly scaling enemy approach speeds across all 20 levels!
      const prog = (levelNum - 1) / (MAX_LEVEL - 1);
      if (this.difficulty === 'ultra') {
        this.enemySpeed = isBoss ? 30 : (82 + prog * 38);
      } else if (this.difficulty === 'hard') {
        this.enemySpeed = isBoss ? 26 : (70 + prog * 34);
      } else {
        this.enemySpeed = isBoss ? 36 : (46 + prog * 24);
      }

      if (applyBetweenLevelHeal && this.difficulty !== 'ultra') {
        if (this.difficulty === 'easy') {
          this.shields = Math.min(this.maxShields, this.shields + 1);
        } else if (this.difficulty === 'hard' && levelNum % 5 === 1) {
          this.shields = Math.min(this.maxShields, this.shields + 1);
        }
      }
    }

    _spawnBurst(x, y, colors, count, speedScale) {
      const sp = speedScale || 1;
      for (let i = 0; i < count; i++) {
        const ang = Math.random() * Math.PI * 2;
        const spd = (75 + Math.random() * 195) * sp;
        this._particles.push({
          x,
          y,
          vx: Math.cos(ang) * spd,
          vy: Math.sin(ang) * spd,
          life: 0.3 + Math.random() * 0.32,
          maxLife: 0.62,
          color: colors[i % colors.length],
          size: 4 + Math.random() * 5
        });
      }
    }

    _spawnFloatText(text, x, y, color) {
      this._floatTexts.push({ text, x, y, color, life: 0.68, maxLife: 0.68 });
    }

    _triggerShieldDamage() {
      const isBoss = this.level === MAX_LEVEL;
      this.shields = Math.max(0, this.shields - 1);
      this._playerHitTimer = 0.55;
      this._shakeTimer = 0.3;
      this._spawnBurst(PLAYER_X + 20, this.playerY, ['#ef4444', '#facc15', '#ffffff'], 18, 1.1);

      if (this.shields <= 0) {
        this.phase = 'player_ko_fall';
        this._transitionTimer = 0.78;
        this._shockwaves.push({ x: PLAYER_X, y: this.playerY, r: 12, maxR: 115, life: 0.55, maxLife: 0.55, color: '#ef4444' });
        this._spawnFloatText(this.difficulty === 'ultra' ? 'INSTANT KO!' : 'SHIELDS DOWN!', PLAYER_X + 30, this.playerY - 56, '#ef4444');
        TG.Core.audio.playSpaceKO();
        return;
      }

      TG.Core.audio.playShieldHit();
      this._spawnFloatText('-1 SHIELD!', PLAYER_X + 30, this.playerY - 54, '#f87171');
      // Push enemy ship back cleanly so the player gets a fair recovery window
      this.enemyX = isBoss ? 835 : 770;
    }

    /**
     * Handle a typed US QWERTY letter -> fires twin plasma lasers!
     * @param {string} ch
     * @returns {{hit: boolean, ignored?: boolean}}
     */
    handleChar(ch) {
      if (this.phase !== 'flying') {
        return { hit: false, ignored: true };
      }
      const lower = String(ch || '').toLowerCase();
      if (!/^[a-z ]$/.test(lower)) {
        return { hit: false, ignored: true };
      }

      this.combatStarted = true;
      const expected = this.word[this.charIndex];

      if (lower === expected) {
        this.metrics.recordCorrect();
        this.charIndex += 1;
        this._recoil = 10;
        this._enemyHurtTimer = 0.16;
        this._shakeTimer = 0.08;

        // Fire twin glowing plasma laser bolts from upper & lower wing cannons!
        const charMeta = TG.Game.Characters.getById(this.characterId);
        const laserColor = charMeta.secondaryColor || '#38bdf8';
        this._lasers.push({
          x1: PLAYER_X + 24,
          y1: this.playerY - 27,
          x2: this.enemyX - 24,
          y2: this.enemyY - 12,
          life: 0.14,
          maxLife: 0.14,
          color: laserColor
        });
        this._lasers.push({
          x1: PLAYER_X + 24,
          y1: this.playerY + 27,
          x2: this.enemyX - 24,
          y2: this.enemyY + 12,
          life: 0.14,
          maxLife: 0.14,
          color: laserColor
        });

        // Fast typing gently pushes enemy ship back!
        const isBoss = this.level === MAX_LEVEL;
        const maxX = isBoss ? BOSS_START_X : ENEMY_START_X;
        this.enemyX = Math.min(maxX, this.enemyX + (isBoss ? 14 : 24));

        TG.Core.audio.playLaser(this.charIndex);
        this._spawnBurst(this.enemyX - 24, this.enemyY, [laserColor, '#ffffff', '#38bdf8'], 10, 0.9);

        if (this.charIndex >= this.word.length) {
          this.metrics.recordWordComplete();
          this.phase = 'ship_explode';
          this._transitionTimer = isBoss ? 1.55 : 0.95;
          this._shakeTimer = isBoss ? 0.45 : 0.25;
          TG.Core.audio.playShipExplosion(isBoss);
          if (isBoss) {
            TG.Core.audio.playVictory();
          }
          this._shockwaves.push({
            x: this.enemyX,
            y: this.enemyY,
            r: 18,
            maxR: isBoss ? 175 : 95,
            life: isBoss ? 0.72 : 0.45,
            maxLife: isBoss ? 0.72 : 0.45,
            color: isBoss ? '#facc15' : '#38bdf8'
          });
          this._spawnBurst(
            this.enemyX,
            this.enemyY,
            ['#fde047', '#f97316', '#ef4444', '#ffffff', '#38bdf8'],
            isBoss ? 46 : 24,
            isBoss ? 1.45 : 1.05
          );
          this._spawnFloatText(
            isBoss ? 'MOTHERSHIP DESTROYED!' : 'BOOM!',
            this.enemyX,
            this.enemyY - (isBoss ? 75 : 46),
            '#fde047'
          );
          return { hit: true };
        }

        if (this.charIndex % 3 === 0) {
          this._spawnFloatText('LASER!', this.enemyX - 10, this.enemyY - 40, '#38bdf8');
        }
        return { hit: true };
      }

      // Wrong letter -> laser jam + alien ship surges slightly forward!
      this.metrics.recordWrong();
      TG.Core.audio.playStumble();
      this._spawnFloatText('JAM!', PLAYER_X + 60, this.playerY - 44, '#fb923c');
      this.enemyX -= 18;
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
     * Advance space simulation by rawDt seconds.
     * @param {number} rawDt
     */
    update(rawDt) {
      const dt = Math.min(0.05, Math.max(0, rawDt));
      this.time += dt;

      if (this._recoil > 0) this._recoil = Math.max(0, this._recoil - dt * 55);
      if (this._enemyHurtTimer > 0) this._enemyHurtTimer = Math.max(0, this._enemyHurtTimer - dt);
      if (this._playerHitTimer > 0) this._playerHitTimer = Math.max(0, this._playerHitTimer - dt);
      if (this._shakeTimer > 0) this._shakeTimer = Math.max(0, this._shakeTimer - dt);

      // Scroll parallax stars continuously
      for (let i = 0; i < this._stars.length; i++) {
        const s = this._stars[i];
        s.x -= s.speed * dt;
        if (s.x < -8) s.x += 1400;
      }

      for (let i = this._lasers.length - 1; i >= 0; i--) {
        this._lasers[i].life -= dt;
        if (this._lasers[i].life <= 0) this._lasers.splice(i, 1);
      }

      for (let i = this._particles.length - 1; i >= 0; i--) {
        const p = this._particles[i];
        p.life -= dt;
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        if (p.life <= 0) this._particles.splice(i, 1);
      }

      for (let i = this._shockwaves.length - 1; i >= 0; i--) {
        const sw = this._shockwaves[i];
        sw.life -= dt;
        const pct = 1 - Math.max(0, sw.life / sw.maxLife);
        sw.r = 16 + (sw.maxR - 16) * pct;
        if (sw.life <= 0) this._shockwaves.splice(i, 1);
      }

      for (let i = this._floatTexts.length - 1; i >= 0; i--) {
        const ft = this._floatTexts[i];
        ft.life -= dt;
        ft.y -= 42 * dt;
        if (ft.life <= 0) this._floatTexts.splice(i, 1);
      }

      if (this.phase === 'flying') {
        this.metrics.tick(dt);
        const isBoss = this.level === MAX_LEVEL;
        const bobAmp = isBoss ? 18 : 26;
        this.enemyY = this.enemyBaseY + Math.sin(this.time * (isBoss ? 1.8 : 2.6)) * bobAmp;
        // Player starfighter smoothly tracks enemy altitude for crisp laser alignment!
        this.playerY += (this.enemyY - this.playerY) * Math.min(1, dt * 6);

        if (this.combatStarted) {
          this.enemyX -= this.enemySpeed * dt;
          const danger = isBoss ? BOSS_DANGER_X : DANGER_X;
          if (this.enemyX <= danger) {
            this._triggerShieldDamage();
          }
        }
      } else if (this.phase === 'ship_explode') {
        this._transitionTimer -= dt;
        if (this._transitionTimer <= 0) {
          if (this.level >= MAX_LEVEL) {
            this.phase = 'victory';
            this._reportFinish(true);
          } else {
            this._startLevel(this.level + 1, true);
          }
        }
      } else if (this.phase === 'player_ko_fall') {
        this._transitionTimer -= dt;
        if (this._transitionTimer <= 0) {
          this.phase = 'ko';
          this._reportFinish(false);
        }
      }
    }

    getHudState() {
      const isBoss = this.level === MAX_LEVEL;
      const danger = isBoss ? BOSS_DANGER_X : DANGER_X;
      const distPct = TG.Util.clamp((this.enemyX - danger) / ((isBoss ? BOSS_START_X : ENEMY_START_X) - danger), 0, 1);
      let banner = isBoss
        ? 'FINAL LEVEL 20: ALIEN MOTHERSHIP! Type fast to fire lasers!'
        : 'Type each letter to fire plasma lasers before the alien ship reaches you!';
      let urgent = false;

      if (this.phase === 'flying' && this.combatStarted && distPct < 0.28) {
        banner = 'WARNING: ALIEN SHIP CLOSING IN! TYPE FAST!';
        urgent = true;
      } else if (this.phase === 'ship_explode') {
        banner = isBoss ? 'GIANT ALIEN MOTHERSHIP DESTROYED!' : 'ENEMY SHIP DESTROYED!';
      }

      return {
        level: this.level,
        maxLevel: this.maxLevel,
        word: this.word,
        charIndex: this.charIndex,
        nextChar: this.phase === 'flying' ? (this.word[this.charIndex] || null) : null,
        phase: this.phase,
        shields: this.shields,
        maxShields: this.maxShields,
        isBoss,
        bannerText: banner,
        bannerUrgent: urgent,
        wpm: this.metrics.getWpm(),
        accuracy: this.metrics.getAccuracy()
      };
    }

    /**
     * Render deep space starfield, nebula, player starfighter, alien fleet, lasers, and HUD.
     * @param {CanvasRenderingContext2D} ctx
     * @param {number} [viewW]
     */
    render(ctx, viewW) {
      const W = Math.max(1120, viewW || 1120);
      const H = 520;
      const offsetX = Math.round((W - 1120) / 2);
      const isBoss = this.level === MAX_LEVEL;

      ctx.save();
      if (this._shakeTimer > 0 && !this.reducedMotion) {
        const mag = 7 * (this._shakeTimer / 0.3);
        ctx.translate((Math.random() - 0.5) * mag * 2, (Math.random() - 0.5) * mag * 2);
      }

      // 1. Deep Space Gradient + Nebula Glows
      const sky = ctx.createLinearGradient(0, 0, 0, H);
      sky.addColorStop(0, '#040717');
      sky.addColorStop(0.5, '#0b102c');
      sky.addColorStop(1, '#120b2e');
      ctx.fillStyle = sky;
      ctx.fillRect(0, 0, W, H);

      const neb1 = ctx.createRadialGradient(W * 0.28, 175, 20, W * 0.28, 175, 290);
      neb1.addColorStop(0, 'rgba(56, 189, 248, 0.16)');
      neb1.addColorStop(1, 'rgba(56, 189, 248, 0)');
      ctx.fillStyle = neb1;
      ctx.fillRect(0, 0, W, H);

      const neb2 = ctx.createRadialGradient(W * 0.76, 320, 30, W * 0.76, 320, 320);
      neb2.addColorStop(0, isBoss ? 'rgba(239, 68, 68, 0.24)' : 'rgba(168, 85, 247, 0.2)');
      neb2.addColorStop(1, 'rgba(168, 85, 247, 0)');
      ctx.fillStyle = neb2;
      ctx.fillRect(0, 0, W, H);

      // Distant ringed pixel planet
      const pxPlanet = Math.round(W * 0.68);
      ctx.fillStyle = '#312e81';
      ctx.beginPath();
      ctx.arc(pxPlanet, 130, 42, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#4338ca';
      ctx.beginPath();
      ctx.arc(pxPlanet - 8, 122, 32, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = 'rgba(125, 211, 252, 0.45)';
      ctx.lineWidth = 6;
      ctx.beginPath();
      ctx.ellipse(pxPlanet, 132, 74, 14, -0.22, 0, Math.PI * 2);
      ctx.stroke();

      // Parallax scrolling stars
      for (let i = 0; i < this._stars.length; i++) {
        const s = this._stars[i];
        const sx = s.x % W;
        ctx.fillStyle = s.color;
        ctx.globalAlpha = 0.55 + Math.sin(this.time * 4 + i) * 0.35;
        ctx.fillRect(Math.round(sx), Math.round(s.y), s.size, s.size);
      }
      ctx.globalAlpha = 1;

      // Subtle laser danger line behind starfighter nose
      const danger = (isBoss ? BOSS_DANGER_X : DANGER_X) + offsetX;
      ctx.strokeStyle = 'rgba(239, 68, 68, 0.22)';
      ctx.setLineDash([8, 8]);
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(danger, 78);
      ctx.lineTo(danger, H - 56);
      ctx.stroke();
      ctx.setLineDash([]);

      // 2. Twin Laser Bolts
      for (let i = 0; i < this._lasers.length; i++) {
        const l = this._lasers[i];
        const alpha = TG.Util.clamp(l.life / l.maxLife, 0, 1);
        ctx.save();
        ctx.globalAlpha = alpha;
        ctx.strokeStyle = l.color;
        ctx.lineWidth = 8;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(l.x1 + offsetX, l.y1);
        ctx.lineTo(l.x2 + offsetX, l.y2);
        ctx.stroke();
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = 3;
        ctx.stroke();
        ctx.restore();
      }

      // 3. Player Starfighter (hidden once exploded during KO)
      if (this.phase !== 'player_ko_fall' && this.phase !== 'ko') {
        drawPlayerStarfighter(ctx, PLAYER_X + offsetX, this.playerY, {
          characterId: this.characterId,
          time: this.time,
          scale: 1,
          hitFlash: this._playerHitTimer > 0.25,
          shieldPulse: this._playerHitTimer > 0 ? this._playerHitTimer / 0.55 : 0,
          recoil: this._recoil
        });
      }

      // 4. Alien Ship / Giant Mothership Boss
      if (this.phase === 'flying' || this.phase === 'player_ko_fall' || this.phase === 'ko') {
        const remain = Math.max(0, this.word.length - this.charIndex);
        const hpRatio = this.word.length > 0 ? remain / this.word.length : 0;
        drawEnemyShip(ctx, this.enemyX + offsetX, this.enemyY, {
          shipClass: this.shipClass,
          time: this.time,
          scale: 1,
          hurtFlash: this._enemyHurtTimer > 0,
          hpRatio
        });
      }

      // 5. Shockwaves, Explosion Particles & Floating Text
      for (let i = 0; i < this._shockwaves.length; i++) {
        const sw = this._shockwaves[i];
        ctx.save();
        ctx.globalAlpha = TG.Util.clamp(sw.life / sw.maxLife, 0, 1);
        ctx.strokeStyle = sw.color;
        ctx.lineWidth = 5;
        ctx.beginPath();
        ctx.arc(sw.x + offsetX, sw.y, sw.r, 0, Math.PI * 2);
        ctx.stroke();
        ctx.restore();
      }

      for (let i = 0; i < this._particles.length; i++) {
        const p = this._particles[i];
        ctx.globalAlpha = TG.Util.clamp(p.life / p.maxLife, 0, 1);
        ctx.fillStyle = p.color;
        ctx.fillRect(Math.round(p.x + offsetX), Math.round(p.y), Math.round(p.size), Math.round(p.size));
      }
      ctx.globalAlpha = 1;

      ctx.font = 'bold 20px monospace';
      ctx.textAlign = 'center';
      for (let i = 0; i < this._floatTexts.length; i++) {
        const ft = this._floatTexts[i];
        ctx.globalAlpha = TG.Util.clamp(ft.life / ft.maxLife, 0, 1);
        ctx.fillStyle = ft.color;
        ctx.fillText(ft.text, ft.x + offsetX, ft.y);
      }
      ctx.globalAlpha = 1;

      // 6. Top Space HUD (Pilot Shields + Enemy Hull Integrity + Distance Bar)
      this._drawSpaceHud(ctx, W, isBoss);
      ctx.restore();
    }

    _drawSpaceHud(ctx, W, isBoss) {
      const charName = TG.Game.Characters.getById(this.characterId).name.toUpperCase();

      // Left: Pilot Name & Energy Shields
      ctx.fillStyle = 'rgba(15, 23, 42, 0.8)';
      ctx.fillRect(24, 18, 300, 44);
      ctx.fillStyle = '#e2e8f0';
      ctx.font = 'bold 13px monospace';
      ctx.textAlign = 'left';
      const shieldTxt = this.difficulty === 'ultra' ? 'ULTRA (1-HIT KO)' : 'SHIELDS: ' + this.shields + ' / ' + this.maxShields;
      ctx.fillText(charName + '  ' + shieldTxt, 34, 34);

      const segW = Math.floor((280 - (this.maxShields - 1) * 8) / this.maxShields);
      for (let s = 0; s < this.maxShields; s++) {
        const sx = 34 + s * (segW + 8);
        ctx.fillStyle = '#1e293b';
        ctx.fillRect(sx, 41, segW, 14);
        if (s < this.shields) {
          ctx.fillStyle = this.difficulty === 'ultra' ? '#f43f5e' : '#38bdf8';
          ctx.fillRect(sx, 41, segW, 14);
        }
      }

      // Right: Alien Ship Hull Bar
      const remain = Math.max(0, this.word.length - this.charIndex);
      const hullRatio = this.word.length > 0 ? remain / this.word.length : 0;
      const labelByClass = {
        saucer: 'SCOUT SAUCER #' + this.level,
        interceptor: 'ALIEN INTERCEPTOR #' + this.level,
        cruiser: 'PLASMA CRUISER #' + this.level,
        dreadnought: 'DREADNOUGHT #' + this.level,
        mothership: 'ALIEN MOTHERSHIP (LVL 20)'
      };
      ctx.fillStyle = 'rgba(15, 23, 42, 0.8)';
      ctx.fillRect(W - 324, 18, 300, 44);
      ctx.fillStyle = isBoss ? '#facc15' : '#38bdf8';
      ctx.textAlign = 'right';
      ctx.fillText(labelByClass[this.shipClass] || ('ALIEN SHIP #' + this.level), W - 34, 34);

      ctx.fillStyle = '#1e293b';
      ctx.fillRect(W - 314, 41, 280, 14);
      ctx.fillStyle = isBoss ? '#ef4444' : '#a855f7';
      ctx.fillRect(W - 314 + Math.round(280 * (1 - hullRatio)), 41, Math.round(280 * hullRatio), 14);

      // Bottom radar distance bar
      if (this.phase === 'flying') {
        const danger = isBoss ? BOSS_DANGER_X : DANGER_X;
        const start = isBoss ? BOSS_START_X : ENEMY_START_X;
        const distPct = TG.Util.clamp((this.enemyX - danger) / (start - danger), 0, 1);
        const meterW = 260;
        const mx = Math.round(W / 2 - meterW / 2);
        const my = 478;
        ctx.fillStyle = 'rgba(15, 23, 42, 0.85)';
        ctx.fillRect(mx, my, meterW, 24);
        ctx.fillStyle = distPct > 0.35 ? '#38bdf8' : '#ef4444';
        ctx.fillRect(mx + 2, my + 2, Math.round((meterW - 4) * distPct), 20);
        ctx.fillStyle = '#ffffff';
        ctx.font = 'bold 13px monospace';
        ctx.textAlign = 'center';
        ctx.fillText(
          this.combatStarted
            ? (distPct < 0.28 ? 'DANGER! BLAST IT!' : 'RADAR DISTANCE')
            : 'TYPE FIRST LETTER TO ENGAGE!',
          W / 2,
          my + 16
        );
      }
    }
  }

  SpaceStarfighter.drawPlayerStarfighter = drawPlayerStarfighter;
  SpaceStarfighter.drawEnemyShip = drawEnemyShip;
  SpaceStarfighter.getShipClass = getShipClass;

  TG.Game.SpaceStarfighter = SpaceStarfighter;
})(window);
