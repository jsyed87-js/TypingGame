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

  const VALID_GAMES = ['platformer', 'dungeon', 'fighter', 'shooter', 'dash'];
  const VALID_DIFFS = ['easy', 'hard', 'ultra', 'godly'];
  const CACHE_TTL_MS = 20000;
  const REQUEST_TIMEOUT_MS = 15000;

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
   * Compare two leaderboard entries (higher is better).
   * Order: Victory -> Level -> WPM -> Accuracy.
   * @param {Object} a
   * @param {Object} b
   * @returns {number} > 0 if a is better than b
   */
  function compareEntriesDesc(a, b) {
    return (
      (Number(Boolean(b.victory)) - Number(Boolean(a.victory))) ||
      ((Number(b.level) || 0) - (Number(a.level) || 0)) ||
      ((Number(b.wpm) || 0) - (Number(a.wpm) || 0)) ||
      ((Number(b.accuracy) || 0) - (Number(a.accuracy) || 0))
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
    const maxLvl = game === 'dash' ? 1 : (game === 'shooter' ? 20 : (difficulty === 'hard' ? 5 : 20));
    return {
      timestamp: typeof raw.timestamp === 'string' ? raw.timestamp : '',
      playerId,
      tag: getPlayerTag(playerId),
      name,
      game,
      difficulty,
      hero: String(raw.hero || '').replace(/[<>\r\n\t]+/g, '').trim().slice(0, 24) || 'Hero',
      wpm: TG.Util.clamp(Math.round(Number(raw.wpm) || 0), 0, 220),
      accuracy: TG.Util.clamp(Math.round(Number(raw.accuracy) || 0), 0, 100),
      level: TG.Util.clamp(Math.round(Number(raw.level) || 1), 1, maxLvl),
      victory: Boolean(raw.victory)
    };
  }

  /**
   * Deduplicate scores keeping only each player's personal best per (game, difficulty).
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
      if (!prev || compareEntriesDesc(entry, prev) < 0) {
        map.set(key, entry);
      }
    }
    const out = Array.from(map.values());
    out.sort(compareEntriesDesc);
    return out;
  }

  /**
   * Build local offline fallback leaderboard entries from saved profiles.
   * @param {Object[]} profiles
   * @returns {Object[]}
   */
  function buildLocalFallbackScores(profiles) {
    const rawEntries = [];
    const list = Array.isArray(profiles) ? profiles : [];
    for (let i = 0; i < list.length; i++) {
      const prof = list[i];
      if (!prof || !prof.playerId) continue;

      // Prefer detailed run logs when available
      if (Array.isArray(prof.logs)) {
        for (let j = 0; j < prof.logs.length; j++) {
          const log = prof.logs[j];
          const heroObj = TG.Game.Characters ? TG.Game.Characters.getById(log.characterId, prof) : null;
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
            victory: Boolean(log.victory)
          });
        }
      }

      // Also include any mode bests not covered by the recent 80 logs
      if (prof.bestByMode && typeof prof.bestByMode === 'object') {
        const keys = Object.keys(prof.bestByMode);
        for (let k = 0; k < keys.length; k++) {
          const parts = keys[k].split(':');
          if (parts.length !== 2) continue;
          const b = prof.bestByMode[keys[k]];
          const heroObj = TG.Game.Characters ? TG.Game.Characters.getById(prof.selectedCharacter, prof) : null;
          rawEntries.push({
            timestamp: prof.createdAt || '',
            playerId: prof.playerId,
            name: prof.name || 'User',
            game: parts[0],
            difficulty: parts[1],
            hero: heroObj ? heroObj.name : 'Hero',
            wpm: b.bestWpm || 0,
            accuracy: 100,
            level: b.bestLevel || 1,
            victory: (b.clears || 0) > 0
          });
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
        const cleaned = deduplicateBest(json.scores);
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

      const payload = {
        playerId: String(prof.playerId || '').replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 40),
        name: String(prof.name || 'User').replace(/[<>\r\n\t]+/g, '').trim().slice(0, 18) || 'User',
        game: String(sum.gameId || '').toLowerCase(),
        difficulty: String(sum.difficulty || '').toLowerCase(),
        hero: String(p.heroName || sum.characterId || 'Hero').replace(/[<>\r\n\t]+/g, '').trim().slice(0, 24),
        wpm: TG.Util.clamp(Math.round(Number(sum.wpm) || 0), 0, 220),
        accuracy: TG.Util.clamp(Math.round(Number(sum.accuracy) || 0), 0, 100),
        level: TG.Util.clamp(Math.round(Number(sum.levelReached) || 1), 1, 20),
        victory: Boolean(sum.victory)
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
     * Filter, deduplicate, and rank scores for display in the Leaderboard modal.
     * @param {Object[]} scores
     * @param {Object} [filters]
     * @param {string} [filters.game='all']
     * @param {string} [filters.difficulty='all']
     * @param {number} [filters.limit=10]
     * @returns {Object[]}
     */
    filterAndRank(scores, filters) {
      const f = filters || {};
      const game = f.game || 'all';
      const difficulty = f.difficulty || 'all';
      const limit = Number.isFinite(f.limit) ? Math.max(1, f.limit) : 10;

      const filtered = (Array.isArray(scores) ? scores : []).filter((s) => {
        if (!s) return false;
        if (game !== 'all' && s.game !== game) return false;
        if (difficulty !== 'all' && s.difficulty !== difficulty) return false;
        return true;
      });

      const ranked = deduplicateBest(filtered);
      return ranked.slice(0, limit);
    }
  }

  TG.Core.LeaderboardClient = LeaderboardClient;
  TG.Core.LeaderboardUtil = {
    LEADERBOARD_ENDPOINT,
    getPlayerTag,
    compareEntriesDesc,
    normalizeScoreEntry,
    deduplicateBest,
    buildLocalFallbackScores
  };
  TG.Core.leaderboard = new LeaderboardClient();
})(window);
