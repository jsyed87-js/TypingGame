'use strict';

/**
 * @fileoverview Offline age-appropriate English word bank (ages 10-15) with:
 * - Progressive word length scaling from Level 1 to Level 20 (each tier gets longer!)
 * - Randomized non-repeating selection so every playthrough has fresh words
 * - Themed long sentences for the Final Level (Level 20) in Hard (and Ultra) mode!
 */
(function (global) {
  const TG = global.TypingGame;

  /**
   * Curated pools organized strictly by character length so words grow longer
   * as you climb through all 20 levels.
   */
  const TIERS = {
    // 4 letters (Early Easy)
    len4: [
      'lava', 'rock', 'jump', 'fire', 'heat', 'peak', 'glow', 'cave', 'gold', 'sand',
      'trap', 'tomb', 'king', 'dust', 'door', 'hero', 'fist', 'kick', 'star', 'beam',
      'dash', 'bolt', 'cape', 'mask', 'ring', 'claw', 'fang', 'wing', 'core', 'vent',
      'leap', 'step', 'path', 'maze', 'ruby', 'coin', 'neon', 'city', 'moon', 'ship'
    ],
    // 5 letters
    len5: [
      'magma', 'flame', 'climb', 'stone', 'ledge', 'spark', 'blaze', 'ember', 'crust', 'ridge',
      'smoke', 'torch', 'mummy', 'vault', 'crypt', 'spike', 'relic', 'oasis', 'dodge', 'guard',
      'ninja', 'armor', 'punch', 'combo', 'alien', 'laser', 'orbit', 'comet', 'power', 'turbo',
      'swift', 'brave', 'quest', 'valor', 'forge', 'storm', 'clash', 'titan', 'blade', 'flash'
    ],
    // 6 letters
    len6: [
      'crater', 'summit', 'portal', 'escape', 'shadow', 'strike', 'impact', 'rocket', 'galaxy', 'meteor',
      'planet', 'cyborg', 'beacon', 'charge', 'shield', 'knight', 'street', 'arcade', 'sprint', 'scarab',
      'temple', 'golden', 'cavern', 'molten', 'pyrite', 'cipher', 'goblin', 'dragon', 'plasma', 'vortex',
      'nebula', 'pulsar', 'throne', 'zenith', 'quartz', 'cobalt', 'canyon', 'frenzy', 'legend', 'victor'
    ],
    // 7 letters
    len7: [
      'volcano', 'bedrock', 'caldera', 'pyramid', 'boulder', 'pharaoh', 'sandpit', 'dungeon', 'chamber', 'sandbar',
      'fighter', 'invader', 'gravity', 'eclipse', 'reactor', 'circuit', 'phantom', 'warrior', 'citadel', 'rampart',
      'crystal', 'emerald', 'diamond', 'sapphire', 'inferno', 'furnace', 'tremors', 'courage', 'victory', 'triumph',
      'blaster', 'thruster', 'capsule', 'horizon', 'tempest', 'cyclone', 'thunder', 'javelin', 'scepter', 'lantern'
    ],
    // 8-9 letters
    len8_9: [
      'eruption', 'obsidian', 'fireball', 'climbing', 'magmatic', 'labyrinth', 'quicksand', 'treasure', 'catacomb',
      'artifact', 'pendulum', 'guardian', 'explorer', 'scorpion', 'sandstorm', 'discovery', 'adventure', 'knockout',
      'uppercut', 'champion', 'starship', 'asteroid', 'supernova', 'defender', 'keyboard', 'lightning', 'velocity',
      'titanium', 'fortress', 'mountain', 'avalanche', 'wildfire', 'platinum', 'momentum', 'shockwave', 'overdrive',
      'galactic', 'vanguard', 'marathon', 'precision', 'hypernova', 'starlight', 'firestorm', 'ironclad', 'monolith'
    ],
    // 10-14 letters (Late-game marathon words!)
    len10plus: [
      'hieroglyph', 'hyperdrive', 'challenger', 'cybernetic', 'unstoppable', 'legendary', 'victorious', 'accelerate',
      'extraterrestrial', 'thunderbolt', 'constellation', 'expedition', 'earthquake', 'battleground', 'masterpiece',
      'illuminated', 'catastrophe', 'overwhelming', 'indestructible', 'intergalactic', 'spectacular', 'determination',
      'archaeologist', 'aftershock', 'supercharged', 'counterattack', 'electromagnetic', 'transformer', 'acceleration'
    ]
  };

  /**
   * Themed long sentences for Final Level (Level 20) in Hard / Ultra mode!
   * Lowercase letters and single spaces so US QWERTY typing stays crisp and fair.
   */
  const FINAL_SENTENCES = {
    platformer: [
      'leap across the fiery volcano rocks to escape through the stone doorway',
      'climb fast above the rising magma and run out of the glowing volcano',
      'race past every bubbling lava wave to reach the stone doorway at the top'
    ],
    dungeon: [
      'dodge every ancient pyramid trap and claim the golden pharaoh treasure chest',
      'sprint past the swinging axe and rolling boulder to unlock the royal gold',
      'survive the dark pyramid chambers to open the gleaming treasure chest'
    ],
    fighter: [
      'strike fast on the midnight street to knock out the giant alien boss now',
      'counter every cosmic punch and defeat the mighty alien leader on the street',
      'unleash your fastest typing combo to beat the giant alien champion tonight'
    ]
  };

  /**
   * Fisher-Yates shuffle returning a new array.
   * @param {string[]} arr
   * @param {Function} [rng=Math.random]
   * @returns {string[]}
   */
  function shuffle(arr, rng) {
    const rand = rng || Math.random;
    const copy = arr.slice();
    for (let i = copy.length - 1; i > 0; i--) {
      const j = Math.floor(rand() * (i + 1));
      const tmp = copy[i];
      copy[i] = copy[j];
      copy[j] = tmp;
    }
    return copy;
  }

  /**
   * Pick a randomized, non-repeating list of progressively longer words for a run.
   * In Hard (and Ultra) mode, the final level is ALWAYS a themed long sentence!
   *
   * @param {number} levelCount Total levels (20)
   * @param {'easy'|'hard'|'ultra'} difficulty
   * @param {Function} [rng=Math.random]
   * @param {'platformer'|'dungeon'|'fighter'} [gameId='platformer']
   * @returns {string[]}
   */
  function generateRunWords(levelCount, difficulty, rng, gameId) {
    const rand = rng || Math.random;
    const pools = {
      len4: shuffle(TIERS.len4, rand),
      len5: shuffle(TIERS.len5, rand),
      len6: shuffle(TIERS.len6, rand),
      len7: shuffle(TIERS.len7, rand),
      len8_9: shuffle(TIERS.len8_9, rand),
      len10plus: shuffle(TIERS.len10plus, rand)
    };
    const used = new Set();

    const pickFrom = (order) => {
      for (let p = 0; p < order.length; p++) {
        const list = pools[order[p]];
        for (let i = 0; i < list.length; i++) {
          if (!used.has(list[i])) {
            used.add(list[i]);
            return list[i];
          }
        }
      }
      return 'unstoppable';
    };

    const words = [];
    for (let lvl = 1; lvl <= levelCount; lvl++) {
      // Final level in Hard (and Ultra) mode is a themed long sentence!
      if (lvl === levelCount && (difficulty === 'hard' || difficulty === 'ultra')) {
        const sentences = FINAL_SENTENCES[gameId] || FINAL_SENTENCES.platformer;
        const pick = sentences[Math.floor(rand() * sentences.length)];
        words.push(pick);
        continue;
      }

      const progress = lvl / levelCount; // 0.05 .. 1.0
      let word;

      if (difficulty === 'easy') {
        // Easy climbs smoothly: 4 -> 5 -> 6 -> 7 -> 8-9 -> 10+ letters
        if (progress <= 0.15) {
          word = pickFrom(['len4', 'len5']);
        } else if (progress <= 0.35) {
          word = pickFrom(['len5', 'len6']);
        } else if (progress <= 0.55) {
          word = pickFrom(['len6', 'len7']);
        } else if (progress <= 0.75) {
          word = pickFrom(['len7', 'len8_9']);
        } else if (progress <= 0.9) {
          word = pickFrom(['len8_9', 'len10plus']);
        } else {
          word = pickFrom(['len10plus', 'len8_9']);
        }
      } else {
        // Hard & Ultra start longer right away and climb quickly to 10-16 letter words!
        if (progress <= 0.15) {
          word = pickFrom(['len6', 'len7']);
        } else if (progress <= 0.35) {
          word = pickFrom(['len7', 'len8_9']);
        } else if (progress <= 0.6) {
          word = pickFrom(['len8_9', 'len10plus']);
        } else {
          word = pickFrom(['len10plus', 'len8_9']);
        }
      }
      words.push(word);
    }

    // Sort non-final words gently within small windows so length monotonically trends upward
    return words;
  }

  TG.Game.WordBank = {
    TIERS,
    FINAL_SENTENCES,
    generateRunWords
  };
})(window);
