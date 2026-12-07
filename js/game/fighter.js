'use strict';

/**
 * @fileoverview Game 3: Street Alien Fighter!
 * - City street setting (NOT a boxing ring) across 20 levels vs. Aliens!
 * - Level 20 = Giant Alien Boss!
 * - Type the next correct letter => punch the alien!
 * - 1.0s gap without landing a punch => alien throws 1 punch!
 * - Player gets a very brief stun (0.25s) where they CANNOT punch.
 * - After the 0.25s stun finishes completely, a FULL 1.0s opening starts (stun never eats into the opening!).
 * - Modes:
 *   - Easy: 5 dmg/hit + full heal to 100 HP each level
 *   - Hard: 10 dmg/hit + small heal (+20 HP) each level
 *   - Ultra: Instant 1-hit KO (no heal!)
 * - Player KO => groaning sound + falls down! Complete word => alien KO'd, next level!
 */
(function (global) {
  const TG = global.TypingGame;
  const { assertOneOf } = TG.Core.Contracts;

  const MAX_LEVEL = 20;
  const MAX_HP = 100;
  const GAP_LIMIT_SEC = 1.0;
  const BRIEF_STUN_SEC = 0.25;
  const OPENING_SEC = 1.0;
  const HARD_LEVEL_HEAL = 20;
  const TIMER_EPS = 1e-6;

  class StreetAlienFighter {
    /**
     * @param {Object} opts
     * @param {'easy'|'hard'|'ultra'} opts.difficulty
     * @param {'sir_harrington'|'ninja'|'sanan'} opts.characterId
     * @param {boolean} [opts.reducedMotion=false]
     * @param {Function} [opts.onFinish]
     * @param {Function} [opts.rng]
     */
    constructor(opts) {
      assertOneOf(opts.difficulty, ['easy', 'hard', 'ultra'], 'fighter difficulty');
      this.gameId = 'fighter';
      this.difficulty = opts.difficulty;
      this.characterId = opts.characterId || 'sir_harrington';
      this.reducedMotion = Boolean(opts.reducedMotion);
      this.onFinish = typeof opts.onFinish === 'function' ? opts.onFinish : null;
      this._rng = opts.rng || Math.random;

      this.maxLevel = MAX_LEVEL;
      this.maxHp = MAX_HP;
      this.hp = MAX_HP;
      this.damagePerHit = this.difficulty === 'ultra' ? MAX_HP : (this.difficulty === 'hard' ? 10 : 5);

      this.words = TG.Game.WordBank.generateRunWords(MAX_LEVEL, this.difficulty, this._rng, 'fighter');
      this.metrics = new TG.Game.TypingMetrics();

      this.time = 0;
      this.level = 1;
      /**
       * Combat state machine:
       * - 'player_turn': Player has control; 1.0s gap timer ticks once fight starts.
       * - 'stunned': Alien just punched! Player is stunned for 0.25s (CANNOT punch).
       * - 'opening': Stun is completely over! Full 1.0s opening for player to punch back.
       * - 'alien_ko': Word completed! Alien falls down before next level.
       * - 'player_ko_fall': Player was KO'd! Groaning & falling before KO screen appears.
       * - 'ko': KO finished & reported.
       * - 'victory': Level 20 Giant Alien Boss defeated!
       */
      this.phase = 'player_turn';
      this.word = '';
      this.charIndex = 0;

      // Exact combat timers
      this.combatStarted = false;
      this.playerGapTimer = 0;  // Counts up to 1.0s between player punches
      this.stunTimer = 0;       // Counts down 0.25s
      this.openingTimer = 0;    // Counts down FULL 1.0s AFTER stun finishes

      // Visual juice (mixed punches & kicks + Luffy last-letter Rocket Finisher!)
      this._playerPunchAnim = 0;
      this._punchHand = 0;
      /** @type {'punch'|'kick'} */
      this.lastAttackType = 'punch';
      this._attackCount = 0;
      this._finisherActive = false;
      this._finisherType = null;
      this._finisherT = 0;
      this._finisherRamHit = false;
      this._alienHurtAnim = 0;
      this._shakeTimer = 0;
      this._transitionTimer = 0;
      this._finishReported = false;
      this._particles = [];
      this._floatTexts = [];

      this._startLevel(1, false);
    }

    /**
     * Setup level 1..20 with difficulty-based healing between levels.
     * @param {number} levelNum
     * @param {boolean} applyBetweenLevelHeal
     */
    _startLevel(levelNum, applyBetweenLevelHeal) {
      this.level = levelNum;
      this.word = this.words[levelNum - 1];
      this.charIndex = 0;
      this.phase = 'player_turn';
      this.combatStarted = false;
      this.playerGapTimer = 0;
      this.stunTimer = 0;
      this.openingTimer = 0;
      this._playerPunchAnim = 0;
      this._alienHurtAnim = 0;
      this._finisherActive = false;
      this._finisherType = null;
      this._finisherT = 0;
      this._finisherRamHit = false;

      if (applyBetweenLevelHeal) {
        if (this.difficulty === 'easy') {
          this.hp = MAX_HP; // Full heal in Easy
        } else if (this.difficulty === 'hard') {
          this.hp = Math.min(MAX_HP, this.hp + HARD_LEVEL_HEAL); // Small heal in Hard
        }
        // Ultra: no heal at all!
      }
    }

    _spawnBurst(x, y, color, count) {
      for (let i = 0; i < count; i++) {
        const ang = Math.random() * Math.PI * 2;
        const spd = 65 + Math.random() * 170;
        this._particles.push({
          x,
          y,
          vx: Math.cos(ang) * spd,
          vy: Math.sin(ang) * spd - 30,
          life: 0.28 + Math.random() * 0.2,
          maxLife: 0.48,
          color,
          size: 4 + Math.random() * 4
        });
      }
    }

    _spawnStarBurst(x, y, count) {
      const palette = ['#fde047', '#ffffff', '#38bdf8', '#e9d5ff', '#facc15'];
      for (let i = 0; i < count; i++) {
        const ang = (i / count) * Math.PI * 2 + (Math.random() - 0.5) * 0.35;
        const spd = 90 + Math.random() * 210;
        this._particles.push({
          shape: 'star',
          x,
          y,
          vx: Math.cos(ang) * spd,
          vy: Math.sin(ang) * spd - 55,
          life: 0.55 + Math.random() * 0.35,
          maxLife: 0.9,
          color: palette[i % palette.length],
          size: 9 + Math.random() * 7,
          rot: Math.random() * Math.PI * 2,
          vrot: (Math.random() > 0.5 ? 1 : -1) * (5 + Math.random() * 6)
        });
      }
    }

    _spawnFloatText(text, x, y, color) {
      this._floatTexts.push({ text, x, y, color, life: 0.65, maxLife: 0.65 });
    }

    /**
     * Alien throws 1 punch: deals damage, enters 0.25s brief stun (or Player KO).
     */
    _triggerAlienPunch() {
      const isStretchy = TG.Game.Characters.isStretchy(this.characterId);
      const hitX = isStretchy ? 275 : 445;
      this._shakeTimer = 0.24;
      this._spawnBurst(hitX, 315, '#ef4444', 14);

      if (this.difficulty === 'ultra') {
        this.hp = 0;
        this._spawnFloatText('INSTANT KO!', hitX - 10, 255, '#ef4444');
      } else {
        this.hp = Math.max(0, this.hp - this.damagePerHit);
        this._spawnFloatText('-' + this.damagePerHit + ' HP', hitX - 10, 255, '#ef4444');
      }

      if (this.hp <= 0) {
        // Player KO -> groaning sound + falls down!
        this.phase = 'player_ko_fall';
        this._transitionTimer = 0.75;
        TG.Core.audio.playPlayerGroan();
        return;
      }

      TG.Core.audio.playEnemyHit();
      // Enter VERY BRIEF stun (0.25s). Opening timer does NOT start until stun ends!
      this.phase = 'stunned';
      this.stunTimer = BRIEF_STUN_SEC;
      this.openingTimer = 0;
      this.playerGapTimer = 0;
    }

    /**
     * Handle a single typed US QWERTY letter.
     * Blocked completely while stunned!
     * @param {string} ch
     * @returns {{hit: boolean, blockedByStun?: boolean, ignored?: boolean}}
     */
    handleChar(ch) {
      if (this.phase === 'stunned') {
        // Player CANNOT punch while stunned!
        return { hit: false, blockedByStun: true };
      }
      if (this.phase !== 'player_turn' && this.phase !== 'opening') {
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

        // Player attacks the alien with a dynamic mix of PUNCHES and KICKS!
        const wasCounter = this.phase === 'opening';
        const isStretchy = TG.Game.Characters.isStretchy(this.characterId);
        const isFinalLetter = this.charIndex >= this.word.length;

        this.phase = 'player_turn';
        this.playerGapTimer = 0;
        this.openingTimer = 0;
        this._attackCount += 1;
        // Fun arcade combo rhythm: punch, WHIP KICK, punch, WHIP KICK... (seen right away even on short words!)
        const useKick = !isFinalLetter && (this._attackCount % 2 === 0);
        this.lastAttackType = useKick ? 'kick' : 'punch';
        this._playerPunchAnim = isStretchy ? (useKick ? 0.27 : 0.23) : 0.17;
        this._punchHand = 1 - this._punchHand;
        this._alienHurtAnim = 0.18;
        this._shakeTimer = 0.1;

        const alienHitX = isStretchy ? 775 : 605;

        if (isFinalLetter) {
          this.metrics.recordWordComplete();
          this.phase = 'alien_ko';
          if (isStretchy) {
            this._finisherActive = true;
            this._finisherT = 0;
            this._finisherRamHit = false;
            this._playerPunchAnim = 0;
            if (this.characterId === 'luffy_g5') {
              // GEAR 5 EPIC LAST-LETTER FINISHER: GUM-GUM STAR GUN (WHITE STAR GUN)!
              this._finisherType = 'star_gun';
              this._transitionTimer = this.level === MAX_LEVEL ? 1.75 : 1.38;
              TG.Core.audio.playStarGunLaunch();
              this._spawnFloatText('GUM-GUM STAR GUN!', 520, 232, '#fef08a');
            } else {
              // LUFFY EPIC LAST-LETTER FINISHER: STRETCH, GRAB & RAM (GOMU ROCKET)!
              this._finisherType = 'rocket';
              this._transitionTimer = this.level === MAX_LEVEL ? 1.55 : 1.12;
              TG.Core.audio.playRocketRam();
              this._spawnFloatText('GOMU ROCKET!', 520, 240, '#fde047');
            }
          } else {
            TG.Core.audio.playPunch();
            TG.Core.audio.playAlienDown();
            this._transitionTimer = this.level === MAX_LEVEL ? 1.35 : 0.9;
            this._spawnBurst(alienHitX + 25, 340, '#4ade80', 22);
            this._spawnFloatText('KO!', alienHitX, 245, '#4ade80');
          }
          if (this.level === MAX_LEVEL) {
            TG.Core.audio.playVictory();
          }
          return { hit: true };
        }

        if (useKick) {
          if (isStretchy) TG.Core.audio.playWhipSnap();
          else TG.Core.audio.playKick();
        } else {
          TG.Core.audio.playPunch();
        }
        TG.Core.audio.playKeyHit(this.charIndex);

        const punchLabels = {
          luffy: useKick ? 'GOMU GOMU WHIP!' : 'GOMU POW!',
          luffy_g5: useKick ? 'GEAR 5 WHIP!' : 'GEAR 5 POW!'
        };
        const label = wasCounter
          ? 'COUNTER!'
          : (punchLabels[this.characterId] || (useKick ? 'KICK!' : 'POW!'));
        this._spawnBurst(alienHitX, useKick ? 345 : 310, wasCounter ? '#38bdf8' : (useKick ? '#f97316' : '#facc15'), 12);
        this._spawnFloatText(label, alienHitX, 250, wasCounter ? '#38bdf8' : (useKick ? '#fb923c' : '#fde047'));
        return { hit: true };
      }

      // Wrong letter -> stumble feedback (gap timer continues ticking!)
      this.metrics.recordWrong();
      TG.Core.audio.playStumble();
      this._spawnFloatText('MISS!', 430, 260, '#fb923c');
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
     * Guarantees stun finishes completely BEFORE the 1.0s opening timer starts.
     * @param {number} rawDt
     */
    update(rawDt) {
      const dt = Math.min(0.05, Math.max(0, rawDt));
      this.time += dt;

      if (this._playerPunchAnim > 0) this._playerPunchAnim = Math.max(0, this._playerPunchAnim - dt);
      if (this._alienHurtAnim > 0) this._alienHurtAnim = Math.max(0, this._alienHurtAnim - dt);
      if (this._shakeTimer > 0) this._shakeTimer = Math.max(0, this._shakeTimer - dt);

      for (let i = this._particles.length - 1; i >= 0; i--) {
        const p = this._particles[i];
        p.life -= dt;
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        p.vy += (p.shape === 'star' ? 180 : 300) * dt;
        if (p.vrot) p.rot += p.vrot * dt;
        if (p.life <= 0) this._particles.splice(i, 1);
      }

      for (let i = this._floatTexts.length - 1; i >= 0; i--) {
        const ft = this._floatTexts[i];
        ft.life -= dt;
        ft.y -= 48 * dt;
        if (ft.life <= 0) this._floatTexts.splice(i, 1);
      }

      if (this.phase === 'player_turn') {
        this.metrics.tick(dt);
        if (this.combatStarted) {
          this.playerGapTimer += dt;
          if (this.playerGapTimer >= GAP_LIMIT_SEC - TIMER_EPS) {
            this._triggerAlienPunch();
          }
        }
      } else if (this.phase === 'stunned') {
        this.metrics.tick(dt);
        this.stunTimer -= dt;
        if (this.stunTimer <= TIMER_EPS) {
          // Stun is 100% done -> start FULL 1.0s opening cleanly (no stun bleed-in!)
          this.stunTimer = 0;
          this.phase = 'opening';
          this.openingTimer = OPENING_SEC;
        }
      } else if (this.phase === 'opening') {
        this.metrics.tick(dt);
        this.openingTimer -= dt;
        if (this.openingTimer <= TIMER_EPS) {
          this.openingTimer = 0;
          this._triggerAlienPunch();
        }
      } else if (this.phase === 'alien_ko') {
        if (this._finisherActive) {
          if (this._finisherType === 'star_gun') {
            this._finisherT = Math.min(1, this._finisherT + dt / 1.05);
            // Trigger massive Gum-Gum Star Gun impact burst + cartoon stars at exact punch contact!
            if (!this._finisherRamHit && this._finisherT >= 0.58) {
              this._finisherRamHit = true;
              this._shakeTimer = 0.42;
              TG.Core.audio.playStarGunImpact();
              TG.Core.audio.playAlienDown();
              this._spawnStarBurst(795, 312, 18);
              this._spawnBurst(795, 312, '#ffffff', 16);
              this._spawnFloatText('★ STAR KO! ★', 795, 232, '#fde047');
            }
          } else {
            this._finisherT = Math.min(1, this._finisherT + dt / 0.85);
            // Trigger massive impact burst + alien knockdown sound at exact moment Luffy RAMS into the alien!
            if (!this._finisherRamHit && this._finisherT >= 0.62) {
              this._finisherRamHit = true;
              this._shakeTimer = 0.34;
              TG.Core.audio.playAlienDown();
              this._spawnBurst(795, 330, '#fde047', 28);
              this._spawnBurst(795, 330, '#ef4444', 16);
              this._spawnFloatText('BOOM! KO!', 795, 240, '#4ade80');
            }
          }
        }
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
      let banner = isBoss
        ? 'FINAL LEVEL 20: GIANT ALIEN BOSS! Type fast to punch!'
        : 'Type the word to punch! Pause 1s and the alien strikes back!';
      let urgent = false;

      if (this.phase === 'stunned') {
        banner = 'STUNNED! Wait for opening...';
        urgent = true;
      } else if (this.phase === 'opening') {
        banner = 'OPENING! Punch back within ' + this.openingTimer.toFixed(2) + 's!';
        urgent = this.openingTimer < 0.45;
      } else if (this.phase === 'alien_ko') {
        banner = isBoss ? 'GIANT ALIEN BOSS DEFEATED!' : 'ALIEN KNOCKED OUT!';
      }

      return {
        level: this.level,
        maxLevel: this.maxLevel,
        word: this.word,
        charIndex: this.charIndex,
        nextChar: (this.phase === 'player_turn' || this.phase === 'opening') ? (this.word[this.charIndex] || null) : null,
        phase: this.phase,
        hp: this.hp,
        maxHp: this.maxHp,
        isBoss,
        bannerText: banner,
        bannerUrgent: urgent,
        wpm: this.metrics.getWpm(),
        accuracy: this.metrics.getAccuracy()
      };
    }

    /**
     * Render the City Street battleground, health bars, fighter & alien, and opening bar.
     * @param {CanvasRenderingContext2D} ctx
     */
    render(ctx, viewW) {
      const W = Math.max(1120, viewW || 1120);
      const H = 520;
      const streetY = 415;
      const offsetX = Math.round((W - 1120) / 2);
      const isBoss = this.level === MAX_LEVEL;

      ctx.save();
      if (this._shakeTimer > 0 && !this.reducedMotion) {
        const mag = 7 * (this._shakeTimer / 0.24);
        ctx.translate((Math.random() - 0.5) * mag * 2, (Math.random() - 0.5) * mag * 2);
      }

      // 1. Night City Sky + Stars
      const sky = ctx.createLinearGradient(0, 0, 0, 320);
      sky.addColorStop(0, '#090d24');
      sky.addColorStop(0.65, '#1e1b4b');
      sky.addColorStop(1, '#3b1d5e');
      ctx.fillStyle = sky;
      ctx.fillRect(0, 0, W, H);

      // Twinkling stars
      ctx.fillStyle = '#e2e8f0';
      for (let s = 0; s < 26; s++) {
        const sx = (s * 97 + 31) % W;
        const sy = (s * 53 + 18) % 165;
        ctx.globalAlpha = 0.4 + Math.sin(this.time * 3 + s) * 0.4;
        ctx.fillRect(sx, sy, 2, 2);
      }
      ctx.globalAlpha = 1;

      // City Skyline Buildings tiling seamlessly across full viewport width
      const bPalette = ['#111827', '#172038', '#0f172a', '#1a233d'];
      for (let bx = 0, idx = 0; bx < W; idx++) {
        const bw = 112 + ((idx * 29) % 42);
        const bh = 172 + ((idx * 47) % 78);
        const by = 340 - bh;
        ctx.fillStyle = bPalette[idx % bPalette.length];
        ctx.fillRect(bx, by, bw - 8, bh + 25);
        for (let wy = by + 16; wy < 322; wy += 24) {
          for (let wx = bx + 12; wx < bx + bw - 22; wx += 22) {
            const lit = ((wx * 7 + wy * 3 + idx) % 5) !== 0;
            ctx.fillStyle = lit ? ((wx + idx) % 2 === 0 ? '#fde047' : '#38bdf8') : '#1e293b';
            ctx.fillRect(wx, wy, 10, 12);
          }
        }
        bx += bw;
      }

      // Streetlamps
      const lamps = [205 + offsetX, 915 + offsetX];
      for (let i = 0; i < lamps.length; i++) {
        const lx = lamps[i];
        ctx.fillStyle = '#475569';
        ctx.fillRect(lx - 4, 175, 8, 180);
        ctx.fillRect(lx - 22, 175, 44, 6);
        // Streetlamp cone glow
        const cone = ctx.createRadialGradient(lx, 185, 6, lx, 280, 130);
        cone.addColorStop(0, 'rgba(254, 240, 138, 0.35)');
        cone.addColorStop(1, 'rgba(254, 240, 138, 0)');
        ctx.fillStyle = cone;
        ctx.beginPath();
        ctx.arc(lx, 240, 130, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#fef08a';
        ctx.fillRect(lx - 14, 181, 28, 6);
      }

      // 2. Sidewalk, Curb & Asphalt City Street
      ctx.fillStyle = '#475569';
      ctx.fillRect(0, 344, W, 30);
      ctx.fillStyle = '#64748b';
      ctx.fillRect(0, 344, W, 5);
      // Asphalt road
      ctx.fillStyle = '#1f2937';
      ctx.fillRect(0, 374, W, H - 374);
      // Yellow dashed street lane markings
      ctx.fillStyle = '#facc15';
      for (let rx = 24; rx < W; rx += 92) {
        ctx.fillRect(rx, 456, 54, 8);
      }

      // 3. Fighters on the Street (Luffy & Gear 5 stand FAR back for stretchy punches/kicks & Rocket Finisher!)
      const isStretchy = TG.Game.Characters.isStretchy(this.characterId);
      const basePlayerX = isStretchy ? 255 : 455;
      let playerX = (this._playerPunchAnim > 0 && !isStretchy ? basePlayerX + 40 : basePlayerX) + offsetX;
      let playerY = streetY;
      let playerTilt = 0;

      // Alien stands far across the street vs Luffy (and dashes in when punching Luffy!)
      const baseAlienX = isStretchy ? (isBoss ? 820 : 795) : (isBoss ? 680 : 645);
      const alienLunging = isStretchy && (this.phase === 'stunned' || this.phase === 'player_ko_fall');
      let alienX = (alienLunging ? basePlayerX + 125 : baseAlienX) + offsetX;

      // Luffy Rocket OR Gear 5 Gum-Gum Star Gun Last-Letter Finisher!
      const finisherOn = this._finisherActive && this.phase === 'alien_ko';
      const isStarGun = finisherOn && this._finisherType === 'star_gun';
      const isRocket = finisherOn && !isStarGun;
      if (isStarGun) {
        if (this._finisherT < 0.44) {
          // Phase 1: Gear 5 leaps forward-up while stretching his Star Gun arm WAY, WAY BACK across the left side!
          const w = this._finisherT / 0.44;
          const easeOut = 1 - Math.pow(1 - w, 2);
          playerX = TG.Util.lerp(basePlayerX, basePlayerX + 170, easeOut) + offsetX;
          playerY = streetY - Math.sin(w * Math.PI * 0.85) * 44;
          playerTilt = 0.18 + Math.sin(w * Math.PI * 5) * 0.14;
        } else if (this._finisherT < 0.68) {
          // Phase 2: Massive elastic snap-forward across the street + giant Star Gun punch SMASH!
          const dash = TG.Util.clamp((this._finisherT - 0.44) / 0.16, 0, 1);
          playerX = TG.Util.lerp(basePlayerX + 170, baseAlienX - 245, dash) + offsetX;
          playerY = streetY - Math.sin(dash * Math.PI) * 28;
          playerTilt = 0.36;
          if (this._finisherT >= 0.58) {
            const impactPush = (this._finisherT - 0.58) / 0.1;
            alienX = (baseAlienX + Math.round(impactPush * 34)) + offsetX;
          }
        } else {
          // Phase 3: Alien sent flying back seeing cartoon stars + Gear 5 lands in victory!
          const back = Math.min(1, (this._finisherT - 0.68) / 0.32);
          playerX = TG.Util.lerp(baseAlienX - 245, baseAlienX - 335, back) + offsetX;
          playerY = streetY - Math.sin(back * Math.PI) * 20;
          alienX = (baseAlienX + 34 + Math.min(72, back * 86)) + offsetX;
        }
      } else if (isRocket) {
        if (this._finisherT >= 0.32 && this._finisherT < 0.64) {
          const fly = (this._finisherT - 0.32) / 0.32;
          playerX = TG.Util.lerp(basePlayerX, baseAlienX - 38, fly) + offsetX;
          playerY = streetY - Math.sin(fly * Math.PI) * 34;
          playerTilt = 0.45; // Leaning forward like a rocket!
        } else if (this._finisherT >= 0.64) {
          const back = Math.min(1, (this._finisherT - 0.64) / 0.36);
          playerX = TG.Util.lerp(baseAlienX - 38, baseAlienX - 150, back) + offsetX;
          playerY = streetY - Math.sin(back * Math.PI) * 28;
          alienX = (baseAlienX + Math.min(75, back * 95)) + offsetX; // Alien blasted back!
        }
      }

      let playerPose = 'idle';
      if (this.phase === 'player_ko_fall' || this.phase === 'ko') playerPose = 'ko';
      else if (this.phase === 'victory') playerPose = 'victory';
      else if (this.phase === 'stunned') playerPose = 'hurt';
      else if (finisherOn) playerPose = this._finisherT >= (isStarGun ? 0.68 : 0.64) ? 'victory' : 'jump';
      else if (this._playerPunchAnim > 0 && !isStretchy) playerPose = this.lastAttackType;

      let alienPose = 'idle';
      const impactMark = isStarGun ? 0.58 : 0.62;
      if (this.phase === 'victory' || (this.phase === 'alien_ko' && (!finisherOn || this._finisherT >= impactMark))) {
        alienPose = 'ko';
      } else if (isRocket && this._finisherT >= 0.22) {
        alienPose = 'hurt';
      } else if (isStarGun && this._finisherT >= 0.52) {
        alienPose = 'hurt';
      } else if (this.phase === 'stunned' || this.phase === 'player_ko_fall') {
        alienPose = 'punch';
      } else if (this._alienHurtAnim > 0) {
        alienPose = 'hurt';
      } else if (
        (this.phase === 'player_turn' && this.combatStarted && this.playerGapTimer > 0.72) ||
        (this.phase === 'opening' && this.openingTimer < 0.28)
      ) {
        alienPose = 'windup';
      }

      const stretchingNow = isStretchy && this._playerPunchAnim > 0;
      const stretchingKick = stretchingNow && this.lastAttackType === 'kick';
      const stretchingPunch = stretchingNow && !stretchingKick;
      const finisherGrabbing = isRocket && this._finisherT < 0.64;
      const starGunArmActive = isStarGun && this._finisherT < 0.72;
      const starGunWindingUp = isStarGun && this._finisherT < 0.44;
      if (stretchingKick && !finisherOn) {
        // Lean back on the standing leg as Luffy / Gear 5 lifts their whole front leg for Gum-Gum Whip!
        playerTilt = -0.14;
      }

      // Swirling white Gear 5 wind-vortex behind Gear 5 during Star Gun spin wind-up!
      if (isStarGun && this._finisherT < 0.54) {
        ctx.save();
        ctx.strokeStyle = 'rgba(255, 255, 255, 0.72)';
        ctx.lineWidth = 4;
        for (let ring = 0; ring < 3; ring++) {
          const ry = playerY - 22 - ring * 26;
          const rw = 44 + ring * 14 + Math.sin(this.time * 26 + ring) * 8;
          ctx.beginPath();
          ctx.ellipse(playerX, ry, rw, 10, 0, 0, Math.PI * 2);
          ctx.stroke();
        }
        ctx.restore();
      }

      // During Star Gun wind-up, draw the massively stretched-back arm BEHIND Gear 5 so his face stays crisp!
      if (starGunWindingUp) {
        const w = this._finisherT / 0.44;
        const stretchEase = 1 - Math.pow(1 - w, 2);
        const backShX = playerX - 8;
        const backShY = playerY - 46;
        // Stretch WAY back all the way toward the far left side of the street (~360px+ pull-back!)
        const minLeftX = Math.max(52, offsetX + 52);
        const maxPullX = Math.max(minLeftX, backShX - 375);
        const pullJitter = w > 0.7 ? Math.sin(this.time * 55) * 6 : 0;
        const fistX = TG.Util.lerp(backShX - 45, maxPullX, stretchEase) + pullJitter;
        const fistY = backShY - 14 - Math.sin(w * Math.PI) * 20;
        TG.Game.Sprites.drawStarGunPunch(ctx, backShX, backShY, fistX, fistY, {
          inflate: 0.48 + stretchEase * 0.72,
          time: this.time
        });
      }

      ctx.save();
      if (playerTilt !== 0) {
        ctx.translate(playerX, playerY - 36);
        ctx.rotate(playerTilt);
        ctx.translate(-playerX, -(playerY - 36));
      }
      TG.Game.Sprites.drawHero(ctx, this.characterId, playerX, playerY, {
        scale: 4.1,
        pose: playerPose,
        time: this.time,
        facing: 1,
        punchHand: this._punchHand,
        hideFrontArm: stretchingPunch || finisherGrabbing || starGunArmActive,
        hideFrontLeg: stretchingKick
      });
      ctx.restore();

      TG.Game.Sprites.drawAlien(ctx, alienX, streetY, {
        level: this.level,
        isBoss,
        pose: alienPose,
        time: this.time
      });

      // Gear 5 GUM-GUM STAR GUN: explosive forward snap-punch + cartoon impact flash + orbiting stars!
      if (isStarGun) {
        if (starGunArmActive && !starGunWindingUp) {
          const shX = playerX + 22;
          const shY = playerY - 46;
          // Whip forward from the far-left stretched-back position straight into the alien's head!
          const shoot = TG.Util.clamp((this._finisherT - 0.44) / 0.14, 0, 1);
          const targetHeadY = streetY - (isBoss ? 105 : 68);
          const launchFromX = Math.max(52, offsetX + 52);
          const fistX = TG.Util.lerp(launchFromX, alienX - 10, shoot);
          const fistY = TG.Util.lerp(shY - 16, targetHeadY, shoot);
          TG.Game.Sprites.drawStarGunPunch(ctx, shX, shY, fistX, fistY, {
            inflate: 1.2,
            time: this.time
          });
        }

        // Dazzling cartoon Starburst flash right on Star Gun contact!
        if (this._finisherT >= 0.56 && this._finisherT <= 0.76) {
          const flashAlpha = 1 - Math.abs(this._finisherT - 0.62) / 0.14;
          const flashY = streetY - (isBoss ? 105 : 68);
          ctx.save();
          ctx.globalAlpha = TG.Util.clamp(flashAlpha, 0, 1);
          TG.Game.Sprites.drawStarShape(ctx, alienX - 6, flashY, 76, 28, this.time * 14, '#ffffff', '#fde047');
          TG.Game.Sprites.drawStarShape(ctx, alienX - 6, flashY, 46, 18, -this.time * 10, '#fde047', null);
          ctx.restore();
        }

        // Classic Gear 5 Toon Force orbiting cartoon stars spinning around the KO'd alien's head!
        if (this._finisherT >= 0.60) {
          const headX = alienX;
          const headY = streetY - (isBoss ? 86 : 56);
          const starColors = ['#fde047', '#ffffff', '#38bdf8', '#fde047', '#e9d5ff'];
          for (let s = 0; s < 5; s++) {
            const orbitAng = this.time * 7.5 + (s * Math.PI * 2) / 5;
            const sx = headX + Math.cos(orbitAng) * 52;
            const sy = headY + Math.sin(orbitAng) * 18;
            TG.Game.Sprites.drawStarShape(ctx, sx, sy, 11, 5, orbitAng * 1.4, starColors[s], '#1e1b4b');
          }
        }
      }

      // Finisher Rocket Grab Arm: shoots out to grab the alien, then pulls Luffy straight in to RAM!
      if (finisherGrabbing) {
        const reachPct = this._finisherT < 0.32 ? TG.Util.clamp(this._finisherT / 0.24, 0.2, 1) : 1;
        const shX = playerX + 20;
        const shY = playerY - 46;
        const grabX = TG.Util.lerp(shX + 20, alienX - 18, reachPct);
        const grabY = streetY - 50;
        TG.Game.Sprites.drawStretchyArm(ctx, shX, shY, grabX, grabY, {
          variant: this.characterId,
          isGrab: true
        });
      }

      // Long-range Stretchy Rubber Punch OR Sweeping Curved Gomu Gomu no Whip across the street!
      if (stretchingNow) {
        const halfAnim = stretchingKick ? 0.135 : 0.115;
        const stretchPct = TG.Util.clamp(1 - Math.abs(this._playerPunchAnim - halfAnim) / halfAnim, 0.45, 1);
        const startX = stretchingKick ? playerX + 20 : playerX + 23;
        const startY = stretchingKick ? streetY - 23 : streetY - 45;
        const targetX = TG.Util.lerp(startX + 40, alienX - 16, stretchPct);
        const targetY = stretchingKick ? streetY - 44 : streetY - 50;
        // Dynamic sweeping whip arc swings from high to low across the alien!
        const whipProgress = 1 - this._playerPunchAnim / 0.27;
        const whipCurve = TG.Util.lerp(-92, 42, whipProgress);
        TG.Game.Sprites.drawStretchyArm(ctx, startX, startY, targetX, targetY, {
          variant: this.characterId,
          isGrab: false,
          isKick: stretchingKick,
          whipCurve
        });
      }

      // Particles & Floating combat text
      for (let i = 0; i < this._particles.length; i++) {
        const p = this._particles[i];
        ctx.globalAlpha = TG.Util.clamp(p.life / p.maxLife, 0, 1);
        if (p.shape === 'star') {
          TG.Game.Sprites.drawStarShape(ctx, p.x + offsetX, p.y, p.size, p.size * 0.45, p.rot, p.color, '#1e1b4b');
        } else {
          ctx.fillStyle = p.color;
          ctx.fillRect(Math.round(p.x + offsetX), Math.round(p.y), Math.round(p.size), Math.round(p.size));
        }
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

      // 4. Arcade Health Bars & Alien Timing Indicator
      this._drawHealthHud(ctx, W, isBoss);
      this._drawTimingMeter(ctx, W);

      ctx.restore();
    }

    _drawHealthHud(ctx, W, isBoss) {
      const charName = TG.Game.Characters.getById(this.characterId).name.toUpperCase();
      // Player HP bar (left)
      ctx.fillStyle = 'rgba(15, 23, 42, 0.78)';
      ctx.fillRect(24, 18, 300, 44);
      ctx.fillStyle = '#e2e8f0';
      ctx.font = 'bold 13px monospace';
      ctx.textAlign = 'left';
      const hpText = this.difficulty === 'ultra' ? 'ULTRA (1-HIT KO)' : this.hp + ' / ' + this.maxHp + ' HP';
      ctx.fillText(charName + '  ' + hpText, 34, 34);

      ctx.fillStyle = '#1e293b';
      ctx.fillRect(34, 41, 280, 14);
      const hpRatio = TG.Util.clamp(this.hp / this.maxHp, 0, 1);
      ctx.fillStyle = this.difficulty === 'ultra' ? '#f43f5e' : (hpRatio > 0.35 ? '#22c55e' : '#ef4444');
      ctx.fillRect(34, 41, Math.round(280 * hpRatio), 14);

      // Alien HP bar (right, represents remaining letters in word!)
      const alienRemain = Math.max(0, this.word.length - this.charIndex);
      const alienRatio = this.word.length > 0 ? alienRemain / this.word.length : 0;
      ctx.fillStyle = 'rgba(15, 23, 42, 0.78)';
      ctx.fillRect(W - 324, 18, 300, 44);
      ctx.fillStyle = isBoss ? '#facc15' : '#a3e635';
      ctx.textAlign = 'right';
      ctx.fillText(isBoss ? 'GIANT ALIEN BOSS (LVL 20)' : 'STREET ALIEN #' + this.level, W - 34, 34);

      ctx.fillStyle = '#1e293b';
      ctx.fillRect(W - 314, 41, 280, 14);
      ctx.fillStyle = isBoss ? '#ef4444' : '#a855f7';
      ctx.fillRect(W - 314 + Math.round(280 * (1 - alienRatio)), 41, Math.round(280 * alienRatio), 14);
    }

    _drawTimingMeter(ctx, W) {
      const meterW = 240;
      const mx = Math.round(W / 2 - meterW / 2);
      const my = 478;

      if (this.phase === 'stunned') {
        ctx.fillStyle = 'rgba(239, 68, 68, 0.9)';
        ctx.fillRect(mx, my, meterW, 24);
        ctx.fillStyle = '#ffffff';
        ctx.font = 'bold 14px monospace';
        ctx.textAlign = 'center';
        ctx.fillText('STUNNED!', W / 2, my + 17);
      } else if (this.phase === 'opening') {
        const pct = TG.Util.clamp(this.openingTimer / OPENING_SEC, 0, 1);
        ctx.fillStyle = 'rgba(15, 23, 42, 0.85)';
        ctx.fillRect(mx, my, meterW, 24);
        ctx.fillStyle = '#38bdf8';
        ctx.fillRect(mx + 2, my + 2, Math.round((meterW - 4) * pct), 20);
        ctx.fillStyle = '#ffffff';
        ctx.font = 'bold 13px monospace';
        ctx.textAlign = 'center';
        ctx.fillText('PUNCH BACK! ' + this.openingTimer.toFixed(2) + 's', W / 2, my + 16);
      } else if (this.phase === 'player_turn' && this.combatStarted) {
        const pct = TG.Util.clamp(1 - this.playerGapTimer / GAP_LIMIT_SEC, 0, 1);
        ctx.fillStyle = 'rgba(15, 23, 42, 0.85)';
        ctx.fillRect(mx, my, meterW, 24);
        ctx.fillStyle = pct > 0.35 ? '#22c55e' : '#f97316';
        ctx.fillRect(mx + 2, my + 2, Math.round((meterW - 4) * pct), 20);
        ctx.fillStyle = '#ffffff';
        ctx.font = 'bold 13px monospace';
        ctx.textAlign = 'center';
        ctx.fillText('KEEP PUNCHING! ' + (GAP_LIMIT_SEC - this.playerGapTimer).toFixed(2) + 's', W / 2, my + 16);
      }
    }
  }

  StreetAlienFighter.GAP_LIMIT_SEC = GAP_LIMIT_SEC;
  StreetAlienFighter.BRIEF_STUN_SEC = BRIEF_STUN_SEC;
  StreetAlienFighter.OPENING_SEC = OPENING_SEC;
  StreetAlienFighter.HARD_LEVEL_HEAL = HARD_LEVEL_HEAL;

  TG.Game.StreetAlienFighter = StreetAlienFighter;
})(window);
