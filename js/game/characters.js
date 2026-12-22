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
    },
    {
      id: 'black_nika',
      name: 'Black Nika',
      role: 'Shadow Sun God',
      outfit: 'Black Fur, White Hair Over Eyes, Sharp Fangs, X-Scar, Cloud Scarf & Shadow Tail!',
      accentColor: '#dc2626',
      secondaryColor: '#f8fafc',
      unlockRule: 'clear_dash_godly'
    },
    {
      id: 'zoro',
      name: 'Roronoa Zoro',
      role: 'Three-Sword Swordsman',
      outfit: 'Moss-Green Hair, Green Samurai Coat, Haramaki Sash & Three Katanas!',
      accentColor: '#16a34a',
      secondaryColor: '#facc15',
      unlockRule: 'starter'
    },
    {
      id: 'sanji',
      name: 'Sanji',
      role: 'Black Leg Chef',
      outfit: 'Blonde Swept Hair, Black Double-Breasted Suit & Fiery Diable Jambe Kick!',
      accentColor: '#f59e0b',
      secondaryColor: '#f97316',
      unlockRule: 'starter'
    },
    {
      id: 'chopper',
      name: 'Tony Tony Chopper',
      role: 'Straw Hat Doctor',
      outfit: 'Iconic Pink Cross Hat, Reindeer Antlers, Blue Nose & Cheerful Pirate Shorts!',
      accentColor: '#ec4899',
      secondaryColor: '#38bdf8',
      unlockRule: 'starter'
    },
    {
      id: 'cody',
      name: 'Commander Cody',
      role: '212th Clone Commander',
      outfit: '212th Orange & White Clone Armor, Helmet Visor, Jetpack & DC-15 Blaster!',
      accentColor: '#f97316',
      secondaryColor: '#38bdf8',
      unlockRule: 'starter'
    },
    {
      id: 'ronaldo',
      name: 'Ronaldo',
      role: 'Soccer Legend #7',
      outfit: 'Crimson & Green #7 Soccer Kit, Gold Cleats & Flaming Bicycle Kick!',
      accentColor: '#dc2626',
      secondaryColor: '#facc15',
      unlockRule: 'starter'
    },
    {
      id: 'link',
      name: 'Link',
      role: 'Hero of Time',
      outfit: 'Green Tunic & Cap, Master Sword, Hylian Shield & Final Master Sword Stab!',
      accentColor: '#16a34a',
      secondaryColor: '#facc15',
      unlockRule: 'clear_dash_any'
    },
    {
      id: 'lil_timmy',
      name: 'Lil Timmy',
      role: 'Tiny iPad Kid',
      outfit: 'Half-Size Kid, Spinning Propeller Cap, Oversized Glasses & iPad Throw!',
      accentColor: '#38bdf8',
      secondaryColor: '#facc15',
      unlockRule: 'starter'
    },
    {
      id: 'omega_overlord',
      name: 'Omega Overlord',
      role: '3D Arena Titan',
      outfit: 'Floating Obsidian Core, Orbiting Gyro Rings, Crimson Eye & Orbital Sky Laser!',
      accentColor: '#8b5cf6',
      secondaryColor: '#38bdf8',
      unlockRule: 'clear_boss3d'
    },
    {
      id: 'dr_doom',
      name: 'Doctor Doom',
      role: 'Iron Sovereign',
      outfit: 'Silver Iron Mask, Emerald Hooded Cloak, Arcane Gauntlets & Giant Doombot Mech!',
      accentColor: '#16a34a',
      secondaryColor: '#cbd5e1',
      unlockRule: 'clear_boss3d'
    },
    {
      id: 'custom',
      name: 'Custom Hero',
      role: 'Your Custom Creation',
      outfit: 'Build your own 16-bit arcade hero!',
      accentColor: '#8b5cf6',
      secondaryColor: '#facc15',
      unlockRule: 'starter',
      isCustom: true
    }
  ];

  /**
   * Curated simple & fun Character Builder options (clean swatches + iconic pixel gear).
   */
  const CUSTOM_OPTIONS = {
    headgear: [
      { id: 'spiky', label: 'Spiky Hair' },
      { id: 'cap', label: 'Arcade Cap' },
      { id: 'crown', label: 'Royal Crown' },
      { id: 'helmet', label: 'Knight Helm' },
      { id: 'bandana', label: 'Ninja Band' },
      { id: 'hood', label: 'Shadow Hood' }
    ],
    accessories: [
      { id: 'none', label: 'None' },
      { id: 'cape', label: 'Hero Cape' },
      { id: 'visor', label: 'Laser Visor' },
      { id: 'scarf', label: 'Cloud Scarf' },
      { id: 'backpack', label: 'Backpack' }
    ],
    hairColors: ['#1e293b', '#facc15', '#ef4444', '#38bdf8', '#22c55e', '#a855f7', '#f8fafc', '#92400e'],
    skinColors: ['#fde2c4', '#f1c27d', '#e0ac69', '#c68642', '#8d5524', '#4ade80'],
    eyeColors: ['#0f172a', '#38bdf8', '#22c55e', '#e11d48', '#facc15', '#a855f7', '#ffffff'],
    outfitColors: ['#8b5cf6', '#ef4444', '#00bbf9', '#22c55e', '#f97316', '#ec4899', '#1e293b', '#f8fafc'],
    pantsColors: ['#1e3a8a', '#0f172a', '#334155', '#7c2d12', '#166534', '#581c87', '#991b1b', '#e2e8f0'],
    gloveColors: ['#facc15', '#2ec4b6', '#ef4444', '#38bdf8', '#a855f7', '#4ade80', '#f97316', '#ffffff']
  };

  const DEFAULT_CUSTOM_HERO = {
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

  /**
   * Build a friendly short description for a custom hero's outfit.
   * @param {Object} cfg
   * @returns {string}
   */
  function buildCustomOutfitSummary(cfg) {
    const c = normalizeCustomHero(cfg);
    const headDef = CUSTOM_OPTIONS.headgear.find((h) => h.id === c.headgear);
    const accDef = CUSTOM_OPTIONS.accessories.find((a) => a.id === c.accessory);
    const parts = [headDef ? headDef.label : 'Spiky Hair'];
    if (accDef && accDef.id !== 'none') {
      parts.push(accDef.label);
    }
    parts.push('Custom Arcade Gear');
    return parts.join(', ');
  }

  /**
   * Normalize and sanitize a custom hero object cleanly.
   * @param {*} raw
   * @returns {Object}
   */
  function normalizeCustomHero(raw) {
    const def = DEFAULT_CUSTOM_HERO;
    if (!raw || typeof raw !== 'object') return Object.assign({}, def);
    const isHex = (v) => typeof v === 'string' && /^#[0-9a-fA-F]{6}$/.test(v);
    const validHead = CUSTOM_OPTIONS.headgear.some((h) => h.id === raw.headgear);
    const validAcc = CUSTOM_OPTIONS.accessories.some((a) => a.id === raw.accessory);
    const cleanedName = String(raw.name || '')
      .replace(/[\r\n\t<>]+/g, ' ')
      .replace(/\s+/g, ' ')
      .trim()
      .slice(0, 18);
    return {
      name: cleanedName || def.name,
      headgear: validHead ? raw.headgear : def.headgear,
      hairColor: isHex(raw.hairColor) ? raw.hairColor : def.hairColor,
      skinColor: isHex(raw.skinColor) ? raw.skinColor : def.skinColor,
      eyeColor: isHex(raw.eyeColor) ? raw.eyeColor : def.eyeColor,
      outfitColor: isHex(raw.outfitColor) ? raw.outfitColor : def.outfitColor,
      pantsColor: isHex(raw.pantsColor) ? raw.pantsColor : def.pantsColor,
      gloveColor: isHex(raw.gloveColor) ? raw.gloveColor : def.gloveColor,
      accessory: validAcc ? raw.accessory : def.accessory
    };
  }

  /**
   * Read the active profile's custom hero config (or default fallback).
   * @param {Object|null} [profile]
   * @returns {Object}
   */
  function getCustomHeroConfig(profile) {
    const prof = profile || (TG.Core && TG.Core.storage ? TG.Core.storage.getActiveProfile() : null);
    return normalizeCustomHero(prof && prof.customHero ? prof.customHero : null);
  }

  const ALL_GAME_IDS = ['platformer', 'dungeon', 'fighter', 'shooter', 'dash'];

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
    if (profile && Array.isArray(profile.unlockedSecrets) && profile.unlockedSecrets.includes(charId)) {
      return true;
    }
    const clearedCount = getClearedGamesCount(profile);
    if (def.unlockRule === 'clear_1_game') return clearedCount >= 1;
    if (def.unlockRule === 'clear_all_3_games') return clearedCount >= 3;
    if (def.unlockRule === 'clear_dash_godly') {
      return Boolean(profile && profile.bestByMode && profile.bestByMode['dash:godly'] && profile.bestByMode['dash:godly'].clears > 0);
    }
    if (def.unlockRule === 'clear_dash_any') {
      if (!profile || !profile.bestByMode) return false;
      return ['dash:easy', 'dash:ultra', 'dash:godly'].some(
        (k) => profile.bestByMode[k] && profile.bestByMode[k].clears > 0
      );
    }
    if (def.unlockRule === 'clear_boss3d') {
      if (!profile || !profile.bestByMode) return false;
      return ['boss3d:easy', 'boss3d:hard', 'boss3d:ultra'].some(
        (k) => profile.bestByMode[k] && profile.bestByMode[k].clears > 0
      );
    }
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
      return 'Beat all levels of ANY 1 game to unlock! (' + Math.min(1, cleared) + '/1)';
    }
    if (def.unlockRule === 'clear_all_3_games') {
      return 'Beat all levels of 3 games to unlock! (' + cleared + '/3 Games Cleared)';
    }
    if (def.unlockRule === 'clear_dash_godly') {
      return 'Beat Geometry Dash on GODLY mode (with Luffy) to unlock!';
    }
    if (def.unlockRule === 'clear_dash_any') {
      return 'Beat Geometry Dash once on ANY mode to unlock!';
    }
    if (def.unlockRule === 'clear_boss3d') {
      return 'Beat Game 6 (3D Boss Arena) on ANY mode to unlock!';
    }
    return 'Unlocked';
  }

  TG.Game.Characters = {
    ROSTER,
    CUSTOM_OPTIONS,
    DEFAULT_CUSTOM_HERO,
    normalizeCustomHero,
    buildCustomOutfitSummary,
    getCustomHeroConfig,
    getClearedGamesCount,
    isUnlocked,
    getUnlockHint,

    /**
     * Find character definition by ID (falls back to Sir Harrington).
     * Automatically resolves custom hero name/outfit/colors for 'custom'.
     * @param {string} id
     * @param {Object|null} [profile]
     * @returns {CharacterDef}
     */
    getById(id, profile) {
      const found = ROSTER.find((c) => c.id === id) || ROSTER[0];
      if (found.id === 'custom') {
        const cfg = getCustomHeroConfig(profile);
        return Object.assign({}, found, {
          name: cfg.name,
          outfit: buildCustomOutfitSummary(cfg),
          accentColor: cfg.outfitColor,
          secondaryColor: cfg.gloveColor
        });
      }
      return found;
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
     * Returns true for rubber-powered heroes (Luffy, Gear 5 Luffy & Black Nika).
     * @param {string} id
     * @returns {boolean}
     */
    isStretchy(id) {
      return id === 'luffy' || id === 'luffy_g5' || id === 'black_nika';
    }
  };
})(window);
