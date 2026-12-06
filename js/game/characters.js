'use strict';

/**
 * @fileoverview Playable character registry for Sanan's Typing Game.
 * Designed so v1.1+ can easily update names (e.g., Ninja) or add new heroes.
 */
(function (global) {
  const TG = global.TypingGame;

  /**
   * @typedef {Object} CharacterDef
   * @property {'sir_harrington'|'ninja'|'sanan'|'luffy'|'luffy_g5'} id
   * @property {string} name
   * @property {string} role
   * @property {string} outfit
   * @property {string} accentColor
   * @property {string} secondaryColor
   */

  /** @type {CharacterDef[]} */
  const ROSTER = [
    {
      id: 'sir_harrington',
      name: 'Sir Harrington',
      role: 'Armored Knight',
      outfit: 'Steel Plate Armor, Crimson Plume & Royal Blue Cape',
      accentColor: '#e63946',
      secondaryColor: '#3a86ff',
      unlockRule: 'starter'
    },
    {
      id: 'ninja',
      name: 'Ninja',
      role: 'Shadow Warrior',
      outfit: 'Midnight Stealth Suit, Crimson Headband & Sash',
      accentColor: '#ff4d6d',
      secondaryColor: '#2ec4b6',
      unlockRule: 'starter'
    },
    {
      id: 'sanan',
      name: 'Sanan',
      role: 'Regular Hero',
      outfit: 'Cyan Zip Hoodie, Dark Jeans & Red Arcade Sneakers',
      accentColor: '#00bbf9',
      secondaryColor: '#ffbe0b',
      unlockRule: 'starter'
    },
    {
      id: 'luffy',
      name: 'Monkey D. Luffy',
      role: 'Straw Hat Captain',
      outfit: 'Iconic Straw Hat, Red Pirate Vest, Yellow Sash & Stretchy Punch!',
      accentColor: '#ef4444',
      secondaryColor: '#facc15',
      unlockRule: 'clear_1_game'
    },
    {
      id: 'luffy_g5',
      name: 'Monkey D. Luffy (Gear 5)',
      role: 'Sun God Awakening',
      outfit: 'White Flame Hair, Floating Cloud Scarf, Purple Sash & Giant Rubber Punch!',
      accentColor: '#e9d5ff',
      secondaryColor: '#facc15',
      unlockRule: 'clear_all_3_games'
    }
  ];

  const ALL_GAME_IDS = ['platformer', 'dungeon', 'fighter'];

  /**
   * Count how many distinct games (0..3) the profile has beaten all 20 levels of.
   * @param {Object|null} profile
   * @returns {number}
   */
  function getClearedGamesCount(profile) {
    if (!profile || !profile.bestByMode) return 0;
    const cleared = new Set();
    const keys = Object.keys(profile.bestByMode);
    for (let i = 0; i < keys.length; i++) {
      const key = keys[i];
      const rec = profile.bestByMode[key];
      if (rec && rec.clears > 0) {
        const gameId = key.split(':')[0];
        if (ALL_GAME_IDS.includes(gameId)) {
          cleared.add(gameId);
        }
      }
    }
    return cleared.size;
  }

  /**
   * Check whether a character is unlocked for the given player profile.
   * @param {string} charId
   * @param {Object|null} profile
   * @returns {boolean}
   */
  function isUnlocked(charId, profile) {
    const def = ROSTER.find((c) => c.id === charId);
    if (!def || def.unlockRule === 'starter') return true;
    const clearedCount = getClearedGamesCount(profile);
    if (def.unlockRule === 'clear_1_game') return clearedCount >= 1;
    if (def.unlockRule === 'clear_all_3_games') return clearedCount >= 3;
    return true;
  }

  /**
   * Human-readable unlock progress string for locked heroes.
   * @param {string} charId
   * @param {Object|null} profile
   * @returns {string}
   */
  function getUnlockHint(charId, profile) {
    const def = ROSTER.find((c) => c.id === charId);
    const cleared = getClearedGamesCount(profile);
    if (!def || def.unlockRule === 'starter') return 'Unlocked';
    if (def.unlockRule === 'clear_1_game') {
      return 'Beat all 20 levels of ANY 1 game to unlock! (' + Math.min(1, cleared) + '/1)';
    }
    if (def.unlockRule === 'clear_all_3_games') {
      return 'Beat all 20 levels of ALL 3 games to unlock! (' + cleared + '/3 Games Cleared)';
    }
    return 'Unlocked';
  }

  TG.Game.Characters = {
    ROSTER,
    getClearedGamesCount,
    isUnlocked,
    getUnlockHint,

    /**
     * Find character definition by ID (falls back to Sir Harrington).
     * @param {string} id
     * @returns {CharacterDef}
     */
    getById(id) {
      return ROSTER.find((c) => c.id === id) || ROSTER[0];
    },

    /**
     * Find index of character in the rotating carousel.
     * @param {string} id
     * @returns {number}
     */
    getIndex(id) {
      const idx = ROSTER.findIndex((c) => c.id === id);
      return idx >= 0 ? idx : 0;
    },

    /**
     * Returns true for rubber-powered heroes (Monkey D. Luffy & Gear 5 Luffy).
     * @param {string} id
     * @returns {boolean}
     */
    isStretchy(id) {
      return id === 'luffy' || id === 'luffy_g5';
    }
  };
})(window);
