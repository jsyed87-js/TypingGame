'use strict';

/**
 * @fileoverview Comprehensive unit & integration tests covering Contracts,
 * Multi-Profile Storage, Word Bank, Typing Metrics, Characters, and all 3 Games.
 */
(function (global) {
  const TG = global.TypingGame;
  const H = global.TestHarness;

  // Deterministic LCG RNG for reproducible tests
  function makeRng(seed) {
    let s = seed >>> 0;
    return function () {
      s = (s * 1664525 + 1013904223) >>> 0;
      return s / 4294967296;
    };
  }

  // Mock in-memory Storage backend for isolated StorageManager tests
  function makeMemoryStorage() {
    const map = Object.create(null);
    return {
      getItem: (k) => (Object.prototype.hasOwnProperty.call(map, k) ? map[k] : null),
      setItem: (k, v) => { map[k] = String(v); },
      removeItem: (k) => { delete map[k]; }
    };
  }

  // Silence Web Audio during automated test runs
  TG.Core.audio.applySettings({ muted: true, sfxVolume: 0 });

  H.describe('Core Contracts (Type-Checking)', (it) => {
    const C = TG.Core.Contracts;
    it('passes valid types and finite numbers', () => {
      C.assertType('hello', 'string', 'str');
      C.assertFiniteNumber(42, 'num', 0, 100);
      C.assertOneOf('ultra', ['easy', 'hard', 'ultra'], 'diff');
      C.assertShape({ a: 'ok', b: 12 }, { a: 'string', b: 'finiteNumber' }, 'obj');
    });

    it('rejects NaN, invalid types, and bad enum values', () => {
      H.assertThrows(() => C.assertFiniteNumber(NaN, 'x'));
      H.assertThrows(() => C.assertType(123, 'string', 'x'));
      H.assertThrows(() => C.assertOneOf('impossible', ['easy', 'hard'], 'diff'));
      H.assertThrows(() => C.assertShape({ a: 1 }, { a: 'string' }, 'obj'));
    });
  });

  H.describe('Characters & Version', (it) => {
    it('includes the 5 heroes: Sir Harrington, Ninja, Sanan, Monkey D. Luffy, and Gear 5', () => {
      const names = TG.Game.Characters.ROSTER.map((c) => c.name);
      H.assertEqual(names.length, 5);
      H.assertEqual(names[0], 'Sir Harrington');
      H.assertEqual(names[1], 'Ninja');
      H.assertEqual(names[2], 'Sanan');
      H.assertEqual(names[3], 'Monkey D. Luffy');
      H.assertEqual(names[4], 'Monkey D. Luffy (Gear 5)');
      H.assertEqual(TG.Game.Characters.isStretchy('luffy'), true);
      H.assertEqual(TG.Game.Characters.isStretchy('luffy_g5'), true);
      H.assertEqual(TG.Game.Characters.isStretchy('sanan'), false);
      H.assertEqual(TG.VERSION, 'v1.0');
    });
  });

  H.describe('Word Bank & Typing Metrics', (it) => {
    it('generates non-repeating randomized words that grow longer across 20 levels', () => {
      const run1 = TG.Game.WordBank.generateRunWords(20, 'easy', makeRng(11), 'platformer');
      const run2 = TG.Game.WordBank.generateRunWords(20, 'easy', makeRng(99), 'platformer');
      H.assertEqual(run1.length, 20);
      H.assertEqual(new Set(run1).size, 20, 'Words in one run must be unique');
      H.assert(run1.join(',') !== run2.join(','), 'Different runs should produce different words');
      H.assert(run1[0].length < run1[9].length, 'Mid-game words must be longer than Level 1');
      H.assert(run1[9].length < run1[19].length, 'Late-game words must be longer than mid-game');
    });

    it('uses a themed long sentence on Level 20 Hard across all 3 games', () => {
      const games = ['platformer', 'dungeon', 'fighter'];
      for (let i = 0; i < games.length; i++) {
        const words = TG.Game.WordBank.generateRunWords(20, 'hard', makeRng(33 + i), games[i]);
        const finalSentence = words[19];
        H.assert(finalSentence.includes(' '), games[i] + ' Level 20 Hard must be a multi-word sentence');
        H.assert(finalSentence.length >= 45, games[i] + ' Level 20 Hard must be a long sentence');
      }
    });

    it('supports typing spaces to complete Level 20 Hard final sentences in all 3 games', () => {
      // Test Platformer Level 20 Hard sentence (climb + retype)
      const p = new TG.Game.VolcanoPlatformer({ difficulty: 'hard', characterId: 'sanan', rng: makeRng(7) });
      p._startLevel(20);
      H.assert(p.word.includes(' '), 'Platformer Level 20 Hard must have spaces');
      for (let i = 0; i < p.word.length; i++) H.assertEqual(p.handleChar(p.word[i]).hit, true);
      H.assertEqual(p.phase, 'retype');
      for (let i = 0; i < p.word.length; i++) H.assertEqual(p.handleChar(p.word[i]).hit, true);
      H.assertEqual(p.phase, 'escape');

      // Test Fighter Level 20 Hard sentence
      const f = new TG.Game.StreetAlienFighter({ difficulty: 'hard', characterId: 'ninja', rng: makeRng(7) });
      f._startLevel(20, false);
      H.assert(f.word.includes(' '), 'Fighter Level 20 Hard must have spaces');
      for (let i = 0; i < f.word.length; i++) H.assertEqual(f.handleChar(f.word[i]).hit, true);
      H.assertEqual(f.phase, 'alien_ko');
    });

    it('computes accurate WPM, accuracy, and streaks', () => {
      const m = new TG.Game.TypingMetrics();
      for (let i = 0; i < 20; i++) m.recordCorrect(); // 4 words (20 chars / 5)
      m.tick(12); // 0.2 min => 4 / 0.2 = 20 WPM
      H.assertEqual(m.getWpm(), 20);
      H.assertEqual(m.getAccuracy(), 100);
      m.recordWrong();
      H.assertEqual(m.currentStreak, 0);
      H.assertEqual(m.bestStreak, 20);
    });
  });

  H.describe('Multi-Profile Storage & Recovery', (it) => {
    it('supports multiple profiles, run logging, achievements, and backup roundtrip', () => {
      const mem = makeMemoryStorage();
      const store = new TG.Core.StorageManager(mem, 'test_save');
      H.assertEqual(store.getProfiles().length, 1);

      const p2 = store.createProfile('Alex');
      H.assertEqual(store.getProfiles().length, 2);
      H.assertEqual(store.getActiveProfile().id, p2.id);

      store.setSelectedCharacter('sanan');
      H.assertEqual(store.getActiveProfile().selectedCharacter, 'sanan');

      store.setSelectedMusic('menu', 'M2');
      store.setSelectedMusic('platformer', 'V3');
      store.setSelectedMusic('dungeon', 'P2');
      store.setSelectedMusic('fighter', 'F2');
      H.assertEqual(store.getActiveProfile().selectedMusic.menu, 'M2');
      H.assertEqual(store.getActiveProfile().selectedMusic.platformer, 'V3');
      H.assertEqual(store.getActiveProfile().selectedMusic.dungeon, 'P2');
      H.assertEqual(store.getActiveProfile().selectedMusic.fighter, 'F2');
      H.assertEqual(Object.keys(TG.Core.MusicPlayer.TRACK_BY_ID).length, 12, 'All 12 music tracks (Main Menu + 3 games) should be registered');

      // Regression test: calling playTrack with the already-playing track must not reset stepIdx!
      const player = new TG.Core.MusicPlayer();
      player.applySettings({ muted: false, musicEnabled: true, musicVolume: 0.5 });
      player.playTrack('M1', false);
      player._stepIdx = 7;
      player.playTrack('M1', false);
      H.assertEqual(player._stepIdx, 7, 'Re-requesting active menu track must not restart from beginning');

      // Regression test: back-to-back blur + visibilitychange stops music without wiping resume track
      player.setWindowInactive(true, true);
      player.setWindowInactive(true, true);
      H.assertEqual(player.isPlaying(), false, 'Music must stop when tab/window loses focus');
      H.assertEqual(player.playTrack('M1', false), false, 'Music must stay silent while tab is inactive');
      player.setWindowInactive(false);
      H.assertEqual(player.isPlaying(), true, 'Main menu music must resume immediately when re-entering tab');
      player.stop();

      const rec = store.recordRun({
        gameId: 'dungeon',
        difficulty: 'easy',
        victory: true,
        levelReached: 20,
        maxLevel: 20,
        wpm: 36,
        accuracy: 98,
        wordsCompleted: 5,
        correctKeys: 30,
        totalKeys: 31,
        durationSec: 18
      });
      H.assert(rec.newlyUnlocked.some((a) => a.id === 'pyramid_clear'), 'Should unlock pyramid_clear');
      H.assert(rec.newlyUnlocked.some((a) => a.id === 'speed_30'), 'Should unlock speed_30');

      const exported = store.exportJSON();
      const store2 = new TG.Core.StorageManager(makeMemoryStorage(), 'test_save_2');
      const imp = store2.importJSON(exported);
      H.assert(imp.ok && imp.count === 2, 'Import should restore both profiles');

      // Suggestion Box local save & delete
      const sug = store.addSuggestion('Add a space racing typing game!');
      H.assert(sug && sug.text === 'Add a space racing typing game!');
      H.assertEqual(store.getSuggestions().length, 1);
      store.deleteSuggestion(sug.id);
      H.assertEqual(store.getSuggestions().length, 0);
    });

    it('recovers cleanly from corrupted localStorage JSON', () => {
      const mem = makeMemoryStorage();
      mem.setItem('corrupt_key', '{broken json!!!');
      const store = new TG.Core.StorageManager(mem, 'corrupt_key');
      H.assertEqual(store.getProfiles().length, 1);
      H.assertEqual(store.getActiveProfile().name, 'User');
    });
  });

  H.describe('Game 1: Volcano Platformer', (it) => {
    it('climbs on correct letters, stumbles on wrong, and enforces 10s Easy / 5s Hard retype', () => {
      const easy = new TG.Game.VolcanoPlatformer({ difficulty: 'easy', characterId: 'sir_harrington', rng: makeRng(7) });
      H.assertEqual(easy.maxLevel, 20);
      H.assertEqual(easy.retypeDuration, 10.0);
      // Verify wide stone slab spread across widescreen volcano
      const xs = easy.platforms.map((p) => p.x);
      H.assert(Math.max.apply(null, xs) - Math.min.apply(null, xs) >= 450, 'Stone slabs should be spread wide across volcano');

      const w = easy.word;
      const wrongChar = w[0] === 'a' ? 'b' : 'a';
      const miss = easy.handleChar(wrongChar);
      H.assertEqual(miss.hit, false);
      H.assertEqual(easy.charIndex, 0, 'Wrong letter must not advance platform');

      for (let i = 0; i < w.length; i++) {
        H.assertEqual(easy.handleChar(w[i]).hit, true);
      }
      H.assertEqual(easy.phase, 'retype', 'Completing climb should trigger speed re-type');
      H.assertEqual(easy.retypeTimer, 10.0);

      // Hard mode uses 5s re-type timer and KOs when timer reaches 0
      let finished = null;
      const hard = new TG.Game.VolcanoPlatformer({
        difficulty: 'hard',
        characterId: 'ninja',
        rng: makeRng(7),
        onFinish: (s) => { finished = s; }
      });
      H.assertEqual(hard.retypeDuration, 5.0);
      for (let i = 0; i < hard.word.length; i++) hard.handleChar(hard.word[i]);
      H.assertEqual(hard.phase, 'retype');
      for (let step = 0; step < 120; step++) hard.update(0.05); // 6.0s > 5.0s
      H.assertEqual(hard.phase, 'ko', 'Timer reaching 0 must cause lava KO');
      H.assert(finished && finished.victory === false, 'KO callback should fire');
    });

    it('escapes through Stone Doorway after beating Level 20', () => {
      let summary = null;
      const g = new TG.Game.VolcanoPlatformer({
        difficulty: 'easy',
        characterId: 'sanan',
        rng: makeRng(15),
        onFinish: (s) => { summary = s; }
      });

      for (let lvl = 1; lvl <= 20; lvl++) {
        H.assertEqual(g.level, lvl);
        const w = g.word;
        // Climb word
        for (let i = 0; i < w.length; i++) g.handleChar(w[i]);
        H.assertEqual(g.phase, 'retype');
        // Speed re-type same word
        for (let i = 0; i < w.length; i++) g.handleChar(w[i]);
        if (lvl < 20) {
          H.assertEqual(g.phase, 'level_clear');
          for (let s = 0; s < 25; s++) g.update(0.05);
        } else {
          H.assertEqual(g.phase, 'escape');
          for (let s = 0; s < 35; s++) g.update(0.05);
        }
      }
      H.assertEqual(g.phase, 'victory');
      H.assert(summary && summary.victory === true && summary.levelReached === 20);
    });
  });

  H.describe('Game 2: Pyramid Dungeon Crawl (20 Levels & 5 Shuffled Traps)', (it) => {
    it('has 20 levels, 3 lives, shuffled traps, and KOs at 0 lives', () => {
      let result = null;
      const g = new TG.Game.PyramidDungeonCrawl({
        difficulty: 'easy',
        characterId: 'sanan',
        rng: makeRng(21),
        onFinish: (s) => { result = s; }
      });
      H.assertEqual(g.maxLevel, 20);
      H.assertEqual(g.lives, 3);

      // 3 wrong letters -> 3 trap hits -> KO
      const bad = g.word[0] === 'z' ? 'q' : 'z';
      g.handleChar(bad);
      H.assertEqual(g.lives, 2);
      g.handleChar(bad);
      H.assertEqual(g.lives, 1);
      g.handleChar(bad);
      H.assertEqual(g.lives, 0);
      H.assertEqual(g.phase, 'ko');
      H.assert(result && result.victory === false);
    });

    it('shuffles and reuses all 5 traps and unlocks Treasure Chest on Level 20', () => {
      let summary = null;
      const g = new TG.Game.PyramidDungeonCrawl({
        difficulty: 'hard',
        characterId: 'sir_harrington',
        rng: makeRng(42),
        onFinish: (s) => { summary = s; }
      });

      const seenTraps = [];
      for (let lvl = 1; lvl <= 20; lvl++) {
        const w = g.word;
        for (let i = 0; i < w.length; i++) {
          seenTraps.push(g.trapType);
          g.handleChar(w[i]);
        }
        for (let s = 0; s < 35; s++) g.update(0.05);
      }

      H.assertEqual(g.phase, 'victory');
      H.assert(summary && summary.victory === true && summary.levelReached === 20);
      H.assertEqual(new Set(seenTraps).size, 5, 'All 5 trap types should appear');
      // Verify first 5 traps are not strictly fixed sequential order
      H.assert(
        seenTraps.slice(0, 5).join(',') !== TG.Game.PyramidDungeonCrawl.TRAP_TYPES.join(','),
        'Traps should be shuffled, not fixed in order'
      );
    });
  });

  H.describe('Game 3: Street Alien Fighter (Exact 0.25s Stun + Full 1.0s Opening)', (it) => {
    it('blocks punching during brief 0.25s stun, then grants a FULL 1.0s opening', () => {
      const f = new TG.Game.StreetAlienFighter({
        difficulty: 'easy',
        characterId: 'ninja',
        rng: makeRng(10)
      });
      H.assertEqual(f.maxLevel, 20);
      H.assertEqual(f.hp, 100);

      // Start combat with first correct punch
      H.assertEqual(f.handleChar(f.word[0]).hit, true);
      H.assertEqual(f.phase, 'player_turn');

      // Pause for 1.0s -> Alien throws 1 punch (-5 HP in Easy) and stuns player for 0.25s
      for (let i = 0; i < 20; i++) f.update(0.05);
      H.assertEqual(f.hp, 95, 'Easy alien punch must deal 5 damage');
      H.assertEqual(f.phase, 'stunned');

      // Player CANNOT punch while stunned!
      const blocked = f.handleChar(f.word[1]);
      H.assertEqual(blocked.blockedByStun, true);
      H.assertEqual(f.charIndex, 1, 'Stunned punch must not advance word');

      // Advance 0.25s -> Stun finishes completely, FULL 1.0s opening starts cleanly!
      for (let i = 0; i < 5; i++) f.update(0.05);
      H.assertEqual(f.phase, 'opening');
      H.assertEqual(f.openingTimer, 1.0, 'Stun must NOT eat into the 1.0s opening');

      // Advance 0.80s (still inside the full 1.0s opening!) and counter-punch!
      for (let i = 0; i < 16; i++) f.update(0.05);
      H.assertEqual(f.phase, 'opening');
      const counter = f.handleChar(f.word[1]);
      H.assertEqual(counter.hit, true, 'Player should punch back during the 1.0s opening');
      H.assertEqual(f.phase, 'player_turn');
    });

    it('enforces Easy full heal, Hard 10 dmg + 20 HP heal, and Ultra 1-hit KO', () => {
      // Easy: full heal on next level
      const easy = new TG.Game.StreetAlienFighter({ difficulty: 'easy', characterId: 'sanan', rng: makeRng(5) });
      easy.handleChar(easy.word[0]);
      for (let i = 0; i < 20; i++) easy.update(0.05); // -5 HP => 95
      for (let i = 0; i < 6; i++) easy.update(0.05);  // stun over
      for (let i = 1; i < easy.word.length; i++) easy.handleChar(easy.word[i]);
      for (let i = 0; i < 25; i++) easy.update(0.05); // transition to Level 2
      H.assertEqual(easy.level, 2);
      H.assertEqual(easy.hp, 100, 'Easy mode must fully heal on next level');

      // Hard: 10 dmg/hit + small heal (+20 HP) on next level
      const hard = new TG.Game.StreetAlienFighter({ difficulty: 'hard', characterId: 'sanan', rng: makeRng(5) });
      hard.hp = 60;
      hard.handleChar(hard.word[0]);
      for (let i = 0; i < 20; i++) hard.update(0.05); // -10 HP => 50
      H.assertEqual(hard.hp, 50, 'Hard alien punch must deal 10 damage');
      for (let i = 0; i < 6; i++) hard.update(0.05);  // stun over
      for (let i = 1; i < hard.word.length; i++) hard.handleChar(hard.word[i]);
      for (let i = 0; i < 25; i++) hard.update(0.05);
      H.assertEqual(hard.level, 2);
      H.assertEqual(hard.hp, 70, 'Hard mode must heal +20 HP between levels');

      // Ultra: 1-hit instant KO!
      let ultraSummary = null;
      const ultra = new TG.Game.StreetAlienFighter({
        difficulty: 'ultra',
        characterId: 'sir_harrington',
        rng: makeRng(5),
        onFinish: (s) => { ultraSummary = s; }
      });
      ultra.handleChar(ultra.word[0]);
      for (let i = 0; i < 20; i++) ultra.update(0.05); // 1.0s gap => instant KO fall
      H.assertEqual(ultra.hp, 0);
      H.assertEqual(ultra.phase, 'player_ko_fall');
      for (let i = 0; i < 20; i++) ultra.update(0.05); // fall finishes
      H.assertEqual(ultra.phase, 'ko');
      H.assert(ultraSummary && ultraSummary.victory === false);
    });

    it('mixes punches and kicks and triggers Luffy Rocket grab-and-ram finisher on last letter', () => {
      const f = new TG.Game.StreetAlienFighter({ difficulty: 'easy', characterId: 'luffy', rng: makeRng(19) });
      const w = f.word;
      const seenAttacks = new Set();
      for (let i = 0; i < w.length - 1; i++) {
        f.handleChar(w[i]);
        seenAttacks.add(f.lastAttackType);
      }
      H.assert(seenAttacks.has('punch') && seenAttacks.has('kick'), 'Game 3 must mix both punches and kicks');

      // Final letter triggers Luffy Rocket grab-and-ram finisher!
      f.handleChar(w[w.length - 1]);
      H.assertEqual(f.phase, 'alien_ko');
      H.assertEqual(f._finisherActive, true, 'Luffy last letter must trigger grab-and-ram Rocket finisher');
      H.assertEqual(f._finisherType, 'rocket', 'Regular Luffy must use Gum-Gum Rocket finisher');
      for (let s = 0; s < 15; s++) f.update(0.05);
      H.assertEqual(f._finisherRamHit, true, 'Luffy finisher must ram into the alien mid-sequence');
    });

    it('triggers Gear 5 Gum-Gum Star Gun finisher with cartoon star burst on last letter', () => {
      const g5 = new TG.Game.StreetAlienFighter({ difficulty: 'easy', characterId: 'luffy_g5', rng: makeRng(19) });
      const w = g5.word;
      for (let i = 0; i < w.length; i++) g5.handleChar(w[i]);
      H.assertEqual(g5.phase, 'alien_ko');
      H.assertEqual(g5._finisherActive, true, 'Gear 5 last letter must trigger finisher');
      H.assertEqual(g5._finisherType, 'star_gun', 'Gear 5 must use Gum-Gum Star Gun instead of Rocket');
      for (let s = 0; s < 14; s++) g5.update(0.05);
      H.assertEqual(g5._finisherRamHit, true, 'Gear 5 Star Gun must smash into the alien mid-sequence');
      const starParticles = g5._particles.filter((p) => p.shape === 'star');
      H.assert(starParticles.length >= 10, 'Gear 5 Star Gun must burst cartoon stars on impact');
    });
  });

  H.describe('Seasons & Holidays Auto-Detection', (it) => {
    it('detects all 4 seasons and major holidays accurately by date', () => {
      const det = TG.UI.Seasons.detectThemeForDate;
      // 4 Seasons
      H.assertEqual(det(new Date(2026, 11, 6)), 'winter', 'Dec 6 -> Winter');
      H.assertEqual(det(new Date(2026, 3, 12)), 'spring', 'Apr 12 -> Spring');
      H.assertEqual(det(new Date(2026, 6, 15)), 'summer', 'Jul 15 -> Summer');
      H.assertEqual(det(new Date(2026, 8, 22)), 'fall', 'Sep 22 -> Fall');

      // Major Holidays override season
      H.assertEqual(det(new Date(2026, 0, 1)), 'new_year', 'Jan 1 -> New Year');
      H.assertEqual(det(new Date(2026, 1, 14)), 'valentines', 'Feb 14 -> Valentines');
      H.assertEqual(det(new Date(2026, 9, 31)), 'halloween', 'Oct 31 -> Halloween');
      H.assertEqual(det(new Date(2026, 10, 26)), 'thanksgiving', 'Nov 26 -> Thanksgiving');
      H.assertEqual(det(new Date(2026, 11, 25)), 'winter_holiday', 'Dec 25 -> Winter Holidays');
    });
  });

  H.describe('Character Unlocks (Luffy & Gear 5 Progression)', (it) => {
    it('unlocks Luffy after beating any 1 game and Gear 5 after beating all 3 games', () => {
      const store = new TG.Core.StorageManager(makeMemoryStorage(), 'unlock_test');
      const prof = store.getActiveProfile();
      const Chars = TG.Game.Characters;

      // Fresh profile: starters unlocked, Luffy & Gear 5 locked
      H.assertEqual(Chars.isUnlocked('sir_harrington', prof), true);
      H.assertEqual(Chars.isUnlocked('ninja', prof), true);
      H.assertEqual(Chars.isUnlocked('sanan', prof), true);
      H.assertEqual(Chars.isUnlocked('luffy', prof), false);
      H.assertEqual(Chars.isUnlocked('luffy_g5', prof), false);
      H.assertEqual(store.setSelectedCharacter('luffy'), false, 'Locked Luffy cannot be equipped yet');

      // Beat Game 1 (all 20 levels) -> unlocks Monkey D. Luffy!
      const r1 = store.recordRun({
        gameId: 'platformer', difficulty: 'easy', victory: true,
        levelReached: 20, maxLevel: 20, wpm: 30, accuracy: 95, wordsCompleted: 20
      });
      H.assert(r1.newlyUnlockedHeroes.includes('Monkey D. Luffy'), '1st game clear must unlock Luffy');
      H.assertEqual(Chars.isUnlocked('luffy', prof), true);
      H.assertEqual(Chars.isUnlocked('luffy_g5', prof), false, 'Gear 5 still locked at 1/3');
      H.assertEqual(store.setSelectedCharacter('luffy'), true, 'Unlocked Luffy can now be equipped');

      // Beat Game 2 -> still 2/3, Gear 5 still locked
      store.recordRun({
        gameId: 'dungeon', difficulty: 'easy', victory: true,
        levelReached: 20, maxLevel: 20, wpm: 32, accuracy: 96, wordsCompleted: 20
      });
      H.assertEqual(Chars.isUnlocked('luffy_g5', prof), false, 'Gear 5 still locked at 2/3');

      // Beat Game 3 -> all 3 games cleared -> unlocks Gear 5 Luffy!
      const r3 = store.recordRun({
        gameId: 'fighter', difficulty: 'easy', victory: true,
        levelReached: 20, maxLevel: 20, wpm: 35, accuracy: 97, wordsCompleted: 20
      });
      H.assert(r3.newlyUnlockedHeroes.includes('Monkey D. Luffy (Gear 5)'), '3rd game clear must unlock Gear 5');
      H.assertEqual(Chars.isUnlocked('luffy_g5', prof), true);
      H.assertEqual(store.setSelectedCharacter('luffy_g5'), true);
    });
  });

  H.describe('Suggestion Form Validation & Payload Encoding', (it) => {
    it('enforces sanity checks on optional Name and required Suggestion fields', () => {
      const val = TG.UI.validateSuggestion;
      H.assertEqual(val('', '').ok, false, 'Empty suggestion must fail');
      H.assertEqual(val('Alex', 'hi').ok, false, 'Too-short suggestion (<5 chars) must fail');
      H.assertEqual(val('', '!!!!!').ok, false, 'Punctuation-only suggestion must fail');
      H.assertEqual(val('', 'aaaaaa').ok, false, 'Repeated single-char spam must fail');
      H.assertEqual(val('A'.repeat(45), 'Add a cool ninja boss!').ok, false, 'Over-length name must fail');

      // Valid with optional empty name
      const okNoName = val('', 'Add a boss rush mode!');
      H.assertEqual(okNoName.ok, true);
      H.assertEqual(okNoName.name, '');
      H.assertEqual(okNoName.idea, 'Add a boss rush mode!');

      // Valid with name & strips unsafe angle brackets
      const okWithName = val('<b>Sanan</b>', 'Add a volcano dragon!');
      H.assertEqual(okWithName.ok, true);
      H.assertEqual(okWithName.name, 'bSanan/b');

      // Encodes exact Google Form entry IDs
      const payload = TG.UI.buildSuggestionPayload('Sanan', 'Add dragon boss').toString();
      H.assert(payload.includes('entry.105128923=Sanan'), 'Must encode Name entry ID');
      H.assert(payload.includes('entry.117395031=Add+dragon+boss'), 'Must encode Idea entry ID');
    });
  });

  window.addEventListener('DOMContentLoaded', () => {
    H.runAll(document.getElementById('testReport'));
  });
})(window);
