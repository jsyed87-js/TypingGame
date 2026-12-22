'use strict';

/**
 * @fileoverview 100% offline procedural 16-bit Web Audio chiptune music engine.
 * Contains 9 original tracks (3 per game) playable both in the integrated Music Studio
 * and automatically during gameplay.
 */
(function (global) {
  const TG = global.TypingGame;

  /**
   * Convert MIDI note number to frequency in Hz.
   * @param {number} midi
   * @returns {number}
   */
  function midiToFreq(midi) {
    return 440 * Math.pow(2, (midi - 69) / 12);
  }

  /**
   * 12 original 16-bit chiptune tracks (3 for Main Menu + 3 per game).
   */
  const CATALOG = [
    {
      gameId: 'menu',
      gameTitle: 'Main Menu',
      themeClass: 'theme-menu',
      tracks: [
        {
          id: 'M1',
          name: 'Arcade Lobby',
          vibe: 'Cheerful, welcoming 16-bit arcade hub groove!',
          bpm: 124,
          leadWave: 'square',
          bassWave: 'triangle',
          lead: [72,0,76,0, 79,0,76,72, 74,0,77,0, 79,0,74,0, 76,0,79,84, 81,0,79,76, 74,76,79,74, 72,0,0,0],
          bass: [48,0,55,0, 48,0,55,0, 50,0,57,0, 55,0,50,0, 48,0,52,0, 53,0,57,0, 55,0,50,55, 48,0,55,48],
          drums: [1,0,3,0, 2,0,3,0, 1,0,3,0, 2,0,3,1, 1,0,3,0, 2,0,3,0, 1,0,2,0, 1,0,3,0]
        },
        {
          id: 'M2',
          name: 'Starlight Lounge',
          vibe: 'Chill cosmic arcade theme with soft glowing chimes.',
          bpm: 108,
          leadWave: 'sine',
          bassWave: 'triangle',
          lead: [76,0,79,83, 81,0,76,0, 74,0,79,81, 79,0,74,0, 72,0,76,79, 81,0,83,79, 76,0,74,71, 72,0,0,0],
          bass: [48,0,0,55, 45,0,0,52, 43,0,0,50, 43,0,50,0, 48,0,0,52, 41,0,0,48, 43,0,47,0, 48,0,0,0],
          drums: [1,0,0,3, 0,0,3,0, 1,0,0,3, 2,0,3,0, 1,0,0,3, 0,0,3,0, 1,0,2,0, 1,0,3,0]
        },
        {
          id: 'M3',
          name: 'Hero Select',
          vibe: 'Bold, adventurous retro hero-picker fanfare!',
          bpm: 136,
          leadWave: 'triangle',
          bassWave: 'square',
          lead: [67,72,76,0, 79,0,76,79, 81,0,79,76, 74,0,0,0, 69,74,77,0, 81,0,79,77, 76,74,72,74, 72,0,0,0],
          bass: [48,48,55,48, 48,48,55,48, 45,45,52,45, 43,43,50,43, 41,41,48,41, 41,41,48,41, 43,43,50,43, 48,48,55,48],
          drums: [1,0,3,1, 2,0,3,0, 1,0,3,1, 2,0,2,0, 1,0,3,1, 2,0,3,0, 1,1,2,0, 1,2,3,0]
        }
      ]
    },
    {
      gameId: 'platformer',
      gameTitle: 'Volcano Platformer',
      themeClass: 'theme-volcano',
      tracks: [
        {
          id: 'V1',
          name: 'Magma Rush',
          vibe: 'Fast, heroic 16-bit arcade platformer anthem.',
          bpm: 152,
          leadWave: 'square',
          bassWave: 'triangle',
          lead: [64,0,67,69, 71,0,69,67, 64,67,71,76, 74,0,71,0, 72,0,71,69, 67,0,64,62, 64,67,69,71, 64,0,0,0],
          bass: [40,40,52,40, 43,43,55,43, 45,45,57,45, 47,47,59,47, 48,48,60,48, 43,43,55,43, 45,45,47,47, 40,40,52,40],
          drums: [1,0,3,0, 2,0,3,1, 1,0,3,0, 2,0,3,2, 1,0,3,0, 2,0,3,1, 1,1,2,0, 2,3,2,0]
        },
        {
          id: 'V2',
          name: 'Lava Climb',
          vibe: 'Intense, urgent rising-lava chase in minor key.',
          bpm: 162,
          leadWave: 'sawtooth',
          bassWave: 'square',
          lead: [69,72,76,72, 74,71,69,0, 69,72,77,76, 74,0,72,71, 69,0,64,68, 69,72,76,79, 81,79,76,74, 76,0,0,0],
          bass: [45,0,45,45, 43,0,43,43, 41,0,41,41, 40,0,40,44, 45,0,45,45, 48,0,48,48, 41,0,43,0, 40,40,44,44],
          drums: [1,3,1,3, 2,3,1,3, 1,3,1,3, 2,3,2,3, 1,3,1,3, 2,3,1,3, 1,1,2,1, 2,2,2,3]
        },
        {
          id: 'V3',
          name: 'Retro Adventure',
          vibe: 'Upbeat, bouncy classic retro platformer groove!',
          bpm: 138,
          leadWave: 'square',
          bassWave: 'triangle',
          lead: [72,0,76,0, 79,0,76,72, 74,77,81,77, 79,0,0,0, 76,79,84,0, 81,79,76,74, 72,74,76,79, 72,0,0,0],
          bass: [48,0,55,0, 48,0,55,0, 50,0,57,0, 55,0,50,0, 48,0,52,0, 53,0,57,0, 55,0,50,55, 48,0,55,48],
          drums: [1,0,3,0, 2,0,3,0, 1,0,3,1, 2,0,3,0, 1,0,3,0, 2,0,3,0, 1,0,2,0, 1,2,3,0]
        }
      ]
    },
    {
      gameId: 'dungeon',
      gameTitle: 'Pyramid Dungeon',
      themeClass: 'theme-pyramid',
      tracks: [
        {
          id: 'P1',
          name: "Pharaoh's Tomb",
          vibe: 'Mysterious Egyptian pyramid scale + drum beat.',
          bpm: 126,
          leadWave: 'triangle',
          bassWave: 'sawtooth',
          lead: [64,0,65,68, 69,0,68,65, 64,0,68,71, 72,71,68,0, 76,0,72,71, 69,68,65,64, 65,68,69,68, 64,0,0,0],
          bass: [40,0,40,47, 40,0,41,40, 40,0,40,47, 45,0,44,40, 40,0,40,47, 41,0,40,0, 41,0,44,0, 40,0,40,0],
          drums: [1,0,0,1, 2,0,1,0, 1,0,3,1, 2,0,3,0, 1,0,0,1, 2,0,1,1, 1,0,2,0, 1,2,1,0]
        },
        {
          id: 'P2',
          name: 'Trap Runner',
          vibe: 'Fast-paced pyramid trap-dodging chase!',
          bpm: 150,
          leadWave: 'square',
          bassWave: 'triangle',
          lead: [62,65,69,0, 70,69,65,62, 61,64,69,73, 74,0,69,0, 74,77,76,74, 70,69,65,62, 64,65,69,73, 74,0,0,0],
          bass: [38,38,45,38, 46,46,53,46, 45,45,52,45, 38,38,45,38, 46,46,48,48, 50,50,45,45, 43,43,45,45, 38,38,45,38],
          drums: [1,3,1,3, 2,3,1,0, 1,3,1,3, 2,3,2,0, 1,3,1,3, 2,3,1,3, 1,2,1,2, 2,2,1,0]
        },
        {
          id: 'P3',
          name: 'Golden Crypt',
          vibe: 'Sneaky treasure-hunter groove with chimes.',
          bpm: 118,
          leadWave: 'sine',
          bassWave: 'triangle',
          lead: [76,71,68,71, 77,72,69,72, 76,71,68,64, 65,68,71,0, 80,76,71,76, 81,77,72,77, 76,72,71,68, 64,0,0,0],
          bass: [40,0,0,47, 41,0,0,48, 40,0,44,47, 41,0,40,0, 40,0,0,47, 45,0,0,52, 44,0,47,0, 40,0,0,0],
          drums: [1,0,3,0, 0,0,3,0, 1,0,3,0, 2,0,3,0, 1,0,3,0, 0,1,3,0, 1,0,2,3, 1,0,3,0]
        }
      ]
    },
    {
      gameId: 'fighter',
      gameTitle: 'Street Alien Fighter',
      themeClass: 'theme-fighter',
      tracks: [
        {
          id: 'F1',
          name: 'Midnight Street Brawl',
          vibe: 'High-energy 90s arcade street-fighter synth-rock!',
          bpm: 158,
          leadWave: 'sawtooth',
          bassWave: 'sawtooth',
          lead: [64,0,64,67, 69,0,67,64, 62,0,64,0, 59,0,62,64, 64,0,67,71, 72,0,71,69, 67,69,71,74, 76,0,0,0],
          bass: [40,40,40,43, 45,45,43,40, 38,38,40,40, 35,35,38,40, 40,40,43,43, 48,48,47,45, 43,43,47,47, 40,40,52,40],
          drums: [1,0,3,1, 2,0,3,0, 1,1,3,0, 2,0,3,2, 1,0,3,1, 2,0,3,0, 1,1,2,1, 2,2,2,0]
        },
        {
          id: 'F2',
          name: 'Cosmic Invaders',
          vibe: 'Electric retro sci-fi alien laser synthwave!',
          bpm: 146,
          leadWave: 'square',
          bassWave: 'sawtooth',
          lead: [72,75,79,84, 79,75,72,79, 70,74,77,82, 77,74,70,77, 68,72,75,80, 75,72,68,75, 67,71,74,79, 84,0,79,0],
          bass: [36,48,36,48, 36,48,36,48, 34,46,34,46, 34,46,34,46, 32,44,32,44, 32,44,32,44, 31,43,31,43, 36,48,36,48],
          drums: [1,3,3,3, 2,3,1,3, 1,3,3,3, 2,3,2,3, 1,3,3,3, 2,3,1,3, 1,3,2,3, 2,2,3,3]
        },
        {
          id: 'F3',
          name: 'Boss Knockdown',
          vibe: 'Heavy epic showdown for the Giant Alien Boss!',
          bpm: 166,
          leadWave: 'sawtooth',
          bassWave: 'square',
          lead: [62,0,62,65, 68,0,65,62, 69,0,68,65, 62,0,61,0, 74,0,74,77, 80,0,77,74, 81,79,77,74, 73,0,74,0],
          bass: [38,38,38,41, 44,44,41,38, 45,45,44,41, 38,38,37,37, 38,38,38,41, 44,44,41,38, 45,45,43,41, 37,37,38,38],
          drums: [1,1,3,1, 2,0,1,1, 1,1,3,1, 2,2,1,2, 1,1,3,1, 2,0,1,1, 1,2,1,2, 2,2,2,2]
        }
      ]
    },
    {
      gameId: 'shooter',
      gameTitle: 'Space Starfighter',
      themeClass: 'theme-shooter',
      tracks: [
        {
          id: 'S1',
          name: 'Starlight Squadron',
          vibe: 'Heroic 16-bit space-shooter laser anthem!',
          bpm: 154,
          leadWave: 'square',
          bassWave: 'sawtooth',
          lead: [69,0,72,76, 81,0,79,76, 74,0,76,79, 76,0,72,0, 69,72,76,81, 84,0,81,79, 76,79,81,76, 81,0,0,0],
          bass: [45,45,57,45, 45,45,57,45, 43,43,55,43, 40,40,52,40, 41,41,53,41, 43,43,55,43, 45,45,48,48, 45,45,57,45],
          drums: [1,0,3,1, 2,0,3,0, 1,0,3,1, 2,0,3,2, 1,0,3,1, 2,0,3,0, 1,1,2,0, 2,2,3,0]
        },
        {
          id: 'S2',
          name: 'Hyperdrive Laser',
          vibe: 'Turbo synth-arpeggio warp speed dogfight!',
          bpm: 164,
          leadWave: 'sawtooth',
          bassWave: 'square',
          lead: [72,76,79,84, 79,76,72,76, 74,77,81,86, 81,77,74,77, 71,74,79,83, 79,74,71,74, 72,76,79,84, 88,0,84,0],
          bass: [48,48,36,48, 48,48,36,48, 50,50,38,50, 50,50,38,50, 47,47,35,47, 47,47,35,47, 48,48,43,43, 48,36,48,36],
          drums: [1,3,1,3, 2,3,1,3, 1,3,1,3, 2,3,2,3, 1,3,1,3, 2,3,1,3, 1,1,2,1, 2,2,2,3]
        },
        {
          id: 'S3',
          name: 'Mothership Showdown',
          vibe: 'Dramatic cosmic boss battle against the Alien Mothership!',
          bpm: 160,
          leadWave: 'sawtooth',
          bassWave: 'sawtooth',
          lead: [64,0,67,69, 70,0,69,67, 64,0,67,71, 76,0,75,0, 76,0,79,76, 74,71,69,67, 69,71,74,76, 76,0,0,0],
          bass: [40,40,40,43, 46,46,45,43, 40,40,43,47, 40,40,39,39, 40,40,43,43, 47,47,45,43, 45,45,47,47, 40,40,52,40],
          drums: [1,1,3,1, 2,0,3,1, 1,1,3,1, 2,2,1,2, 1,1,3,1, 2,0,3,1, 1,2,1,2, 2,2,2,2]
        }
      ]
    },
    {
      gameId: 'dash',
      gameTitle: 'Geometry Dash',
      themeClass: 'theme-dash',
      tracks: [
        {
          id: 'D1',
          name: 'Stereo Neon',
          vibe: 'Bouncy electric 16-bit cube-jumping rhythm anthem!',
          bpm: 162,
          leadWave: 'square',
          bassWave: 'sawtooth',
          lead: [72,0,76,0, 79,76,72,79, 74,0,77,0, 81,77,74,81, 76,0,79,0, 84,79,76,84, 79,81,83,84, 84,0,79,0],
          bass: [48,36,48,36, 48,36,48,36, 50,38,50,38, 50,38,50,38, 52,40,52,40, 52,40,52,40, 43,55,43,55, 48,36,48,36],
          drums: [1,3,1,3, 2,3,1,3, 1,3,1,3, 2,3,1,3, 1,3,1,3, 2,3,1,3, 1,1,2,1, 2,2,3,3]
        },
        {
          id: 'D2',
          name: 'Polygon Rush',
          vibe: 'Fast-paced neon synth-drop dash through glowing portals!',
          bpm: 170,
          leadWave: 'sawtooth',
          bassWave: 'square',
          lead: [69,72,76,72, 81,76,72,76, 67,71,74,71, 79,74,71,74, 65,69,72,69, 77,72,69,72, 64,68,71,76, 81,0,76,0],
          bass: [45,45,33,45, 45,45,33,45, 43,43,31,43, 43,43,31,43, 41,41,29,41, 41,41,29,41, 40,40,44,44, 45,33,45,33],
          drums: [1,3,2,3, 1,3,2,3, 1,3,2,3, 1,3,2,2, 1,3,2,3, 1,3,2,3, 1,1,2,1, 2,2,2,3]
        },
        {
          id: 'D3',
          name: 'Demon Portal',
          vibe: 'Intense rapid-fire electro bass for Ultra 1-hit mode!',
          bpm: 176,
          leadWave: 'sawtooth',
          bassWave: 'sawtooth',
          lead: [64,67,71,76, 75,71,67,71, 64,67,72,76, 79,76,72,76, 64,69,72,76, 81,79,76,74, 71,74,76,79, 83,0,76,0],
          bass: [40,40,52,40, 39,39,51,39, 40,40,52,40, 43,43,55,43, 45,45,57,45, 41,41,53,41, 47,47,59,47, 40,52,40,52],
          drums: [1,1,3,1, 2,3,1,3, 1,1,3,1, 2,2,1,3, 1,1,3,1, 2,3,1,3, 1,2,1,2, 2,2,2,2]
        }
      ]
    },
    {
      gameId: 'boss3d',
      gameTitle: '3D Boss Arena',
      themeClass: 'theme-boss3d',
      tracks: [
        {
          id: 'B1',
          name: 'Omega Colosseum',
          vibe: 'Colossal 3D boss showdown with dramatic synth brass & pounding bass!',
          bpm: 158,
          leadWave: 'sawtooth',
          bassWave: 'square',
          lead: [64,0,67,71, 76,0,75,71, 72,0,76,79, 83,0,79,76, 74,0,77,81, 83,0,79,76, 75,71,75,79, 76,0,0,0],
          bass: [40,40,52,40, 40,40,52,40, 48,48,60,48, 43,43,55,43, 45,45,57,45, 41,41,53,41, 47,47,59,47, 40,40,52,40],
          drums: [1,3,1,3, 2,3,1,3, 1,3,1,3, 2,3,2,3, 1,3,1,3, 2,3,1,3, 1,1,2,1, 2,2,2,3]
        },
        {
          id: 'B2',
          name: 'Hyperdimension Clash',
          vibe: 'Blistering cyber-3D boss battle synth arpeggios!',
          bpm: 168,
          leadWave: 'square',
          bassWave: 'sawtooth',
          lead: [69,72,76,81, 79,76,72,76, 68,71,76,80, 79,76,71,76, 69,72,77,81, 84,81,77,72, 76,79,83,88, 81,0,0,0],
          bass: [45,33,45,33, 45,33,45,33, 44,32,44,32, 44,32,44,32, 41,29,41,29, 41,29,41,29, 40,40,44,44, 45,33,45,33],
          drums: [1,1,3,1, 2,3,1,3, 1,1,3,1, 2,3,2,3, 1,1,3,1, 2,3,1,3, 1,2,1,2, 2,2,2,3]
        },
        {
          id: 'B3',
          name: 'Final Titan',
          vibe: 'Heroic final-phase boss orchestra in 16-bit overdrive!',
          bpm: 174,
          leadWave: 'sawtooth',
          bassWave: 'sawtooth',
          lead: [62,65,69,74, 77,74,69,74, 60,64,67,72, 76,72,67,72, 58,62,65,70, 74,70,65,70, 69,73,76,81, 86,0,74,0],
          bass: [38,38,50,38, 38,38,50,38, 36,36,48,36, 36,36,48,36, 34,34,46,34, 34,34,46,34, 45,45,57,45, 38,50,38,50],
          drums: [1,3,2,3, 1,3,2,3, 1,3,2,3, 1,2,2,3, 1,3,2,3, 1,3,2,3, 1,1,2,1, 2,2,2,2]
        }
      ]
    }
  ];

  const DEFAULT_PICKS = {
    menu: 'M1',
    platformer: 'V1',
    dungeon: 'P1',
    fighter: 'F1',
    shooter: 'S1',
    dash: 'D1',
    boss3d: 'B1'
  };

  /** @type {Object<string, Object>} */
  const TRACK_BY_ID = Object.create(null);
  for (let g = 0; g < CATALOG.length; g++) {
    const group = CATALOG[g];
    for (let t = 0; t < group.tracks.length; t++) {
      TRACK_BY_ID[group.tracks[t].id] = group.tracks[t];
    }
  }

  class MusicPlayer {
    constructor() {
      this._timerId = null;
      this._currentTrack = null;
      this._stepIdx = 0;
      this._muted = false;
      this._musicEnabled = true;
      this._musicVolume = 0.5;
      this._isPreview = false;
      this._windowInactive = false;
      this._resumeTrackId = null;
      this._bars = new Array(16).fill(4);
    }

    /**
     * Sync mute, enabled, and volume settings from active profile.
     * @param {{muted?: boolean, musicEnabled?: boolean, musicVolume?: number}} settings
     */
    applySettings(settings) {
      if (!settings) return;
      this._muted = Boolean(settings.muted);
      this._musicEnabled = typeof settings.musicEnabled === 'boolean' ? settings.musicEnabled : true;
      this._musicVolume = TG.Util.clamp(
        typeof settings.musicVolume === 'number' && Number.isFinite(settings.musicVolume)
          ? settings.musicVolume
          : 0.5,
        0,
        1
      );
      if ((this._muted || (!this._musicEnabled && !this._isPreview)) && this._timerId) {
        this.stop();
      }
    }

    getTrackById(id) {
      return TRACK_BY_ID[id] || null;
    }

    getCurrentTrack() {
      return this._currentTrack;
    }

    isPlaying() {
      return Boolean(this._timerId && this._currentTrack);
    }

    getVisualizerBars() {
      return this._bars;
    }

    /**
     * Start looping a track by ID.
     * @param {string} trackId
     * @param {boolean} [isPreview=false] Preview bypasses musicEnabled=false so users can still audition
     */
    playTrack(trackId, isPreview) {
      const track = TRACK_BY_ID[trackId];
      if (!track) return false;
      if (this._muted || this._windowInactive) return false;
      if (!isPreview && !this._musicEnabled) return false;

      // Never restart or glitch if this exact track is already playing cleanly!
      if (this._timerId && this._currentTrack && this._currentTrack.id === track.id && this._isPreview === Boolean(isPreview)) {
        return true;
      }

      this.stop();
      this._isPreview = Boolean(isPreview);
      this._currentTrack = track;
      this._stepIdx = 0;

      const stepMs = (60 / track.bpm / 2) * 1000;
      const tick = () => {
        if (!this._currentTrack || this._muted || this._windowInactive) return;
        const ctx = TG.Core.audio.unlock();
        // CRITICAL: Never queue notes or advance stepIdx while browser AudioContext is suspended!
        if (!ctx || ctx.state !== 'running') return;

        const i = this._stepIdx % this._currentTrack.lead.length;
        const leadMidi = this._currentTrack.lead[i];
        const bassMidi = this._currentTrack.bass[i];
        const drum = this._currentTrack.drums[i];
        const durSec = (stepMs / 1000) * 0.86;
        const volScale = this._musicVolume * (this._isPreview ? 1.0 : 0.72);

        if (leadMidi > 0) this._note(ctx, midiToFreq(leadMidi), durSec, this._currentTrack.leadWave, 0.13 * volScale);
        if (bassMidi > 0) this._note(ctx, midiToFreq(bassMidi), durSec * 0.94, this._currentTrack.bassWave, 0.14 * volScale);
        if (drum > 0) this._drum(ctx, drum, volScale);

        for (let b = 0; b < this._bars.length; b++) {
          const boost = (leadMidi > 0 && b % 3 === i % 3) ? 32 : (drum === 1 && b < 4 ? 36 : 9 + Math.random() * 14);
          this._bars[b] = Math.min(40, boost);
        }
        this._stepIdx += 1;
      };

      tick();
      this._timerId = setInterval(tick, stepMs);
      return true;
    }

    /**
     * Start the player's chosen background track for a given game.
     * @param {'platformer'|'dungeon'|'fighter'} gameId
     * @param {Object<string, string>} selectedMusic
     */
    playForGame(gameId, selectedMusic) {
      const trackId = (selectedMusic && selectedMusic[gameId]) || DEFAULT_PICKS[gameId];
      return this.playTrack(trackId, false);
    }

    stop() {
      if (this._timerId) {
        clearInterval(this._timerId);
        this._timerId = null;
      }
      this._currentTrack = null;
      this._isPreview = false;
    }

    /**
     * Silence all background music immediately when the player switches browser tabs
     * or focuses another app, and optionally remember a non-preview track to resume on return.
     * @param {boolean} inactive
     * @param {boolean} [allowAutoResume=true]
     */
    setWindowInactive(inactive, allowAutoResume) {
      const nextState = Boolean(inactive);
      if (nextState) {
        // Guard against back-to-back blur + visibilitychange events wiping _resumeTrackId!
        if (!this._windowInactive) {
          const shouldRemember = allowAutoResume !== false && this._currentTrack && !this._isPreview;
          this._resumeTrackId = shouldRemember ? this._currentTrack.id : null;
        }
        this._windowInactive = true;
        this.stop();
        return;
      }

      this._windowInactive = false;
      if (this._resumeTrackId) {
        const toResume = this._resumeTrackId;
        this._resumeTrackId = null;
        if (!this._muted && this._musicEnabled) {
          this.playTrack(toResume, false);
        }
      }
    }

    _note(ctx, freq, dur, wave, peakGain) {
      if (peakGain <= 0.0005) return;
      const now = ctx.currentTime;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = wave;
      osc.frequency.setValueAtTime(freq, now);
      gain.gain.setValueAtTime(0.0001, now);
      gain.gain.linearRampToValueAtTime(peakGain, now + 0.01);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + dur);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now);
      osc.stop(now + dur + 0.02);
    }

    _drum(ctx, kind, volScale) {
      if (volScale <= 0.001) return;
      const now = ctx.currentTime;
      if (kind === 1) {
        const osc = ctx.createOscillator();
        const g = ctx.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(140, now);
        osc.frequency.exponentialRampToValueAtTime(38, now + 0.09);
        g.gain.setValueAtTime(0.24 * volScale, now);
        g.gain.exponentialRampToValueAtTime(0.0001, now + 0.1);
        osc.connect(g);
        g.connect(ctx.destination);
        osc.start(now);
        osc.stop(now + 0.11);
      } else if (kind === 2 || kind === 3) {
        const dur = kind === 2 ? 0.085 : 0.032;
        const len = Math.max(1, Math.floor(ctx.sampleRate * dur));
        const buf = ctx.createBuffer(1, len, ctx.sampleRate);
        const data = buf.getChannelData(0);
        for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
        const src = ctx.createBufferSource();
        src.buffer = buf;
        const filt = ctx.createBiquadFilter();
        filt.type = kind === 2 ? 'bandpass' : 'highpass';
        filt.frequency.value = kind === 2 ? 1600 : 6000;
        const g = ctx.createGain();
        g.gain.setValueAtTime((kind === 2 ? 0.15 : 0.06) * volScale, now);
        g.gain.exponentialRampToValueAtTime(0.0001, now + dur);
        src.connect(filt);
        filt.connect(g);
        g.connect(ctx.destination);
        src.start(now);
      }
    }
  }

  MusicPlayer.CATALOG = CATALOG;
  MusicPlayer.DEFAULT_PICKS = DEFAULT_PICKS;
  MusicPlayer.TRACK_BY_ID = TRACK_BY_ID;

  TG.Core.MusicPlayer = MusicPlayer;
  TG.Core.music = new MusicPlayer();
})(window);
