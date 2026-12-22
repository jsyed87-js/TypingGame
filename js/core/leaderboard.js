'use strict';

/**
 * @fileoverview Global Online Leaderboard client backed by Dad's Google Sheets Apps Script Web App.
 * - Uses unique persistent per-profile playerId so every player has 1 personal-best entry per (game, difficulty).
 * - Uses text/plain POST payloads to avoid CORS preflight failures on Google Apps Script.
 * - Automatically falls back to local profiles/run logs when offline or unreachable.
 */
(function (global) {
  const TG = global.TypingGame;

  const LEADERBOARD_ENDPOINT =
    'https://script.google.com/macros/s/AKfycbw-r3ojVtOCYemM2g63KqftDNulxG9SpIRi_8YBycYkXtCtLE6VBL2P6QaAHOlBLmPI/exec';

  const VALID_GAMES = ['platformer', 'dungeon', 'fighter', 'shooter', 'dash', 'boss3d'];
  const VALID_DIFFS = ['easy', 'hard', 'ultra', 'godly'];
  const DIFF_RANK = { easy: 1, hard: 2, ultra: 3, godly: 4 };
  const CACHE_TTL_MS = 12000;
  const REQUEST_TIMEOUT_MS = 15000;

  /**
   * Exact canonical max levels for every (game, difficulty) mode.
   * Ensures fair cross-game and cross-difficulty progress ranking (1-level, 5-level & 20-level modes).
   * @param {string} game
   * @param {string} difficulty
   * @returns {number}
   */
  function getMaxLevelForMode(game, difficulty) {
    const g = String(game || '').toLowerCase();
    const d = String(difficulty || '').toLowerCase();
    if (g === 'dash' || g === 'boss3d') return 1;
    if (g === 'shooter') return 20;
    if (g === 'fighter') return d === 'hard' ? 5 : 20;
    return (d === 'hard' || d === 'ultra') ? 5 : 20;
  }

  /**
   * Difficulty prestige rank (Godly > Ultra > Hard > Easy).
   * @param {string} difficulty
   * @returns {number}
   */
  function getDifficultyRank(difficulty) {
    return DIFF_RANK[String(difficulty || '').toLowerCase()] || 0;
  }

  /**
   * Completion ratio (0..1): victories are 1.0; KOs are exact fraction of levels reached.
   * @param {Object} entry
   * @returns {number}
   */
  function getCompletionRatio(entry) {
    if (!entry) return 0;
    if (entry.victory) return 1;
    const maxLvl = Math.max(1, Number(entry.maxLevel) || getMaxLevelForMode(entry.game, entry.difficulty));
    const lvl = TG.Util.clamp(Number(entry.level) || 1, 1, maxLvl);
    // Keep non-victory progress strictly below 1.0 even if KO'd on the final level
    return Math.min(0.999, lvl / maxLvl);
  }

  /**
   * Accuracy-weighted effective typing speed (rewards clean accurate typing over wild key-mashing!).
   * @param {Object} entry
   * @returns {number}
   */
  function getNetWpm(entry) {
    const wpm = Math.max(0, Number(entry && entry.wpm) || 0);
    const acc = TG.Util.clamp(Number(entry && entry.accuracy) || 0, 0, 100);
    return Math.round(wpm * (acc / 100) * 10) / 10;
  }

  /**
   * Derive a short 4-character discriminator tag from a playerId (e.g. '#4F9A').
   * @param {string} playerId
   * @returns {string}
   */
  function getPlayerTag(playerId) {
    const clean = String(playerId || '').replace(/[^a-zA-Z0-9_-]/g, '');
    if (!clean) return '#0000';
    return '#' + clean.slice(-4).toUpperCase().padStart(4, '0');
  }

  /**
   * Fair, accurate leaderboard comparator (returns < 0 if `a` ranks ahead of `b`).
   * Order:
   *  1. Victory (CLEARED always beats KO)
   *  2. Completion % (4/5 = 80% beats 4/20 = 20%; all clears tie at 100%)
   *  3. Difficulty Tier (GODLY > ULTRA > HARD > EASY when viewing All Modes)
   *  4. Accuracy-Weighted Net Speed (WPM * Accuracy %)
   *  5. Raw WPM -> Accuracy % -> Raw Level
   * @param {Object} a
   * @param {Object} b
   * @returns {number}
   */
  function compareEntriesDesc(a, b) {
    const vDiff = Number(Boolean(b.victory)) - Number(Boolean(a.victory));
    if (vDiff !== 0) return vDiff;

    const progDiff = getCompletionRatio(b) - getCompletionRatio(a);
    if (Math.abs(progDiff) > 0.0005) return progDiff;

    const diffTier = getDifficultyRank(b.difficulty) - getDifficultyRank(a.difficulty);
    if (diffTier !== 0) return diffTier;

    const netDiff = getNetWpm(b) - getNetWpm(a);
    if (Math.abs(netDiff) > 0.05) return netDiff;

    return (
      ((Number(b.wpm) || 0) - (Number(a.wpm) || 0)) ||
      ((Number(b.accuracy) || 0) - (Number(a.accuracy) || 0)) ||
      ((Number(b.level) || 0) - (Number(a.level) || 0))
    );
  }

  /**
   * Sanitize an incoming score row from the server or local fallback.
   * @param {*} raw
   * @returns {Object|null}
   */
  function normalizeScoreEntry(raw) {
    if (!raw || typeof raw !== 'object') return null;
    const playerId = String(raw.playerId || '').replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 40);
    const name = String(raw.name || '').replace(/[<>\r\n\t]+/g, '').trim().slice(0, 18);
    const game = String(raw.game || '').toLowerCase();
    const difficulty = String(raw.difficulty || '').toLowerCase();
    if (!playerId || !name || !VALID_GAMES.includes(game) || !VALID_DIFFS.includes(difficulty)) {
      return null;
    }
    const maxLevel = getMaxLevelForMode(game, difficulty);
    const victory = Boolean(raw.victory);
    const wpm = TG.Util.clamp(Math.round(Number(raw.wpm) || 0), 0, 220);
    const accuracy = TG.Util.clamp(Math.round(Number(raw.accuracy) || 0), 0, 100);
    const level = victory
      ? maxLevel
      : TG.Util.clamp(Math.round(Number(raw.level) || 1), 1, maxLevel);
    // Reject empty zero-typing non-victory noise entries
    if (!victory && wpm <= 0 && level <= 1) {
      return null;
    }
    const progressPct = victory ? 100 : Math.min(99, Math.round((level / maxLevel) * 100));
    const netWpm = Math.round(wpm * (accuracy / 100));
    return {
      timestamp: typeof raw.timestamp === 'string' ? raw.timestamp : '',
      playerId,
      tag: getPlayerTag(playerId),
      name,
      game,
      difficulty,
      hero: String(raw.hero || '').replace(/[<>\r\n\t]+/g, '').trim().slice(0, 24) || 'Hero',
      wpm,
      netWpm,
      accuracy,
      level,
      maxLevel,
      progressPct,
      victory,
      localOnly: Boolean(raw.localOnly)
    };
  }

  /**
   * Deduplicate scores keeping only each player's personal best per (game, difficulty)
   * and assign accurate competition ranks (exact ties share the same rank: 1, 2, 2, 4).
   * @param {Object[]} list
   * @returns {Object[]}
   */
  function deduplicateBest(list) {
    const map = new Map();
    for (let i = 0; i < list.length; i++) {
      const entry = normalizeScoreEntry(list[i]);
      if (!entry) continue;
      const key = entry.playerId + ':' + entry.game + ':' + entry.difficulty;
      const prev = map.get(key);
      if (!prev) {
        map.set(key, entry);
      } else {
        const cmp = compareEntriesDesc(entry, prev);
        // Prefer better score; on exact tie prefer verified online row over localOnly
        if (cmp < 0 || (cmp === 0 && prev.localOnly && !entry.localOnly)) {
          map.set(key, entry);
        }
      }
    }
    const out = Array.from(map.values());
    out.sort(compareEntriesDesc);
    for (let i = 0; i < out.length; i++) {
      if (i === 0) {
        out[i].rank = 1;
      } else {
        out[i].rank = compareEntriesDesc(out[i], out[i - 1]) === 0 ? out[i - 1].rank : (i + 1);
      }
    }
    return out;
  }

  /**
   * Build accurate local leaderboard entries from saved profiles without fabricating accuracy
   * or mixing stats across separate runs.
   * @param {Object[]} profiles
   * @param {boolean} [markLocalOnly=false]
   * @returns {Object[]}
   */
  function buildLocalFallbackScores(profiles, markLocalOnly) {
    const rawEntries = [];
    const list = Array.isArray(profiles) ? profiles : [];
    for (let i = 0; i < list.length; i++) {
      const prof = list[i];
      if (!prof || !prof.playerId) continue;

      const loggedModes = new Set();

      // 1. Real single-run logs (100% accurate WPM, accuracy, level & hero!)
      if (Array.isArray(prof.logs)) {
        for (let j = 0; j < prof.logs.length; j++) {
          const log = prof.logs[j];
          if (!log || !log.gameId || !log.difficulty) continue;
          // Match online rule: skip instant 0-2 keystroke quits
          if (!log.victory && typeof log.correctKeys === 'number' && log.correctKeys > 0 && log.correctKeys < 3) {
            continue;
          }
          const heroObj = TG.Game.Characters ? TG.Game.Characters.getById(log.characterId, prof) : null;
          loggedModes.add(log.gameId + ':' + log.difficulty);
          rawEntries.push({
            timestamp: log.timestamp || '',
            playerId: prof.playerId,
            name: prof.name || 'User',
            game: log.gameId,
            difficulty: log.difficulty,
            hero: heroObj ? heroObj.name : (log.characterId || 'Hero'),
            wpm: log.wpm,
            accuracy: log.accuracy,
            level: log.levelReached,
            victory: Boolean(log.victory),
            localOnly: Boolean(markLocalOnly)
          });
        }
      }

      // 2. Saved bestRun snapshots (for runs older than the 80-log window) — NEVER fake 100% accuracy!
      if (prof.bestByMode && typeof prof.bestByMode === 'object') {
        const keys = Object.keys(prof.bestByMode);
        for (let k = 0; k < keys.length; k++) {
          const modeKey = keys[k];
          const parts = modeKey.split(':');
          if (parts.length !== 2) continue;
          const b = prof.bestByMode[modeKey];
          if (!b) continue;
          if (b.bestRun && typeof b.bestRun === 'object') {
            const br = b.bestRun;
            const heroObj = TG.Game.Characters ? TG.Game.Characters.getById(br.characterId, prof) : null;
            rawEntries.push({
              timestamp: br.timestamp || '',
              playerId: prof.playerId,
              name: prof.name || 'User',
              game: parts[0],
              difficulty: parts[1],
              hero: heroObj ? heroObj.name : (br.characterId || 'Hero'),
              wpm: br.wpm,
              accuracy: br.accuracy,
              level: br.level,
              victory: Boolean(br.victory),
              localOnly: Boolean(markLocalOnly)
            });
          } else if (!loggedModes.has(modeKey) && ((b.bestWpm || 0) > 0 || (b.clears || 0) > 0)) {
            // Legacy pre-v1.2.22 mode summary with no log left: never invent fake 100% accuracy!
            const heroObj = TG.Game.Characters ? TG.Game.Characters.getById(prof.selectedCharacter, prof) : null;
            rawEntries.push({
              timestamp: prof.createdAt || '',
              playerId: prof.playerId,
              name: prof.name || 'User',
              game: parts[0],
              difficulty: parts[1],
              hero: heroObj ? heroObj.name : 'Hero',
              wpm: b.bestWpm || 0,
              accuracy: typeof b.bestAccuracy === 'number' ? b.bestAccuracy : 0,
              level: b.bestLevel || 1,
              victory: (b.clears || 0) > 0,
              localOnly: Boolean(markLocalOnly)
            });
          }
        }
      }
    }
    return deduplicateBest(rawEntries);
  }

  class LeaderboardClient {
    /**
     * @param {Object} [opts]
     * @param {string} [opts.endpoint]
     * @param {Function} [opts.fetchFn]
     */
    constructor(opts) {
      const o = opts || {};
      this.endpoint = typeof o.endpoint === 'string' && o.endpoint ? o.endpoint : LEADERBOARD_ENDPOINT;
      this._fetchFn = typeof o.fetchFn === 'function' ? o.fetchFn : (typeof global.fetch === 'function' ? global.fetch.bind(global) : null);
      this._cache = null;
      this._cacheTime = 0;
      this._pendingSubmit = null;
    }

    invalidateCache() {
      this._cache = null;
      this._cacheTime = 0;
    }

    /**
     * Fetch live leaderboard scores, falling back cleanly to local profiles when offline.
     * Automatically waits for any in-flight score upload to finish first so newly posted scores appear immediately.
     * @param {Object} [opts]
     * @param {boolean} [opts.forceRefresh=false]
     * @param {Object[]} [opts.fallbackProfiles]
     * @returns {Promise<{ok: boolean, source: 'online'|'offline', scores: Object[], error?: string}>}
     */
    async fetchScores(opts) {
      const o = opts || {};
      if (this._pendingSubmit) {
        try {
          await this._pendingSubmit;
        } catch (_err) {
          // Proceed to fetch even if submit failed
        }
      }
      const now = Date.now();
      if (!o.forceRefresh && this._cache && (now - this._cacheTime) < CACHE_TTL_MS) {
        return { ok: true, source: 'online', scores: this._cache.slice() };
      }

      const fallbackProfiles = o.fallbackProfiles || (TG.Core.storage ? TG.Core.storage.getProfiles() : []);

      if (!this._fetchFn || (global.navigator && global.navigator.onLine === false)) {
        return {
          ok: true,
          source: 'offline',
          scores: buildLocalFallbackScores(fallbackProfiles),
          error: 'Offline'
        };
      }

      const controller = typeof global.AbortController === 'function' ? new global.AbortController() : null;
      const timer = controller ? setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS) : null;

      try {
        const res = await this._fetchFn(this.endpoint + '?t=' + now, {
          method: 'GET',
          cache: 'no-store',
          signal: controller ? controller.signal : undefined
        });
        if (timer) clearTimeout(timer);
        if (!res || !res.ok) {
          throw new Error('HTTP ' + (res ? res.status : 'error'));
        }
        const json = await res.json();
        if (!json || !json.ok || !Array.isArray(json.scores)) {
          throw new Error('Invalid leaderboard payload');
        }
        // Smart-merge verified local personal bests so newly beaten modes (e.g. Game 6 or offline runs) never vanish!
        const localBests = buildLocalFallbackScores(fallbackProfiles, true);
        const cleaned = deduplicateBest(json.scores.concat(localBests));
        this._cache = cleaned;
        this._cacheTime = Date.now();
        return { ok: true, source: 'online', scores: cleaned.slice() };
      } catch (err) {
        if (timer) clearTimeout(timer);
        return {
          ok: true,
          source: 'offline',
          scores: buildLocalFallbackScores(fallbackProfiles),
          error: err && err.message ? err.message : 'Network unavailable'
        };
      }
    }

    /**
     * Submit a finished run to the Global Leaderboard (Apps Script upserts personal best per PlayerId + Game + Difficulty).
     * @param {Object} params
     * @param {Object} params.profile
     * @param {Object} params.summary
     * @param {string} [params.heroName]
     * @returns {Promise<{ok: boolean, updated?: boolean, inserted?: boolean, reason?: string, offline?: boolean}>}
     */
    async submitScore(params) {
      const p = params || {};
      const prof = p.profile;
      const sum = p.summary;
      if (!prof || !sum) return { ok: false, reason: 'missing_data' };

      const game = String(sum.gameId || '').toLowerCase();
      const difficulty = String(sum.difficulty || '').toLowerCase();
      const maxLevel = getMaxLevelForMode(game, difficulty);
      const victory = Boolean(sum.victory);
      const payload = {
        playerId: String(prof.playerId || '').replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 40),
        name: String(prof.name || 'User').replace(/[<>\r\n\t]+/g, '').trim().slice(0, 18) || 'User',
        game,
        difficulty,
        hero: String(p.heroName || sum.characterId || 'Hero').replace(/[<>\r\n\t]+/g, '').trim().slice(0, 24),
        wpm: TG.Util.clamp(Math.round(Number(sum.wpm) || 0), 0, 220),
        accuracy: TG.Util.clamp(Math.round(Number(sum.accuracy) || 0), 0, 100),
        level: victory ? maxLevel : TG.Util.clamp(Math.round(Number(sum.levelReached) || 1), 1, maxLevel),
        victory
      };

      if (!payload.playerId || !VALID_GAMES.includes(payload.game) || !VALID_DIFFS.includes(payload.difficulty)) {
        return { ok: false, reason: 'invalid_payload' };
      }

      if (!this._fetchFn || (global.navigator && global.navigator.onLine === false)) {
        return { ok: false, offline: true, reason: 'offline' };
      }

      const runPost = async () => {
        const controller = typeof global.AbortController === 'function' ? new global.AbortController() : null;
        const timer = controller ? setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS) : null;

        try {
          const res = await this._fetchFn(this.endpoint, {
            method: 'POST',
            headers: { 'Content-Type': 'text/plain;charset=utf-8' },
            body: JSON.stringify(payload),
            signal: controller ? controller.signal : undefined
          });
          if (timer) clearTimeout(timer);
          if (!res || !res.ok) {
            return { ok: false, offline: true, reason: 'http_error' };
          }
          const json = await res.json();
          if (json && json.ok) {
            this.invalidateCache();
            return {
              ok: true,
              updated: Boolean(json.updated),
              inserted: Boolean(json.inserted),
              reason: json.reason || ''
            };
          }
          return { ok: false, reason: (json && json.error) || 'rejected' };
        } catch (_err) {
          if (timer) clearTimeout(timer);
          return { ok: false, offline: true, reason: 'network_error' };
        }
      };

      const prev = this._pendingSubmit;
      const promise = (prev ? prev.catch(() => {}).then(runPost) : runPost());
      this._pendingSubmit = promise;
      try {
        return await promise;
      } finally {
        if (this._pendingSubmit === promise) {
          this._pendingSubmit = null;
        }
      }
    }

    /**
     * Sync all local personal-best scores for a profile up to the Global Leaderboard.
     * @param {Object} profile
     * @returns {Promise<{ok: boolean, synced: number, skipped: number, offline?: boolean}>}
     */
    async syncLocalProfileScores(profile) {
      if (!profile || !profile.playerId) return { ok: false, synced: 0, skipped: 0 };
      const localEntries = buildLocalFallbackScores([profile]);
      if (localEntries.length === 0) return { ok: true, synced: 0, skipped: 0 };

      let synced = 0;
      let skipped = 0;
      for (let i = 0; i < localEntries.length; i++) {
        const item = localEntries[i];
        const res = await this.submitScore({
          profile,
          summary: {
            gameId: item.game,
            difficulty: item.difficulty,
            characterId: profile.selectedCharacter,
            wpm: item.wpm,
            accuracy: item.accuracy,
            levelReached: item.level,
            victory: item.victory
          },
          heroName: item.hero
        });
        if (res && res.offline) {
          return { ok: false, synced, skipped, offline: true };
        }
        if (res && res.ok && (res.inserted || res.updated)) {
          synced += 1;
        } else {
          skipped += 1;
        }
      }
      this.invalidateCache();
      return { ok: true, synced, skipped };
    }

    /**
     * Filter, deduplicate, and rank scores with full rank summary metadata (total players + active player's exact rank).
     * @param {Object[]} scores
     * @param {Object} [filters]
     * @returns {{rows: Object[], totalCount: number, myBestRank: number|null, myBestRow: Object|null}}
     */
    rankWithStats(scores, filters) {
      const f = filters || {};
      const game = f.game || 'all';
      const difficulty = f.difficulty || 'all';
      const limit = Number.isFinite(f.limit) ? Math.max(1, f.limit) : 20;
      const myPlayerId = f.playerId || '';

      const filtered = (Array.isArray(scores) ? scores : []).filter((s) => {
        if (!s) return false;
        if (game !== 'all' && s.game !== game) return false;
        if (difficulty !== 'all' && s.difficulty !== difficulty) return false;
        return true;
      });

      const ranked = deduplicateBest(filtered);
      let myBestRank = null;
      let myBestRow = null;
      if (myPlayerId) {
        for (let i = 0; i < ranked.length; i++) {
          if (ranked[i].playerId === myPlayerId) {
            myBestRank = ranked[i].rank;
            myBestRow = ranked[i];
            break;
          }
        }
      }
      return {
        rows: ranked.slice(0, limit),
        totalCount: ranked.length,
        myBestRank,
        myBestRow
      };
    }

    /**
     * Filter, deduplicate, and rank scores for display in the Leaderboard modal.
     * @param {Object[]} scores
     * @param {Object} [filters]
     * @param {string} [filters.game='all']
     * @param {string} [filters.difficulty='all']
     * @param {number} [filters.limit=10]
     * @returns {Object[]}
     */
    filterAndRank(scores, filters) {
      return this.rankWithStats(scores, filters).rows;
    }
  }

  TG.Core.LeaderboardClient = LeaderboardClient;
  TG.Core.LeaderboardUtil = {
    LEADERBOARD_ENDPOINT,
    getMaxLevelForMode,
    getDifficultyRank,
    getCompletionRatio,
    getNetWpm,
    getPlayerTag,
    compareEntriesDesc,
    normalizeScoreEntry,
    deduplicateBest,
    buildLocalFallbackScores
  };
  TG.Core.leaderboard = new LeaderboardClient();
})(window);
