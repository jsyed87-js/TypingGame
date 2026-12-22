'use strict';

/**
 * @fileoverview Multi-profile versioned localStorage persistence with corruption
 * recovery, in-memory fallback, run logs, achievements, and JSON export/import.
 */
(function (global) {
  const TG = global.TypingGame;
  const { assertType } = TG.Core.Contracts;

  const STORAGE_KEY = 'sanans_typing_game_save_v1';
  const MAX_LOGS_PER_PROFILE = 80;

  /**
   * @typedef {Object} RunLogEntry
   * @property {string} id
   * @property {string} timestamp
   * @property {'platformer'|'dungeon'|'fighter'} gameId
   * @property {'easy'|'hard'|'ultra'} difficulty
   * @property {'sir_harrington'|'ninja'|'sanan'|'luffy'|'luffy_g5'} characterId
   * @property {boolean} victory
   * @property {number} levelReached
   * @property {number} maxLevel
   * @property {number} wpm
   * @property {number} accuracy
   * @property {number} wordsCompleted
   * @property {number} durationSec
   */

  /**
   * @typedef {Object} ProfileSettings
   * @property {boolean} muted
   * @property {number} sfxVolume
   * @property {boolean} musicEnabled
   * @property {number} musicVolume
   * @property {boolean} showKeyboardHint
   * @property {boolean} reducedMotion
   * @property {string} seasonTheme
   */

  /**
   * @typedef {Object} PlayerProfile
   * @property {string} id
   * @property {string} name
   * @property {string} createdAt
   * @property {'sir_harrington'|'ninja'|'sanan'|'luffy'|'luffy_g5'} selectedCharacter
   * @property {{menu: string, platformer: string, dungeon: string, fighter: string}} selectedMusic
   * @property {ProfileSettings} settings
   * @property {Object<string, {bestLevel: number, clears: number, bestWpm: number}>} bestByMode
   * @property {string[]} achievements
   * @property {RunLogEntry[]} logs
   * @property {{totalRuns: number, totalWords: number, totalCorrectKeys: number, totalKeys: number, bestWpm: number}} lifetime
   */

  /**
   * @typedef {Object} SaveData
   * @property {number} schemaVersion
   * @property {string} appVersion
   * @property {string|null} activeProfileId
   * @property {PlayerProfile[]} profiles
   */

  const VALID_CHARACTERS = ['sir_harrington', 'ninja', 'sanan', 'luffy', 'luffy_g5', 'black_nika', 'zoro', 'sanji', 'chopper', 'cody', 'ronaldo', 'link', 'lil_timmy', 'omega_overlord', 'dr_doom', 'custom'];
  const VALID_MUSIC_BY_GAME = {
    menu: ['M1', 'M2', 'M3'],
    platformer: ['V1', 'V2', 'V3'],
    dungeon: ['P1', 'P2', 'P3'],
    fighter: ['F1', 'F2', 'F3'],
    shooter: ['S1', 'S2', 'S3'],
    dash: ['D1', 'D2', 'D3'],
    boss3d: ['B1', 'B2', 'B3']
  };
  const VALID_HEADGEAR = ['spiky', 'cap', 'crown', 'helmet', 'bandana', 'hood'];
  const VALID_ACCESSORIES = ['none', 'cape', 'visor', 'scarf', 'backpack'];

  /**
   * Create default custom hero appearance for a new profile.
   * @returns {Object}
   */
  function createDefaultCustomHero() {
    return {
      name: 'Custom Hero',
      headgear: 'spiky',
      hairColor: '#1e293b',
      skinColor: '#f1c27d',
      eyeColor: '#38bdf8',
      outfitColor: '#8b5cf6',
      pantsColor: '#1e3a8a',
      gloveColor: '#facc15',
      accessory: 'cape'
    };
  }

  /**
   * Validate and normalize a custom hero appearance object safely.
   * @param {*} raw
   * @returns {Object}
   */
  function normalizeCustomHero(raw) {
    const def = createDefaultCustomHero();
    if (!raw || typeof raw !== 'object') return def;
    const isHex = (v) => typeof v === 'string' && /^#[0-9a-fA-F]{6}$/.test(v);
    const cleanedName = String(raw.name || '')
      .replace(/[\r\n\t<>]+/g, ' ')
      .replace(/\s+/g, ' ')
      .trim()
      .slice(0, 18);
    return {
      name: cleanedName || def.name,
      headgear: VALID_HEADGEAR.includes(raw.headgear) ? raw.headgear : def.headgear,
      hairColor: isHex(raw.hairColor) ? raw.hairColor : def.hairColor,
      skinColor: isHex(raw.skinColor) ? raw.skinColor : def.skinColor,
      eyeColor: isHex(raw.eyeColor) ? raw.eyeColor : def.eyeColor,
      outfitColor: isHex(raw.outfitColor) ? raw.outfitColor : def.outfitColor,
      pantsColor: isHex(raw.pantsColor) ? raw.pantsColor : def.pantsColor,
      gloveColor: isHex(raw.gloveColor) ? raw.gloveColor : def.gloveColor,
      accessory: VALID_ACCESSORIES.includes(raw.accessory) ? raw.accessory : def.accessory
    };
  }

  /**
   * Create default settings for a new profile.
   * @returns {ProfileSettings}
   */
  function createDefaultSettings() {
    return {
      muted: false,
      sfxVolume: 0.7,
      musicEnabled: true,
      musicVolume: 0.55,
      showKeyboardHint: true,
      reducedMotion: false,
      seasonTheme: 'auto'
    };
  }

  /**
   * Sanitize a player name safely for display and storage.
   * @param {string} rawName
   * @returns {string}
   */
  function sanitizeName(rawName) {
    const cleaned = String(rawName || '')
      .replace(/[\r\n\t]+/g, ' ')
      .replace(/\s+/g, ' ')
      .trim()
      .slice(0, 18);
    return cleaned || 'User';
  }

  /**
   * Generate a persistent unique Player ID for online leaderboard deduplication.
   * Uses crypto.randomUUID() when available, falling back to high-entropy random hex.
   * @returns {string}
   */
  function generatePlayerId() {
    if (global.crypto && typeof global.crypto.randomUUID === 'function') {
      return 'plr_' + global.crypto.randomUUID().replace(/-/g, '').slice(0, 16);
    }
    const rnd = Math.random().toString(16).slice(2, 10) + Math.random().toString(16).slice(2, 10);
    return 'plr_' + (Date.now().toString(16) + rnd).slice(0, 16);
  }

  /**
   * Sanitize a stored Player ID safely.
   * @param {*} raw
   * @returns {string}
   */
  function sanitizePlayerId(raw) {
    if (typeof raw !== 'string') return '';
    return raw.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 40);
  }

  /**
   * Derive a clean 4-character public discriminator tag from a playerId (e.g. '#4F9A').
   * @param {string} playerId
   * @returns {string}
   */
  function getPlayerTag(playerId) {
    const clean = sanitizePlayerId(playerId);
    if (!clean) return '#0000';
    return '#' + clean.slice(-4).toUpperCase().padStart(4, '0');
  }

  /**
   * Build a fresh player profile object.
   * @param {string} name
   * @param {string} [id]
   * @param {string} [playerId]
   * @returns {PlayerProfile}
   */
  function createProfileObject(name, id, playerId) {
    return {
      id: id || TG.Util.uid('prof'),
      playerId: sanitizePlayerId(playerId) || generatePlayerId(),
      name: sanitizeName(name),
      createdAt: new Date().toISOString(),
      selectedCharacter: 'sir_harrington',
      customHero: createDefaultCustomHero(),
      selectedMusic: { menu: 'M1', platformer: 'V1', dungeon: 'P1', fighter: 'F1', shooter: 'S1', dash: 'D1', boss3d: 'B1' },
      settings: createDefaultSettings(),
      bestByMode: {},
      achievements: [],
      unlockedSecrets: [],
      logs: [],
      lifetime: {
        totalRuns: 0,
        totalWords: 0,
        totalCorrectKeys: 0,
        totalKeys: 0,
        bestWpm: 0
      }
    };
  }

  /**
   * Repair and normalize a potentially incomplete or migrated profile object.
   * @param {*} raw
   * @returns {PlayerProfile}
   */
  function normalizeProfile(raw) {
    const base = createProfileObject(
      raw && raw.name ? raw.name : 'Player',
      raw && typeof raw.id === 'string' ? raw.id : undefined,
      raw && typeof raw.playerId === 'string' ? raw.playerId : undefined
    );
    if (!raw || typeof raw !== 'object') return base;

    if (typeof raw.createdAt === 'string') base.createdAt = raw.createdAt;
    if (VALID_CHARACTERS.includes(raw.selectedCharacter)) {
      base.selectedCharacter = raw.selectedCharacter;
    }
    base.customHero = normalizeCustomHero(raw.customHero);
    if (raw.selectedMusic && typeof raw.selectedMusic === 'object') {
      const games = ['menu', 'platformer', 'dungeon', 'fighter', 'shooter', 'dash', 'boss3d'];
      for (let i = 0; i < games.length; i++) {
        const g = games[i];
        if (VALID_MUSIC_BY_GAME[g].includes(raw.selectedMusic[g])) {
          base.selectedMusic[g] = raw.selectedMusic[g];
        }
      }
    }
    if (raw.settings && typeof raw.settings === 'object') {
      base.settings.muted = Boolean(raw.settings.muted);
      base.settings.sfxVolume = TG.Util.clamp(
        typeof raw.settings.sfxVolume === 'number' && Number.isFinite(raw.settings.sfxVolume)
          ? raw.settings.sfxVolume
          : 0.7,
        0,
        1
      );
      base.settings.musicEnabled =
        typeof raw.settings.musicEnabled === 'boolean' ? raw.settings.musicEnabled : true;
      base.settings.musicVolume = TG.Util.clamp(
        typeof raw.settings.musicVolume === 'number' && Number.isFinite(raw.settings.musicVolume)
          ? raw.settings.musicVolume
          : 0.55,
        0,
        1
      );
      base.settings.showKeyboardHint =
        typeof raw.settings.showKeyboardHint === 'boolean' ? raw.settings.showKeyboardHint : true;
      base.settings.reducedMotion = Boolean(raw.settings.reducedMotion);
      if (typeof raw.settings.seasonTheme === 'string' && raw.settings.seasonTheme.length > 0) {
        base.settings.seasonTheme = raw.settings.seasonTheme;
      }
    }
    if (raw.bestByMode && typeof raw.bestByMode === 'object' && !Array.isArray(raw.bestByMode)) {
      base.bestByMode = Object.assign({}, raw.bestByMode);
    }
    if (Array.isArray(raw.achievements)) {
      base.achievements = raw.achievements.filter((a) => typeof a === 'string');
    }
    if (Array.isArray(raw.unlockedSecrets)) {
      base.unlockedSecrets = raw.unlockedSecrets.filter((c) => VALID_CHARACTERS.includes(c));
    }
    if (Array.isArray(raw.logs)) {
      base.logs = raw.logs
        .filter((l) => l && typeof l === 'object' && typeof l.gameId === 'string')
        .slice(0, MAX_LOGS_PER_PROFILE);
    }
    if (raw.lifetime && typeof raw.lifetime === 'object') {
      base.lifetime.totalRuns = Math.max(0, Number(raw.lifetime.totalRuns) || 0);
      base.lifetime.totalWords = Math.max(0, Number(raw.lifetime.totalWords) || 0);
      base.lifetime.totalCorrectKeys = Math.max(0, Number(raw.lifetime.totalCorrectKeys) || 0);
      base.lifetime.totalKeys = Math.max(0, Number(raw.lifetime.totalKeys) || 0);
      base.lifetime.bestWpm = Math.max(0, Number(raw.lifetime.bestWpm) || 0);
    }
    return base;
  }

  /**
   * Achievement catalog checked automatically after every run.
   */
  const ACHIEVEMENTS = [
    { id: 'first_run', title: 'First Adventure', desc: 'Complete your first game run.' },
    { id: 'speed_30', title: 'Swift Fingers', desc: 'Reach 30+ WPM in any run.' },
    { id: 'speed_50', title: 'Turbo Typer', desc: 'Reach 50+ WPM in any run.' },
    { id: 'sharp_95', title: 'Laser Accuracy', desc: 'Finish a run with 95%+ accuracy (3+ words).' },
    { id: 'volcano_clear', title: 'Volcano Escapee', desc: 'Escape through the final volcano stone doorway!' },
    { id: 'pyramid_clear', title: 'Pharaoh Treasure', desc: 'Claim the final Pyramid Treasure Chest!' },
    { id: 'fighter_clear', title: 'Street Champion', desc: 'Defeat the final Giant Alien Boss!' },
    { id: 'shooter_clear', title: 'Starfighter Ace', desc: 'Destroy the Level 20 Alien Mothership!' },
    { id: 'dash_clear', title: 'Neon Cube Master', desc: 'Beat Geometry Dash on Ultra or Godly mode!' },
    { id: 'dash_godly', title: 'Shadow God Slayer', desc: 'Defeat Black Nika on Geometry Dash Godly mode!' },
    { id: 'boss3d_clear', title: '3D Titan Slayer', desc: 'Defeat Omega Overlord 3D in the Secret 3D Boss Arena!' },
    { id: 'ultra_survivor', title: 'Ultra Instinct', desc: 'Beat Level 5+ on Ultra mode.' }
  ];

  class StorageManager {
    /**
     * @param {Storage|null} [backend] Optional storage backend (defaults to window.localStorage)
     * @param {string} [storageKey] Optional custom key (useful in isolated tests)
     */
    constructor(backend, storageKey) {
      this._storageKey = storageKey || STORAGE_KEY;
      this._backend = backend !== undefined ? backend : this._detectLocalStorage();
      this._memoryFallback = null;
      /** @type {SaveData} */
      this._data = this._load();
    }

    _detectLocalStorage() {
      try {
        const ls = global.localStorage;
        const probe = '__tg_probe__';
        ls.setItem(probe, '1');
        ls.removeItem(probe);
        return ls;
      } catch (_err) {
        return null;
      }
    }

    /**
     * @returns {SaveData}
     */
    _createFreshData() {
      const starter = createProfileObject('User');
      return {
        schemaVersion: TG.SCHEMA_VERSION,
        appVersion: TG.VERSION,
        activeProfileId: starter.id,
        profiles: [starter],
        suggestions: []
      };
    }

    /**
     * @returns {SaveData}
     */
    _load() {
      let rawText = null;
      try {
        rawText = this._backend ? this._backend.getItem(this._storageKey) : this._memoryFallback;
      } catch (_err) {
        rawText = this._memoryFallback;
      }
      if (!rawText) {
        const fresh = this._createFreshData();
        this._persist(fresh);
        return fresh;
      }
      try {
        const parsed = JSON.parse(rawText);
        if (!parsed || typeof parsed !== 'object' || !Array.isArray(parsed.profiles) || parsed.profiles.length === 0) {
          throw new Error('Invalid save shape');
        }
        const profiles = parsed.profiles.map(normalizeProfile);
        const activeExists = profiles.some((p) => p.id === parsed.activeProfileId);
        const normalized = {
          schemaVersion: TG.SCHEMA_VERSION,
          appVersion: TG.VERSION,
          activeProfileId: activeExists ? parsed.activeProfileId : profiles[0].id,
          profiles,
          suggestions: Array.isArray(parsed.suggestions)
            ? parsed.suggestions.filter((s) => s && typeof s.text === 'string').slice(0, 60)
            : []
        };
        this._persist(normalized);
        return normalized;
      } catch (_err) {
        // Recover cleanly from corrupted JSON without crashing the game.
        const fresh = this._createFreshData();
        this._persist(fresh);
        return fresh;
      }
    }

    /**
     * @param {SaveData} data
     */
    _persist(data) {
      const serialized = JSON.stringify(data);
      this._memoryFallback = serialized;
      if (this._backend) {
        try {
          this._backend.setItem(this._storageKey, serialized);
        } catch (_err) {
          // Quota or privacy-mode failure falls back silently to in-memory copy.
        }
      }
    }

    save() {
      this._data.appVersion = TG.VERSION;
      this._persist(this._data);
    }

    /** @returns {PlayerProfile[]} */
    getProfiles() {
      return this._data.profiles.slice();
    }

    /** @returns {PlayerProfile} */
    getActiveProfile() {
      const found = this._data.profiles.find((p) => p.id === this._data.activeProfileId);
      if (found) return found;
      this._data.activeProfileId = this._data.profiles[0].id;
      this.save();
      return this._data.profiles[0];
    }

    /**
     * Create a new profile and make it active.
     * @param {string} name
     * @returns {PlayerProfile}
     */
    createProfile(name) {
      assertType(name, 'string', 'profile name');
      const profile = createProfileObject(name);
      this._data.profiles.push(profile);
      this._data.activeProfileId = profile.id;
      this.save();
      TG.Core.bus.emit('profile:changed', profile);
      return profile;
    }

    /**
     * Switch active profile by ID.
     * @param {string} profileId
     * @returns {PlayerProfile|null}
     */
    selectProfile(profileId) {
      const found = this._data.profiles.find((p) => p.id === profileId);
      if (!found) return null;
      this._data.activeProfileId = found.id;
      this.save();
      TG.Core.bus.emit('profile:changed', found);
      return found;
    }

    /**
     * Delete a profile (always preserves at least one profile).
     * @param {string} profileId
     * @returns {boolean}
     */
    deleteProfile(profileId) {
      if (this._data.profiles.length <= 1) return false;
      const idx = this._data.profiles.findIndex((p) => p.id === profileId);
      if (idx === -1) return false;
      this._data.profiles.splice(idx, 1);
      if (this._data.activeProfileId === profileId) {
        this._data.activeProfileId = this._data.profiles[0].id;
      }
      this.save();
      TG.Core.bus.emit('profile:changed', this.getActiveProfile());
      return true;
    }

    /**
     * Update selected character on active profile (blocks selecting locked heroes).
     * @param {'sir_harrington'|'ninja'|'sanan'|'luffy'|'luffy_g5'} characterId
     * @returns {boolean}
     */
    setSelectedCharacter(characterId) {
      if (!VALID_CHARACTERS.includes(characterId)) return false;
      const profile = this.getActiveProfile();
      if (TG.Game && TG.Game.Characters && !TG.Game.Characters.isUnlocked(characterId, profile)) {
        return false;
      }
      profile.selectedCharacter = characterId;
      this.save();
      TG.Core.bus.emit('character:changed', characterId);
      return true;
    }

    /**
     * Save customized hero appearance on the active profile.
     * @param {Object} customConfig
     * @returns {Object} Normalized custom hero saved to profile
     */
    setCustomHero(customConfig) {
      const profile = this.getActiveProfile();
      profile.customHero = normalizeCustomHero(customConfig);
      this.save();
      TG.Core.bus.emit('customHero:changed', profile.customHero);
      return profile.customHero;
    }

    /**
     * Save the player's chosen background music track for a specific game.
     * @param {'platformer'|'dungeon'|'fighter'} gameId
     * @param {string} trackId
     */
    setSelectedMusic(gameId, trackId) {
      const allowed = VALID_MUSIC_BY_GAME[gameId];
      if (!allowed || !allowed.includes(trackId)) return;
      const profile = this.getActiveProfile();
      profile.selectedMusic[gameId] = trackId;
      this.save();
      TG.Core.bus.emit('music:changed', { gameId, trackId });
    }

    /**
     * Redeem a secret sandbox code on the active profile to unlock secret heroes and their
     * matching achievements locally (does NOT record fake runs or post to the online leaderboard).
     * @param {string} rawCode
     * @returns {{ok: boolean, message: string, unlocked?: string[], unlockedAchievements?: string[]}}
     */
    redeemSecretCode(rawCode) {
      const code = String(rawCode || '').replace(/\s+/g, '');
      const allAchIds = ACHIEVEMENTS.map((a) => a.id);
      const SECRET_CODES = {
        '995605': {
          chars: ['black_nika'],
          achievements: ['dash_clear', 'dash_godly'],
          label: 'Black Nika + Shadow God Slayer Badges'
        },
        '860221': {
          chars: ['link'],
          achievements: ['dash_clear'],
          label: 'Link (Hero of Time) + Neon Cube Master Badge'
        },
        '565605': {
          chars: ['luffy', 'luffy_g5'],
          achievements: ['volcano_clear', 'pyramid_clear', 'fighter_clear'],
          label: 'Luffy, Gear 5 & Classic Clear Badges'
        },
        '603006': {
          chars: ['omega_overlord', 'dr_doom'],
          achievements: ['boss3d_clear'],
          label: 'Omega Overlord, Doctor Doom & 3D Titan Slayer Badge'
        },
        '774912': {
          chars: ['luffy', 'luffy_g5', 'black_nika', 'link', 'omega_overlord', 'dr_doom'],
          achievements: allAchIds,
          label: 'All Secret Heroes & All 12 Achievements'
        }
      };
      const match = SECRET_CODES[code];
      if (!match) {
        return { ok: false, message: 'Unknown secret code. Try again!' };
      }
      const profile = this.getActiveProfile();
      if (!Array.isArray(profile.unlockedSecrets)) profile.unlockedSecrets = [];
      if (!Array.isArray(profile.achievements)) profile.achievements = [];

      let addedChars = 0;
      for (let i = 0; i < match.chars.length; i++) {
        if (!profile.unlockedSecrets.includes(match.chars[i])) {
          profile.unlockedSecrets.push(match.chars[i]);
          addedChars += 1;
        }
      }
      let addedAch = 0;
      const achList = Array.isArray(match.achievements) ? match.achievements : [];
      for (let i = 0; i < achList.length; i++) {
        if (!profile.achievements.includes(achList[i])) {
          profile.achievements.push(achList[i]);
          addedAch += 1;
        }
      }

      this.save();
      TG.Core.bus.emit('profile:changed', profile);
      return {
        ok: true,
        unlocked: match.chars.slice(),
        unlockedAchievements: achList.slice(),
        message: (addedChars > 0 || addedAch > 0)
          ? 'SECRET UNLOCKED! ' + match.label + ' unlocked on this profile!'
          : match.label + ' already unlocked on this profile!'
      };
    }

    /**
     * Update partial settings on active profile.
     * @param {Partial<ProfileSettings>} patch
     */
    updateSettings(patch) {
      const profile = this.getActiveProfile();
      Object.assign(profile.settings, patch);
      profile.settings.sfxVolume = TG.Util.clamp(profile.settings.sfxVolume, 0, 1);
      profile.settings.musicVolume = TG.Util.clamp(profile.settings.musicVolume, 0, 1);
      this.save();
      TG.Core.bus.emit('settings:changed', profile.settings);
    }

    /**
     * Record a finished run (KO or Victory), update bests, and evaluate achievements.
     * @param {Object} summary
     * @returns {{entry: RunLogEntry, newlyUnlocked: Array<{id: string, title: string, desc: string}>}}
     */
    recordRun(summary) {
      const profile = this.getActiveProfile();
      const entry = {
        id: TG.Util.uid('run'),
        timestamp: new Date().toISOString(),
        gameId: summary.gameId,
        difficulty: summary.difficulty,
        characterId: summary.characterId || profile.selectedCharacter,
        victory: Boolean(summary.victory),
        levelReached: Math.max(1, Number(summary.levelReached) || 1),
        maxLevel: Math.max(1, Number(summary.maxLevel) || 10),
        wpm: Math.max(0, Math.round(Number(summary.wpm) || 0)),
        accuracy: TG.Util.clamp(Math.round(Number(summary.accuracy) || 0), 0, 100),
        wordsCompleted: Math.max(0, Number(summary.wordsCompleted) || 0),
        correctKeys: Math.max(0, Number(summary.correctKeys) || 0),
        totalKeys: Math.max(0, Number(summary.totalKeys) || 0),
        durationSec: Math.max(0, Number(summary.durationSec) || 0)
      };

      profile.logs.unshift(entry);
      if (profile.logs.length > MAX_LOGS_PER_PROFILE) {
        profile.logs.length = MAX_LOGS_PER_PROFILE;
      }

      const prevClearedGames =
        TG.Game && TG.Game.Characters ? TG.Game.Characters.getClearedGamesCount(profile) : 0;
      const prevBlackNika =
        TG.Game && TG.Game.Characters ? TG.Game.Characters.isUnlocked('black_nika', profile) : false;
      const prevLink =
        TG.Game && TG.Game.Characters ? TG.Game.Characters.isUnlocked('link', profile) : false;
      const prevOmega =
        TG.Game && TG.Game.Characters ? TG.Game.Characters.isUnlocked('omega_overlord', profile) : false;
      const prevDoom =
        TG.Game && TG.Game.Characters ? TG.Game.Characters.isUnlocked('dr_doom', profile) : false;

      const modeKey = entry.gameId + ':' + entry.difficulty;
      const prev = profile.bestByMode[modeKey] || { bestLevel: 0, clears: 0, bestWpm: 0, bestRun: null };
      prev.bestLevel = Math.max(prev.bestLevel, entry.levelReached);
      prev.bestWpm = Math.max(prev.bestWpm, entry.wpm);
      if (entry.victory) prev.clears += 1;

      // Track the exact single best run (preserving real accuracy, real WPM & real hero — never mixing runs!)
      const candidateRun = {
        timestamp: entry.timestamp,
        game: entry.gameId,
        difficulty: entry.difficulty,
        characterId: entry.characterId,
        level: entry.victory ? entry.maxLevel : entry.levelReached,
        maxLevel: entry.maxLevel,
        wpm: entry.wpm,
        accuracy: entry.accuracy,
        victory: entry.victory,
        correctKeys: entry.correctKeys
      };
      const isBetterRun = (nextRun, oldRun) => {
        if (!oldRun) return true;
        if (TG.Core.LeaderboardUtil && typeof TG.Core.LeaderboardUtil.compareEntriesDesc === 'function') {
          return TG.Core.LeaderboardUtil.compareEntriesDesc(nextRun, oldRun) < 0;
        }
        if (Boolean(nextRun.victory) !== Boolean(oldRun.victory)) return Boolean(nextRun.victory);
        if ((nextRun.level || 0) !== (oldRun.level || 0)) return (nextRun.level || 0) > (oldRun.level || 0);
        const nextNet = (nextRun.wpm || 0) * ((nextRun.accuracy || 0) / 100);
        const oldNet = (oldRun.wpm || 0) * ((oldRun.accuracy || 0) / 100);
        if (nextNet !== oldNet) return nextNet > oldNet;
        return (nextRun.wpm || 0) > (oldRun.wpm || 0);
      };
      if ((entry.victory || entry.correctKeys >= 3 || entry.wpm > 0) && isBetterRun(candidateRun, prev.bestRun)) {
        prev.bestRun = candidateRun;
      }
      profile.bestByMode[modeKey] = prev;

      const newClearedGames =
        TG.Game && TG.Game.Characters ? TG.Game.Characters.getClearedGamesCount(profile) : prevClearedGames;
      const newlyUnlockedHeroes = [];
      if (prevClearedGames < 1 && newClearedGames >= 1) {
        newlyUnlockedHeroes.push('Monkey D. Luffy');
      }
      if (prevClearedGames < 3 && newClearedGames >= 3) {
        newlyUnlockedHeroes.push('Monkey D. Luffy (Gear 5)');
      }
      const nowBlackNika =
        TG.Game && TG.Game.Characters ? TG.Game.Characters.isUnlocked('black_nika', profile) : prevBlackNika;
      if (!prevBlackNika && nowBlackNika) {
        newlyUnlockedHeroes.push('Black Nika');
      }
      const nowLink =
        TG.Game && TG.Game.Characters ? TG.Game.Characters.isUnlocked('link', profile) : prevLink;
      if (!prevLink && nowLink) {
        newlyUnlockedHeroes.push('Link');
      }
      const nowOmega =
        TG.Game && TG.Game.Characters ? TG.Game.Characters.isUnlocked('omega_overlord', profile) : prevOmega;
      if (!prevOmega && nowOmega) {
        newlyUnlockedHeroes.push('Omega Overlord');
      }
      const nowDoom =
        TG.Game && TG.Game.Characters ? TG.Game.Characters.isUnlocked('dr_doom', profile) : prevDoom;
      if (!prevDoom && nowDoom) {
        newlyUnlockedHeroes.push('Doctor Doom');
      }

      profile.lifetime.totalRuns += 1;
      profile.lifetime.totalWords += entry.wordsCompleted;
      profile.lifetime.totalCorrectKeys += Math.max(0, Number(summary.correctKeys) || 0);
      profile.lifetime.totalKeys += Math.max(0, Number(summary.totalKeys) || 0);
      profile.lifetime.bestWpm = Math.max(profile.lifetime.bestWpm, entry.wpm);

      const newlyUnlocked = [];
      const unlock = (achId) => {
        if (!profile.achievements.includes(achId)) {
          profile.achievements.push(achId);
          const meta = ACHIEVEMENTS.find((a) => a.id === achId);
          if (meta) newlyUnlocked.push(meta);
        }
      };

      unlock('first_run');
      if (entry.wpm >= 30) unlock('speed_30');
      if (entry.wpm >= 50) unlock('speed_50');
      if (entry.accuracy >= 95 && entry.wordsCompleted >= 3) unlock('sharp_95');
      if (entry.victory && entry.gameId === 'platformer') unlock('volcano_clear');
      if (entry.victory && entry.gameId === 'dungeon') unlock('pyramid_clear');
      if (entry.victory && entry.gameId === 'fighter') unlock('fighter_clear');
      if (entry.victory && entry.gameId === 'shooter') unlock('shooter_clear');
      if (entry.victory && entry.gameId === 'dash') unlock('dash_clear');
      if (entry.victory && entry.gameId === 'dash' && entry.difficulty === 'godly') unlock('dash_godly');
      if (entry.victory && entry.gameId === 'boss3d') unlock('boss3d_clear');
      if ((entry.gameId === 'fighter' || entry.gameId === 'shooter' || entry.gameId === 'dash') && entry.difficulty === 'ultra' && entry.levelReached >= 5) {
        unlock('ultra_survivor');
      }

      this.save();
      return { entry, newlyUnlocked, newlyUnlockedHeroes };
    }

    /**
     * List saved local game suggestions (newest first).
     * @returns {Array<{id: string, author: string, text: string, createdAt: string}>}
     */
    getSuggestions() {
      if (!Array.isArray(this._data.suggestions)) {
        this._data.suggestions = [];
      }
      return this._data.suggestions.slice();
    }

    /**
     * Save a new suggestion from the bottom Suggestion Box.
     * @param {string} rawText
     * @returns {{id: string, author: string, text: string, createdAt: string}|null}
     */
    addSuggestion(rawText) {
      const cleaned = String(rawText || '').replace(/[\r\n\t]+/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 180);
      if (!cleaned) return null;
      if (!Array.isArray(this._data.suggestions)) {
        this._data.suggestions = [];
      }
      const entry = {
        id: TG.Util.uid('sug'),
        author: this.getActiveProfile().name,
        text: cleaned,
        createdAt: new Date().toISOString()
      };
      this._data.suggestions.unshift(entry);
      if (this._data.suggestions.length > 60) {
        this._data.suggestions.length = 60;
      }
      this.save();
      return entry;
    }

    /**
     * Delete a suggestion by ID.
     * @param {string} id
     */
    deleteSuggestion(id) {
      if (!Array.isArray(this._data.suggestions)) return;
      const idx = this._data.suggestions.findIndex((s) => s.id === id);
      if (idx !== -1) {
        this._data.suggestions.splice(idx, 1);
        this.save();
      }
    }

    /**
     * Export all local profile data as a formatted JSON string for backup.
     * @returns {string}
     */
    exportJSON() {
      return JSON.stringify(this._data, null, 2);
    }

    /**
     * Import profiles from a JSON backup string.
     * @param {string} jsonText
     * @returns {{ok: boolean, count?: number, error?: string}}
     */
    importJSON(jsonText) {
      try {
        const parsed = JSON.parse(jsonText);
        if (!parsed || typeof parsed !== 'object' || !Array.isArray(parsed.profiles) || parsed.profiles.length === 0) {
          return { ok: false, error: 'Backup file does not contain valid profiles.' };
        }
        const normalized = parsed.profiles.map(normalizeProfile);
        this._data.profiles = normalized;
        const activeExists = normalized.some((p) => p.id === parsed.activeProfileId);
        this._data.activeProfileId = activeExists ? parsed.activeProfileId : normalized[0].id;
        this.save();
        TG.Core.bus.emit('profile:changed', this.getActiveProfile());
        return { ok: true, count: normalized.length };
      } catch (_err) {
        return { ok: false, error: 'Could not read JSON backup file.' };
      }
    }
  }

  StorageManager.ACHIEVEMENTS = ACHIEVEMENTS;
  TG.Core.StorageManager = StorageManager;
  TG.Core.storage = new StorageManager();
})(window);
