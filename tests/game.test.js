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
    it('includes all 16 heroes (including Omega Overlord, Doctor Doom, Link, Lil Timmy, Cody, Ronaldo, Zoro, Sanji, Chopper, Black Nika & Custom Hero) and reports v1.2', () => {
      const names = TG.Game.Characters.ROSTER.map((c) => c.name);
      H.assertEqual(names.length, 16);
      H.assertEqual(names[0], 'Sir Harrington');
      H.assertEqual(names[1], 'Ninja');
      H.assertEqual(names[2], 'Sanan');
      H.assertEqual(names[3], 'Monkey D. Luffy');
      H.assertEqual(names[4], 'Monkey D. Luffy (Gear 5)');
      H.assertEqual(names[5], 'Black Nika');
      H.assertEqual(names[6], 'Roronoa Zoro');
      H.assertEqual(names[7], 'Sanji');
      H.assertEqual(names[8], 'Tony Tony Chopper');
      H.assertEqual(names[9], 'Commander Cody');
      H.assertEqual(names[10], 'Ronaldo');
      H.assertEqual(names[11], 'Link');
      H.assertEqual(names[12], 'Lil Timmy');
      H.assertEqual(names[13], 'Omega Overlord');
      H.assertEqual(names[14], 'Doctor Doom');
      H.assertEqual(names[15], 'Custom Hero');
      H.assertEqual(TG.Game.Characters.isStretchy('luffy'), true);
      H.assertEqual(TG.Game.Characters.isStretchy('luffy_g5'), true);
      H.assertEqual(TG.Game.Characters.isStretchy('black_nika'), true);
      H.assertEqual(TG.Game.Characters.isStretchy('zoro'), false);
      H.assertEqual(TG.Game.Characters.isStretchy('sanji'), false);
      H.assertEqual(TG.Game.Characters.isStretchy('chopper'), false);
      H.assertEqual(TG.Game.Characters.isStretchy('cody'), false);
      H.assertEqual(TG.Game.Characters.isStretchy('ronaldo'), false);
      H.assertEqual(TG.Game.Characters.isStretchy('link'), false);
      H.assertEqual(TG.Game.Characters.isStretchy('lil_timmy'), false);
      H.assertEqual(TG.Game.Characters.isStretchy('sanan'), false);
      H.assertEqual(TG.Game.Characters.isStretchy('custom'), false);
      const freshStore = new TG.Core.StorageManager(makeMemoryStorage(), 'straw_hat_crew_test');
      H.assertEqual(freshStore.setSelectedCharacter('zoro'), true, 'Zoro should be immediately selectable');
      H.assertEqual(freshStore.setSelectedCharacter('sanji'), true, 'Sanji should be immediately selectable');
      H.assertEqual(freshStore.setSelectedCharacter('chopper'), true, 'Chopper should be immediately selectable');
      H.assertEqual(freshStore.setSelectedCharacter('cody'), true, 'Commander Cody should be immediately selectable');
      H.assertEqual(freshStore.setSelectedCharacter('ronaldo'), true, 'Ronaldo should be immediately selectable');
      H.assertEqual(freshStore.setSelectedCharacter('lil_timmy'), true, 'Lil Timmy should be immediately selectable');
      H.assertEqual(TG.Game.Characters.isUnlocked('link', freshStore.getActiveProfile()), false, 'Link starts locked');
      H.assertEqual(freshStore.setSelectedCharacter('link'), false, 'Locked Link cannot be selected before beating Geometry Dash');
      // Beat Geometry Dash once on ANY mode (e.g. Easy) -> unlocks Link!
      const dashWin = freshStore.recordRun({
        gameId: 'dash', difficulty: 'easy', characterId: 'lil_timmy', victory: true,
        levelReached: 1, maxLevel: 1, wpm: 35, accuracy: 98, wordsCompleted: 1, correctKeys: 45, totalKeys: 46, durationSec: 15
      });
      H.assert(dashWin.newlyUnlockedHeroes.includes('Link'), 'Beating Geometry Dash on Easy must unlock Link');
      H.assertEqual(TG.Game.Characters.isUnlocked('link', freshStore.getActiveProfile()), true);
      H.assertEqual(freshStore.setSelectedCharacter('link'), true, 'Unlocked Link must be selectable');

      // Numeric Secret Code redemption unlocks heroes AND matching achievements locally without faking any run logs!
      const secStore = new TG.Core.StorageManager(makeMemoryStorage(), 'secret_code_test');
      H.assertEqual(TG.Game.Characters.isUnlocked('black_nika', secStore.getActiveProfile()), false);
      H.assertEqual(secStore.redeemSecretCode('BLACKNIKA').ok, false, 'Word codes must be rejected');
      const okNika = secStore.redeemSecretCode('995605');
      H.assertEqual(okNika.ok, true, 'Numeric secret code 995605 must unlock Black Nika');
      H.assertEqual(TG.Game.Characters.isUnlocked('black_nika', secStore.getActiveProfile()), true);
      H.assert(secStore.getActiveProfile().achievements.includes('dash_godly'), '995605 must also unlock Shadow God Slayer achievement');
      H.assert(secStore.getActiveProfile().achievements.includes('dash_clear'), '995605 must also unlock Neon Cube Master achievement');
      H.assertEqual(secStore.setSelectedCharacter('black_nika'), true);
      const okAll = secStore.redeemSecretCode('774912');
      H.assertEqual(okAll.ok, true, 'Numeric secret code 774912 must unlock all secret heroes and achievements');
      H.assertEqual(TG.Game.Characters.isUnlocked('omega_overlord', secStore.getActiveProfile()), true, '774912 must unlock Omega Overlord');
      H.assertEqual(TG.Game.Characters.isUnlocked('dr_doom', secStore.getActiveProfile()), true, '774912 must unlock Doctor Doom');
      H.assertEqual(secStore.getActiveProfile().achievements.length, TG.Core.StorageManager.ACHIEVEMENTS.length, '774912 must unlock all 12 achievements');
      H.assertEqual(secStore.getActiveProfile().logs.length, 0, 'Secret codes must not fake run logs');
      H.assertEqual(TG.VERSION, 'v1.2');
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

    it('uses themed sentences on ALL 5 levels of Hard for Games 1-3 and Level 20 Hard for Space Starfighter', () => {
      const firstThree = ['platformer', 'dungeon', 'fighter'];
      for (let i = 0; i < firstThree.length; i++) {
        const words = TG.Game.WordBank.generateRunWords(5, 'hard', makeRng(33 + i), firstThree[i]);
        H.assertEqual(words.length, 5, firstThree[i] + ' Hard must have 5 levels');
        H.assertEqual(new Set(words).size, 5, firstThree[i] + ' Hard sentences must be unique across all 5 levels');
        for (let lvl = 0; lvl < 5; lvl++) {
          H.assert(words[lvl].includes(' '), firstThree[i] + ' Level ' + (lvl + 1) + ' Hard must be a multi-word sentence');
        }
        H.assert(words[4].length >= 45, firstThree[i] + ' Level 5 Hard must be a long boss sentence');
      }

      const shooterWords = TG.Game.WordBank.generateRunWords(20, 'hard', makeRng(37), 'shooter');
      H.assert(shooterWords[19].includes(' ') && shooterWords[19].length >= 45, 'shooter Level 20 Hard must be a long sentence');
    });

    it('supports typing spaces to complete Level 5 Hard final sentences in Games 1-3', () => {
      // Test Platformer Level 5 Hard sentence (climb + retype)
      const p = new TG.Game.VolcanoPlatformer({ difficulty: 'hard', characterId: 'sanan', rng: makeRng(7) });
      H.assertEqual(p.maxLevel, 5);
      p._startLevel(5);
      H.assert(p.word.includes(' '), 'Platformer Level 5 Hard must have spaces');
      for (let i = 0; i < p.word.length; i++) H.assertEqual(p.handleChar(p.word[i]).hit, true);
      H.assertEqual(p.phase, 'retype');
      for (let i = 0; i < p.word.length; i++) H.assertEqual(p.handleChar(p.word[i]).hit, true);
      H.assertEqual(p.phase, 'escape');

      // Test Fighter Level 5 Hard sentence
      const f = new TG.Game.StreetAlienFighter({ difficulty: 'hard', characterId: 'ninja', rng: makeRng(7) });
      H.assertEqual(f.maxLevel, 5);
      f._startLevel(5, false);
      H.assert(f.word.includes(' '), 'Fighter Level 5 Hard must have spaces');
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
      store.setSelectedMusic('shooter', 'S2');
      store.setSelectedMusic('dash', 'D2');
      store.setSelectedMusic('boss3d', 'B2');
      H.assertEqual(store.getActiveProfile().selectedMusic.menu, 'M2');
      H.assertEqual(store.getActiveProfile().selectedMusic.platformer, 'V3');
      H.assertEqual(store.getActiveProfile().selectedMusic.dungeon, 'P2');
      H.assertEqual(store.getActiveProfile().selectedMusic.fighter, 'F2');
      H.assertEqual(store.getActiveProfile().selectedMusic.shooter, 'S2');
      H.assertEqual(store.getActiveProfile().selectedMusic.dash, 'D2');
      H.assertEqual(store.getActiveProfile().selectedMusic.boss3d, 'B2');
      H.assertEqual(Object.keys(TG.Core.MusicPlayer.TRACK_BY_ID).length, 21, 'All 21 music tracks (Main Menu + 6 games) should be registered');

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
    it('climbs on correct letters, stumbles on wrong, keeps 20 levels on Easy, and uses 5 sentence levels on Hard', () => {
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

      // Hard mode uses sentences on all 5 levels and KOs when retype timer reaches 0
      let finished = null;
      const hard = new TG.Game.VolcanoPlatformer({
        difficulty: 'hard',
        characterId: 'ninja',
        rng: makeRng(7),
        onFinish: (s) => { finished = s; }
      });
      H.assertEqual(hard.maxLevel, 5);
      H.assertEqual(hard.retypeDuration, 5.0);
      H.assert(hard.word.includes(' '), 'Hard Level 1 must be a sentence');
      for (let i = 0; i < hard.word.length; i++) hard.handleChar(hard.word[i]);
      H.assertEqual(hard.phase, 'retype');
      const stepsToExpire = Math.ceil(hard.retypeTimer / 0.05) + 5;
      for (let step = 0; step < stepsToExpire; step++) hard.update(0.05);
      H.assertEqual(hard.phase, 'ko', 'Timer reaching 0 must cause lava KO');
      H.assert(finished && finished.victory === false, 'KO callback should fire');

      // Ultra mode: 5 sentence levels AND 1 wrong letter = instant lava KO!
      let ultraFinished = null;
      const ultra = new TG.Game.VolcanoPlatformer({
        difficulty: 'ultra',
        characterId: 'zoro',
        rng: makeRng(7),
        onFinish: (s) => { ultraFinished = s; }
      });
      H.assertEqual(ultra.maxLevel, 5, 'Volcano Ultra must have 5 levels');
      for (let i = 0; i < 5; i++) {
        H.assert(ultra.words[i].includes(' '), 'Volcano Ultra Level ' + (i + 1) + ' must be a sentence');
      }
      const badUltra = ultra.word[0] === 'z' ? 'q' : 'z';
      ultra.handleChar(badUltra);
      H.assertEqual(ultra.phase, 'ko', 'Volcano Ultra must KO immediately on 1 wrong letter');
      H.assert(ultraFinished && ultraFinished.victory === false, 'Volcano Ultra KO callback should fire');
    });

    it('escapes through Stone Doorway after beating Level 20 on Easy', () => {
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

  H.describe('Game 2: Pyramid Dungeon Crawl (20 Easy / 5 Hard Sentence Levels)', (it) => {
    it('has 20 levels on Easy, 3 lives, shuffled traps, and KOs at 0 lives', () => {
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

      // Ultra mode: 5 sentence levels, 1 life (1-Hit KO!), and super-fast traps!
      const hardRef = new TG.Game.PyramidDungeonCrawl({ difficulty: 'hard', characterId: 'sanji', rng: makeRng(21) });
      let ultraRes = null;
      const ultra = new TG.Game.PyramidDungeonCrawl({
        difficulty: 'ultra',
        characterId: 'sanji',
        rng: makeRng(21),
        onFinish: (s) => { ultraRes = s; }
      });
      H.assertEqual(ultra.maxLevel, 5, 'Pyramid Ultra must have 5 levels');
      H.assertEqual(ultra.maxLives, 1, 'Pyramid Ultra must have 1 life (1-Hit KO)');
      H.assertEqual(ultra.lives, 1);
      H.assert(ultra.trapDuration < hardRef.trapDuration - 0.5, 'Pyramid Ultra traps must be super fast compared to Hard');
      for (let i = 0; i < 5; i++) {
        H.assert(ultra.words[i].includes(' '), 'Pyramid Ultra Level ' + (i + 1) + ' must be a sentence');
      }
      const badUltra = ultra.word[0] === 'z' ? 'q' : 'z';
      ultra.handleChar(badUltra);
      H.assertEqual(ultra.lives, 0);
      H.assertEqual(ultra.phase, 'ko', 'Pyramid Ultra must 1-Hit KO on first trap hit');
      H.assert(ultraRes && ultraRes.victory === false);
    });

    it('shuffles and reuses all 5 traps, uses sentences on all 5 Hard levels, and unlocks Treasure Chest on Level 5', () => {
      let summary = null;
      const g = new TG.Game.PyramidDungeonCrawl({
        difficulty: 'hard',
        characterId: 'sir_harrington',
        rng: makeRng(42),
        onFinish: (s) => { summary = s; }
      });

      const seenTraps = [];
      for (let lvl = 1; lvl <= 5; lvl++) {
        const w = g.word;
        H.assert(w.includes(' '), 'Dungeon Hard Level ' + lvl + ' must be a sentence');
        for (let i = 0; i < w.length; i++) {
          seenTraps.push(g.trapType);
          g.handleChar(w[i]);
        }
        for (let s = 0; s < 35; s++) g.update(0.05);
      }

      H.assertEqual(g.phase, 'victory');
      H.assert(summary && summary.victory === true && summary.levelReached === 5);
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
      const fHard = new TG.Game.StreetAlienFighter({ difficulty: 'hard', characterId: 'ninja', rng: makeRng(10) });
      H.assertEqual(fHard.maxLevel, 5);
      const fUltra = new TG.Game.StreetAlienFighter({ difficulty: 'ultra', characterId: 'ninja', rng: makeRng(10) });
      H.assertEqual(fUltra.maxLevel, 20);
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

    it('mixes Gear 5 Gum-Gum Star Gun and sky-grabbed Lightning Throw finishers across levels', () => {
      const g5 = new TG.Game.StreetAlienFighter({ difficulty: 'easy', characterId: 'luffy_g5', rng: makeRng(19) });
      // Level 1 finisher -> Gum-Gum Star Gun!
      const w1 = g5.word;
      for (let i = 0; i < w1.length; i++) g5.handleChar(w1[i]);
      H.assertEqual(g5.phase, 'alien_ko');
      H.assertEqual(g5._finisherActive, true, 'Gear 5 last letter must trigger finisher');
      H.assertEqual(g5._finisherType, 'star_gun', 'Gear 5 Level 1 finisher must be Gum-Gum Star Gun');
      for (let s = 0; s < 14; s++) g5.update(0.05);
      H.assertEqual(g5._finisherRamHit, true, 'Gear 5 Star Gun must smash into the alien mid-sequence');
      const starParticles = g5._particles.filter((p) => p.shape === 'star');
      H.assert(starParticles.length >= 10, 'Gear 5 Star Gun must burst cartoon stars on impact');

      // Advance cleanly into Level 2 -> Level 2 finisher mixes in Gum-Gum Lightning Throw!
      for (let s = 0; s < 30; s++) g5.update(0.05);
      H.assertEqual(g5.level, 2);
      const w2 = g5.word;
      for (let i = 0; i < w2.length; i++) g5.handleChar(w2[i]);
      H.assertEqual(g5.phase, 'alien_ko');
      H.assertEqual(g5._finisherActive, true, 'Gear 5 Level 2 last letter must trigger finisher');
      H.assertEqual(g5._finisherType, 'lightning_throw', 'Gear 5 must mix in sky-grabbed Lightning Throw finisher');
      for (let s = 0; s < 16; s++) g5.update(0.05);
      H.assertEqual(g5._finisherRamHit, true, 'Thrown lightning bolt must strike the alien mid-sequence');
    });

    it('gives Black Nika Legendary Sword Throw finisher mix and SPACE Legendary Shield Block (even in Ultra)', () => {
      const nika = new TG.Game.StreetAlienFighter({ difficulty: 'ultra', characterId: 'black_nika', rng: makeRng(19) });
      // Start combat with letter 0, then raise Legendary Shield via SPACE before alien's 1.0s punch!
      H.assertEqual(nika.handleChar(nika.word[0]).hit, true);
      for (let s = 0; s < 14; s++) nika.update(0.05); // 0.70s elapsed
      const shieldRes = nika.handleChar(' ');
      H.assertEqual(shieldRes.shielded, true, 'SPACE must raise Black Nika Legendary Shield when next char is not a space');
      for (let s = 0; s < 7; s++) nika.update(0.05); // Alien punches at 1.0s while shield is up!
      H.assertEqual(nika.hp, 100, 'Legendary Shield must block 100% of damage even in Ultra 1-Hit KO mode');
      H.assertEqual(nika.phase, 'opening', 'Successful shield block must immediately grant a 1.0s counter opening');

      // Finish Level 1 -> Black Star Gun
      for (let i = 1; i < nika.word.length; i++) nika.handleChar(nika.word[i]);
      H.assertEqual(nika._finisherType, 'star_gun', 'Black Nika Level 1 finisher must be Black Star Gun');
      for (let s = 0; s < 35; s++) nika.update(0.05); // advance to Level 2

      // Finish Level 2 -> Legendary Sword Throw!
      H.assertEqual(nika.level, 2);
      for (let i = 0; i < nika.word.length; i++) nika.handleChar(nika.word[i]);
      H.assertEqual(nika._finisherType, 'sword_throw', 'Black Nika must mix in Legendary Sword Throw finisher');
      for (let s = 0; s < 16; s++) nika.update(0.05);
      H.assertEqual(nika._finisherRamHit, true, 'Thrown Legendary Sword must strike the alien mid-sequence');
    });

    it('triggers Roronoa Zoro Oni Giri and Sanji Diable Jambe finishers on last letter in Street Alien Fighter', () => {
      const zoro = new TG.Game.StreetAlienFighter({ difficulty: 'easy', characterId: 'zoro', rng: makeRng(23) });
      for (let i = 0; i < zoro.word.length; i++) {
        zoro.handleChar(zoro.word[i]);
        H.assertEqual(zoro.lastAttackType, 'punch', 'Zoro must only use sword slashes, never kicks');
      }
      H.assertEqual(zoro.phase, 'alien_ko');
      H.assertEqual(zoro._finisherActive, true, 'Zoro last letter must trigger Santoryu Oni Giri finisher');
      H.assertEqual(zoro._finisherType, 'zoro_slash');
      for (let s = 0; s < 14; s++) zoro.update(0.05);
      H.assertEqual(zoro._finisherRamHit, true, 'Zoro Oni Giri must slash through alien mid-sequence');

      const sanji = new TG.Game.StreetAlienFighter({ difficulty: 'easy', characterId: 'sanji', rng: makeRng(23) });
      for (let i = 0; i < sanji.word.length; i++) sanji.handleChar(sanji.word[i]);
      H.assertEqual(sanji.phase, 'alien_ko');
      H.assertEqual(sanji._finisherActive, true, 'Sanji last letter must trigger Diable Jambe finisher');
      H.assertEqual(sanji._finisherType, 'sanji_diable');
      for (let s = 0; s < 14; s++) sanji.update(0.05);
      H.assertEqual(sanji._finisherRamHit, true, 'Sanji Diable Jambe must impact alien mid-sequence');
    });

    it('triggers Commander Cody DC-15 Blaster Barrage and Ronaldo Flaming Bicycle Kick finishers in Street Alien Fighter', () => {
      const cody = new TG.Game.StreetAlienFighter({ difficulty: 'easy', characterId: 'cody', rng: makeRng(31) });
      for (let i = 0; i < cody.word.length; i++) {
        cody.handleChar(cody.word[i]);
        H.assertEqual(cody.lastAttackType, 'punch', 'Commander Cody fires DC-15 blaster on every attack');
      }
      H.assertEqual(cody.phase, 'alien_ko');
      H.assertEqual(cody._finisherActive, true, 'Cody last letter must trigger DC-15 Blaster Barrage');
      H.assertEqual(cody._finisherType, 'cody_barrage');
      for (let s = 0; s < 16; s++) cody.update(0.05);
      H.assertEqual(cody._finisherRamHit, true, 'Cody Blaster Barrage must impact alien mid-sequence');

      const ronaldo = new TG.Game.StreetAlienFighter({ difficulty: 'easy', characterId: 'ronaldo', rng: makeRng(31) });
      for (let i = 0; i < ronaldo.word.length; i++) ronaldo.handleChar(ronaldo.word[i]);
      H.assertEqual(ronaldo.phase, 'alien_ko');
      H.assertEqual(ronaldo._finisherActive, true, 'Ronaldo last letter must trigger Flaming Bicycle Kick');
      H.assertEqual(ronaldo._finisherType, 'ronaldo_bicycle');
      for (let s = 0; s < 16; s++) ronaldo.update(0.05);
      H.assertEqual(ronaldo._finisherRamHit, true, 'Ronaldo Flaming Bicycle Kick must impact alien mid-sequence');
    });

    it('triggers Link Hylian Shield Block + Master Sword Final Stab and Lil Timmy iPad Throw finishers in Street Alien Fighter', () => {
      const link = new TG.Game.StreetAlienFighter({ difficulty: 'ultra', characterId: 'link', rng: makeRng(41) });
      // Link starts combat, raises Hylian Shield with SPACE, and blocks an Ultra 1-Hit KO punch!
      H.assertEqual(link.handleChar(link.word[0]).hit, true);
      H.assertEqual(link.lastAttackType, 'punch', 'Link uses Master Sword slashes on every attack');
      for (let s = 0; s < 14; s++) link.update(0.05); // 0.70s elapsed
      H.assertEqual(link.handleChar(' ').shielded, true, 'SPACE must raise Link Hylian Shield');
      for (let s = 0; s < 7; s++) link.update(0.05); // Alien strikes at 1.0s while shield is raised!
      H.assertEqual(link.hp, 100, 'Link Hylian Shield must block 100% of damage even in Ultra 1-Hit KO');
      H.assertEqual(link.phase, 'opening', 'Hylian Shield block must grant an instant 1.0s counter opening');

      for (let i = 1; i < link.word.length; i++) {
        link.handleChar(link.word[i]);
        H.assertEqual(link.lastAttackType, 'punch', 'Link uses Master Sword slashes on every attack');
      }
      H.assertEqual(link.phase, 'alien_ko');
      H.assertEqual(link._finisherActive, true, 'Link last letter must trigger Master Sword Final Stab');
      H.assertEqual(link._finisherType, 'link_master_stab');
      for (let s = 0; s < 16; s++) link.update(0.05);
      H.assertEqual(link._finisherRamHit, true, 'Link Master Sword Stab must impact alien mid-sequence');

      const timmy = new TG.Game.StreetAlienFighter({ difficulty: 'easy', characterId: 'lil_timmy', rng: makeRng(41) });
      for (let i = 0; i < timmy.word.length; i++) timmy.handleChar(timmy.word[i]);
      H.assertEqual(timmy.phase, 'alien_ko');
      H.assertEqual(timmy._finisherActive, true, 'Lil Timmy last letter must trigger Giant iPad Throw');
      H.assertEqual(timmy._finisherType, 'timmy_ipad');
      for (let s = 0; s < 16; s++) timmy.update(0.05);
      H.assertEqual(timmy._finisherRamHit, true, 'Lil Timmy iPad Throw must smash alien mid-sequence');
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

  H.describe('Character Builder (Custom Hero Persistence & Combat)', (it) => {
    it('normalizes, saves, exports/imports custom heroes and fights as a normal arcade hero', () => {
      const mem = makeMemoryStorage();
      const store = new TG.Core.StorageManager(mem, 'test_custom_hero');

      // Sanitization handles bad colors/gear/tags cleanly
      const saved = store.setCustomHero({
        name: '<Blaze>   Knight',
        headgear: 'crown',
        hairColor: '#facc15',
        skinColor: 'not-a-hex',
        eyeColor: '#22c55e',
        outfitColor: '#ef4444',
        pantsColor: '#0f172a',
        gloveColor: '#38bdf8',
        accessory: 'visor'
      });
      H.assertEqual(saved.name, 'Blaze Knight');
      H.assertEqual(saved.headgear, 'crown');
      H.assertEqual(saved.skinColor, '#f1c27d', 'Invalid hex must fall back to default skin tone');
      H.assertEqual(saved.accessory, 'visor');
      H.assertEqual(store.setSelectedCharacter('custom'), true);

      // Export & import preserves custom hero across backups
      const json = store.exportJSON();
      const store2 = new TG.Core.StorageManager(makeMemoryStorage(), 'test_custom_hero_2');
      H.assertEqual(store2.importJSON(json).ok, true);
      const prof2 = store2.getActiveProfile();
      H.assertEqual(prof2.selectedCharacter, 'custom');
      H.assertEqual(prof2.customHero.name, 'Blaze Knight');
      H.assertEqual(prof2.customHero.headgear, 'crown');
      H.assertEqual(prof2.customHero.accessory, 'visor');

      const resolved = TG.Game.Characters.getById('custom', prof2);
      H.assertEqual(resolved.name, 'Blaze Knight');
      H.assert(resolved.outfit.includes('Royal Crown') && resolved.outfit.includes('Laser Visor'));

      // Custom Hero plays Street Alien Fighter with normal punches & kicks (non-stretchy)
      const f = new TG.Game.StreetAlienFighter({ difficulty: 'easy', characterId: 'custom', rng: makeRng(15) });
      for (let i = 0; i < f.word.length; i++) f.handleChar(f.word[i]);
      H.assertEqual(f.phase, 'alien_ko');
      H.assertEqual(f._finisherActive, false, 'Custom hero uses normal arcade attacks, not stretchy finisher');
    });
  });

  H.describe('Game 4: Space Starfighter (20 Levels, Shields, Ultra 1-Hit KO & Mothership Boss)', (it) => {
    it('fires twin lasers on correct letters, destroys alien ships across 20 levels, and defeats Level 20 Mothership', () => {
      let summary = null;
      const s = new TG.Game.SpaceStarfighter({
        difficulty: 'hard',
        characterId: 'sanan',
        rng: makeRng(77),
        onFinish: (res) => { summary = res; }
      });
      H.assertEqual(s.maxLevel, 20);
      H.assertEqual(s.shields, 3);
      H.assertEqual(s.shipClass, 'saucer');

      for (let lvl = 1; lvl <= 20; lvl++) {
        if (lvl === 20) {
          H.assertEqual(s.shipClass, 'mothership', 'Level 20 must be Giant Alien Mothership Boss');
          H.assert(s.word.includes(' '), 'Level 20 Hard Mothership must use a long space sentence');
        }
        const w = s.word;
        for (let i = 0; i < w.length; i++) {
          H.assertEqual(s.handleChar(w[i]).hit, true);
        }
        H.assertEqual(s.phase, 'ship_explode');
        for (let step = 0; step < 36; step++) s.update(0.05);
      }
      H.assertEqual(s.phase, 'victory');
      H.assert(summary && summary.victory === true && summary.levelReached === 20);
    });

    it('enforces 3 shields in Easy and instant 1-Hit KO in Ultra when enemy reaches starfighter', () => {
      const easy = new TG.Game.SpaceStarfighter({ difficulty: 'easy', characterId: 'ninja', rng: makeRng(12) });
      easy.handleChar(easy.word[0]);
      easy.enemyX = 326;
      easy.update(0.05);
      H.assertEqual(easy.shields, 2, 'Easy collision must cost 1 shield');
      H.assertEqual(easy.phase, 'flying', 'Easy mode must continue with remaining shields');
      H.assert(easy.enemyX >= 700, 'Enemy ship must bounce back after shield hit for fair recovery');

      let ultraSummary = null;
      const ultra = new TG.Game.SpaceStarfighter({
        difficulty: 'ultra',
        characterId: 'custom',
        rng: makeRng(12),
        onFinish: (res) => { ultraSummary = res; }
      });
      H.assertEqual(ultra.maxShields, 1, 'Ultra mode must have 1 shield (1-hit KO)');
      ultra.handleChar(ultra.word[0]);
      ultra.enemyX = 326;
      ultra.update(0.05);
      H.assertEqual(ultra.shields, 0);
      H.assertEqual(ultra.phase, 'player_ko_fall');
      for (let step = 0; step < 20; step++) ultra.update(0.05);
      H.assertEqual(ultra.phase, 'ko');
      H.assert(ultraSummary && ultraSummary.victory === false);
    });
  });

  H.describe('Game 5: Geometry Dash (Easy, Ultra Sentence, Godly Paragraph & Black Nika)', (it) => {
    it('supports Easy (wide obstacle spacing), Ultra, and Godly, transforms via portal, and ignores wrong letters', () => {
      H.assertThrows(() => new TG.Game.GeometryDashGame({ difficulty: 'hard', characterId: 'sanan' }), 'Must reject Hard');

      const ez = new TG.Game.GeometryDashGame({ difficulty: 'easy', characterId: 'sanan', rng: makeRng(44) });
      const u = new TG.Game.GeometryDashGame({ difficulty: 'ultra', characterId: 'sanan', rng: makeRng(44) });
      H.assertEqual(ez.maxLevel, 1, 'Geometry Dash Easy must have 1 epic level');
      H.assert(ez.runSpeed < u.runSpeed, 'Easy mode must scroll slower than Ultra');
      const ezGap = ez._obstacles[1].x - ez._obstacles[0].x;
      const uGap = u._obstacles[1].x - u._obstacles[0].x;
      H.assert(ezGap > uGap + 150, 'Easy mode must space obstacles much farther apart than Ultra');

      H.assertEqual(u.maxLevel, 1, 'Geometry Dash must have 1 epic level per mode');
      H.assert(u.word.includes(' ') && u.word.length >= 45 && u.word.length <= 100, 'Ultra must use a full sentence');
      H.assertEqual(u.phase, 'portal_intro', 'Must start with hero walking into neon Geometry Portal');

      // Ultra mode shows uppercase letters AND 'SPACE' underneath obstacles; Godly mode returns null!
      const spaceIdx = u.word.indexOf(' ');
      H.assertEqual(u.getUltraObstacleKeyLabel(0), u.word[0].toUpperCase(), 'Ultra shows next letter under obstacle');
      H.assertEqual(u.getUltraObstacleKeyLabel(spaceIdx), 'SPACE', 'Ultra shows SPACE under obstacle for space bar');
      const gCheck = new TG.Game.GeometryDashGame({ difficulty: 'godly', characterId: 'luffy', rng: makeRng(44) });
      H.assertEqual(gCheck.getUltraObstacleKeyLabel(0), null, 'Godly mode must NOT show obstacle letter hints');

      // Advance portal intro -> transforms hero into Geometry Dash Cube
      for (let i = 0; i < 20; i++) u.update(0.05);
      H.assertEqual(u.transformedToCube, true);
      H.assertEqual(u.phase, 'dashing');

      // Wrong letter -> cube does NOT jump and nothing happens!
      const bad = u.word[0] === 'z' ? 'q' : 'z';
      const miss = u.handleChar(bad);
      H.assertEqual(miss.hit, false);
      H.assertEqual(u.grounded, true, 'Wrong letter must NOT jump the cube');
      H.assertEqual(u.cubeVy, 0, 'Wrong letter must not change vertical velocity');
      H.assertEqual(u.charIndex, 0, 'Wrong letter must not advance sentence');

      // Correct letter -> cube JUMPS with real physics!
      const hit = u.handleChar(u.word[0]);
      H.assertEqual(hit.hit, true);
      H.assertEqual(u.grounded, false, 'Correct letter must jump the cube');
      H.assert(u.cubeVy < 0, 'Jump must apply upward velocity');
      H.assertEqual(u.charIndex, 1);

      // Running straight into a spike without jumping shatters cube (1-hit KO!)
      u.cubeY = 404 - 22;
      u.cubeVy = 0;
      u.grounded = true;
      u.worldX = u._obstacles[0].x;
      u.update(0.016);
      H.assertEqual(u.phase, 'cube_shatter_ko', 'Hitting obstacle must 1-hit shatter cube');
    });

    it('uses a full paragraph in Godly, triggers Black Nika pause after word 1 + space, and unlocks Black Nika on clear', () => {
      const g = new TG.Game.GeometryDashGame({ difficulty: 'godly', characterId: 'luffy', rng: makeRng(88) });
      H.assertEqual(g.characterId, 'luffy', 'Godly mode must use regular Luffy');
      H.assert(g.runSpeed < 300, 'Godly mode must scroll at a fair readable speed (< 300 px/s)');
      const gGap = g._obstacles[1].x - g._obstacles[0].x;
      H.assert(gGap >= 400, 'Godly mode must space obstacles generously apart (>= 400 px)');
      H.assert(g.word.length >= 140 && g.word.length <= 180, 'Godly mode must use a tight, beatable paragraph');
      for (let i = 0; i < 20; i++) g.update(0.05); // finish portal intro

      // Type the first word + space -> BLACK NIKA PAUSES THE GAME!
      const stopAt = g.firstWordSpaceEnd;
      for (let i = 0; i < stopAt; i++) {
        g.handleChar(g.word[i]);
        // Keep cube safely grounded between synthetic rapid keystrokes
        g.grounded = true;
        g.cubeVy = 0;
        g.cubeY = 404 - 22;
      }
      H.assertEqual(g.nikaTriggered, true, 'Black Nika must trigger right after first word + space');
      H.assertEqual(g.phase, 'nika_pause', 'Black Nika must pause the game in Godly mode');

      // After dramatic pause ends, gameplay resumes with Black Nika active in background messing with terrain!
      for (let s = 0; s < 50; s++) g.update(0.05);
      H.assertEqual(g.phase, 'dashing');
      H.assertEqual(g.nikaActive, true, 'Black Nika must remain active in background messing with terrain');
      H.assert(g.runSpeed <= 280, 'Godly speed after Black Nika resumes must remain fair');
      for (let k = 1; k < g._obstacles.length; k++) {
        H.assert(
          g._obstacles[k].x - g._obstacles[k - 1].x >= 380,
          'Post-Nika runway shift must never stack two obstacles close together'
        );
      }

      // Godly stays true Geometry Dash 1-Hit KO on obstacle collision!
      g.cubeY = 404 - 22;
      g.cubeVy = 0;
      g.grounded = true;
      g.worldX = g._obstacles[0].x;
      g.update(0.016);
      H.assertEqual(g.phase, 'cube_shatter_ko', 'Hitting obstacle in Godly must 1-hit shatter cube');

      // Reward check: beating Godly unlocks playable Black Nika!
      const store = new TG.Core.StorageManager(makeMemoryStorage(), 'test_nika_unlock');
      H.assertEqual(TG.Game.Characters.isUnlocked('black_nika', store.getActiveProfile()), false, 'Black Nika starts locked');
      const rec = store.recordRun({
        gameId: 'dash',
        difficulty: 'godly',
        characterId: 'luffy',
        victory: true,
        levelReached: 1,
        maxLevel: 1,
        wpm: 48,
        accuracy: 96,
        wordsCompleted: 1,
        correctKeys: 160,
        totalKeys: 165,
        durationSec: 40
      });
      H.assert(rec.newlyUnlockedHeroes.includes('Black Nika'), 'Beating Godly must announce Black Nika unlock');
      H.assertEqual(TG.Game.Characters.isUnlocked('black_nika', store.getActiveProfile()), true);
      H.assertEqual(store.setSelectedCharacter('black_nika'), true, 'Unlocked Black Nika must be selectable');
    });
  });

  H.describe('Online Leaderboard & Unique Player IDs', (it) => {
    it('assigns unique persistent playerId per profile, preserves across backup, and ranks/deduplicates Top 10 cleanly', () => {
      const store = new TG.Core.StorageManager(makeMemoryStorage(), 'test_lb_profiles');
      const p1 = store.getActiveProfile();
      const p2 = store.createProfile('Sanan');
      const p3 = store.createProfile('Sanan'); // Same display name, MUST have distinct playerId!

      H.assert(typeof p1.playerId === 'string' && p1.playerId.startsWith('plr_'), 'Default profile needs unique playerId');
      H.assert(p2.playerId !== p3.playerId, 'Two profiles with identical display names must have unique playerIds');
      H.assertEqual(TG.Core.LeaderboardUtil.getPlayerTag(p2.playerId).length, 5, 'Tag must be #XXXX');

      // Export & Import preserves playerId
      const backup = store.exportJSON();
      const store2 = new TG.Core.StorageManager(makeMemoryStorage(), 'test_lb_profiles_2');
      H.assertEqual(store2.importJSON(backup).ok, true);
      const importedIds = store2.getProfiles().map((p) => p.playerId);
      H.assert(importedIds.includes(p2.playerId) && importedIds.includes(p3.playerId), 'Backup must preserve playerIds');

      // Deduplication keeps each player's personal best per (game, difficulty) & ranks Victory -> Level -> WPM -> Acc
      const client = new TG.Core.LeaderboardClient({
        fetchFn: () => Promise.reject(new Error('offline'))
      });
      const sampleScores = [
        { playerId: 'plr_aaaa1111', name: 'Sanan', game: 'fighter', difficulty: 'ultra', hero: 'Gear 5 Luffy', wpm: 42, accuracy: 95, level: 5, victory: true },
        { playerId: 'plr_aaaa1111', name: 'Sanan', game: 'fighter', difficulty: 'ultra', hero: 'Black Nika', wpm: 60, accuracy: 98, level: 5, victory: true },
        { playerId: 'plr_bbbb2222', name: 'Sanan', game: 'fighter', difficulty: 'ultra', hero: 'Luffy', wpm: 55, accuracy: 97, level: 5, victory: true },
        { playerId: 'plr_cccc3333', name: 'Alex', game: 'fighter', difficulty: 'ultra', hero: 'Ninja', wpm: 80, accuracy: 99, level: 3, victory: false },
        { playerId: 'plr_dddd4444', name: 'Maya', game: 'dash', difficulty: 'godly', hero: 'Luffy', wpm: 48, accuracy: 96, level: 1, victory: true }
      ];

      const fighterUltra = client.filterAndRank(sampleScores, { game: 'fighter', difficulty: 'ultra', limit: 10 });
      H.assertEqual(fighterUltra.length, 3, 'Duplicate playerId in same game+diff must be deduplicated to personal best');
      H.assertEqual(fighterUltra[0].playerId, 'plr_aaaa1111', '60 WPM victory must rank #1');
      H.assertEqual(fighterUltra[0].wpm, 60, 'Personal best (60 WPM) must win over 42 WPM');
      H.assertEqual(fighterUltra[1].playerId, 'plr_bbbb2222', '55 WPM victory must rank #2');
      H.assertEqual(fighterUltra[2].playerId, 'plr_cccc3333', 'Non-victory KO must rank below victories even with higher WPM');

      const dashGodly = client.filterAndRank(sampleScores, { game: 'dash', difficulty: 'godly', limit: 10 });
      H.assertEqual(dashGodly.length, 1);
      H.assertEqual(dashGodly[0].name, 'Maya');

      // Local offline fallback builds cleanly from profiles' recorded runs
      store.recordRun({
        gameId: 'platformer',
        difficulty: 'easy',
        characterId: 'sanan',
        victory: true,
        levelReached: 20,
        maxLevel: 20,
        wpm: 44,
        accuracy: 97,
        wordsCompleted: 20,
        correctKeys: 120,
        totalKeys: 124,
        durationSec: 32
      });
      const localScores = TG.Core.LeaderboardUtil.buildLocalFallbackScores(store.getProfiles());
      H.assert(localScores.length >= 1 && localScores[0].wpm === 44, 'Local fallback should surface recorded runs');
      H.assertEqual(localScores[0].accuracy, 97, 'Local fallback must preserve exact real accuracy (97%), NEVER fake 100%!');
      H.assertEqual(localScores[0].hero, 'Sanan', 'Local fallback must preserve exact hero used in that run');

      // Accurate cross-game & cross-difficulty ranking:
      // 1) Godly 1/1 & Ultra 3D Boss 1/1 & Hard 5/5 wins MUST rank above Easy 20/20 wins!
      // 2) Clean accurate typer (50 WPM @ 100%) beats sloppy key-masher (55 WPM @ 70%)!
      // 3) Exact ties share identical competition rank (1, 1, 3)!
      const fairMix = [
        { playerId: 'plr_easy1111', name: 'EasyWin', game: 'platformer', difficulty: 'easy', hero: 'Sanan', wpm: 45, accuracy: 96, level: 20, victory: true },
        { playerId: 'plr_hard2222', name: 'HardWin', game: 'platformer', difficulty: 'hard', hero: 'Zoro', wpm: 45, accuracy: 96, level: 5, victory: true },
        { playerId: 'plr_boss3333', name: 'BossWin', game: 'boss3d', difficulty: 'ultra', hero: 'Link', wpm: 50, accuracy: 100, level: 1, victory: true },
        { playerId: 'plr_mash4444', name: 'Masher', game: 'boss3d', difficulty: 'ultra', hero: 'Cody', wpm: 55, accuracy: 70, level: 1, victory: true },
        { playerId: 'plr_godly555', name: 'GodlyWin', game: 'dash', difficulty: 'godly', hero: 'Monkey D. Luffy', wpm: 48, accuracy: 95, level: 1, victory: true }
      ];
      const allRanked = client.rankWithStats(fairMix, { game: 'all', difficulty: 'all', limit: 10, playerId: 'plr_hard2222' });
      H.assertEqual(allRanked.rows[0].name, 'GodlyWin', 'Godly 1/1 clear must rank #1 over Easy 20/20');
      H.assertEqual(allRanked.rows[1].name, 'BossWin', 'Accurate 50 WPM @ 100% Ultra clear must beat sloppy 55 WPM @ 70%');
      H.assertEqual(allRanked.rows[2].name, 'Masher', 'Ultra clear must rank above Hard clear');
      H.assertEqual(allRanked.rows[3].name, 'HardWin', 'Hard 5/5 clear must rank above Easy 20/20 clear');
      H.assertEqual(allRanked.rows[4].name, 'EasyWin');
      H.assertEqual(allRanked.myBestRank, 4, 'rankWithStats must report exact rank for active player');

      const tieTest = client.filterAndRank([
        { playerId: 'plr_tie11111', name: 'A', game: 'boss3d', difficulty: 'easy', hero: 'Link', wpm: 50, accuracy: 98, level: 1, victory: true },
        { playerId: 'plr_tie22222', name: 'B', game: 'boss3d', difficulty: 'easy', hero: 'Luffy', wpm: 50, accuracy: 98, level: 1, victory: true },
        { playerId: 'plr_tie33333', name: 'C', game: 'boss3d', difficulty: 'easy', hero: 'Zoro', wpm: 42, accuracy: 95, level: 1, victory: true }
      ], { game: 'boss3d', difficulty: 'easy', limit: 10 });
      H.assertEqual(tieTest[0].rank, 1);
      H.assertEqual(tieTest[1].rank, 1, 'Exact tie must share #1 competition rank');
      H.assertEqual(tieTest[2].rank, 3, 'Next rank after a 2-way tie for #1 must be #3');
    });
  });

  H.describe('Game 6: 3D Boss Arena (1-Level 3D Boss, WASD/Arrows Move, SPACE Dodge & 5-Game Unlock)', (it) => {
    it('enforces 5-game unlock rule, 1-level 3D boss fight with no spaces, smart WASD movement, and SPACE invincible dodge', () => {
      // 1. Unlock rule: must beat all 5 games once (platformer, dungeon, fighter, shooter, dash)
      const store = new TG.Core.StorageManager(makeMemoryStorage(), 'test_boss3d_unlock');
      const prof = store.getActiveProfile();
      H.assertEqual(TG.Game.Characters.getClearedGamesCount(prof), 0);
      const fiveGames = ['platformer', 'dungeon', 'fighter', 'shooter', 'dash'];
      for (let i = 0; i < fiveGames.length; i++) {
        H.assert(TG.Game.Characters.getClearedGamesCount(prof) < 5, 'Game 6 must stay locked before all 5 games are beaten');
        store.recordRun({
          gameId: fiveGames[i],
          difficulty: 'easy',
          characterId: 'sanan',
          victory: true,
          levelReached: 1,
          maxLevel: 1,
          wpm: 40,
          accuracy: 98,
          wordsCompleted: 5,
          correctKeys: 30,
          totalKeys: 31,
          durationSec: 20
        });
      }
      H.assertEqual(TG.Game.Characters.getClearedGamesCount(prof), 5, 'Beating all 5 games once must unlock Game 6 (5/5)');

      // 2. Difficulty hearts & pure no-space words so SPACE is 100% dedicated to 3D Dodge!
      const ez = new TG.Game.Boss3DArena({ difficulty: 'easy', characterId: 'sanan', rng: makeRng(61) });
      const hd = new TG.Game.Boss3DArena({ difficulty: 'hard', characterId: 'luffy_g5', rng: makeRng(62) });
      const ul = new TG.Game.Boss3DArena({ difficulty: 'ultra', characterId: 'black_nika', rng: makeRng(63) });
      H.assertEqual(ez.maxLevel, 1, 'Game 6 must be a 1-level boss fight');
      H.assertEqual(ez.maxLives, 5, 'Easy must start with 5 hearts');
      H.assertEqual(hd.maxLives, 3, 'Hard must start with 3 hearts');
      H.assertEqual(ul.maxLives, 1, 'Ultra must be 1-Hit KO (1 heart)');
      for (let i = 0; i < ez.words.length; i++) {
        H.assert(!ez.words[i].includes(' '), 'Game 6 words must not include spaces so SPACE always dodges');
      }

      // 3. Smart WASD: non-expected W/A/S/D moves the player in 3D with ZERO typo penalty!
      const startX = ez.playerX;
      const moveKey = ez.word[0] === 'd' ? 'a' : 'd';
      const moveRes = ez.handleChar(moveKey);
      H.assertEqual(moveRes.moved, true, 'Non-expected WASD key must move hero in 3D');
      H.assertEqual(ez.metrics.wrongKeys, 0, 'WASD movement must NOT count as a typing mistake');
      H.assert(ez.playerX !== startX, 'Player 3D X coordinate must change on A/D movement');

      // 4. SPACE triggers 3D Dodge Roll with invulnerability frames blocking boss attacks!
      const dodgeRes = ul.handleChar(' ');
      H.assertEqual(dodgeRes.dodged, true, 'SPACE must trigger 3D Dodge Roll');
      H.assert(ul._dodgeTimer > 0 && ul._invulnTimer > 0, 'Dodge must grant active dodge & invulnerability timers');
      // Place an exploding meteor right on top of player while invulnerable -> 0 damage!
      ul._hazards.push({
        type: 'meteor',
        x: ul.playerX,
        z: ul.playerZ,
        radius: 2.5,
        timer: 0.01,
        duration: 1.0,
        hitPlayer: false
      });
      ul.update(0.05);
      H.assertEqual(ul.lives, 1, 'Invincible 3D Dodge must block incoming boss meteor even in Ultra 1-Hit KO!');
      H.assertEqual(ul.phase, 'fighting');

      // 5. Typing all boss words attacks Omega Overlord 3D and triggers victory!
      let bossSummary = null;
      const winRun = new TG.Game.Boss3DArena({
        difficulty: 'easy',
        characterId: 'link',
        rng: makeRng(64),
        onFinish: (res) => { bossSummary = res; }
      });
      const initialHp = winRun.bossHp;
      while (winRun.phase === 'fighting') {
        const w = winRun.word;
        for (let i = 0; i < w.length; i++) {
          H.assertEqual(winRun.handleChar(w[i]).hit, true);
        }
      }
      H.assert(winRun.bossHp === 0 && initialHp > 0, 'Typing attacks must drain Omega Overlord 3D HP to 0');
      H.assertEqual(winRun.phase, 'boss_explode');
      for (let s = 0; s < 40; s++) winRun.update(0.05);
      H.assertEqual(winRun.phase, 'victory');
      H.assert(bossSummary && bossSummary.victory === true && bossSummary.levelReached === 1);

      // Recording Boss 3D clear unlocks boss3d_clear achievement AND BOTH Omega Overlord & Doctor Doom!
      H.assertEqual(TG.Game.Characters.isUnlocked('omega_overlord', prof), false, 'Omega Overlord starts locked before beating Game 6');
      H.assertEqual(TG.Game.Characters.isUnlocked('dr_doom', prof), false, 'Doctor Doom starts locked before beating Game 6');
      H.assertEqual(store.setSelectedCharacter('omega_overlord'), false, 'Locked Omega Overlord cannot be equipped');
      H.assertEqual(store.setSelectedCharacter('dr_doom'), false, 'Locked Doctor Doom cannot be equipped');
      const recBoss = store.recordRun({
        gameId: 'boss3d',
        difficulty: 'easy',
        characterId: 'link',
        victory: true,
        levelReached: 1,
        maxLevel: 1,
        wpm: 45,
        accuracy: 97,
        wordsCompleted: winRun.words.length,
        correctKeys: 60,
        totalKeys: 62,
        durationSec: 25
      });
      H.assert(recBoss.newlyUnlocked.some((a) => a.id === 'boss3d_clear'), 'Beating Game 6 must unlock 3D Titan Slayer achievement');
      H.assert(recBoss.newlyUnlockedHeroes.includes('Omega Overlord'), 'Beating Game 6 must announce Omega Overlord unlock');
      H.assert(recBoss.newlyUnlockedHeroes.includes('Doctor Doom'), 'Beating Game 6 must announce Doctor Doom unlock');
      H.assertEqual(TG.Game.Characters.isUnlocked('omega_overlord', prof), true);
      H.assertEqual(TG.Game.Characters.isUnlocked('dr_doom', prof), true);
      H.assertEqual(store.setSelectedCharacter('omega_overlord'), true, 'Unlocked Omega Overlord must be selectable');
      H.assertEqual(store.setSelectedCharacter('dr_doom'), true, 'Unlocked Doctor Doom must be selectable');

      // Both Game 6 unlockable heroes trigger epic finishers in Street Alien Fighter!
      const omegaFight = new TG.Game.StreetAlienFighter({ difficulty: 'easy', characterId: 'omega_overlord', rng: makeRng(71) });
      for (let i = 0; i < omegaFight.word.length; i++) omegaFight.handleChar(omegaFight.word[i]);
      H.assertEqual(omegaFight.phase, 'alien_ko');
      H.assertEqual(omegaFight._finisherType, 'omega_orbital', 'Omega Overlord must trigger Omega Orbital Sky Laser finisher');
      for (let s = 0; s < 16; s++) omegaFight.update(0.05);
      H.assertEqual(omegaFight._finisherRamHit, true, 'Omega Orbital Laser must impact mid-sequence');

      const doomFight = new TG.Game.StreetAlienFighter({ difficulty: 'easy', characterId: 'dr_doom', rng: makeRng(71) });
      for (let i = 0; i < doomFight.word.length; i++) doomFight.handleChar(doomFight.word[i]);
      H.assertEqual(doomFight.phase, 'alien_ko');
      H.assertEqual(doomFight._finisherType, 'doom_mech_bot', 'Doctor Doom must trigger Giant Doombot Mech finisher');
      for (let s = 0; s < 16; s++) doomFight.update(0.05);
      H.assertEqual(doomFight._finisherRamHit, true, 'Giant Doombot Mega-Laser must impact mid-sequence');

      // 6. All 16 characters render cleanly!
      const c = document.createElement('canvas');
      c.width = 640;
      c.height = 360;
      const gCtx = c.getContext('2d');
      const roster = TG.Game.Characters.ROSTER;
      H.assertEqual(roster.length, 16);
      for (let i = 0; i < roster.length; i++) {
        const ch = roster[i];
        const st = TG.Game.Boss3DArena.getHero3DStyle(ch.id);
        H.assert(st && Array.isArray(st.torso) && st.torso.length === 3, ch.id + ' must have valid 3D torso RGB');
        TG.Game.Boss3DArena.drawHero3D(gCtx, ch.id, 0, 0, 3.6, {
          W: 640, H: 360, camX: 0, camY: 3.55, camZ: -4.6, time: 1.2, pose: 'punch', isMoving: true, walkPhase: 2.0
        });
      }
      H.assert(TG.Game.Boss3DArena.getHero3DStyle('lil_timmy').scale < 0.65, 'Lil Timmy must stay half-size in 3D too');
      H.assertEqual(TG.Game.Boss3DArena.getHero3DStyle('luffy').headgear, 'straw_hat');
      H.assertEqual(TG.Game.Boss3DArena.getHero3DStyle('link').shield, 'hylian_shield');
      H.assertEqual(TG.Game.Boss3DArena.getHero3DStyle('black_nika').weapon, 'lightning_sword');
    });
  });

  window.addEventListener('DOMContentLoaded', () => {
    H.runAll(document.getElementById('testReport'));
  });
})(window);
