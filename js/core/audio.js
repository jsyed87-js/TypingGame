'use strict';

/**
 * @fileoverview Zero-dependency procedural Web Audio API sound effects engine.
 * Includes crisp arcade typing sounds, jumps, punches, trap hits, level fans,
 * and a distinct player KO groaning sound.
 */
(function (global) {
  const TG = global.TypingGame;

  class AudioEngine {
    constructor() {
      /** @type {AudioContext|null} */
      this._ctx = null;
      this._muted = false;
      this._volume = 0.7;
    }

    /**
     * Sync audio settings from the active profile.
     * @param {{muted: boolean, sfxVolume: number}} settings
     */
    applySettings(settings) {
      if (!settings) return;
      this._muted = Boolean(settings.muted);
      this._volume = TG.Util.clamp(
        typeof settings.sfxVolume === 'number' ? settings.sfxVolume : 0.7,
        0,
        1
      );
    }

    /**
     * Lazily create/resume AudioContext on first user interaction.
     * @returns {AudioContext|null}
     */
    unlock() {
      if (this._muted) return null;
      const AudioCtx = global.AudioContext || global.webkitAudioContext;
      if (!AudioCtx) return null;
      if (!this._ctx) {
        try {
          this._ctx = new AudioCtx();
        } catch (_err) {
          return null;
        }
      }
      if (this._ctx.state === 'suspended') {
        this._ctx.resume().catch(() => {});
      }
      return this._ctx;
    }

    /**
     * Play a single synthesized oscillator tone.
     * @param {Object} opts
     */
    _tone(opts) {
      const ctx = this.unlock();
      if (!ctx || this._muted || this._volume <= 0.001) return;

      const now = ctx.currentTime + (opts.delay || 0);
      const dur = opts.duration || 0.1;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();

      osc.type = opts.type || 'square';
      osc.frequency.setValueAtTime(opts.freq || 440, now);
      if (opts.endFreq) {
        osc.frequency.exponentialRampToValueAtTime(Math.max(30, opts.endFreq), now + dur);
      }

      const peak = (opts.gain || 0.18) * this._volume;
      gain.gain.setValueAtTime(0.0001, now);
      gain.gain.linearRampToValueAtTime(peak, now + 0.01);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + dur);

      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now);
      osc.stop(now + dur + 0.02);
    }

    /**
     * Play short filtered white-noise burst (for impacts/punches/traps).
     * @param {number} duration
     * @param {number} [gainScale=0.2]
     * @param {number} [cutoff=1200]
     */
    _noise(duration, gainScale, cutoff) {
      const ctx = this.unlock();
      if (!ctx || this._muted || this._volume <= 0.001) return;

      const sampleCount = Math.max(1, Math.floor(ctx.sampleRate * duration));
      const buffer = ctx.createBuffer(1, sampleCount, ctx.sampleRate);
      const data = buffer.getChannelData(0);
      for (let i = 0; i < sampleCount; i++) {
        data[i] = Math.random() * 2 - 1;
      }

      const src = ctx.createBufferSource();
      src.buffer = buffer;

      const filter = ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.value = cutoff || 1200;

      const gain = ctx.createGain();
      const now = ctx.currentTime;
      const peak = (gainScale || 0.2) * this._volume;
      gain.gain.setValueAtTime(peak, now);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);

      src.connect(filter);
      filter.connect(gain);
      gain.connect(ctx.destination);
      src.start(now);
    }

    playKeyHit(pitchStep) {
      const step = TG.Util.clamp(pitchStep || 0, 0, 14);
      const base = 360 * Math.pow(1.045, step);
      this._tone({ type: 'triangle', freq: base, endFreq: base * 1.18, duration: 0.075, gain: 0.16 });
    }

    playJump() {
      this._tone({ type: 'square', freq: 260, endFreq: 620, duration: 0.12, gain: 0.13 });
    }

    playStumble() {
      this._tone({ type: 'sawtooth', freq: 180, endFreq: 95, duration: 0.14, gain: 0.17 });
    }

    playPunch() {
      this._noise(0.07, 0.24, 1500);
      this._tone({ type: 'triangle', freq: 220, endFreq: 75, duration: 0.09, gain: 0.22 });
    }

    playKick() {
      this._noise(0.09, 0.26, 2200);
      this._tone({ type: 'square', freq: 310, endFreq: 95, duration: 0.11, gain: 0.18 });
    }

    playWhipSnap() {
      this._tone({ type: 'triangle', freq: 240, endFreq: 780, duration: 0.08, gain: 0.16 });
      this._noise(0.08, 0.3, 3200);
      this._tone({ type: 'square', freq: 520, endFreq: 130, duration: 0.09, delay: 0.05, gain: 0.17 });
    }

    playRocketRam() {
      this._tone({ type: 'sawtooth', freq: 190, endFreq: 540, duration: 0.22, gain: 0.15 });
      this._noise(0.16, 0.34, 950);
      this._tone({ type: 'triangle', freq: 260, endFreq: 58, duration: 0.22, delay: 0.18, gain: 0.26 });
    }

    /**
     * Gear 5 Gum-Gum Star Gun: spinning elastic wind-up + Haki lightning crackle!
     */
    playStarGunLaunch() {
      this._tone({ type: 'triangle', freq: 220, endFreq: 760, duration: 0.26, gain: 0.16 });
      this._tone({ type: 'sawtooth', freq: 340, endFreq: 980, duration: 0.2, delay: 0.08, gain: 0.11 });
      this._noise(0.16, 0.24, 2600);
    }

    /**
     * Gear 5 Gum-Gum Star Gun impact: colossal star-punch boom + sparkly cartoon star chimes!
     */
    playStarGunImpact() {
      this._noise(0.2, 0.38, 1200);
      this._tone({ type: 'triangle', freq: 320, endFreq: 52, duration: 0.28, gain: 0.3 });
      // Cartoon spinning-stars sparkle arpeggio!
      const stars = [880, 1174.66, 1396.91, 1760];
      stars.forEach((f, idx) => {
        this._tone({ type: 'triangle', freq: f, endFreq: f * 1.06, duration: 0.11, delay: 0.06 + idx * 0.045, gain: 0.14 });
      });
    }

    /**
     * Gear 5 Gum-Gum Lightning grab: sky-leaping whoosh + crackling electric grab!
     */
    playLightningGrab() {
      this._tone({ type: 'triangle', freq: 260, endFreq: 880, duration: 0.24, gain: 0.16 });
      this._noise(0.18, 0.28, 3400);
      this._tone({ type: 'sawtooth', freq: 620, endFreq: 1240, duration: 0.16, delay: 0.1, gain: 0.11 });
    }

    /**
     * Gear 5 Gum-Gum Lightning impact: colossal thunderclap boom + high-voltage electric zap!
     */
    playThunderStrike() {
      this._noise(0.36, 0.4, 950);
      this._tone({ type: 'sawtooth', freq: 210, endFreq: 42, duration: 0.38, gain: 0.28 });
      this._tone({ type: 'square', freq: 1180, endFreq: 280, duration: 0.14, delay: 0.02, gain: 0.16 });
      this._tone({ type: 'square', freq: 1420, endFreq: 340, duration: 0.12, delay: 0.1, gain: 0.13 });
    }

    /**
     * Black Nika Legendary Sword Throw: metallic blade unsheathe + blazing slash impact!
     */
    playSwordThrow() {
      this._tone({ type: 'triangle', freq: 540, endFreq: 1320, duration: 0.18, gain: 0.16 });
      this._noise(0.16, 0.28, 3600);
      this._tone({ type: 'sawtooth', freq: 380, endFreq: 140, duration: 0.2, delay: 0.12, gain: 0.16 });
    }

    /**
     * Black Nika Legendary Shield Block: crisp resonant metallic clang + barrier ring!
     */
    playShieldBlock() {
      this._tone({ type: 'triangle', freq: 784, endFreq: 523.25, duration: 0.14, gain: 0.22 });
      this._tone({ type: 'square', freq: 1046.5, endFreq: 880, duration: 0.12, delay: 0.02, gain: 0.12 });
      this._noise(0.08, 0.2, 2800);
    }

    playEnemyHit() {
      this._noise(0.11, 0.28, 900);
      this._tone({ type: 'sawtooth', freq: 150, endFreq: 55, duration: 0.15, gain: 0.22 });
    }

    playTrapHit() {
      this._noise(0.14, 0.3, 1100);
      this._tone({ type: 'sawtooth', freq: 240, endFreq: 70, duration: 0.18, gain: 0.22 });
    }

    playDodge() {
      this._tone({ type: 'triangle', freq: 420, endFreq: 740, duration: 0.09, gain: 0.15 });
    }

    playAlienDown() {
      this._tone({ type: 'sawtooth', freq: 340, endFreq: 110, duration: 0.26, gain: 0.16 });
      this._tone({ type: 'square', freq: 220, endFreq: 80, duration: 0.28, delay: 0.07, gain: 0.11 });
    }

    /**
     * Razor-sharp Three-Sword katana slash SFX for Roronoa Zoro's Oni Giri finisher!
     */
    playZoroSlash() {
      this._noise(0.18, 0.34, 3400);
      this._tone({ type: 'triangle', freq: 1450, endFreq: 520, duration: 0.14, gain: 0.22 });
      this._tone({ type: 'sawtooth', freq: 980, endFreq: 280, duration: 0.16, delay: 0.05, gain: 0.18 });
      this._tone({ type: 'sine', freq: 1850, endFreq: 860, duration: 0.14, delay: 0.10, gain: 0.16 });
    }

    /**
     * Spinning flame ignition swoosh for Sanji's Diable Jambe finisher!
     */
    playDiableIgnite() {
      this._noise(0.28, 0.24, 1500);
      this._tone({ type: 'sawtooth', freq: 210, endFreq: 680, duration: 0.28, gain: 0.18 });
      this._tone({ type: 'triangle', freq: 340, endFreq: 920, duration: 0.24, delay: 0.06, gain: 0.15 });
    }

    /**
     * Blazing fiery kick impact boom for Sanji's Concasse finisher!
     */
    playDiableImpact() {
      this._noise(0.32, 0.38, 1200);
      this._tone({ type: 'sawtooth', freq: 240, endFreq: 52, duration: 0.34, gain: 0.28 });
      this._tone({ type: 'square', freq: 420, endFreq: 90, duration: 0.22, delay: 0.04, gain: 0.18 });
    }

    /**
     * Rapid-fire DC-15 Republic blaster barrage SFX for Commander Cody's finisher!
     */
    playCodyBarrage() {
      for (let i = 0; i < 5; i++) {
        const d = i * 0.085;
        this._tone({ type: 'sawtooth', freq: 1120 - i * 45, endFreq: 240, duration: 0.08, delay: d, gain: 0.17 });
        this._tone({ type: 'square', freq: 760, endFreq: 190, duration: 0.065, delay: d + 0.015, gain: 0.10 });
      }
    }

    /**
     * Supercharged cyan plasma explosion boom for Commander Cody's barrage finale!
     */
    playCodyBlastImpact() {
      this._noise(0.32, 0.36, 1700);
      this._tone({ type: 'sawtooth', freq: 360, endFreq: 56, duration: 0.34, gain: 0.26 });
      this._tone({ type: 'triangle', freq: 620, endFreq: 110, duration: 0.24, delay: 0.05, gain: 0.18 });
    }

    /**
     * Athletic soccer ball pop & flaming volley launch for Ronaldo's Flaming Bicycle Kick!
     */
    playBicycleLaunch() {
      this._tone({ type: 'sine', freq: 190, endFreq: 420, duration: 0.16, gain: 0.22 });
      this._noise(0.22, 0.20, 1400);
      this._tone({ type: 'sawtooth', freq: 260, endFreq: 740, duration: 0.24, delay: 0.12, gain: 0.17 });
    }

    /**
     * Heroic golden Triforce shimmer for Link's Ocarina of Time Master Sword leap!
     */
    playLinkCharge() {
      const notes = [523.25, 659.25, 783.99, 1046.5];
      notes.forEach((f, idx) => {
        this._tone({ type: 'triangle', freq: f, endFreq: f * 1.04, duration: 0.14, delay: idx * 0.06, gain: 0.16 });
      });
    }

    /**
     * Dramatic Ocarina of Time Master Sword final stab impact + sacred light boom!
     */
    playLinkFinalStab() {
      this._noise(0.28, 0.36, 2600);
      this._tone({ type: 'sawtooth', freq: 880, endFreq: 140, duration: 0.30, gain: 0.25 });
      this._tone({ type: 'triangle', freq: 1318.5, endFreq: 659.25, duration: 0.32, delay: 0.04, gain: 0.20 });
    }

    /**
     * Hilarious cartoon zip-whoosh when tiny Lil Timmy yeets his giant iPad!
     */
    playIpadThrow() {
      this._tone({ type: 'sine', freq: 280, endFreq: 980, duration: 0.22, gain: 0.18 });
      this._noise(0.16, 0.16, 2000);
    }

    /**
     * Cartoon glass-crack + tablet bonk when Lil Timmy's iPad smashes the alien!
     */
    playIpadSmash() {
      this._noise(0.26, 0.38, 3800);
      this._tone({ type: 'square', freq: 520, endFreq: 120, duration: 0.18, gain: 0.24 });
      this._tone({ type: 'triangle', freq: 1650, endFreq: 920, duration: 0.12, delay: 0.03, gain: 0.18 });
      this._tone({ type: 'triangle', freq: 2100, endFreq: 1180, duration: 0.12, delay: 0.07, gain: 0.14 });
    }

    /**
     * Snappy 3D dodge roll / dash swoosh for Game 6: 3D Boss Arena!
     */
    playDodgeRoll() {
      this._noise(0.14, 0.22, 2200);
      this._tone({ type: 'sine', freq: 420, endFreq: 880, duration: 0.14, gain: 0.16 });
    }

    /**
     * Ominous 3D boss attack telegraph alert chime!
     */
    playBossAlert() {
      this._tone({ type: 'sawtooth', freq: 240, endFreq: 180, duration: 0.16, gain: 0.15 });
      this._tone({ type: 'square', freq: 480, endFreq: 360, duration: 0.14, delay: 0.08, gain: 0.12 });
    }

    /**
     * Crisp arcade twin-plasma laser zap for Space Starfighter!
     */
    playLaser(pitchStep) {
      const boost = Math.pow(1.03, TG.Util.clamp(pitchStep || 0, 0, 12));
      this._tone({ type: 'sawtooth', freq: 920 * boost, endFreq: 260, duration: 0.085, gain: 0.15 });
      this._tone({ type: 'square', freq: 620 * boost, endFreq: 180, duration: 0.07, delay: 0.015, gain: 0.09 });
    }

    /**
     * Punchy 16-bit alien starship explosion!
     */
    playShipExplosion(isBoss) {
      this._noise(isBoss ? 0.42 : 0.22, isBoss ? 0.36 : 0.28, isBoss ? 850 : 1250);
      this._tone({ type: 'sawtooth', freq: isBoss ? 220 : 280, endFreq: 48, duration: isBoss ? 0.42 : 0.24, gain: 0.24 });
      this._tone({ type: 'triangle', freq: 150, endFreq: 42, duration: 0.28, delay: 0.08, gain: 0.2 });
    }

    /**
     * Starfighter shield damage impact sound.
     */
    playShieldHit() {
      this._noise(0.14, 0.28, 1600);
      this._tone({ type: 'sawtooth', freq: 310, endFreq: 115, duration: 0.18, gain: 0.22 });
      this._tone({ type: 'square', freq: 190, endFreq: 95, duration: 0.16, delay: 0.06, gain: 0.14 });
    }

    /**
     * Dramatic retro Space Starfighter KO alarm + power-down explosion!
     */
    playSpaceKO() {
      this._noise(0.35, 0.34, 950);
      this._tone({ type: 'sawtooth', freq: 440, endFreq: 110, duration: 0.35, gain: 0.22 });
      this._tone({ type: 'square', freq: 311, endFreq: 75, duration: 0.4, delay: 0.18, gain: 0.18 });
    }

    /**
     * Swirling neon portal warp chime when hero transforms into a Geometry Dash Cube!
     */
    playPortalWarp() {
      this._tone({ type: 'sine', freq: 320, endFreq: 960, duration: 0.24, gain: 0.16 });
      this._tone({ type: 'triangle', freq: 480, endFreq: 1280, duration: 0.22, delay: 0.06, gain: 0.14 });
    }

    /**
     * Snappy neon cube jump pop for Typing Geometry Dash!
     */
    playDashJump(pitchStep) {
      const boost = Math.pow(1.03, TG.Util.clamp(pitchStep || 0, 0, 12));
      this._tone({ type: 'square', freq: 340 * boost, endFreq: 720 * boost, duration: 0.095, gain: 0.14 });
    }

    /**
     * Iconic punchy Geometry Dash cube shatter crash SFX!
     */
    playCubeShatter() {
      this._noise(0.24, 0.36, 1800);
      this._tone({ type: 'sawtooth', freq: 240, endFreq: 62, duration: 0.26, gain: 0.24 });
      this._tone({ type: 'square', freq: 165, endFreq: 48, duration: 0.24, delay: 0.06, gain: 0.16 });
    }

    /**
     * Menacing bass rumble + sinister retro laugh synth when Black Nika freezes Godly mode!
     */
    playBlackNikaLaugh() {
      this._noise(0.32, 0.26, 600);
      this._tone({ type: 'sawtooth', freq: 110, endFreq: 55, duration: 0.45, gain: 0.26 });
      const laugh = [260, 220, 250, 190, 230, 150];
      laugh.forEach((f, idx) => {
        this._tone({ type: 'sawtooth', freq: f, endFreq: f * 0.82, duration: 0.12, delay: 0.18 + idx * 0.14, gain: 0.16 });
      });
    }

    /**
     * Playful classic retro arcade "wah-wah-waaaah" KO jingle for Pyramid Dungeon Crawl!
     */
    playDungeonKO() {
      const notes = [
        { freq: 392.0, endFreq: 380.0, delay: 0.0, dur: 0.16 },   // G4
        { freq: 369.99, endFreq: 358.0, delay: 0.17, dur: 0.16 }, // F#4
        { freq: 349.23, endFreq: 338.0, delay: 0.34, dur: 0.16 }, // F4
        { freq: 329.63, endFreq: 255.0, delay: 0.51, dur: 0.42 }  // E4 slide down!
      ];
      notes.forEach((n) => {
        this._tone({ type: 'triangle', freq: n.freq, endFreq: n.endFreq, delay: n.delay, duration: n.dur, gain: 0.22 });
        this._tone({ type: 'square', freq: n.freq * 0.5, endFreq: n.endFreq * 0.5, delay: n.delay, duration: n.dur, gain: 0.07 });
      });
    }

    /**
     * Dramatic lava sizzle + classic retro downward KO chime for Volcano Platformer!
     */
    playLavaKO() {
      this._noise(0.28, 0.22, 1800);
      this._tone({ type: 'triangle', freq: 440, endFreq: 196, duration: 0.22, delay: 0.05, gain: 0.18 });
      this._tone({ type: 'square', freq: 330, endFreq: 146, duration: 0.34, delay: 0.22, gain: 0.14 });
    }

    /**
     * Crisp retro arcade Fighter KO: punchy "OOF!" knockdown thud + comical dizzy fall slide.
     */
    playPlayerGroan() {
      this._noise(0.14, 0.26, 750);
      this._tone({ type: 'triangle', freq: 290, endFreq: 145, duration: 0.18, delay: 0.0, gain: 0.24 });
      this._tone({ type: 'sine', freq: 520, endFreq: 185, duration: 0.45, delay: 0.14, gain: 0.18 });
      this._tone({ type: 'triangle', freq: 130, endFreq: 68, duration: 0.14, delay: 0.52, gain: 0.2 });
    }

    playLevelClear() {
      const notes = [440, 554.37, 659.25, 880];
      notes.forEach((f, idx) => {
        this._tone({ type: 'square', freq: f, duration: 0.12, delay: idx * 0.075, gain: 0.13 });
      });
    }

    playRetypeAlert() {
      this._tone({ type: 'square', freq: 620, duration: 0.08, delay: 0, gain: 0.14 });
      this._tone({ type: 'square', freq: 840, duration: 0.12, delay: 0.09, gain: 0.14 });
    }

    playVictory() {
      const melody = [523.25, 659.25, 783.99, 1046.5, 783.99, 1046.5];
      const delays = [0, 0.09, 0.18, 0.28, 0.42, 0.52];
      const durs = [0.09, 0.09, 0.09, 0.14, 0.09, 0.28];
      melody.forEach((f, i) => {
        this._tone({ type: 'square', freq: f, duration: durs[i], delay: delays[i], gain: 0.14 });
      });
    }

    playClick() {
      this._tone({ type: 'triangle', freq: 520, endFreq: 660, duration: 0.05, gain: 0.12 });
    }

    playCarouselSpin() {
      this._tone({ type: 'triangle', freq: 320, endFreq: 540, duration: 0.09, gain: 0.13 });
    }

    playIconEasterEgg(comboCount) {
      const boost = Math.pow(1.06, Math.min(comboCount || 0, 8));
      const notes = [523.25, 659.25, 783.99, 1046.5];
      notes.forEach((f, idx) => {
        this._tone({ type: 'triangle', freq: f * boost, duration: 0.085, delay: idx * 0.045, gain: 0.15 });
      });
    }
  }

  TG.Core.AudioEngine = AudioEngine;
  TG.Core.audio = new AudioEngine();
})(window);
