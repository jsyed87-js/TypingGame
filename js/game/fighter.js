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

  const STANDARD_MAX_LEVEL = 20;
  const HARD_MAX_LEVEL = 5;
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

      this.maxLevel = this.difficulty === 'hard' ? HARD_MAX_LEVEL : STANDARD_MAX_LEVEL;
      this.maxHp = MAX_HP;
      this.hp = MAX_HP;
      this.damagePerHit = this.difficulty === 'ultra' ? MAX_HP : (this.difficulty === 'hard' ? 10 : 5);

      this.words = TG.Game.WordBank.generateRunWords(this.maxLevel, this.difficulty, this._rng, 'fighter');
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
      this._g5FinisherCycle = 0;
      this._nikaFinisherCycle = 0;
      this._shieldBlockTimer = 0;
      this._shieldCooldown = 0;
      this._shieldBlockFlash = 0;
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
      this._shieldBlockTimer = 0;
      this._shieldCooldown = 0;
      this._shieldBlockFlash = 0;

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

      // SHIELD BLOCK SPECIAL ABILITY (Black Nika Legendary Sun-Shield & Link Hylian Shield):
      // Blocks incoming attacks with ZERO damage & grants an instant 1.0s counter opening!
      const hasShieldAbility = this.characterId === 'black_nika' || this.characterId === 'link';
      if (hasShieldAbility && this._shieldBlockTimer > TIMER_EPS) {
        const isLink = this.characterId === 'link';
        this._shieldBlockFlash = 0.38;
        this._shakeTimer = 0.16;
        this._spawnBurst(hitX + 36, 315, '#fde047', 18);
        this._spawnBurst(hitX + 36, 315, isLink ? '#38bdf8' : '#ef4444', 10);
        this._spawnFloatText(isLink ? 'HYLIAN BLOCK!' : 'SHIELD BLOCKED!', hitX + 20, 248, isLink ? '#38bdf8' : '#fde047');
        TG.Core.audio.playShieldBlock();
        this.phase = 'opening';
        this.stunTimer = 0;
        this.openingTimer = OPENING_SEC;
        this.playerGapTimer = 0;
        return;
      }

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

      const expected = this.word[this.charIndex];

      // SHIELD BLOCK ABILITY (Black Nika & Link): Press SPACE (when next char is not a space) to raise Shield & block!
      if ((this.characterId === 'black_nika' || this.characterId === 'link') && lower === ' ' && expected !== ' ') {
        if (this._shieldCooldown <= TIMER_EPS && this._shieldBlockTimer <= TIMER_EPS) {
          const isLink = this.characterId === 'link';
          this._shieldBlockTimer = 0.75;
          this._shieldCooldown = 1.5;
          TG.Core.audio.playShieldBlock();
          this._spawnFloatText(isLink ? 'HYLIAN SHIELD!' : 'LEGENDARY SHIELD!', 285, 252, isLink ? '#38bdf8' : '#fde047');
          return { hit: false, shielded: true };
        }
        return { hit: false, ignored: true };
      }

      this.combatStarted = true;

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
        // Fun arcade combo rhythm: punch, WHIP KICK, punch, WHIP KICK...
        // Zoro & Link fight strictly with sword slashes, Cody fires DC-15 blaster, Omega & Doom fire energy blasts!
        const useKick = !isFinalLetter && this.characterId !== 'zoro' && this.characterId !== 'cody' && this.characterId !== 'link' && this.characterId !== 'omega_overlord' && this.characterId !== 'dr_doom' && (this._attackCount % 2 === 0);
        this.lastAttackType = useKick ? 'kick' : 'punch';
        this._playerPunchAnim = isStretchy ? (useKick ? 0.27 : 0.23) : 0.17;
        this._punchHand = 1 - this._punchHand;
        this._alienHurtAnim = 0.18;
        this._shakeTimer = 0.1;

        const alienHitX = isStretchy ? 775 : 605;

        if (isFinalLetter) {
          this.metrics.recordWordComplete();
          this.phase = 'alien_ko';
          if (isStretchy || this.characterId === 'zoro' || this.characterId === 'sanji' || this.characterId === 'cody' || this.characterId === 'ronaldo' || this.characterId === 'link' || this.characterId === 'lil_timmy' || this.characterId === 'omega_overlord' || this.characterId === 'dr_doom') {
            this._finisherActive = true;
            this._finisherT = 0;
            this._finisherRamHit = false;
            this._playerPunchAnim = 0;
            if (this.characterId === 'omega_overlord') {
              // OMEGA OVERLORD FINISHER: OMEGA ORBITAL SKY LASER!
              this._finisherType = 'omega_orbital';
              this._transitionTimer = this.level === this.maxLevel ? 1.90 : 1.54;
              TG.Core.audio.playBossAlert();
              this._spawnFloatText('OMEGA ORBITAL LASER!!', 520, 180, '#38bdf8');
            } else if (this.characterId === 'dr_doom') {
              // DOCTOR DOOM FINISHER: GIANT DOOMBOT MECH SUMMON!!
              this._finisherType = 'doom_mech_bot';
              this._transitionTimer = this.level === this.maxLevel ? 1.95 : 1.58;
              TG.Core.audio.playCodyBarrage();
              this._spawnFloatText('RISE, GIANT DOOMBOT!!', 520, 178, '#4ade80');
            } else if (this.characterId === 'link') {
              // LINK FINISHER: OCARINA OF TIME MASTER SWORD FINAL STAB!
              this._finisherType = 'link_master_stab';
              this._transitionTimer = this.level === this.maxLevel ? 1.85 : 1.48;
              TG.Core.audio.playLinkCharge();
              this._spawnFloatText('HYAH!! MASTER SWORD!!', 520, 185, '#fde047');
            } else if (this.characterId === 'lil_timmy') {
              // LIL TIMMY FINISHER: GIANT IPAD THROW!!
              this._finisherType = 'timmy_ipad';
              this._transitionTimer = this.level === this.maxLevel ? 1.80 : 1.44;
              TG.Core.audio.playIpadThrow();
              this._spawnFloatText("MOM SAID IT'S MY TURN!!", 520, 195, '#38bdf8');
            } else if (this.characterId === 'cody') {
              // COMMANDER CODY FINISHER: DC-15 BLASTER BARRAGE!
              this._finisherType = 'cody_barrage';
              this._transitionTimer = this.level === this.maxLevel ? 1.80 : 1.44;
              TG.Core.audio.playCodyBarrage();
              this._spawnFloatText('DC-15 BLASTER BARRAGE!', 520, 195, '#38bdf8');
            } else if (this.characterId === 'ronaldo') {
              // RONALDO FINISHER: FLAMING BICYCLE KICK!
              this._finisherType = 'ronaldo_bicycle';
              this._transitionTimer = this.level === this.maxLevel ? 1.80 : 1.44;
              TG.Core.audio.playBicycleLaunch();
              this._spawnFloatText('FLAMING BICYCLE KICK!', 520, 195, '#fb923c');
            } else if (this.characterId === 'zoro') {
              // RORONOA ZORO FINISHER: SANTORYU — ONI GIRI!
              this._finisherType = 'zoro_slash';
              this._transitionTimer = this.level === this.maxLevel ? 1.75 : 1.38;
              TG.Core.audio.playWhipSnap();
              this._spawnFloatText('SANTORYU: ONI GIRI!', 520, 210, '#4ade80');
            } else if (this.characterId === 'sanji') {
              // SANJI FINISHER: DIABLE JAMBE — CONCASSÉ!
              this._finisherType = 'sanji_diable';
              this._transitionTimer = this.level === this.maxLevel ? 1.75 : 1.38;
              TG.Core.audio.playDiableIgnite();
              this._spawnFloatText('DIABLE JAMBE!', 520, 210, '#fb923c');
            } else if (this.characterId === 'luffy_g5') {
              // GEAR 5 MIXES TWO EPIC FINISHERS: GUM-GUM STAR GUN & GUM-GUM LIGHTNING THROW!
              const useLightning = this._g5FinisherCycle % 2 === 1;
              this._g5FinisherCycle += 1;
              if (useLightning) {
                this._finisherType = 'lightning_throw';
                this._transitionTimer = this.level === this.maxLevel ? 1.85 : 1.48;
                TG.Core.audio.playLightningGrab();
                this._spawnFloatText('GUM-GUM LIGHTNING!', 520, 145, '#fde047');
              } else {
                this._finisherType = 'star_gun';
                this._transitionTimer = this.level === this.maxLevel ? 1.75 : 1.38;
                TG.Core.audio.playStarGunLaunch();
                this._spawnFloatText('GUM-GUM STAR GUN!', 520, 232, '#fef08a');
              }
            } else if (this.characterId === 'black_nika') {
              // BLACK NIKA MIXES TWO EPIC FINISHERS: BLACK STAR GUN & LEGENDARY SWORD THROW!
              const useSword = this._nikaFinisherCycle % 2 === 1;
              this._nikaFinisherCycle += 1;
              if (useSword) {
                this._finisherType = 'sword_throw';
                this._transitionTimer = this.level === this.maxLevel ? 1.85 : 1.48;
                TG.Core.audio.playSwordThrow();
                this._spawnFloatText('LEGENDARY SWORD THROW!', 520, 145, '#fde047');
              } else {
                this._finisherType = 'star_gun';
                this._transitionTimer = this.level === this.maxLevel ? 1.75 : 1.38;
                TG.Core.audio.playStarGunLaunch();
                this._spawnFloatText('BLACK STAR GUN!', 520, 232, '#fca5a5');
              }
            } else {
              // LUFFY EPIC LAST-LETTER FINISHER: STRETCH, GRAB & RAM (GOMU ROCKET)!
              this._finisherType = 'rocket';
              this._transitionTimer = this.level === this.maxLevel ? 1.55 : 1.12;
              TG.Core.audio.playRocketRam();
              this._spawnFloatText('GOMU ROCKET!', 520, 240, '#fde047');
            }
          } else {
            TG.Core.audio.playPunch();
            TG.Core.audio.playAlienDown();
            this._transitionTimer = this.level === this.maxLevel ? 1.35 : 0.9;
            const koColors = { zoro: '#4ade80', sanji: '#f97316', chopper: '#f472b6' };
            const koLabels = { zoro: 'SANTORYU KO!', sanji: 'DIABLE JAMBE KO!', chopper: 'CHOPPER KO!' };
            const koCol = koColors[this.characterId] || '#4ade80';
            this._spawnBurst(alienHitX + 25, 340, koCol, 22);
            this._spawnFloatText(koLabels[this.characterId] || 'KO!', alienHitX, 245, koCol);
          }
          if (this.level === this.maxLevel) {
            TG.Core.audio.playVictory();
          }
          return { hit: true };
        }

        if (this.characterId === 'zoro' || this.characterId === 'link') {
          TG.Core.audio.playWhipSnap();
        } else if (this.characterId === 'cody') {
          TG.Core.audio.playLaser(this.charIndex);
        } else if (this.characterId === 'ronaldo') {
          TG.Core.audio.playKick();
        } else if (useKick) {
          if (isStretchy) TG.Core.audio.playWhipSnap();
          else TG.Core.audio.playKick();
        } else {
          TG.Core.audio.playPunch();
        }
        TG.Core.audio.playKeyHit(this.charIndex);

        const punchLabels = {
          luffy: useKick ? 'GOMU GOMU WHIP!' : 'GOMU POW!',
          luffy_g5: useKick ? 'GEAR 5 WHIP!' : 'GEAR 5 POW!',
          black_nika: useKick ? 'SHADOW WHIP!' : 'BLACK NIKA POW!',
          zoro: this._punchHand === 0 ? 'THREE-SWORD SLASH!' : 'SANTORYU SLASH!',
          sanji: useKick ? 'DIABLE JAMBE!' : 'BLACK LEG KICK!',
          chopper: useKick ? 'HOOF KICK!' : 'KUNG FU POINT!',
          cody: this._punchHand === 0 ? 'DC-15 SHOT!' : '212TH BLAST!',
          ronaldo: useKick ? 'VOLLEY KICK!' : 'POWER SHOT!',
          link: this._punchHand === 0 ? 'MASTER SLASH!' : 'HYAH!!',
          lil_timmy: useKick ? 'TINY KICK!' : 'IPAD SMACK!'
        };
        const label = wasCounter
          ? 'COUNTER!'
          : (punchLabels[this.characterId] || (useKick ? 'KICK!' : 'POW!'));
        const heroHitColor = this.characterId === 'zoro'
          ? '#4ade80'
          : (this.characterId === 'cody' || this.characterId === 'lil_timmy'
            ? '#38bdf8'
            : (this.characterId === 'ronaldo' || this.characterId === 'link'
              ? '#facc15'
              : (this.characterId === 'sanji' ? '#f97316' : (this.characterId === 'chopper' ? '#f472b6' : (useKick ? '#f97316' : '#facc15')))));
        this._spawnBurst(alienHitX, useKick ? 345 : 310, wasCounter ? '#38bdf8' : heroHitColor, 12);
        this._spawnFloatText(label, alienHitX, 250, wasCounter ? '#38bdf8' : heroHitColor);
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
      if (this._shieldBlockTimer > 0) this._shieldBlockTimer = Math.max(0, this._shieldBlockTimer - dt);
      if (this._shieldCooldown > 0) this._shieldCooldown = Math.max(0, this._shieldCooldown - dt);
      if (this._shieldBlockFlash > 0) this._shieldBlockFlash = Math.max(0, this._shieldBlockFlash - dt);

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
          if (this._finisherType === 'lightning_throw') {
            this._finisherT = Math.min(1, this._finisherT + dt / 1.12);
            // Trigger massive thunderbolt impact + electrocution sparks when thrown lightning hits alien!
            if (!this._finisherRamHit && this._finisherT >= 0.60) {
              this._finisherRamHit = true;
              this._shakeTimer = 0.44;
              TG.Core.audio.playThunderStrike();
              TG.Core.audio.playAlienDown();
              this._spawnBurst(795, 320, '#fde047', 26);
              this._spawnBurst(795, 320, '#38bdf8', 18);
              this._spawnBurst(795, 320, '#ffffff', 14);
              this._spawnStarBurst(795, 300, 10);
              this._spawnFloatText('⚡ ZAP! KO! ⚡', 795, 224, '#fde047');
            }
          } else if (this._finisherType === 'sword_throw') {
            this._finisherT = Math.min(1, this._finisherT + dt / 1.12);
            // Trigger massive Legendary Sword slash impact when hurled sword impales the street & alien!
            if (!this._finisherRamHit && this._finisherT >= 0.60) {
              this._finisherRamHit = true;
              this._shakeTimer = 0.44;
              TG.Core.audio.playSwordThrow();
              TG.Core.audio.playAlienDown();
              this._spawnBurst(795, 320, '#ef4444', 26);
              this._spawnBurst(795, 320, '#fde047', 20);
              this._spawnBurst(795, 320, '#ffffff', 12);
              this._spawnStarBurst(795, 300, 10);
              this._spawnFloatText('⚔️ SLASH! KO! ⚔️', 795, 224, '#fde047');
            }
          } else if (this._finisherType === 'omega_orbital') {
            this._finisherT = Math.min(1, this._finisherT + dt / 1.18);
            // Trigger massive Orbital Sky Laser + Sky Meteor impact!
            if (!this._finisherRamHit && this._finisherT >= 0.48) {
              this._finisherRamHit = true;
              this._shakeTimer = 0.48;
              TG.Core.audio.playShipExplosion(true);
              TG.Core.audio.playAlienDown();
              this._spawnBurst(640, 310, '#8b5cf6', 30);
              this._spawnBurst(640, 310, '#38bdf8', 24);
              this._spawnBurst(640, 310, '#f43f5e', 20);
              this._spawnStarBurst(640, 290, 14);
              this._spawnFloatText('☄️ TITAN OBLITERATED! KO! ☄️', 640, 212, '#38bdf8');
            }
          } else if (this._finisherType === 'doom_mech_bot') {
            this._finisherT = Math.min(1, this._finisherT + dt / 1.22);
            // Trigger Giant Doombot Mech stomp & triple Emerald Doom Mega-Laser impact!
            if (!this._finisherRamHit && this._finisherT >= 0.52) {
              this._finisherRamHit = true;
              this._shakeTimer = 0.50;
              TG.Core.audio.playCodyBlastImpact();
              TG.Core.audio.playAlienDown();
              this._spawnBurst(640, 312, '#16a34a', 30);
              this._spawnBurst(640, 312, '#4ade80', 26);
              this._spawnBurst(640, 312, '#ffffff', 16);
              this._spawnStarBurst(640, 292, 14);
              this._spawnFloatText('🤖 DOOMBOT ANNIHILATION! KO! 🤖', 640, 212, '#4ade80');
            }
          } else if (this._finisherType === 'link_master_stab') {
            this._finisherT = Math.min(1, this._finisherT + dt / 1.14);
            // Trigger Ocarina of Time Master Sword final eye-stab golden light impact!
            if (!this._finisherRamHit && this._finisherT >= 0.50) {
              this._finisherRamHit = true;
              this._shakeTimer = 0.46;
              TG.Core.audio.playLinkFinalStab();
              TG.Core.audio.playAlienDown();
              this._spawnBurst(640, 298, '#fde047', 30);
              this._spawnBurst(640, 298, '#38bdf8', 22);
              this._spawnBurst(640, 298, '#ffffff', 16);
              this._spawnStarBurst(640, 286, 14);
              this._spawnFloatText('⚔️ FINAL BLOW! KO! ⚔️', 640, 212, '#fde047');
            }
          } else if (this._finisherType === 'timmy_ipad') {
            this._finisherT = Math.min(1, this._finisherT + dt / 1.10);
            // Trigger hilarious giant iPad screen-shatter bonk impact!
            if (!this._finisherRamHit && this._finisherT >= 0.53) {
              this._finisherRamHit = true;
              this._shakeTimer = 0.40;
              TG.Core.audio.playIpadSmash();
              TG.Core.audio.playAlienDown();
              this._spawnBurst(640, 315, '#38bdf8', 26);
              this._spawnBurst(640, 315, '#e0f2fe', 20);
              this._spawnBurst(640, 315, '#facc15', 12);
              this._spawnStarBurst(640, 298, 10);
              this._spawnFloatText('📱 CRACKED SCREEN! KO! 📱', 640, 224, '#38bdf8');
            }
          } else if (this._finisherType === 'cody_barrage') {
            this._finisherT = Math.min(1, this._finisherT + dt / 1.12);
            // Trigger supercharged Republic plasma barrage impact boom!
            if (!this._finisherRamHit && this._finisherT >= 0.58) {
              this._finisherRamHit = true;
              this._shakeTimer = 0.44;
              TG.Core.audio.playCodyBlastImpact();
              TG.Core.audio.playAlienDown();
              this._spawnBurst(640, 320, '#38bdf8', 28);
              this._spawnBurst(640, 320, '#ffffff', 18);
              this._spawnBurst(640, 320, '#f97316', 14);
              this._spawnStarBurst(640, 300, 10);
              this._spawnFloatText('💥 FOR THE REPUBLIC! KO! 💥', 640, 224, '#38bdf8');
            }
          } else if (this._finisherType === 'ronaldo_bicycle') {
            this._finisherT = Math.min(1, this._finisherT + dt / 1.10);
            // Trigger blazing Flaming Bicycle Kick goal-explosion impact!
            if (!this._finisherRamHit && this._finisherT >= 0.54) {
              this._finisherRamHit = true;
              this._shakeTimer = 0.44;
              TG.Core.audio.playDiableImpact();
              TG.Core.audio.playAlienDown();
              this._spawnBurst(640, 322, '#f97316', 28);
              this._spawnBurst(640, 322, '#facc15', 22);
              this._spawnBurst(640, 322, '#dc2626', 16);
              this._spawnStarBurst(640, 300, 12);
              this._spawnFloatText('⚽ SIUUU!! GOAL KO! ⚽', 640, 224, '#fde047');
            }
          } else if (this._finisherType === 'zoro_slash') {
            this._finisherT = Math.min(1, this._finisherT + dt / 1.04);
            // Trigger massive emerald Three-Sword dash-through slash impact!
            if (!this._finisherRamHit && this._finisherT >= 0.50) {
              this._finisherRamHit = true;
              this._shakeTimer = 0.42;
              TG.Core.audio.playZoroSlash();
              TG.Core.audio.playAlienDown();
              this._spawnBurst(640, 320, '#4ade80', 26);
              this._spawnBurst(640, 320, '#bbf7d0', 18);
              this._spawnBurst(640, 320, '#facc15', 12);
              this._spawnStarBurst(640, 300, 10);
              this._spawnFloatText('⚔️ ONI GIRI! KO! ⚔️', 640, 224, '#4ade80');
            }
          } else if (this._finisherType === 'sanji_diable') {
            this._finisherT = Math.min(1, this._finisherT + dt / 1.06);
            // Trigger massive flaming Diable Jambe Concasse drop-kick impact!
            if (!this._finisherRamHit && this._finisherT >= 0.54) {
              this._finisherRamHit = true;
              this._shakeTimer = 0.44;
              TG.Core.audio.playDiableImpact();
              TG.Core.audio.playAlienDown();
              this._spawnBurst(640, 325, '#f97316', 28);
              this._spawnBurst(640, 325, '#facc15', 22);
              this._spawnBurst(640, 325, '#ef4444', 16);
              this._spawnStarBurst(640, 302, 12);
              this._spawnFloatText('🔥 CONCASSÉ! KO! 🔥', 640, 224, '#fde047');
            }
          } else if (this._finisherType === 'star_gun') {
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
          if (this.level >= this.maxLevel) {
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
      const isBoss = this.level === this.maxLevel;
      let banner = isBoss
        ? 'FINAL LEVEL ' + this.maxLevel + ': GIANT ALIEN BOSS! Type fast to punch!'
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
      const isBoss = this.level === this.maxLevel;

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

      // Luffy Rocket, Gear 5 Star Gun / Lightning Throw, Black Nika Star Gun / Sword Throw, Zoro Oni Giri, or Sanji Diable Jambe!
      const finisherOn = this._finisherActive && this.phase === 'alien_ko';
      const isStarGun = finisherOn && this._finisherType === 'star_gun';
      const isLightning = finisherOn && this._finisherType === 'lightning_throw';
      const isSwordThrow = finisherOn && this._finisherType === 'sword_throw';
      const isZoroSlash = finisherOn && this._finisherType === 'zoro_slash';
      const isSanjiDiable = finisherOn && this._finisherType === 'sanji_diable';
      const isCodyBarrage = finisherOn && this._finisherType === 'cody_barrage';
      const isRonaldoBicycle = finisherOn && this._finisherType === 'ronaldo_bicycle';
      const isLinkStab = finisherOn && this._finisherType === 'link_master_stab';
      const isTimmyIpad = finisherOn && this._finisherType === 'timmy_ipad';
      const isOmegaOrbital = finisherOn && this._finisherType === 'omega_orbital';
      const isDoomMech = finisherOn && this._finisherType === 'doom_mech_bot';
      const isSkyThrow = isLightning || isSwordThrow;
      const isRocket = finisherOn && !isStarGun && !isSkyThrow && !isZoroSlash && !isSanjiDiable && !isCodyBarrage && !isRonaldoBicycle && !isLinkStab && !isTimmyIpad && !isOmegaOrbital && !isDoomMech;
      let playerFacing = 1;
      if (isOmegaOrbital) {
        if (this._finisherT < 0.38) {
          const rise = this._finisherT / 0.38;
          playerX = (basePlayerX - rise * 14) + offsetX;
          playerY = streetY - rise * 92;
          playerTilt = Math.sin(this.time * 18) * 0.08;
        } else if (this._finisherT < 0.74) {
          playerX = (basePlayerX - 14) + offsetX;
          playerY = streetY - 92 + Math.sin(this.time * 24) * 5;
          playerTilt = 0.06;
          if (this._finisherT >= 0.48) {
            const push = (this._finisherT - 0.48) / 0.26;
            alienX = (baseAlienX + Math.round(push * 56)) + offsetX;
          }
        } else {
          const settle = Math.min(1, (this._finisherT - 0.74) / 0.26);
          playerX = TG.Util.lerp(basePlayerX - 14, basePlayerX + 12, settle) + offsetX;
          playerY = TG.Util.lerp(streetY - 92, streetY, settle);
          alienX = (baseAlienX + 56 + Math.round(settle * 40)) + offsetX;
        }
      } else if (isDoomMech) {
        if (this._finisherT < 0.36) {
          // Doctor Doom rises on emerald arcane energy summoning the towering Giant Doombot Mech behind him!
          const rise = this._finisherT / 0.36;
          playerX = (basePlayerX + 18) + offsetX;
          playerY = streetY - rise * 48;
          playerTilt = -0.06;
        } else if (this._finisherT < 0.74) {
          // Doom commands the Giant Doombot to fire its triple Emerald Mega-Laser!
          playerX = (basePlayerX + 26) + offsetX;
          playerY = streetY - 48 + Math.sin(this.time * 20) * 4;
          playerTilt = 0.08;
          if (this._finisherT >= 0.52) {
            const push = (this._finisherT - 0.52) / 0.22;
            alienX = (baseAlienX + Math.round(push * 62)) + offsetX;
          }
        } else {
          // Doom glides cleanly back down to the street in victory!
          const land = Math.min(1, (this._finisherT - 0.74) / 0.26);
          playerX = TG.Util.lerp(basePlayerX + 26, basePlayerX + 12, land) + offsetX;
          playerY = TG.Util.lerp(streetY - 48, streetY, land);
          alienX = (baseAlienX + 62 + Math.round(land * 42)) + offsetX;
        }
      } else if (isLinkStab) {
        const alienEyeY = streetY - (isBoss ? 115 : 68);
        if (this._finisherT < 0.34) {
          // Phase 1: Link leaps HIGH into the night sky directly over the alien's head!
          const up = this._finisherT / 0.34;
          const easeUp = 1 - Math.pow(1 - up, 2);
          playerX = TG.Util.lerp(basePlayerX, baseAlienX - 38, easeUp) + offsetX;
          playerY = TG.Util.lerp(streetY, streetY - 190, Math.sin(up * Math.PI * 0.65));
          playerTilt = -0.15 * easeUp;
        } else if (this._finisherT < 0.56) {
          // Phase 2: Iconic Ocarina of Time overhead diving MASTER SWORD STAB right into the eye!
          const plunge = TG.Util.clamp((this._finisherT - 0.34) / 0.16, 0, 1);
          playerX = (baseAlienX - 38 + plunge * 14) + offsetX;
          playerY = TG.Util.lerp(streetY - 170, alienEyeY + 6, plunge * plunge);
          playerTilt = 0.42;
        } else {
          // Phase 3: Link pulls the Master Sword free and backflips cleanly onto the street!
          const back = Math.min(1, (this._finisherT - 0.56) / 0.44);
          playerX = TG.Util.lerp(baseAlienX - 24, basePlayerX + 60, back) + offsetX;
          playerY = TG.Util.lerp(alienEyeY + 6, streetY, back) - Math.sin(back * Math.PI) * 58;
          playerTilt = 0;
          alienX = (baseAlienX + Math.min(54, back * 62)) + offsetX;
        }
      } else if (isTimmyIpad) {
        if (this._finisherT < 0.28) {
          // Phase 1: Tiny Lil Timmy hops up & down hoisting a giant glowing iPad overhead!
          const hop = Math.abs(Math.sin((this._finisherT / 0.28) * Math.PI * 3));
          playerX = (basePlayerX + 8) + offsetX;
          playerY = streetY - hop * 22;
          playerTilt = Math.sin(this.time * 28) * 0.12;
        } else if (this._finisherT < 0.42) {
          // Phase 2: Full-body tiny yeet leaning forward to throw the giant iPad!
          const yeet = (this._finisherT - 0.28) / 0.14;
          playerX = (basePlayerX + 8 + yeet * 22) + offsetX;
          playerY = streetY - Math.sin(yeet * Math.PI) * 16;
          playerTilt = 0.34 * yeet;
        } else {
          // Phase 3: Tiny Lil Timmy bounces in celebration as the cracked iPad KOs the alien!
          const cheer = Math.min(1, (this._finisherT - 0.42) / 0.58);
          playerX = (basePlayerX + 30) + offsetX;
          playerY = streetY - Math.abs(Math.sin(cheer * Math.PI * 4)) * 12;
          playerTilt = 0;
          if (this._finisherT >= 0.53) {
            const k = Math.min(1, (this._finisherT - 0.53) / 0.47);
            alienX = (baseAlienX + Math.min(72, k * 84)) + offsetX;
          }
        }
      } else if (isCodyBarrage) {
        if (this._finisherT < 0.24) {
          // Phase 1: Commander Cody ignites jetpack & hovers up locking onto the alien!
          const up = this._finisherT / 0.24;
          const easeUp = 1 - Math.pow(1 - up, 2);
          playerX = (basePlayerX - easeUp * 20) + offsetX;
          playerY = TG.Util.lerp(streetY, streetY - 122, easeUp);
          playerTilt = 0.14 * easeUp;
        } else if (this._finisherT < 0.64) {
          // Phase 2: Hovering mid-air unleashing rapid-fire DC-15 Blaster Barrage!
          const recoilX = Math.sin(this.time * 55) * 4;
          playerX = (basePlayerX - 20 + recoilX) + offsetX;
          playerY = (streetY - 122) + Math.sin(this.time * 16) * 5;
          playerTilt = 0.18;
          if (this._finisherT >= 0.58) {
            const push = (this._finisherT - 0.58) / 0.06;
            alienX = (baseAlienX + Math.round(push * 34)) + offsetX;
          }
        } else {
          // Phase 3: Smooth jetpack landing back onto the city street!
          const land = Math.min(1, (this._finisherT - 0.64) / 0.36);
          playerX = TG.Util.lerp(basePlayerX - 20, basePlayerX + 12, land) + offsetX;
          playerY = TG.Util.lerp(streetY - 122, streetY, land * land);
          playerTilt = 0;
          alienX = (baseAlienX + 34 + Math.min(72, land * 80)) + offsetX;
        }
      } else if (isRonaldoBicycle) {
        if (this._finisherT < 0.26) {
          // Phase 1: Ronaldo sprints forward and leaps up beneath the popped soccer ball!
          const up = this._finisherT / 0.26;
          const easeUp = 1 - Math.pow(1 - up, 2);
          playerX = TG.Util.lerp(basePlayerX, basePlayerX + 82, easeUp) + offsetX;
          playerY = TG.Util.lerp(streetY, streetY - 135, easeUp);
          playerTilt = -0.35 * easeUp;
        } else if (this._finisherT < 0.48) {
          // Phase 2: Full upside-down overhead BICYCLE KICK flip smashing the flaming ball!
          const flip = (this._finisherT - 0.26) / 0.22;
          playerX = (basePlayerX + 82 + Math.sin(flip * Math.PI) * 14) + offsetX;
          playerY = (streetY - 135) - Math.sin(flip * Math.PI) * 26;
          playerTilt = TG.Util.lerp(-0.35, -2.75, Math.min(1, flip * 1.4));
        } else {
          // Phase 3: Acrobatic landing back on the street into iconic SIUUU celebration!
          const land = Math.min(1, (this._finisherT - 0.48) / 0.28);
          const settle = Math.min(1, Math.max(0, (this._finisherT - 0.54) / 0.46));
          playerX = TG.Util.lerp(basePlayerX + 82, basePlayerX + 36, land) + offsetX;
          playerY = TG.Util.lerp(streetY - 135, streetY, land * land);
          playerTilt = land < 0.85 ? TG.Util.lerp(-2.75, -Math.PI * 2, land) : 0;
          if (this._finisherT >= 0.54) {
            alienX = (baseAlienX + Math.min(92, settle * 105)) + offsetX;
          }
        }
      } else if (isZoroSlash) {
        if (this._finisherT < 0.34) {
          // Phase 1: Zoro crouches into Three-Sword stance charging emerald wind aura!
          const ch = this._finisherT / 0.34;
          playerX = (basePlayerX - ch * 26) + offsetX;
          playerY = streetY + 4;
          playerTilt = 0.22;
        } else if (this._finisherT < 0.54) {
          // Phase 2: Blinding emerald dash-through slash right PAST the alien!
          const dash = (this._finisherT - 0.34) / 0.20;
          const easeDash = 1 - Math.pow(1 - dash, 2);
          playerX = TG.Util.lerp(basePlayerX - 26, baseAlienX + 135, easeDash) + offsetX;
          playerY = streetY - Math.sin(dash * Math.PI) * 18;
          playerTilt = 0.42;
        } else {
          // Phase 3: Cool anime post-slash stance behind the collapsing alien!
          const settle = Math.min(1, (this._finisherT - 0.54) / 0.46);
          playerX = (baseAlienX + 135) + offsetX;
          playerY = streetY;
          playerTilt = 0;
          playerFacing = -1;
          alienX = (baseAlienX - Math.min(34, settle * 42)) + offsetX;
        }
      } else if (isSanjiDiable) {
        if (this._finisherT < 0.32) {
          // Phase 1: Rapid flaming heel-spin charging Diable Jambe tornado!
          const spin = this._finisherT / 0.32;
          playerX = (basePlayerX + Math.sin(spin * Math.PI * 6) * 8) + offsetX;
          playerY = streetY;
          playerTilt = Math.sin(spin * Math.PI * 8) * 0.16;
          playerFacing = Math.floor(spin * 8) % 2 === 0 ? 1 : -1;
        } else if (this._finisherT < 0.56) {
          // Phase 2: Sky-high vault & blazing diagonal Concasse meteor axe-kick straight onto the alien!
          const dive = (this._finisherT - 0.32) / 0.24;
          playerX = TG.Util.lerp(basePlayerX, baseAlienX - 34, dive) + offsetX;
          playerY = streetY - Math.sin(dive * Math.PI) * 205;
          playerTilt = dive < 0.45 ? -0.25 : 0.46;
        } else {
          // Phase 3: Graceful acrobatic flip back to stance as the scorched alien blasts away!
          const back = Math.min(1, (this._finisherT - 0.56) / 0.44);
          playerX = TG.Util.lerp(baseAlienX - 34, basePlayerX + 60, back) + offsetX;
          playerY = streetY - Math.sin(back * Math.PI) * 68;
          playerTilt = 0;
          alienX = (baseAlienX + Math.min(82, back * 96)) + offsetX;
        }
      } else if (isSkyThrow) {
        if (this._finisherT < 0.34) {
          // Phase 1: Gear 5 leaps HIGH into the storm clouds to grab a lightning bolt from the sky!
          const up = TG.Util.clamp(this._finisherT / 0.24, 0, 1);
          const easeUp = 1 - Math.pow(1 - up, 2);
          playerX = TG.Util.lerp(basePlayerX, basePlayerX + 135, easeUp) + offsetX;
          playerY = TG.Util.lerp(streetY, 190, easeUp);
          playerTilt = -0.1 * easeUp;
        } else if (this._finisherT < 0.50) {
          // Phase 2: Coils back mid-air aiming the giant grabbed lightning bolt down at the alien!
          const aim = (this._finisherT - 0.34) / 0.16;
          playerX = (basePlayerX + 135 - aim * 16) + offsetX;
          playerY = 190 - Math.sin(aim * Math.PI) * 14;
          playerTilt = -0.24;
        } else if (this._finisherT < 0.66) {
          // Phase 3: Hurls the lightning bolt down onto the alien!
          const hurl = (this._finisherT - 0.50) / 0.16;
          playerX = (basePlayerX + 119 + hurl * 32) + offsetX;
          playerY = 190 + hurl * 24;
          playerTilt = 0.32;
          if (this._finisherT >= 0.60) {
            const impactPush = (this._finisherT - 0.60) / 0.06;
            alienX = (baseAlienX + Math.round(impactPush * 30)) + offsetX;
          }
        } else {
          // Phase 4: Gear 5 bounces gracefully back down to the street while electrocuted alien falls KO'd!
          const land = Math.min(1, (this._finisherT - 0.66) / 0.34);
          playerX = TG.Util.lerp(basePlayerX + 151, basePlayerX + 190, land) + offsetX;
          playerY = TG.Util.lerp(214, streetY, land * land);
          playerTilt = 0;
          alienX = (baseAlienX + 30 + Math.min(68, land * 74)) + offsetX;
        }
      } else if (isStarGun) {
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
      else if (isOmegaOrbital) playerPose = this._finisherT >= 0.74 ? 'victory' : (this._finisherT >= 0.38 ? 'punch' : 'victory');
      else if (isDoomMech) playerPose = this._finisherT >= 0.74 ? 'victory' : (this._finisherT >= 0.36 ? 'punch' : 'victory');
      else if (isLinkStab) playerPose = this._finisherT >= 0.72 ? 'victory' : (this._finisherT < 0.34 ? 'jump' : 'punch');
      else if (isTimmyIpad) playerPose = this._finisherT >= 0.54 ? 'victory' : (this._finisherT < 0.28 ? 'jump' : 'punch');
      else if (isCodyBarrage) playerPose = this._finisherT >= 0.68 ? 'victory' : (this._finisherT >= 0.22 ? 'punch' : 'jump');
      else if (isRonaldoBicycle) playerPose = this._finisherT >= 0.72 ? 'victory' : (this._finisherT >= 0.26 && this._finisherT < 0.52 ? 'kick' : 'jump');
      else if (isZoroSlash) playerPose = this._finisherT >= 0.54 ? 'victory' : 'punch';
      else if (isSanjiDiable) playerPose = this._finisherT >= 0.62 ? 'victory' : 'kick';
      else if (isSkyThrow) playerPose = this._finisherT >= 0.66 || this._finisherT < 0.44 ? 'victory' : 'jump';
      else if (finisherOn) playerPose = this._finisherT >= (isStarGun ? 0.68 : 0.64) ? 'victory' : 'jump';
      else if (this._playerPunchAnim > 0 && !isStretchy) playerPose = this.lastAttackType;

      let alienPose = 'idle';
      const impactMark = isLinkStab ? 0.50 : (isTimmyIpad ? 0.53 : (isCodyBarrage ? 0.58 : (isRonaldoBicycle ? 0.54 : (isZoroSlash ? 0.50 : (isSanjiDiable ? 0.54 : (isStarGun ? 0.58 : (isSkyThrow ? 0.60 : 0.62)))))));
      if (this.phase === 'victory' || (this.phase === 'alien_ko' && (!finisherOn || this._finisherT >= impactMark))) {
        alienPose = 'ko';
      } else if (isRocket && this._finisherT >= 0.22) {
        alienPose = 'hurt';
      } else if (isStarGun && this._finisherT >= 0.52) {
        alienPose = 'hurt';
      } else if (isSkyThrow && this._finisherT >= 0.54) {
        alienPose = 'hurt';
      } else if (isOmegaOrbital && this._finisherT >= 0.44) {
        alienPose = 'hurt';
      } else if (isDoomMech && this._finisherT >= 0.46) {
        alienPose = 'hurt';
      } else if (isLinkStab && this._finisherT >= 0.42) {
        alienPose = 'hurt';
      } else if (isTimmyIpad && this._finisherT >= 0.48) {
        alienPose = 'hurt';
      } else if (isCodyBarrage && this._finisherT >= 0.28) {
        alienPose = 'hurt';
      } else if (isRonaldoBicycle && this._finisherT >= 0.48) {
        alienPose = 'hurt';
      } else if (isZoroSlash && this._finisherT >= 0.42) {
        alienPose = 'hurt';
      } else if (isSanjiDiable && this._finisherT >= 0.48) {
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

      // Swirling storm clouds roll across the night sky for Gear 5 Lightning & Black Nika Legendary Sword Throw!
      if (isSkyThrow) {
        const cloudAlpha = this._finisherT > 0.85 ? (1 - this._finisherT) / 0.15 : Math.min(1, this._finisherT / 0.14);
        TG.Game.Sprites.drawStormClouds(ctx, W * 0.5, 58, Math.min(W - 80, 760), this.time, cloudAlpha);
        // Brief sky flash right on impact!
        if (this._finisherT >= 0.59 && this._finisherT <= 0.72) {
          const skyFlash = 1 - Math.abs(this._finisherT - 0.63) / 0.09;
          ctx.fillStyle = isSwordThrow
            ? 'rgba(239, 68, 68, ' + (TG.Util.clamp(skyFlash, 0, 1) * 0.26).toFixed(2) + ')'
            : 'rgba(254, 249, 195, ' + (TG.Util.clamp(skyFlash, 0, 1) * 0.28).toFixed(2) + ')';
          ctx.fillRect(0, 0, W, H);
        }
      }

      // Zoro Oni Giri emerald Haki wind-rings (charging) + blinding horizontal triple dash-streak!
      if (isZoroSlash && this._finisherT < 0.36) {
        ctx.save();
        ctx.strokeStyle = 'rgba(74, 222, 128, 0.8)';
        ctx.lineWidth = 4;
        for (let ring = 0; ring < 3; ring++) {
          const ry = playerY - 18 - ring * 26;
          const rw = 42 + ring * 15 + Math.sin(this.time * 32 + ring) * 9;
          ctx.beginPath();
          ctx.ellipse(playerX, ry, rw, 10, 0, 0, Math.PI * 2);
          ctx.stroke();
        }
        ctx.restore();
      } else if (isZoroSlash && this._finisherT >= 0.34 && this._finisherT < 0.72) {
        const streakAlpha = this._finisherT < 0.54 ? 0.92 : Math.max(0, 1 - (this._finisherT - 0.54) / 0.18);
        ctx.save();
        ctx.globalAlpha = streakAlpha;
        const sLeft = basePlayerX - 20 + offsetX;
        const sRight = Math.min(playerX, baseAlienX + 135 + offsetX);
        const sW = Math.max(10, sRight - sLeft);
        // Three parallel emerald Santoryu dash speed-ribbons!
        ctx.fillStyle = '#16a34a';
        ctx.fillRect(sLeft, streetY - 68, sW, 12);
        ctx.fillStyle = '#4ade80';
        ctx.fillRect(sLeft, streetY - 50, sW, 16);
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(sLeft, streetY - 45, sW, 6);
        ctx.fillStyle = '#22c55e';
        ctx.fillRect(sLeft, streetY - 28, sW, 10);
        ctx.restore();
      }

      // Sanji Diable Jambe blazing fire tornado (charge) + blazing meteor arc trail (dive)!
      if (isSanjiDiable && this._finisherT < 0.34) {
        ctx.save();
        for (let ring = 0; ring < 4; ring++) {
          const ry = playerY - 10 - ring * 22;
          const rw = 26 + ring * 12 + Math.sin(this.time * 36 + ring * 1.4) * 8;
          ctx.strokeStyle = ring % 2 === 0 ? '#f97316' : '#facc15';
          ctx.lineWidth = 5;
          ctx.beginPath();
          ctx.ellipse(playerX, ry, rw, 9, 0, 0, Math.PI * 2);
          ctx.stroke();
        }
        ctx.restore();
      } else if (isSanjiDiable && this._finisherT >= 0.32 && this._finisherT < 0.64) {
        // Blazing fire comet aura trailing Sanji's sky-dive Concasse kick!
        ctx.save();
        const cometAlpha = this._finisherT < 0.56 ? 0.9 : Math.max(0, 1 - (this._finisherT - 0.56) / 0.08);
        ctx.globalAlpha = cometAlpha;
        for (let f = 0; f < 5; f++) {
          const rad = 46 - f * 7;
          const ox = -f * 20;
          const oy = -f * 16;
          ctx.fillStyle = f % 2 === 0 ? '#f97316' : '#facc15';
          ctx.beginPath();
          ctx.arc(playerX + ox, playerY - 32 + oy, rad, 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.restore();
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
          variant: this.characterId,
          inflate: 0.48 + stretchEase * 0.72,
          time: this.time
        });
      }

      // Doctor Doom GIANT DOOMBOT MECH: towering metallic 16-bit Doombot rises behind Doom and fires triple Emerald Mega-Laser!
      if (isDoomMech) {
        const riseProg = TG.Util.clamp(this._finisherT / 0.34, 0, 1);
        const fadeOut = this._finisherT > 0.76 ? Math.max(0, 1 - (this._finisherT - 0.76) / 0.24) : 1;
        const easeRise = 1 - Math.pow(1 - riseProg, 3);
        const botX = Math.round((basePlayerX - 88) + offsetX);
        const botY = Math.round(TG.Util.lerp(streetY + 210, streetY, easeRise));
        const firing = this._finisherT >= 0.36 && this._finisherT <= 0.76;

        ctx.save();
        ctx.globalAlpha = fadeOut;

        // Glowing emerald summoning portal ring on the street!
        ctx.fillStyle = 'rgba(34, 197, 94, 0.32)';
        ctx.beginPath();
        ctx.ellipse(botX, streetY - 4, 88 * easeRise, 18 * easeRise, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = '#4ade80';
        ctx.lineWidth = 3;
        ctx.stroke();

        // TOWERING 16-BIT GIANT DOOMBOT MECH ROBOT!
        // Heavy steel mech legs & thrusters
        ctx.fillStyle = '#475569';
        ctx.fillRect(botX - 46, botY - 58, 32, 58);
        ctx.fillRect(botX + 14, botY - 58, 32, 58);
        ctx.fillStyle = '#94a3b8';
        ctx.fillRect(botX - 50, botY - 22, 40, 22);
        ctx.fillRect(botX + 10, botY - 22, 40, 22);
        ctx.fillStyle = '#15803d';
        ctx.fillRect(botX - 42, botY - 52, 24, 14);
        ctx.fillRect(botX + 18, botY - 52, 24, 14);

        // Massive armored steel torso + Emerald Armored Cape Mantle + Golden Shoulder Clasps!
        ctx.fillStyle = '#14532d';
        ctx.fillRect(botX - 66, botY - 156, 132, 102);
        ctx.fillStyle = '#64748b';
        ctx.fillRect(botX - 54, botY - 150, 108, 94);
        ctx.fillStyle = '#94a3b8';
        ctx.fillRect(botX - 46, botY - 144, 92, 44);
        // Giant emerald shoulder pauldrons + golden clasps!
        ctx.fillStyle = '#16a34a';
        ctx.fillRect(botX - 76, botY - 158, 34, 34);
        ctx.fillRect(botX + 42, botY - 158, 34, 34);
        ctx.fillStyle = '#facc15';
        ctx.fillRect(botX - 42, botY - 144, 14, 14);
        ctx.fillRect(botX + 28, botY - 144, 14, 14);
        // Glowing Giant Emerald Chest Plasma Reactor Core!
        ctx.fillStyle = '#0f172a';
        ctx.fillRect(botX - 20, botY - 128, 40, 34);
        ctx.fillStyle = firing ? '#ffffff' : '#22c55e';
        ctx.fillRect(botX - 15, botY - 123, 30, 24);
        ctx.fillStyle = '#4ade80';
        ctx.fillRect(botX - 11, botY - 119, 22, 16);

        // Giant Silver Iron Doombot Mask Head + Emerald Armored Hood + Glowing Green Visor Eyes!
        ctx.fillStyle = '#14532d';
        ctx.fillRect(botX - 38, botY - 216, 76, 62);
        ctx.fillStyle = '#16a34a';
        ctx.fillRect(botX - 34, botY - 212, 68, 56);
        ctx.fillStyle = '#0f172a';
        ctx.fillRect(botX - 24, botY - 200, 52, 42);
        ctx.fillStyle = '#cbd5e1';
        ctx.fillRect(botX - 20, botY - 196, 46, 36);
        ctx.fillStyle = '#f8fafc';
        ctx.fillRect(botX - 12, botY - 194, 30, 7);
        // Glowing emerald mech eyes!
        ctx.fillStyle = '#0f172a';
        ctx.fillRect(botX - 14, botY - 184, 16, 9);
        ctx.fillRect(botX + 6, botY - 184, 16, 9);
        ctx.fillStyle = firing ? '#ffffff' : '#4ade80';
        ctx.fillRect(botX - 10, botY - 182, 10, 5);
        ctx.fillRect(botX + 10, botY - 182, 10, 5);
        // Giant steel mouth grill bars
        ctx.fillStyle = '#475569';
        ctx.fillRect(botX - 12, botY - 169, 32, 8);
        for (let gx = -8; gx <= 16; gx += 8) {
          ctx.fillStyle = '#0f172a';
          ctx.fillRect(botX + gx, botY - 168, 4, 6);
        }

        // Giant Steel Robot Arms & Rocket-Cannon Gauntlets aimed straight at the alien!
        ctx.fillStyle = '#94a3b8';
        ctx.fillRect(botX + 52, botY - 134, 56, 26);
        ctx.fillStyle = '#cbd5e1';
        ctx.fillRect(botX + 94, botY - 140, 24, 38);
        ctx.fillStyle = '#4ade80';
        ctx.fillRect(botX + 112, botY - 132, 10, 22);
        ctx.restore();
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
        facing: playerFacing,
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

      // Omega Overlord OMEGA ORBITAL SKY LASER: giant targeting halo + crimson-violet-cyan sky beam & meteors!
      if (isOmegaOrbital) {
        const targetX = alienX;
        const targetY = streetY - (isBoss ? 50 : 32);
        ctx.save();
        if (this._finisherT < 0.42) {
          // Phase 1: Glowing cyan & violet orbital targeting rings locking onto the alien!
          const lock = this._finisherT / 0.42;
          const r = 74 - lock * 28;
          ctx.strokeStyle = '#38bdf8';
          ctx.lineWidth = 4;
          ctx.beginPath();
          ctx.ellipse(targetX, streetY - 6, r, 14, 0, 0, Math.PI * 2);
          ctx.stroke();
          ctx.strokeStyle = '#c084fc';
          ctx.lineWidth = 3;
          ctx.beginPath();
          ctx.ellipse(targetX, 42, r * 1.1, 16, 0, 0, Math.PI * 2);
          ctx.stroke();
        } else if (this._finisherT < 0.80) {
          // Phase 2: GIGANTIC Orbital Sky Laser blasting straight down from space!
          const beamAlpha = this._finisherT > 0.68 ? Math.max(0, 1 - (this._finisherT - 0.68) / 0.12) : 1;
          const pulseW = 1 + Math.sin(this.time * 48) * 0.12;
          ctx.globalAlpha = beamAlpha;
          ctx.fillStyle = 'rgba(139, 92, 246, 0.42)';
          ctx.fillRect(targetX - 58 * pulseW, 0, 116 * pulseW, streetY);
          ctx.fillStyle = '#e11d48';
          ctx.fillRect(targetX - 34 * pulseW, 0, 68 * pulseW, streetY);
          ctx.fillStyle = '#38bdf8';
          ctx.fillRect(targetX - 18 * pulseW, 0, 36 * pulseW, streetY);
          ctx.fillStyle = '#ffffff';
          ctx.fillRect(targetX - 8 * pulseW, 0, 16 * pulseW, streetY);
          // Ground shockwave ring at impact!
          const blastProg = Math.min(1, (this._finisherT - 0.42) / 0.36);
          ctx.strokeStyle = '#fde047';
          ctx.lineWidth = 6;
          ctx.beginPath();
          ctx.ellipse(targetX, targetY + 26, 40 + blastProg * 96, 14 + blastProg * 20, 0, 0, Math.PI * 2);
          ctx.stroke();
        }
        ctx.restore();
      }

      // Doctor Doom GIANT DOOMBOT MECH TRIPLE EMERALD MEGA-LASER!
      if (isDoomMech && this._finisherT >= 0.36 && this._finisherT <= 0.78) {
        const beamAlpha = this._finisherT > 0.68 ? Math.max(0, 1 - (this._finisherT - 0.68) / 0.10) : 1;
        const botX = Math.round((basePlayerX - 88) + offsetX);
        const startX = botX + 114;
        const beamY = streetY - 118;
        const targetY = streetY - (isBoss ? 72 : 46);
        const pulse = 1 + Math.sin(this.time * 45) * 0.12;
        ctx.save();
        ctx.globalAlpha = beamAlpha;
        ctx.lineCap = 'round';
        // Massive outer emerald plasma halo
        ctx.strokeStyle = 'rgba(22, 163, 74, 0.55)';
        ctx.lineWidth = 68 * pulse;
        ctx.beginPath(); ctx.moveTo(startX, beamY); ctx.lineTo(alienX + 10, targetY); ctx.stroke();
        // Bright neon green laser beam
        ctx.strokeStyle = '#4ade80';
        ctx.lineWidth = 34 * pulse;
        ctx.beginPath(); ctx.moveTo(startX, beamY); ctx.lineTo(alienX + 10, targetY); ctx.stroke();
        // Blinding white core beam
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = 12 * pulse;
        ctx.beginPath(); ctx.moveTo(startX, beamY); ctx.lineTo(alienX + 10, targetY); ctx.stroke();
        // Crackling emerald impact burst right on the alien!
        const r = 46 + Math.sin(this.time * 40) * 10;
        const g = ctx.createRadialGradient(alienX, targetY, 6, alienX, targetY, r);
        g.addColorStop(0, '#ffffff');
        g.addColorStop(0.4, '#4ade80');
        g.addColorStop(1, 'rgba(22, 163, 74, 0)');
        ctx.fillStyle = g;
        ctx.beginPath(); ctx.arc(alienX, targetY, r, 0, Math.PI * 2); ctx.fill();
        ctx.restore();
      }

      // Link OCARINA OF TIME MASTER SWORD FINAL STAB: downward glowing Master Sword plunge + Golden Triforce flash!
      if (isLinkStab) {
        const eyeX = alienX - 6;
        const eyeY = streetY - (isBoss ? 115 : 68);
        if (this._finisherT >= 0.30 && this._finisherT < 0.62) {
          // Dramatic glowing downward-pointed Master Sword plunging straight into the alien's eye!
          const sx = this._finisherT < 0.50 ? playerX + 26 : eyeX;
          const sy = this._finisherT < 0.50 ? playerY - 12 : eyeY + 10;
          ctx.save();
          ctx.translate(Math.round(sx), Math.round(sy));
          ctx.rotate(this._finisherT < 0.50 ? 0.22 : 0.08);
          // Golden sacred light aura around blade
          ctx.fillStyle = 'rgba(250, 204, 21, 0.35)';
          ctx.fillRect(-14, -18, 28, 86);
          // Winged royal-blue Master Sword crossguard & pommel
          ctx.fillStyle = '#2563eb';
          ctx.fillRect(-20, -18, 40, 10);
          ctx.fillStyle = '#3b82f6';
          ctx.fillRect(-24, -14, 8, 8);
          ctx.fillRect(16, -14, 8, 8);
          ctx.fillStyle = '#facc15';
          ctx.fillRect(-4, -16, 8, 8);
          ctx.fillStyle = '#1e3a8a';
          ctx.fillRect(-5, -38, 10, 22);
          // Gleaming silver-cyan blade plunging straight downward to razor tip!
          ctx.fillStyle = '#e2e8f0';
          ctx.beginPath();
          ctx.moveTo(-7, -8);
          ctx.lineTo(7, -8);
          ctx.lineTo(5, 58);
          ctx.lineTo(0, 74);
          ctx.lineTo(-5, 58);
          ctx.closePath();
          ctx.fill();
          ctx.fillStyle = '#ffffff';
          ctx.fillRect(-2, -6, 4, 66);
          ctx.restore();
        }
        if (this._finisherT >= 0.49 && this._finisherT <= 0.86) {
          const prog = (this._finisherT - 0.49) / 0.37;
          const alpha = 1 - Math.max(0, (this._finisherT - 0.62) / 0.24);
          ctx.save();
          // Brief sacred golden sky flash on exact eye-stab impact!
          if (this._finisherT < 0.62) {
            ctx.fillStyle = 'rgba(254, 240, 138, ' + (TG.Util.clamp(1 - (this._finisherT - 0.49) / 0.13, 0, 1) * 0.34).toFixed(2) + ')';
            ctx.fillRect(0, 0, W, H);
          }
          ctx.globalAlpha = TG.Util.clamp(alpha, 0, 1);
          // Blinding golden-cyan light cross + Golden Triforce bursting from the strike!
          const grad = ctx.createRadialGradient(eyeX, eyeY, 8, eyeX, eyeY, 72 + prog * 66);
          grad.addColorStop(0, '#ffffff');
          grad.addColorStop(0.35, '#fde047');
          grad.addColorStop(0.7, '#38bdf8');
          grad.addColorStop(1, 'rgba(56, 189, 248, 0)');
          ctx.fillStyle = grad;
          ctx.beginPath();
          ctx.arc(eyeX, eyeY, 72 + prog * 66, 0, Math.PI * 2);
          ctx.fill();
          // Glowing Golden Triforce hovering above impact!
          const triY = eyeY - 46 - prog * 18;
          const drawTri = (tx, ty, s) => {
            ctx.fillStyle = '#facc15';
            ctx.beginPath();
            ctx.moveTo(tx, ty - s);
            ctx.lineTo(tx - s, ty + s * 0.7);
            ctx.lineTo(tx + s, ty + s * 0.7);
            ctx.closePath();
            ctx.fill();
            ctx.strokeStyle = '#ffffff';
            ctx.lineWidth = 2;
            ctx.stroke();
          };
          drawTri(eyeX, triY - 14, 12);
          drawTri(eyeX - 13, triY + 8, 12);
          drawTri(eyeX + 13, triY + 8, 12);
          ctx.restore();
        }
      }

      // Lil Timmy GIANT IPAD THROW: tiny Timmy hoists giant glowing iPad -> yeets spinning iPad -> CRACKED SCREEN BONK!
      if (isTimmyIpad) {
        const targetY = streetY - (isBoss ? 86 : 48);
        let ipadX = null;
        let ipadY = null;
        let ipadRot = 0;
        let cracked = false;

        if (this._finisherT < 0.28) {
          // Giant glowing iPad hoisted high above tiny Lil Timmy's propeller cap!
          ipadX = playerX + 6;
          ipadY = playerY - 76;
          ipadRot = Math.sin(this.time * 24) * 0.14;
        } else if (this._finisherT < 0.54) {
          // Spinning iPad flying in a high arc straight across the street into the alien!
          const fly = (this._finisherT - 0.28) / 0.26;
          ipadX = TG.Util.lerp(playerX + 16, alienX - 6, fly);
          ipadY = TG.Util.lerp(playerY - 70, targetY, fly) - Math.sin(fly * Math.PI) * 95;
          ipadRot = fly * Math.PI * 4.5;
        } else {
          // Bouncing cracked iPad clattering onto the pavement beside the KO'd alien!
          const bounce = Math.min(1, (this._finisherT - 0.54) / 0.46);
          ipadX = TG.Util.lerp(alienX - 6, alienX - 58, bounce);
          ipadY = TG.Util.lerp(targetY, streetY - 14, Math.min(1, bounce * 1.4)) - Math.abs(Math.sin(bounce * Math.PI * 2)) * 24 * (1 - bounce);
          ipadRot = 0.35 + bounce * 1.1;
          cracked = true;
        }

        if (ipadX !== null && ipadY !== null) {
          ctx.save();
          ctx.translate(Math.round(ipadX), Math.round(ipadY));
          ctx.rotate(ipadRot);
          // Sleek tablet bezel + home button + glowing bright-blue iPad screen!
          ctx.fillStyle = '#0f172a';
          ctx.fillRect(-20, -27, 40, 54);
          ctx.strokeStyle = '#94a3b8';
          ctx.lineWidth = 2.5;
          ctx.strokeRect(-20, -27, 40, 54);
          ctx.fillStyle = cracked ? '#0284c7' : '#38bdf8';
          ctx.fillRect(-15, -21, 30, 40);
          // Colorful app icons on screen!
          ctx.fillStyle = '#facc15';
          ctx.fillRect(-11, -16, 7, 7);
          ctx.fillStyle = '#4ade80';
          ctx.fillRect(-1, -16, 7, 7);
          ctx.fillStyle = '#f472b6';
          ctx.fillRect(8, -16, 5, 7);
          ctx.fillStyle = '#ef4444';
          ctx.fillRect(-11, -6, 7, 7);
          ctx.fillStyle = '#a855f7';
          ctx.fillRect(-1, -6, 7, 7);
          // Home button
          ctx.fillStyle = '#cbd5e1';
          ctx.beginPath();
          ctx.arc(0, 23, 2.5, 0, Math.PI * 2);
          ctx.fill();
          if (cracked) {
            // Hilarious cartoon spiderweb cracked screen lines!
            ctx.strokeStyle = '#ffffff';
            ctx.lineWidth = 2;
            ctx.beginPath();
            ctx.moveTo(-14, -18);
            ctx.lineTo(2, -2);
            ctx.lineTo(14, 16);
            ctx.moveTo(12, -16);
            ctx.lineTo(2, -2);
            ctx.lineTo(-12, 14);
            ctx.stroke();
          }
          ctx.restore();
        }
      }

      // Commander Cody DC-15 BLASTER BARRAGE: jetpack thruster plumes + rapid-fire cyan plasma bolts + finale boom!
      if (isCodyBarrage) {
        if (this._finisherT < 0.72) {
          // Roaring orange-blue jetpack exhaust beneath Commander Cody while hovering!
          ctx.save();
          const jx = playerX - 24;
          const jy = playerY - 22;
          const jLen = 28 + Math.sin(this.time * 42) * 10;
          ctx.fillStyle = '#f97316';
          ctx.fillRect(Math.round(jx - 8), Math.round(jy), 16, Math.round(jLen));
          ctx.fillStyle = '#38bdf8';
          ctx.fillRect(Math.round(jx - 4), Math.round(jy), 8, Math.round(jLen * 0.72));
          ctx.fillStyle = '#ffffff';
          ctx.fillRect(Math.round(jx - 2), Math.round(jy), 4, Math.round(jLen * 0.42));
          ctx.restore();
        }
        if (this._finisherT >= 0.22 && this._finisherT < 0.64) {
          const muzzleX = playerX + 64;
          const muzzleY = playerY - 46;
          const targetY = streetY - (isBoss ? 72 : 44);
          // 6 rapid-fire Republic blue-cyan DC-15 plasma bolts streaking down across the street!
          ctx.save();
          ctx.lineCap = 'round';
          for (let b = 0; b < 6; b++) {
            const startT = 0.22 + b * 0.055;
            const prog = (this._finisherT - startT) / 0.16;
            if (prog < 0 || prog > 1.08) continue;
            const p0 = TG.Util.clamp(prog - 0.28, 0, 1);
            const p1 = TG.Util.clamp(prog, 0, 1);
            const spreadY = ((b % 3) - 1) * 18;
            const x0 = TG.Util.lerp(muzzleX, alienX - 6, p0);
            const y0 = TG.Util.lerp(muzzleY, targetY + spreadY, p0);
            const x1 = TG.Util.lerp(muzzleX, alienX - 6, p1);
            const y1 = TG.Util.lerp(muzzleY, targetY + spreadY, p1);
            ctx.strokeStyle = '#0284c7';
            ctx.lineWidth = b === 5 ? 18 : 11;
            ctx.beginPath();
            ctx.moveTo(x0, y0);
            ctx.lineTo(x1, y1);
            ctx.stroke();
            ctx.strokeStyle = '#38bdf8';
            ctx.lineWidth = b === 5 ? 10 : 6;
            ctx.stroke();
            ctx.strokeStyle = '#ffffff';
            ctx.lineWidth = b === 5 ? 4 : 2.5;
            ctx.stroke();
          }
          ctx.restore();
        }
        if (this._finisherT >= 0.56 && this._finisherT <= 0.88) {
          const prog = (this._finisherT - 0.56) / 0.32;
          const alpha = 1 - Math.max(0, (this._finisherT - 0.68) / 0.20);
          const cx = alienX - 6;
          const cy = streetY - (isBoss ? 72 : 44);
          ctx.save();
          ctx.globalAlpha = TG.Util.clamp(alpha, 0, 1);
          const grad = ctx.createRadialGradient(cx, cy, 8, cx, cy, 66 + prog * 68);
          grad.addColorStop(0, '#ffffff');
          grad.addColorStop(0.35, '#38bdf8');
          grad.addColorStop(0.7, '#0284c7');
          grad.addColorStop(1, 'rgba(2, 132, 199, 0)');
          ctx.fillStyle = grad;
          ctx.beginPath();
          ctx.arc(cx, cy, 66 + prog * 68, 0, Math.PI * 2);
          ctx.fill();
          ctx.strokeStyle = '#bae6fd';
          ctx.lineWidth = 5;
          ctx.beginPath();
          ctx.ellipse(cx, streetY - 6, 44 + prog * 88, 14 + prog * 16, 0, 0, Math.PI * 2);
          ctx.stroke();
          ctx.restore();
        }
      }

      // Ronaldo FLAMING BICYCLE KICK: soaring soccer ball -> blazing flaming meteor volley -> GOAL explosion!
      if (isRonaldoBicycle) {
        const targetY = streetY - (isBoss ? 72 : 44);
        const strikeX = basePlayerX + 114 + offsetX;
        const strikeY = streetY - 196;
        let ballX = null;
        let ballY = null;
        let ballFlaming = false;

        if (this._finisherT < 0.36) {
          // Ball pops gracefully up into the night sky ready for the bicycle kick!
          const pop = this._finisherT / 0.36;
          ballX = TG.Util.lerp(basePlayerX + 40, strikeX, pop) + (pop < 1 ? 0 : 0);
          if (this._finisherT < 0.36) ballX = TG.Util.lerp(basePlayerX + 40 + offsetX, strikeX, pop);
          ballY = TG.Util.lerp(streetY - 20, strikeY, 1 - Math.pow(1 - pop, 2));
        } else if (this._finisherT < 0.56) {
          // SMASHED! Blazing flaming soccer ball meteor rockets straight into the alien!
          const shot = (this._finisherT - 0.36) / 0.20;
          ballX = TG.Util.lerp(strikeX, alienX - 6, shot);
          ballY = TG.Util.lerp(strikeY, targetY, shot);
          ballFlaming = true;
        }

        if (ballX !== null && ballY !== null) {
          ctx.save();
          if (ballFlaming) {
            // Blazing orange-gold meteor fire comet tail behind the flaming soccer ball!
            for (let f = 5; f >= 1; f--) {
              const tailX = ballX - (alienX - strikeX) * 0.055 * f;
              const tailY = ballY - (targetY - strikeY) * 0.055 * f;
              ctx.fillStyle = f % 2 === 0 ? '#f97316' : '#facc15';
              ctx.globalAlpha = 0.85 - f * 0.12;
              ctx.beginPath();
              ctx.arc(tailX, tailY, 24 - f * 3, 0, Math.PI * 2);
              ctx.fill();
            }
            ctx.globalAlpha = 1;
            ctx.fillStyle = '#ef4444';
            ctx.beginPath();
            ctx.arc(ballX, ballY, 24, 0, Math.PI * 2);
            ctx.fill();
            ctx.fillStyle = '#facc15';
            ctx.beginPath();
            ctx.arc(ballX, ballY, 19, 0, Math.PI * 2);
            ctx.fill();
          }
          // Crisp spinning black-and-white classic soccer ball!
          ctx.translate(Math.round(ballX), Math.round(ballY));
          ctx.rotate(this.time * (ballFlaming ? 24 : 8));
          ctx.fillStyle = '#f8fafc';
          ctx.beginPath();
          ctx.arc(0, 0, 14, 0, Math.PI * 2);
          ctx.fill();
          ctx.strokeStyle = '#0f172a';
          ctx.lineWidth = 2.5;
          ctx.stroke();
          ctx.fillStyle = '#0f172a';
          ctx.fillRect(-4, -4, 8, 8);
          ctx.fillRect(-12, -3, 4, 6);
          ctx.fillRect(8, -3, 4, 6);
          ctx.fillRect(-3, -12, 6, 4);
          ctx.fillRect(-3, 8, 6, 4);
          ctx.restore();
        }

        if (this._finisherT >= 0.53 && this._finisherT <= 0.88) {
          const prog = (this._finisherT - 0.53) / 0.35;
          const boomAlpha = 1 - Math.max(0, (this._finisherT - 0.66) / 0.22);
          const cx = alienX - 6;
          ctx.save();
          ctx.globalAlpha = TG.Util.clamp(boomAlpha, 0, 1);
          const grad = ctx.createRadialGradient(cx, targetY, 10, cx, targetY, 72 + prog * 68);
          grad.addColorStop(0, '#ffffff');
          grad.addColorStop(0.35, '#facc15');
          grad.addColorStop(0.68, '#f97316');
          grad.addColorStop(1, 'rgba(220, 38, 38, 0)');
          ctx.fillStyle = grad;
          ctx.beginPath();
          ctx.arc(cx, targetY, 72 + prog * 68, 0, Math.PI * 2);
          ctx.fill();
          ctx.strokeStyle = '#fde047';
          ctx.lineWidth = 6;
          ctx.beginPath();
          ctx.ellipse(cx, streetY - 6, 48 + prog * 96, 16 + prog * 18, 0, 0, Math.PI * 2);
          ctx.stroke();
          ctx.restore();
        }
      }

      // Zoro ONI GIRI Triple Emerald X-Slash across the alien on impact!
      if (isZoroSlash && this._finisherT >= 0.48 && this._finisherT <= 0.86) {
        const slashAlpha = 1 - Math.max(0, (this._finisherT - 0.62) / 0.24);
        const cx = alienX;
        const cy = streetY - (isBoss ? 78 : 48);
        ctx.save();
        ctx.globalAlpha = TG.Util.clamp(slashAlpha, 0, 1);
        ctx.lineCap = 'round';
        // Diagonal slash 1 (top-left -> bottom-right)
        ctx.strokeStyle = '#16a34a';
        ctx.lineWidth = 22;
        ctx.beginPath();
        ctx.moveTo(cx - 88, cy - 72);
        ctx.lineTo(cx + 88, cy + 72);
        ctx.stroke();
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = 7;
        ctx.stroke();
        // Diagonal slash 2 (top-right -> bottom-left)
        ctx.strokeStyle = '#22c55e';
        ctx.lineWidth = 22;
        ctx.beginPath();
        ctx.moveTo(cx + 88, cy - 72);
        ctx.lineTo(cx - 88, cy + 72);
        ctx.stroke();
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = 7;
        ctx.stroke();
        // Center horizontal 3rd sword (Wado Ichimonji!) slash!
        ctx.strokeStyle = '#4ade80';
        ctx.lineWidth = 14;
        ctx.beginPath();
        ctx.moveTo(cx - 102, cy);
        ctx.lineTo(cx + 102, cy);
        ctx.stroke();
        ctx.strokeStyle = '#fef08a';
        ctx.lineWidth = 5;
        ctx.stroke();
        ctx.restore();
      }

      // Sanji DIABLE JAMBE blazing fireball explosion & shockwave ring on impact!
      if (isSanjiDiable && this._finisherT >= 0.53 && this._finisherT <= 0.88) {
        const prog = (this._finisherT - 0.53) / 0.35;
        const boomAlpha = 1 - Math.max(0, (this._finisherT - 0.66) / 0.22);
        const cx = alienX - 6;
        const cy = streetY - (isBoss ? 72 : 44);
        ctx.save();
        ctx.globalAlpha = TG.Util.clamp(boomAlpha, 0, 1);
        // Blazing fire pillar & expanding shockwave ring
        const grad = ctx.createRadialGradient(cx, cy, 10, cx, cy, 70 + prog * 65);
        grad.addColorStop(0, '#ffffff');
        grad.addColorStop(0.35, '#facc15');
        grad.addColorStop(0.7, '#f97316');
        grad.addColorStop(1, 'rgba(239, 68, 68, 0)');
        ctx.fillStyle = grad;
        ctx.beginPath();
        ctx.arc(cx, cy, 70 + prog * 65, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = '#fde047';
        ctx.lineWidth = 6;
        ctx.beginPath();
        ctx.ellipse(cx, streetY - 6, 48 + prog * 92, 16 + prog * 18, 0, 0, Math.PI * 2);
        ctx.stroke();
        ctx.restore();
      }

      // SHIELD BLOCK VISUALS: Black Nika Legendary Sun-Shield OR Link Hylian Shield!
      if (this.characterId === 'black_nika' && (this._shieldBlockTimer > 0 || this._shieldBlockFlash > 0)) {
        TG.Game.Sprites.drawLegendaryShield(ctx, playerX + 36, playerY - 46, {
          radius: 34,
          time: this.time,
          blockFlash: this._shieldBlockFlash
        });
      } else if (this.characterId === 'link' && (this._shieldBlockTimer > 0 || this._shieldBlockFlash > 0)) {
        TG.Game.Sprites.drawHylianShield(ctx, playerX + 36, playerY - 46, {
          radius: 34,
          time: this.time,
          blockFlash: this._shieldBlockFlash
        });
      }

      // Black Nika LEGENDARY SWORD THROW: summon the Legendary Sword in the sky -> hurl it down onto the alien!
      if (isSwordThrow) {
        const targetY = streetY - (isBoss ? 72 : 34);
        const handX = playerX + 20;
        const handY = playerY - 68;

        if (this._finisherT < 0.34) {
          // Summoning & raising the gleaming Legendary Sword overhead!
          const grow = TG.Util.clamp(this._finisherT / 0.22, 0.3, 1);
          TG.Game.Sprites.drawLegendarySword(ctx, handX, handY, handX - 18, handY - 120 * grow, {
            time: this.time
          });
        } else if (this._finisherT < 0.50) {
          // Coiling back mid-air aiming the Legendary Sword straight down at the alien!
          const ang = Math.atan2(targetY - handY, alienX - handX);
          const hiltX = handX - Math.cos(ang) * 45;
          const hiltY = handY - Math.sin(ang) * 45;
          const tipX = handX + Math.cos(ang) * 145;
          const tipY = handY + Math.sin(ang) * 145;
          TG.Game.Sprites.drawLegendarySword(ctx, hiltX, hiltY, tipX, tipY, {
            time: this.time
          });
        } else if (this._finisherT < 0.62) {
          // HURLING the Legendary Sword diagonally down into the alien!
          const fly = TG.Util.clamp((this._finisherT - 0.50) / 0.10, 0, 1);
          const tipX = TG.Util.lerp(handX + 115, alienX - 6, fly);
          const tipY = TG.Util.lerp(handY + 60, streetY - 6, fly);
          const hiltX = tipX - 140;
          const hiltY = tipY - 95;
          TG.Game.Sprites.drawLegendarySword(ctx, hiltX, hiltY, tipX, tipY, {
            time: this.time
          });
        } else {
          // Impact: Legendary Sword slams & sticks dramatically into the city street beside the KO'd alien!
          const stickX = baseAlienX - 18 + offsetX;
          TG.Game.Sprites.drawLegendarySword(ctx, stickX - 66, streetY - 135, stickX, streetY - 4, {
            time: this.time
          });
          if (this._finisherT <= 0.80) {
            const slashAlpha = 1 - Math.max(0, (this._finisherT - 0.64) / 0.16);
            ctx.save();
            ctx.globalAlpha = TG.Util.clamp(slashAlpha, 0, 1);
            TG.Game.Sprites.drawStarShape(ctx, alienX - 6, targetY, 68, 22, this.time * 14, '#ef4444', '#fde047');
            TG.Game.Sprites.drawStarShape(ctx, alienX - 6, targetY, 38, 14, -this.time * 10, '#ffffff', null);
            ctx.restore();
          }
        }
      }

      // Gear 5 GUM-GUM LIGHTNING: grab lightning bolt from the sky -> hurl it straight down onto the alien!
      if (isLightning) {
        const targetY = streetY - (isBoss ? 86 : 48);
        const handX = playerX + 20;
        const handY = playerY - 72;

        if (this._finisherT >= 0.12 && this._finisherT < 0.34) {
          // Lightning bolt strikes down from storm clouds straight into Gear 5's raised hand!
          const reach = TG.Util.clamp((this._finisherT - 0.12) / 0.14, 0.2, 1);
          const boltEndY = TG.Util.lerp(60, handY + 12, reach);
          TG.Game.Sprites.drawLightningBolt(ctx, handX + 18, 56, handX, boltEndY, {
            thickness: 10,
            jag: 18,
            segments: 6,
            time: this.time,
            tipSpear: false
          });
        } else if (this._finisherT >= 0.34 && this._finisherT < 0.50) {
          // Gear 5 holds the crackling rubber lightning bolt like a giant golden spear aimed down at the alien!
          const ang = Math.atan2(targetY - handY, alienX - handX);
          const tailX = handX - Math.cos(ang) * 115;
          const tailY = handY - Math.sin(ang) * 115;
          const tipX = handX + Math.cos(ang) * 125;
          const tipY = handY + Math.sin(ang) * 125;
          TG.Game.Sprites.drawLightningBolt(ctx, tailX, tailY, tipX, tipY, {
            thickness: 11,
            jag: 15,
            segments: 6,
            time: this.time,
            tipSpear: true
          });
        } else if (this._finisherT >= 0.50 && this._finisherT < 0.64) {
          // HURLING the giant lightning spear diagonally down straight into the alien!
          const fly = TG.Util.clamp((this._finisherT - 0.50) / 0.11, 0, 1);
          const tipX = TG.Util.lerp(handX + 95, alienX, fly);
          const tipY = TG.Util.lerp(handY + 45, targetY, fly);
          const tailX = TG.Util.lerp(handX - 55, alienX - 185, fly);
          const tailY = TG.Util.lerp(handY - 30, targetY - 120, fly);
          TG.Game.Sprites.drawLightningBolt(ctx, tailX, tailY, tipX, tipY, {
            thickness: 13,
            jag: 16,
            segments: 6,
            time: this.time,
            tipSpear: true
          });
        }

        // Colossal impact thunderbolt pillar & electric arcs jolting the KO'd alien!
        if (this._finisherT >= 0.59 && this._finisherT <= 0.84) {
          const zapAlpha = 1 - Math.max(0, (this._finisherT - 0.66) / 0.18);
          ctx.save();
          ctx.globalAlpha = TG.Util.clamp(zapAlpha, 0, 1);
          TG.Game.Sprites.drawLightningBolt(ctx, alienX - 24, 56, alienX, streetY - 6, {
            thickness: 16,
            jag: 22,
            segments: 7,
            time: this.time,
            tipSpear: false
          });
          // Electric impact starburst ring on the street!
          TG.Game.Sprites.drawStarShape(ctx, alienX, targetY, 68, 24, this.time * 16, '#fde047', '#ffffff');
          TG.Game.Sprites.drawStarShape(ctx, alienX, targetY, 40, 16, -this.time * 12, '#38bdf8', null);
          ctx.restore();
        }
      }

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
            variant: this.characterId,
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

      // Black Nika / Link Shield status pill right below their HP bar!
      if (this.characterId === 'black_nika' || this.characterId === 'link') {
        const isLink = this.characterId === 'link';
        const ready = this._shieldCooldown <= TIMER_EPS && this._shieldBlockTimer <= TIMER_EPS;
        const active = this._shieldBlockTimer > TIMER_EPS;
        ctx.fillStyle = 'rgba(15, 23, 42, 0.82)';
        ctx.fillRect(24, 66, 300, 22);
        ctx.fillStyle = active ? '#fde047' : (ready ? (isLink ? '#7dd3fc' : '#fca5a5') : '#94a3b8');
        ctx.font = 'bold 11px monospace';
        ctx.textAlign = 'left';
        const shieldName = isLink ? 'HYLIAN SHIELD' : 'LEGENDARY SHIELD';
        const shieldTxt = active
          ? shieldName + ' UP! (BLOCKING)'
          : (ready ? '[SPACE] ' + shieldName + ': READY!' : 'SHIELD RECHARGING... ' + this._shieldCooldown.toFixed(1) + 's');
        ctx.fillText(shieldTxt, 34, 81);
      }

      // Alien HP bar (right, represents remaining letters in word!)
      const alienRemain = Math.max(0, this.word.length - this.charIndex);
      const alienRatio = this.word.length > 0 ? alienRemain / this.word.length : 0;
      ctx.fillStyle = 'rgba(15, 23, 42, 0.78)';
      ctx.fillRect(W - 324, 18, 300, 44);
      ctx.fillStyle = isBoss ? '#facc15' : '#a3e635';
      ctx.textAlign = 'right';
      ctx.fillText(isBoss ? 'GIANT ALIEN BOSS (LVL ' + this.maxLevel + ')' : 'STREET ALIEN #' + this.level, W - 34, 34);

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
