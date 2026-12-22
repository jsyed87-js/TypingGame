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
   * Themed progressive Hard-mode sentences for Levels 1-4 of Games 1-3
   * (Level 5 uses the longer boss sentences from FINAL_SENTENCES!).
   * Lowercase letters and single spaces so US QWERTY typing stays crisp and fair.
   */
  const HARD_SENTENCES = {
    platformer: {
      early: [
        'jump fast above the hot lava',
        'climb the glowing basalt rocks',
        'dodge the sparks and leap high',
        'run up the steep volcano trail'
      ],
      mid: [
        'leap across the fiery stone slabs before lava rises',
        'sprint higher up the smoking crater wall right now',
        'race past the bright magma embers to stay ahead',
        'hop cleanly across every glowing rock ledge fast'
      ]
    },
    dungeon: {
      early: [
        'dodge the swinging temple axe',
        'leap over the sharp floor spikes',
        'run past the dark pit trap now',
        'sprint out of the golden sand'
      ],
      mid: [
        'outrun the big rolling boulder down the hall',
        'dash past ancient hieroglyphs and hidden traps',
        'escape the torchlit chamber without getting hit',
        'race deeper into the secret pharaoh pyramid now'
      ]
    },
    fighter: {
      early: [
        'land a fast punch on the alien',
        'block the blow and strike back',
        'dodge the cosmic jab right now',
        'combo fast on the city street'
      ],
      mid: [
        'knock the alien challenger down the neon street',
        'unleash a blazing uppercut under the streetlamps',
        'keep your typing rhythm fast to win this round',
        'counter every alien strike with a super finisher'
      ]
    }
  };

  /**
   * Themed long sentences for Final Level in Hard / Ultra mode!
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
    ],
    shooter: [
      'fire twin plasma lasers across the galaxy to destroy the giant alien mothership',
      'lock onto the cosmic cruiser and blast through the alien fleet at hyperdrive speed',
      'defend the starfield with rapid laser fire and shatter the mothership reactor core'
    ],
    dash_easy: [
      'jump over the bright spikes to reach the portal',
      'flip your neon cube and win the easy dash track',
      'leap across each glowing block to beat the level'
    ],
    dash: [
      'jump over every glowing neon spike and race fast to the finish portal',
      'flip across the laser blocks and beat the ultimate neon cube track now',
      'dash past each spinning sawblade to conquer the ultra geometry gauntlet'
    ],
    dash_godly: [
      'luffy enters the neon portal to battle shadow god black nika across twisted ground jump past each crimson spike and spinning saw to reach the victory portal',
      'straw hat luffy dashes into the neon grid while black nika warps the crimson track leap over sharp lightning spikes and land on bright blocks to win the crown',
      'brave luffy runs through the glowing portal to face black nika in shadow chaos time each crisp jump over flashing blades and dark blocks to claim godly victory'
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

    // Pre-shuffle per-game Hard sentence pools for Games 1-3 (all 5 levels use sentences on Hard!)
    const hardGamePools = HARD_SENTENCES[gameId]
      ? {
          early: shuffle(HARD_SENTENCES[gameId].early, rand),
          mid: shuffle(HARD_SENTENCES[gameId].mid, rand)
        }
      : null;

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
      // Geometry Dash has 1 epic continuous level per mode (Easy, Ultra & Godly)!
      if (gameId === 'dash') {
        const key = difficulty === 'godly' ? 'dash_godly' : (difficulty === 'easy' ? 'dash_easy' : 'dash');
        const sentences = FINAL_SENTENCES[key];
        const pick = sentences[Math.floor(rand() * sentences.length)];
        words.push(pick);
        continue;
      }

      // Final level in Hard (and Ultra / Godly) mode is a themed long boss sentence
      // (except boss3d, which uses pure single power-words so SPACE is 100% dedicated to 3D Dodge!)
      if (
        gameId !== 'boss3d' &&
        lvl === levelCount &&
        (difficulty === 'hard' || difficulty === 'ultra' || difficulty === 'godly')
      ) {
        const sentences = FINAL_SENTENCES[gameId] || FINAL_SENTENCES.platformer;
        const pick = sentences[Math.floor(rand() * sentences.length)];
        words.push(pick);
        continue;
      }

      // Games 1-3 use themed sentences on EVERY level in Hard mode;
      // Volcano (platformer) & Pyramid (dungeon) also use 5 themed sentence levels in Ultra mode!
      const useHardSentences =
        hardGamePools &&
        (difficulty === 'hard' || (difficulty === 'ultra' && (gameId === 'platformer' || gameId === 'dungeon')));
      if (useHardSentences) {
        const tierList = lvl <= Math.ceil((levelCount - 1) / 2) ? hardGamePools.early : hardGamePools.mid;
        const nextSentence = tierList.shift() || hardGamePools.mid.shift() || hardGamePools.early.shift();
        if (nextSentence) {
          words.push(nextSentence);
          continue;
        }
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
    HARD_SENTENCES,
    FINAL_SENTENCES,
    generateRunWords
  };
})(window);
