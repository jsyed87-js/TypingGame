'use strict';

/**
 * @fileoverview Screen controller for Sanan's Typing Game.
 * Manages Arcade Hub, Rotating Character Select Carousel, Active Gameplay Loop,
 * Shared Dimmed KO Overlay, Victory Overlay, Pause Overlay, and Multi-Profile Stats/Logs Modal.
 * Zero unsafe .innerHTML assignments — uses safe DOM builders everywhere.
 */
(function (global) {
  const TG = global.TypingGame;

  const GAME_TITLES = {
    platformer: 'Volcano Platformer',
    dungeon: 'Pyramid Dungeon Crawl',
    fighter: 'Street Alien Fighter',
    shooter: 'Space Starfighter',
    dash: 'Geometry Dash',
    boss3d: '3D Boss Arena'
  };

  const GAME_SHORT_TITLES = {
    platformer: 'Volcano',
    dungeon: 'Pyramid',
    fighter: 'Fighter',
    shooter: 'Starfighter',
    dash: 'Geometry Dash',
    boss3d: '3D Boss'
  };

  const SUGGESTION_FORM = {
    actionUrl: 'https://docs.google.com/forms/d/e/1FAIpQLSeWCztb6AiDKsA9IqvMGz9jmaekJ2n0xwguLJYDawNghsBrGg/formResponse',
    prefillUrl: 'https://docs.google.com/forms/d/e/1FAIpQLSeWCztb6AiDKsA9IqvMGz9jmaekJ2n0xwguLJYDawNghsBrGg/viewform?usp=pp_url',
    nameEntry: 'entry.105128923',
    ideaEntry: 'entry.117395031',
    timeoutMs: 8000,
    cooldownMs: 4000
  };

  /**
   * Pure validation & sanitization for the Suggestion Box (unit-tested!).
   * @param {string} rawName Optional player name
   * @param {string} rawIdea Required suggestion text
   * @returns {{ok: boolean, name: string, idea: string, field?: 'name'|'idea', error?: string}}
   */
  function validateSuggestion(rawName, rawIdea) {
    const clean = (s) =>
      String(s || '')
        .replace(/[\u0000-\u001F\u007F]/g, ' ')
        .replace(/[<>]/g, '')
        .replace(/\s+/g, ' ')
        .trim();

    const name = clean(rawName);
    const idea = clean(rawIdea);

    if (name.length > 40) {
      return { ok: false, name, idea, field: 'name', error: 'Name must be 40 characters or fewer.' };
    }
    if (!idea) {
      return { ok: false, name, idea, field: 'idea', error: 'Please type your suggestion before sending!' };
    }
    if (idea.length < 5) {
      return { ok: false, name, idea, field: 'idea', error: 'Please write at least 5 characters for your suggestion!' };
    }
    if (idea.length > 300) {
      return { ok: false, name, idea, field: 'idea', error: 'Suggestion must be 300 characters or fewer.' };
    }
    if (!/[a-zA-Z0-9]/.test(idea)) {
      return { ok: false, name, idea, field: 'idea', error: 'Please include letters or words in your suggestion!' };
    }
    // Reject single-character keyboard-mash spam like "aaaaaaaa"
    if (/^(.)\1{4,}$/.test(idea.replace(/\s+/g, ''))) {
      return { ok: false, name, idea, field: 'idea', error: 'Please write a real idea (not repeated letters)!' };
    }

    return { ok: true, name, idea };
  }

  /**
   * Encode form body for Google Forms direct POST submission.
   * @param {string} name
   * @param {string} idea
   * @returns {URLSearchParams}
   */
  function buildSuggestionPayload(name, idea) {
    const params = new URLSearchParams();
    params.append(SUGGESTION_FORM.nameEntry, name || '');
    params.append(SUGGESTION_FORM.ideaEntry, idea);
    return params;
  }

  class AppController {
    constructor() {
      this._els = this._queryElements();
      this._activeGame = null;
      this._activeGameId = null;
      this._activeDifficulty = null;
      this._paused = false;
      this._rafId = null;
      this._lastTs = 0;
      this._hubMiniRaf = null;
      this._hubMiniTime = 0;
      this._hubHeroAction = null;
      this._hubHeroTimer = 0;
      this._hubHeroCycle = 0;
      this._hubHeroSparks = [];
      this._hubBgScene = null;
      this._splashDismissed = false;
      this._musicVizRaf = null;
      this._suggestionSending = false;
      this._lastSuggestionAt = 0;
      this._iconClickCount = 0;
      this._viewW = 1120;
      this._lastCssW = 0;
      this._lastCssH = 0;
      this._lastRenderedWord = '';
      this._lastRenderedCharIdx = -1;
      this._builderDraft = null;
      this._builderPose = 'victory';
      this._builderRaf = null;
      this._builderTime = 0;
      this._builderLastTs = 0;
      this._builderControlsBuilt = false;
      this._lbGameFilter = 'all';
      this._lbDiffFilter = 'all';
      this._lbScores = [];
      this._lbSource = 'online';

      this._carousel = new TG.UI.CharacterCarousel({
        canvas: this._els.carouselCanvas,
        nameEl: this._els.carouselName,
        roleEl: this._els.carouselRole,
        outfitEl: this._els.carouselOutfit,
        badgeEl: this._els.carouselBadge,
        selectBtn: this._els.carouselSelectBtn,
        buildBtn: this._els.carouselBuildBtn
      });

      this._keyboardHint = new TG.UI.KeyboardHint(this._els.keyboardHint);
      this._seasons = new TG.UI.Seasons.SeasonEffects(this._els.seasonCanvas);
      this._bindEvents();
      this._applyProfileToUI();
      this._showHub();
      this._bindMenuMusicAutoUnlock();
    }

    _queryElements() {
      const id = (s) => document.getElementById(s);
      return {
        titleSplash: id('titleSplash'),
        splashVersionBadge: id('splashVersionBadge'),
        splashProfileHint: id('splashProfileHint'),
        versionBadge: id('versionBadge'),
        hubScreen: id('hubScreen'),
        playScreen: id('playScreen'),

        // Hub controls
        hubBgCanvas: id('hubBgCanvas'),
        appIconBtn: id('appIconBtn'),
        profileBtn: id('profileBtn'),
        seasonBtn: id('seasonBtn'),
        musicBtn: id('musicBtn'),
        leaderboardBtn: id('leaderboardBtn'),
        statsBtn: id('statsBtn'),
        soundBtn: id('soundBtn'),
        heroMiniCanvas: id('heroMiniCanvas'),
        hubHeroName: id('hubHeroName'),
        hubHeroOutfit: id('hubHeroOutfit'),
        openCarouselBtn: id('openCarouselBtn'),
        statBestWpm: id('statBestWpm'),
        statTotalWords: id('statTotalWords'),
        statAchievements: id('statAchievements'),
        bestPlatformer: id('bestPlatformer'),
        bestDungeon: id('bestDungeon'),
        bestFighter: id('bestFighter'),
        bestShooter: id('bestShooter'),
        bestDash: id('bestDash'),
        bestBoss3d: id('bestBoss3d'),
        boss3dCard: id('boss3dCard'),
        previewPlatformer: id('previewPlatformer'),
        previewDungeon: id('previewDungeon'),
        previewFighter: id('previewFighter'),
        previewShooter: id('previewShooter'),
        previewDash: id('previewDash'),
        previewBoss3d: id('previewBoss3d'),
        godlyLockOverlay: id('godlyLockOverlay'),
        godlyLockMsg: id('godlyLockMsg'),
        godlyEquipLuffyBtn: id('godlyEquipLuffyBtn'),
        godlyOpenCharsBtn: id('godlyOpenCharsBtn'),
        godlyCloseBtn: id('godlyCloseBtn'),
        boss3dLockOverlay: id('boss3dLockOverlay'),
        boss3dLockMsg: id('boss3dLockMsg'),
        boss3dLockCloseBtn: id('boss3dLockCloseBtn'),

        // Gameplay HUD
        playGameLabel: id('playGameLabel'),
        playDiffPill: id('playDiffPill'),
        playLevelPill: id('playLevelPill'),
        playWpmPill: id('playWpmPill'),
        playAccPill: id('playAccPill'),
        toggleKbBtn: id('toggleKbBtn'),
        playSoundBtn: id('playSoundBtn'),
        pauseBtn: id('pauseBtn'),
        wordPanel: id('wordPanel'),
        wordLetters: id('wordLetters'),
        wordBanner: id('wordBanner'),
        gameCanvas: id('gameCanvas'),
        keyboardHint: id('keyboardHint'),

        // Overlays
        koOverlay: id('koOverlay'),
        koSub: id('koSub'),
        koLevel: id('koLevel'),
        koWpm: id('koWpm'),
        koAcc: id('koAcc'),
        koLbStatus: id('koLbStatus'),
        koRetryBtn: id('koRetryBtn'),
        koLbBtn: id('koLbBtn'),
        koHubBtn: id('koHubBtn'),

        victoryOverlay: id('victoryOverlay'),
        victorySub: id('victorySub'),
        vicLevel: id('vicLevel'),
        vicWpm: id('vicWpm'),
        vicAcc: id('vicAcc'),
        vicLbStatus: id('vicLbStatus'),
        vicAgainBtn: id('vicAgainBtn'),
        vicLbBtn: id('vicLbBtn'),
        vicHubBtn: id('vicHubBtn'),

        pauseOverlay: id('pauseOverlay'),
        resumeBtn: id('resumeBtn'),
        pauseRestartBtn: id('pauseRestartBtn'),
        pauseHubBtn: id('pauseHubBtn'),

        // Character Carousel Modal
        carouselOverlay: id('carouselOverlay'),
        carouselCanvas: id('carouselCanvas'),
        carouselPrevBtn: id('carouselPrevBtn'),
        carouselNextBtn: id('carouselNextBtn'),
        carouselName: id('carouselName'),
        carouselRole: id('carouselRole'),
        carouselOutfit: id('carouselOutfit'),
        carouselBadge: id('carouselBadge'),
        carouselSelectBtn: id('carouselSelectBtn'),
        carouselBuildBtn: id('carouselBuildBtn'),
        carouselCloseBtn: id('carouselCloseBtn'),

        // Character Builder Modal
        builderOverlay: id('builderOverlay'),
        builderCanvas: id('builderCanvas'),
        builderPoseRow: id('builderPoseRow'),
        builderNameInput: id('builderNameInput'),
        builderRandomBtn: id('builderRandomBtn'),
        builderHeadgearRow: id('builderHeadgearRow'),
        builderAccessoryRow: id('builderAccessoryRow'),
        builderHairColors: id('builderHairColors'),
        builderSkinColors: id('builderSkinColors'),
        builderEyeColors: id('builderEyeColors'),
        builderOutfitColors: id('builderOutfitColors'),
        builderPantsColors: id('builderPantsColors'),
        builderGloveColors: id('builderGloveColors'),
        builderSaveBtn: id('builderSaveBtn'),
        builderCancelBtn: id('builderCancelBtn'),

        // Profiles & Stats Modal
        profileOverlay: id('profileOverlay'),
        profileList: id('profileList'),
        newProfileInput: id('newProfileInput'),
        createProfileBtn: id('createProfileBtn'),
        exportBackupBtn: id('exportBackupBtn'),
        importBackupInput: id('importBackupInput'),
        importBackupBtn: id('importBackupBtn'),
        backupStatus: id('backupStatus'),
        reducedMotionChk: id('reducedMotionChk'),
        kbHintChk: id('kbHintChk'),
        secretCodeInput: id('secretCodeInput'),
        redeemCodeBtn: id('redeemCodeBtn'),
        secretCodeStatus: id('secretCodeStatus'),
        profileCloseBtn: id('profileCloseBtn'),

        statsOverlay: id('statsOverlay'),
        statsSummary: id('statsSummary'),
        achGrid: id('achGrid'),
        logsBody: id('logsBody'),
        statsCloseBtn: id('statsCloseBtn'),

        // Global Online Leaderboard Modal
        leaderboardOverlay: id('leaderboardOverlay'),
        lbSourceBadge: id('lbSourceBadge'),
        lbSyncBtn: id('lbSyncBtn'),
        lbRefreshBtn: id('lbRefreshBtn'),
        lbCloseBtn: id('lbCloseBtn'),
        lbGameTabs: id('lbGameTabs'),
        lbDiffTabs: id('lbDiffTabs'),
        lbBody: id('lbBody'),
        lbPlayerTagInfo: id('lbPlayerTagInfo'),

        // Integrated Music Selection Modal
        musicOverlay: id('musicOverlay'),
        musicStudioGrid: id('musicStudioGrid'),
        musicEnabledChk: id('musicEnabledChk'),
        musicNowPlaying: id('musicNowPlaying'),
        musicVizCanvas: id('musicVizCanvas'),
        musicStopBtn: id('musicStopBtn'),
        musicCloseBtn: id('musicCloseBtn'),

        // Seasons & Holidays Theme Modal
        seasonCanvas: id('seasonCanvas'),
        seasonOverlay: id('seasonOverlay'),
        seasonAutoInfo: id('seasonAutoInfo'),
        seasonGrid: id('seasonGrid'),
        seasonCloseBtn: id('seasonCloseBtn'),

        // Bottom Suggestion Box (Direct Google Form) & Success Popup
        suggestionForm: id('suggestionForm'),
        suggestionNameInput: id('suggestionNameInput'),
        suggestionInput: id('suggestionInput'),
        suggestionSendBtn: id('suggestionSendBtn'),
        suggestionStatus: id('suggestionStatus'),
        suggestionSuccessOverlay: id('suggestionSuccessOverlay'),
        suggestionSuccessMsg: id('suggestionSuccessMsg'),
        suggestionSuccessCloseBtn: id('suggestionSuccessCloseBtn')
      };
    }

    _bindEvents() {
      const e = this._els;
      e.versionBadge.textContent = TG.VERSION;
      if (e.splashVersionBadge) e.splashVersionBadge.textContent = TG.VERSION;

      // Arcade "Press Any Key or Click to Start" Splash — unlocks Web Audio & launches Main Menu music!
      if (e.titleSplash) {
        const enterFromSplash = (ev) => {
          if (this._splashDismissed) return;
          if (ev && ev.type === 'keydown' && (ev.key === 'Shift' || ev.key === 'Control' || ev.key === 'Alt' || ev.key === 'Meta')) {
            return;
          }
          if (ev && ev.preventDefault) ev.preventDefault();
          this._dismissTitleSplash();
        };
        e.titleSplash.addEventListener('pointerdown', enterFromSplash);
        global.addEventListener('keydown', enterFromSplash, true);
        this._splashKeyListener = enterFromSplash;
      } else {
        this._splashDismissed = true;
      }

      // Top-left game icon Easter Egg spin-pop + pixel sparks!
      if (e.appIconBtn) {
        e.appIconBtn.addEventListener('click', () => this._triggerIconEasterEgg());
      }

      // Interactive Selected Hero preview (click to make them wave, jump, punch, or cheer!)
      if (e.heroMiniCanvas) {
        e.heroMiniCanvas.addEventListener('click', () => this._triggerHubHeroInteraction());
      }

      // Launch buttons on the 3 Game Cards + dynamic hover/focus Main Menu Backgrounds!
      const gameCards = document.querySelectorAll('.game-card[data-hub-bg]');
      gameCards.forEach((card) => {
        const scene = card.getAttribute('data-hub-bg');
        card.addEventListener('mouseenter', () => this._setHubBgScene(scene));
        card.addEventListener('focusin', () => this._setHubBgScene(scene));
        card.addEventListener('mouseleave', () => this._setHubBgScene(null));
      });
      global.addEventListener('resize', () => {
        if (this._hubBgScene && !this._activeGame) {
          this._drawHubBgScene(this._hubBgScene);
        }
      });

      const diffBtns = document.querySelectorAll('[data-game][data-diff]');
      diffBtns.forEach((btn) => {
        btn.addEventListener('click', () => {
          TG.Core.audio.playClick();
          this.startGame(btn.getAttribute('data-game'), btn.getAttribute('data-diff'));
        });
      });

      // Godly Mode Luffy-only modal actions
      if (e.godlyEquipLuffyBtn) {
        e.godlyEquipLuffyBtn.addEventListener('click', () => {
          if (TG.Core.storage.setSelectedCharacter('luffy')) {
            e.godlyLockOverlay.classList.add('hidden');
            this._applyProfileToUI();
            this.startGame('dash', 'godly');
          }
        });
      }
      if (e.godlyOpenCharsBtn) {
        e.godlyOpenCharsBtn.addEventListener('click', () => {
          TG.Core.audio.playClick();
          e.godlyLockOverlay.classList.add('hidden');
          e.carouselOverlay.classList.remove('hidden');
          this._carousel.open();
          this._carousel.focusCharacter('luffy');
        });
      }
      if (e.godlyCloseBtn) {
        e.godlyCloseBtn.addEventListener('click', () => {
          TG.Core.audio.playClick();
          e.godlyLockOverlay.classList.add('hidden');
        });
      }
      if (e.boss3dLockCloseBtn) {
        e.boss3dLockCloseBtn.addEventListener('click', () => {
          TG.Core.audio.playClick();
          e.boss3dLockOverlay.classList.add('hidden');
        });
      }

      // Rotating Character Select Carousel
      e.openCarouselBtn.addEventListener('click', () => {
        TG.Core.audio.playClick();
        e.carouselOverlay.classList.remove('hidden');
        this._carousel.open();
      });
      e.carouselPrevBtn.addEventListener('click', () => this._carousel.rotate(-1));
      e.carouselNextBtn.addEventListener('click', () => this._carousel.rotate(1));
      e.carouselSelectBtn.addEventListener('click', () => {
        if (this._carousel.confirmSelection()) {
          this._applyProfileToUI();
        }
      });
      e.carouselCloseBtn.addEventListener('click', () => this._closeCarousel());
      if (e.carouselBuildBtn) {
        e.carouselBuildBtn.addEventListener('click', () => this._openBuilder());
      }
      if (e.builderCancelBtn) {
        e.builderCancelBtn.addEventListener('click', () => this._closeBuilder());
      }
      if (e.builderSaveBtn) {
        e.builderSaveBtn.addEventListener('click', () => this._saveBuilder());
      }
      if (e.builderRandomBtn) {
        e.builderRandomBtn.addEventListener('click', () => this._randomizeBuilder());
      }
      if (e.builderNameInput) {
        e.builderNameInput.addEventListener('input', () => {
          if (this._builderDraft) {
            this._builderDraft.name = e.builderNameInput.value;
          }
        });
      }
      if (e.builderCanvas) {
        e.builderCanvas.addEventListener('click', () => {
          const cycle = ['victory', 'punch', 'kick', 'jump', 'wave'];
          const idx = cycle.indexOf(this._builderPose);
          const next = cycle[(idx + 1) % cycle.length];
          this._setBuilderPose(next);
          if (next === 'punch') TG.Core.audio.playPunch();
          else if (next === 'kick') TG.Core.audio.playKick();
          else if (next === 'jump') TG.Core.audio.playJump();
          else TG.Core.audio.playKeyHit(5);
        });
      }
      if (e.builderPoseRow) {
        e.builderPoseRow.querySelectorAll('[data-pose]').forEach((btn) => {
          btn.addEventListener('click', () => {
            TG.Core.audio.playClick();
            this._setBuilderPose(btn.getAttribute('data-pose') || 'victory');
          });
        });
      }

      // Allow Left/Right arrow keys when Character Select Carousel is open!
      global.addEventListener('keydown', (ev) => {
        if (e.builderOverlay && !e.builderOverlay.classList.contains('hidden')) {
          if (ev.key === 'Escape') {
            ev.preventDefault();
            this._closeBuilder();
          }
          return;
        }

        if (e.suggestionSuccessOverlay && !e.suggestionSuccessOverlay.classList.contains('hidden')) {
          if (ev.key === 'Escape' || ev.key === 'Enter') {
            ev.preventDefault();
            e.suggestionSuccessOverlay.classList.add('hidden');
          }
          return;
        }

        if (e.leaderboardOverlay && !e.leaderboardOverlay.classList.contains('hidden')) {
          if (ev.key === 'Escape') {
            ev.preventDefault();
            e.leaderboardOverlay.classList.add('hidden');
          }
          return;
        }

        if (!e.seasonOverlay.classList.contains('hidden')) {
          if (ev.key === 'Escape') {
            ev.preventDefault();
            e.seasonOverlay.classList.add('hidden');
          }
          return;
        }

        if (e.boss3dLockOverlay && !e.boss3dLockOverlay.classList.contains('hidden')) {
          if (ev.key === 'Escape') {
            ev.preventDefault();
            e.boss3dLockOverlay.classList.add('hidden');
          }
          return;
        }

        if (e.godlyLockOverlay && !e.godlyLockOverlay.classList.contains('hidden')) {
          if (ev.key === 'Escape') {
            ev.preventDefault();
            e.godlyLockOverlay.classList.add('hidden');
          }
          return;
        }

        if (!e.musicOverlay.classList.contains('hidden')) {
          if (ev.key === 'Escape') {
            ev.preventDefault();
            this._closeMusicModal();
          }
          return;
        }

        if (!e.carouselOverlay.classList.contains('hidden')) {
          if (ev.key === 'ArrowLeft') {
            ev.preventDefault();
            this._carousel.rotate(-1);
          } else if (ev.key === 'ArrowRight') {
            ev.preventDefault();
            this._carousel.rotate(1);
          } else if (ev.key === 'Enter') {
            ev.preventDefault();
            this._carousel.confirmSelection();
            this._applyProfileToUI();
            this._closeCarousel();
          } else if (ev.key === 'Escape') {
            ev.preventDefault();
            this._closeCarousel();
          }
          return;
        }

        // Keyboard shortcuts on KO & Victory overlays
        if (!e.koOverlay.classList.contains('hidden')) {
          if (ev.key === 'Enter') {
            ev.preventDefault();
            this.retryActiveGame();
          } else if (ev.key === 'Escape') {
            ev.preventDefault();
            this.returnToHub();
          }
          return;
        }
        if (!e.victoryOverlay.classList.contains('hidden')) {
          if (ev.key === 'Enter') {
            ev.preventDefault();
            this.retryActiveGame();
          } else if (ev.key === 'Escape') {
            ev.preventDefault();
            this.returnToHub();
          }
        }
      });

      // Profiles & Settings modal
      e.profileBtn.addEventListener('click', () => {
        TG.Core.audio.playClick();
        this._renderProfileModal();
        e.profileOverlay.classList.remove('hidden');
      });
      e.profileCloseBtn.addEventListener('click', () => e.profileOverlay.classList.add('hidden'));
      e.createProfileBtn.addEventListener('click', () => {
        const name = e.newProfileInput.value.trim();
        if (!name) return;
        TG.Core.storage.createProfile(name);
        e.newProfileInput.value = '';
        this._applyProfileToUI();
        this._renderProfileModal();
      });
      e.reducedMotionChk.addEventListener('change', () => {
        TG.Core.storage.updateSettings({ reducedMotion: e.reducedMotionChk.checked });
        this._applyProfileToUI();
      });
      e.kbHintChk.addEventListener('change', () => {
        TG.Core.storage.updateSettings({ showKeyboardHint: e.kbHintChk.checked });
        this._applyProfileToUI();
      });
      if (e.redeemCodeBtn && e.secretCodeInput) {
        const submitSecretCode = () => {
          const res = TG.Core.storage.redeemSecretCode(e.secretCodeInput.value);
          if (e.secretCodeStatus) {
            e.secretCodeStatus.style.color = res.ok ? '#4ade80' : '#f87171';
            e.secretCodeStatus.textContent = res.message;
          }
          if (res.ok) {
            TG.Core.audio.playVictory();
            e.secretCodeInput.value = '';
            this._applyProfileToUI();
          } else {
            TG.Core.audio.playStumble();
          }
        };
        e.redeemCodeBtn.addEventListener('click', submitSecretCode);
        e.secretCodeInput.addEventListener('keydown', (ev) => {
          if (ev.key === 'Enter') {
            ev.preventDefault();
            submitSecretCode();
          }
        });
      }

      // Backup Export/Import
      e.exportBackupBtn.addEventListener('click', () => {
        const json = TG.Core.storage.exportJSON();
        const blob = new Blob([json], { type: 'application/json' });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = 'sanans-typing-game-backup.json';
        a.click();
        URL.revokeObjectURL(url);
        e.backupStatus.textContent = 'Backup exported!';
      });
      e.importBackupBtn.addEventListener('click', () => e.importBackupInput.click());
      e.importBackupInput.addEventListener('change', () => {
        const file = e.importBackupInput.files && e.importBackupInput.files[0];
        if (!file) return;
        const reader = new FileReader();
        reader.onload = () => {
          const res = TG.Core.storage.importJSON(String(reader.result || ''));
          e.backupStatus.textContent = res.ok
            ? 'Imported ' + res.count + ' profile(s)!'
            : (res.error || 'Import failed.');
          if (res.ok) {
            this._applyProfileToUI();
            this._renderProfileModal();
          }
        };
        reader.readAsText(file);
        e.importBackupInput.value = '';
      });

      // Global Online Leaderboard Modal
      if (e.leaderboardBtn) {
        e.leaderboardBtn.addEventListener('click', () => {
          TG.Core.audio.playClick();
          this._openLeaderboardModal({ game: 'all', difficulty: 'all' });
        });
      }
      if (e.koLbBtn) {
        e.koLbBtn.addEventListener('click', () => {
          TG.Core.audio.playClick();
          this._openLeaderboardModal({ game: this._activeGameId || 'all', difficulty: this._activeDifficulty || 'all' });
        });
      }
      if (e.vicLbBtn) {
        e.vicLbBtn.addEventListener('click', () => {
          TG.Core.audio.playClick();
          this._openLeaderboardModal({ game: this._activeGameId || 'all', difficulty: this._activeDifficulty || 'all' });
        });
      }
      if (e.lbCloseBtn) {
        e.lbCloseBtn.addEventListener('click', () => e.leaderboardOverlay.classList.add('hidden'));
      }
      if (e.lbRefreshBtn) {
        e.lbRefreshBtn.addEventListener('click', () => {
          TG.Core.audio.playClick();
          this._loadLeaderboardScores(true);
        });
      }
      if (e.lbSyncBtn) {
        e.lbSyncBtn.addEventListener('click', () => {
          TG.Core.audio.playClick();
          this._syncLocalScoresToLeaderboard();
        });
      }
      if (e.lbGameTabs) {
        e.lbGameTabs.querySelectorAll('[data-lb-game]').forEach((btn) => {
          btn.addEventListener('click', () => {
            TG.Core.audio.playClick();
            this._lbGameFilter = btn.getAttribute('data-lb-game') || 'all';
            this._syncLeaderboardFilterPills();
            this._renderLeaderboardRows();
          });
        });
      }
      if (e.lbDiffTabs) {
        e.lbDiffTabs.querySelectorAll('[data-lb-diff]').forEach((btn) => {
          btn.addEventListener('click', () => {
            TG.Core.audio.playClick();
            this._lbDiffFilter = btn.getAttribute('data-lb-diff') || 'all';
            this._syncLeaderboardFilterPills();
            this._renderLeaderboardRows();
          });
        });
      }

      // Stats & Logs modal
      e.statsBtn.addEventListener('click', () => {
        TG.Core.audio.playClick();
        this._renderStatsModal();
        e.statsOverlay.classList.remove('hidden');
      });
      e.statsCloseBtn.addEventListener('click', () => e.statsOverlay.classList.add('hidden'));

      // Integrated Seasons & Holidays Modal
      e.seasonBtn.addEventListener('click', () => {
        TG.Core.audio.playClick();
        this._openSeasonModal();
      });
      e.seasonCloseBtn.addEventListener('click', () => e.seasonOverlay.classList.add('hidden'));

      // Bottom Suggestion Form (Direct Google Form POST with validation & success popup!)
      if (e.suggestionForm) {
        e.suggestionForm.addEventListener('submit', (ev) => {
          ev.preventDefault();
          this._submitSuggestionOnline();
        });
      }
      if (e.suggestionInput) {
        e.suggestionInput.addEventListener('input', () => {
          e.suggestionInput.classList.remove('is-invalid');
        });
      }
      if (e.suggestionNameInput) {
        e.suggestionNameInput.addEventListener('input', () => {
          e.suggestionNameInput.classList.remove('is-invalid');
        });
      }
      if (e.suggestionSuccessCloseBtn) {
        e.suggestionSuccessCloseBtn.addEventListener('click', () => {
          e.suggestionSuccessOverlay.classList.add('hidden');
        });
      }

      // Integrated Music Selection Modal
      e.musicBtn.addEventListener('click', () => {
        TG.Core.audio.playClick();
        this._openMusicModal();
      });
      e.musicStopBtn.addEventListener('click', () => {
        TG.Core.music.stop();
        this._refreshMusicModalUI();
      });
      e.musicCloseBtn.addEventListener('click', () => this._closeMusicModal());
      e.musicEnabledChk.addEventListener('change', () => {
        TG.Core.storage.updateSettings({ musicEnabled: e.musicEnabledChk.checked });
        this._applyProfileToUI();
        this._refreshMusicModalUI();
      });

      // Sound toggles
      const toggleMute = () => {
        const prof = TG.Core.storage.getActiveProfile();
        TG.Core.storage.updateSettings({ muted: !prof.settings.muted });
        this._applyProfileToUI();
        const updated = TG.Core.storage.getActiveProfile();
        if (!updated.settings.muted) {
          TG.Core.audio.playClick();
          if (this._activeGame && !this._paused) {
            const st = this._activeGame.getHudState();
            if (st.phase !== 'ko' && st.phase !== 'victory') {
              TG.Core.music.playForGame(this._activeGameId, updated.selectedMusic);
            }
          } else if (!this._activeGame && this._els.musicOverlay.classList.contains('hidden')) {
            TG.Core.music.playForGame('menu', updated.selectedMusic);
          }
        }
      };
      e.soundBtn.addEventListener('click', toggleMute);
      e.playSoundBtn.addEventListener('click', toggleMute);

      // In-game keyboard hint toggle
      e.toggleKbBtn.addEventListener('click', () => {
        const prof = TG.Core.storage.getActiveProfile();
        TG.Core.storage.updateSettings({ showKeyboardHint: !prof.settings.showKeyboardHint });
        this._applyProfileToUI();
        if (this._activeGame) this._syncCanvasViewport();
        e.toggleKbBtn.blur();
      });

      // Pause, KO, and Victory buttons
      e.pauseBtn.addEventListener('click', () => this.togglePause(true));
      e.resumeBtn.addEventListener('click', () => this.togglePause(false));
      e.pauseRestartBtn.addEventListener('click', () => this.retryActiveGame());
      e.pauseHubBtn.addEventListener('click', () => this.returnToHub());

      e.koRetryBtn.addEventListener('click', () => this.retryActiveGame());
      e.koHubBtn.addEventListener('click', () => this.returnToHub());
      e.vicAgainBtn.addEventListener('click', () => this.retryActiveGame());
      e.vicHubBtn.addEventListener('click', () => this.returnToHub());

      // Keep 1:1 square pixels if the browser window is resized during gameplay
      global.addEventListener('resize', () => {
        if (this._activeGame) {
          this._syncCanvasViewport();
        }
      });

      // Stop all music (and auto-pause active gameplay) whenever switching tabs or focusing another window!
      const handleLeaveWindow = () => {
        if (this._activeGame && !this._paused) {
          const st = this._activeGame.getHudState();
          if (st.phase !== 'ko' && st.phase !== 'victory') {
            this.togglePause(true);
          }
        }
        // Only auto-resume Main Menu music on return (paused games resume when player clicks Resume)
        const shouldAutoResume = !this._activeGame && this._els.musicOverlay.classList.contains('hidden');
        TG.Core.music.setWindowInactive(true, shouldAutoResume);
        if (!this._els.musicOverlay.classList.contains('hidden')) {
          this._refreshMusicModalUI();
        }
      };

      const handleReturnWindow = () => {
        if (document.hidden || !this._splashDismissed) return;
        const ctx = TG.Core.audio.unlock();
        const resumeMenu = () => {
          TG.Core.music.setWindowInactive(false);
          if (!this._activeGame && this._els.musicOverlay.classList.contains('hidden')) {
            const prof = TG.Core.storage.getActiveProfile();
            if (!prof.settings.muted && prof.settings.musicEnabled) {
              TG.Core.music.playForGame('menu', prof.selectedMusic);
            }
          }
        };
        if (ctx && ctx.state === 'suspended' && typeof ctx.resume === 'function') {
          ctx.resume().then(resumeMenu).catch(resumeMenu);
        } else {
          resumeMenu();
        }
      };

      document.addEventListener('visibilitychange', () => {
        if (document.hidden) handleLeaveWindow();
        else handleReturnWindow();
      });
      global.addEventListener('blur', handleLeaveWindow);
      global.addEventListener('focus', handleReturnWindow);
      global.addEventListener('pageshow', handleReturnWindow);
    }

    _closeCarousel() {
      this._closeBuilder();
      this._carousel.close();
      this._els.carouselOverlay.classList.add('hidden');
      this._applyProfileToUI();
    }

    _buildBuilderControls() {
      if (this._builderControlsBuilt) return;
      this._builderControlsBuilt = true;
      const e = this._els;
      const opts = TG.Game.Characters.CUSTOM_OPTIONS;

      const buildChips = (container, items, field) => {
        if (!container) return;
        container.textContent = '';
        items.forEach((item) => {
          const btn = document.createElement('button');
          btn.type = 'button';
          btn.className = 'builder-chip';
          btn.textContent = item.label;
          btn.setAttribute('data-value', item.id);
          btn.addEventListener('click', () => {
            if (!this._builderDraft) return;
            TG.Core.audio.playClick();
            this._builderDraft[field] = item.id;
            this._syncBuilderUI();
          });
          container.appendChild(btn);
        });
      };

      const buildSwatches = (container, colors, field, labelPrefix) => {
        if (!container) return;
        container.textContent = '';
        colors.forEach((hex, idx) => {
          const btn = document.createElement('button');
          btn.type = 'button';
          btn.className = 'builder-swatch';
          btn.style.backgroundColor = hex;
          btn.setAttribute('data-value', hex);
          btn.setAttribute('aria-label', labelPrefix + ' ' + (idx + 1));
          btn.addEventListener('click', () => {
            if (!this._builderDraft) return;
            TG.Core.audio.playKeyHit(idx + 2);
            this._builderDraft[field] = hex;
            this._syncBuilderUI();
          });
          container.appendChild(btn);
        });
      };

      buildChips(e.builderHeadgearRow, opts.headgear, 'headgear');
      buildChips(e.builderAccessoryRow, opts.accessories, 'accessory');
      buildSwatches(e.builderHairColors, opts.hairColors, 'hairColor', 'Hair color');
      buildSwatches(e.builderSkinColors, opts.skinColors, 'skinColor', 'Skin tone');
      buildSwatches(e.builderEyeColors, opts.eyeColors, 'eyeColor', 'Eye color');
      buildSwatches(e.builderOutfitColors, opts.outfitColors, 'outfitColor', 'Outfit color');
      buildSwatches(e.builderPantsColors, opts.pantsColors, 'pantsColor', 'Pants color');
      buildSwatches(e.builderGloveColors, opts.gloveColors, 'gloveColor', 'Glove color');
    }

    _setBuilderPose(pose) {
      this._builderPose = pose || 'victory';
      const row = this._els.builderPoseRow;
      if (!row) return;
      row.querySelectorAll('[data-pose]').forEach((btn) => {
        btn.classList.toggle('is-active', btn.getAttribute('data-pose') === this._builderPose);
      });
    }

    _syncBuilderUI() {
      const d = this._builderDraft;
      const e = this._els;
      if (!d) return;
      const mark = (container, val) => {
        if (!container) return;
        container.querySelectorAll('[data-value]').forEach((btn) => {
          btn.classList.toggle('is-active', btn.getAttribute('data-value') === val);
        });
      };
      mark(e.builderHeadgearRow, d.headgear);
      mark(e.builderAccessoryRow, d.accessory);
      mark(e.builderHairColors, d.hairColor);
      mark(e.builderSkinColors, d.skinColor);
      mark(e.builderEyeColors, d.eyeColor);
      mark(e.builderOutfitColors, d.outfitColor);
      mark(e.builderPantsColors, d.pantsColor);
      mark(e.builderGloveColors, d.gloveColor);
    }

    _openBuilder() {
      const e = this._els;
      if (!e.builderOverlay) return;
      TG.Core.audio.playClick();
      this._buildBuilderControls();
      this._builderDraft = Object.assign({}, TG.Game.Characters.getCustomHeroConfig());
      if (e.builderNameInput) {
        e.builderNameInput.value = this._builderDraft.name;
      }
      this._setBuilderPose('victory');
      this._syncBuilderUI();
      e.builderOverlay.classList.remove('hidden');
      this._builderTime = 0;
      this._builderLastTs = performance.now();
      if (this._builderRaf) cancelAnimationFrame(this._builderRaf);
      this._loopBuilderPreview(this._builderLastTs);
    }

    _closeBuilder() {
      const e = this._els;
      if (this._builderRaf) {
        cancelAnimationFrame(this._builderRaf);
        this._builderRaf = null;
      }
      if (e.builderOverlay) {
        e.builderOverlay.classList.add('hidden');
      }
    }

    _randomizeBuilder() {
      if (!this._builderDraft) return;
      const opts = TG.Game.Characters.CUSTOM_OPTIONS;
      const pick = (arr) => arr[Math.floor(Math.random() * arr.length)];
      this._builderDraft.headgear = pick(opts.headgear).id;
      this._builderDraft.accessory = pick(opts.accessories).id;
      this._builderDraft.hairColor = pick(opts.hairColors);
      this._builderDraft.skinColor = pick(opts.skinColors);
      this._builderDraft.eyeColor = pick(opts.eyeColors);
      this._builderDraft.outfitColor = pick(opts.outfitColors);
      this._builderDraft.pantsColor = pick(opts.pantsColors);
      this._builderDraft.gloveColor = pick(opts.gloveColors);
      TG.Core.audio.playCarouselSpin();
      this._syncBuilderUI();
    }

    _saveBuilder() {
      if (!this._builderDraft) return;
      const e = this._els;
      if (e.builderNameInput) {
        this._builderDraft.name = e.builderNameInput.value;
      }
      TG.Core.storage.setCustomHero(this._builderDraft);
      TG.Core.storage.setSelectedCharacter('custom');
      TG.Core.audio.playLevelClear();
      this._closeBuilder();
      this._carousel.focusCharacter('custom');
      this._applyProfileToUI();
    }

    _loopBuilderPreview(ts) {
      const canvas = this._els.builderCanvas;
      if (!canvas || !this._els.builderOverlay || this._els.builderOverlay.classList.contains('hidden')) {
        this._builderRaf = null;
        return;
      }
      const dt = Math.min(0.05, Math.max(0.001, (ts - this._builderLastTs) / 1000));
      this._builderLastTs = ts;
      this._builderTime += dt;

      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const cssW = 230;
      const cssH = 230;
      if (canvas.width !== Math.round(cssW * dpr)) {
        canvas.width = Math.round(cssW * dpr);
        canvas.height = Math.round(cssH * dpr);
      }
      const ctx = canvas.getContext('2d');
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, cssW, cssH);

      // Glowing turntable pedestal under the live Custom Hero preview
      const draft = this._builderDraft || TG.Game.Characters.DEFAULT_CUSTOM_HERO;
      const cx = cssW / 2;
      const baseY = 186;
      ctx.fillStyle = 'rgba(15, 23, 42, 0.72)';
      ctx.strokeStyle = draft.outfitColor || '#8b5cf6';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.ellipse(cx, baseY + 6, 72, 18, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      const jumpLift = this._builderPose === 'jump'
        ? Math.abs(Math.sin(this._builderTime * 5)) * 22
        : 0;
      TG.Game.Sprites.drawHero(ctx, 'custom', cx, baseY - jumpLift, {
        scale: 5.5,
        pose: this._builderPose,
        time: this._builderTime,
        facing: 1,
        customHero: draft
      });

      this._builderRaf = requestAnimationFrame((nextTs) => this._loopBuilderPreview(nextTs));
    }

    _triggerIconEasterEgg() {
      const btn = this._els.appIconBtn;
      if (!btn) return;
      this._iconClickCount += 1;
      const isMega = this._iconClickCount % 5 === 0;
      TG.Core.audio.playIconEasterEgg(this._iconClickCount % 5);

      const reduced = TG.Core.storage.getActiveProfile().settings.reducedMotion;
      if (!reduced) {
        btn.classList.remove('is-popping');
        // Force reflow so rapid clicks replay the 360 spin-pop smoothly
        void btn.offsetWidth;
        btn.classList.add('is-popping');

        const rect = btn.getBoundingClientRect();
        const cx = rect.left + rect.width / 2;
        const cy = rect.top + rect.height / 2;
        const colors = ['#facc15', '#f97316', '#38bdf8', '#a855f7', '#4ade80', '#ffffff'];
        const sparkCount = isMega ? 24 : 12;

        for (let i = 0; i < sparkCount; i++) {
          const spark = document.createElement('span');
          spark.className = 'icon-spark';
          const angle = (Math.PI * 2 * i) / sparkCount + (Math.random() - 0.5) * 0.35;
          const dist = (isMega ? 68 : 42) + Math.random() * 34;
          spark.style.left = Math.round(cx - 4) + 'px';
          spark.style.top = Math.round(cy - 4) + 'px';
          spark.style.background = colors[i % colors.length];
          spark.style.setProperty('--dx', Math.round(Math.cos(angle) * dist) + 'px');
          spark.style.setProperty('--dy', Math.round(Math.sin(angle) * dist) + 'px');
          document.body.appendChild(spark);
          setTimeout(() => spark.remove(), 700);
        }

        if (isMega) {
          const toast = document.createElement('div');
          toast.className = 'icon-toast';
          toast.style.left = Math.round(cx + 24) + 'px';
          toast.style.top = Math.round(rect.top) + 'px';
          toast.textContent = "SANAN'S ARCADE! x" + this._iconClickCount;
          document.body.appendChild(toast);
          setTimeout(() => toast.remove(), 950);
        }
      }
    }

    _applyProfileToUI() {
      const prof = TG.Core.storage.getActiveProfile();
      // Ensure active profile never stays equipped on a locked hero
      if (!TG.Game.Characters.isUnlocked(prof.selectedCharacter, prof)) {
        prof.selectedCharacter = 'sir_harrington';
        TG.Core.storage.save();
      }
      const char = TG.Game.Characters.getById(prof.selectedCharacter, prof);
      const e = this._els;

      TG.Core.audio.applySettings(prof.settings);
      TG.Core.music.applySettings(prof.settings);
      const activeSeason = this._seasons.apply(prof.settings.seasonTheme || 'auto', prof.settings.reducedMotion);
      const seasonMeta = TG.UI.Seasons.getThemeMeta(activeSeason);
      e.seasonBtn.textContent = 'Theme: ' + seasonMeta.name.split(' ')[0];
      e.profileBtn.textContent = 'Profile: ' + prof.name;
      if (e.splashProfileHint) {
        e.splashProfileHint.textContent = 'Ready Player: ' + prof.name;
      }
      e.soundBtn.textContent = prof.settings.muted ? 'Sound: OFF' : 'Sound: ON';
      e.playSoundBtn.textContent = prof.settings.muted ? 'Sound: OFF' : 'Sound: ON';
      e.toggleKbBtn.textContent = prof.settings.showKeyboardHint ? 'Keys: ON' : 'Keys: OFF';
      this._keyboardHint.setVisible(prof.settings.showKeyboardHint);

      e.hubHeroName.textContent = char.name;
      if (e.hubHeroOutfit) e.hubHeroOutfit.textContent = char.outfit;
      e.statBestWpm.textContent = String(prof.lifetime.bestWpm);
      e.statTotalWords.textContent = String(prof.lifetime.totalWords);
      e.statAchievements.textContent = prof.achievements.length + '/' + TG.Core.StorageManager.ACHIEVEMENTS.length;

      e.bestPlatformer.textContent = this._formatGameBest(prof, 'platformer', ['easy', 'hard', 'ultra'], 20);
      e.bestDungeon.textContent = this._formatGameBest(prof, 'dungeon', ['easy', 'hard', 'ultra'], 20);
      e.bestFighter.textContent = this._formatGameBest(prof, 'fighter', ['easy', 'hard', 'ultra'], 20);
      if (e.bestShooter) {
        e.bestShooter.textContent = this._formatGameBest(prof, 'shooter', ['easy', 'hard', 'ultra'], 20);
      }
      if (e.bestDash) {
        e.bestDash.textContent = this._formatGameBest(prof, 'dash', ['easy', 'ultra', 'godly'], 1);
      }
      if (e.bestBoss3d) {
        const cleared5 = TG.Game.Characters.getClearedGamesCount(prof);
        const bossUnlocked = cleared5 >= 5;
        e.bestBoss3d.textContent = bossUnlocked
          ? this._formatGameBest(prof, 'boss3d', ['easy', 'hard', 'ultra'], 1)
          : ('LOCKED • Beat all 5 games (' + cleared5 + '/5)');
        if (e.boss3dCard) {
          e.boss3dCard.classList.toggle('is-locked-game', !bossUnlocked);
        }
      }

      this._renderGamePreviews(prof.selectedCharacter);
    }

    /**
     * Validate and submit Name (optional) + Suggestion (required) directly to Google Forms.
     * Handles offline checks, double-submit cooldown, timeouts, opaque CORS responses, and errors cleanly.
     */
    async _submitSuggestionOnline() {
      const e = this._els;
      if (this._suggestionSending) return;

      const setStatus = (msg, mode) => {
        e.suggestionStatus.textContent = msg;
        e.suggestionStatus.classList.remove('is-success', 'is-error');
        if (mode === 'success') e.suggestionStatus.classList.add('is-success');
        if (mode === 'error') e.suggestionStatus.classList.add('is-error');
      };

      e.suggestionNameInput.classList.remove('is-invalid');
      e.suggestionInput.classList.remove('is-invalid');

      const check = validateSuggestion(e.suggestionNameInput.value, e.suggestionInput.value);
      if (!check.ok) {
        TG.Core.audio.playStumble();
        if (check.field === 'name') {
          e.suggestionNameInput.classList.add('is-invalid');
          e.suggestionNameInput.focus();
        } else {
          e.suggestionInput.classList.add('is-invalid');
          e.suggestionInput.focus();
        }
        setStatus(check.error, 'error');
        return;
      }

      const now = Date.now();
      if (now - this._lastSuggestionAt < SUGGESTION_FORM.cooldownMs) {
        setStatus('Hold on a second before sending another suggestion!', 'error');
        return;
      }

      if (typeof navigator !== 'undefined' && navigator.onLine === false) {
        TG.Core.audio.playStumble();
        setStatus('You are currently offline! Connect to the internet to send your suggestion.', 'error');
        return;
      }

      this._suggestionSending = true;
      e.suggestionSendBtn.disabled = true;
      const origLabel = e.suggestionSendBtn.textContent;
      e.suggestionSendBtn.textContent = 'Sending...';
      setStatus('Sending your idea to Sanan...', null);

      const payload = buildSuggestionPayload(check.name, check.idea);
      const controller = typeof AbortController === 'function' ? new AbortController() : null;
      const timeoutId = controller
        ? setTimeout(() => controller.abort(), SUGGESTION_FORM.timeoutMs)
        : null;

      try {
        // Google Forms /formResponse does not send CORS headers, so mode:'no-cors' delivers the POST cleanly.
        // Network/DNS/timeout/firewall failures reject here; standard non-opaque non-2xx statuses are also checked.
        const resp = await fetch(SUGGESTION_FORM.actionUrl, {
          method: 'POST',
          mode: 'no-cors',
          headers: { 'Content-Type': 'application/x-www-form-urlencoded;charset=UTF-8' },
          body: payload.toString(),
          signal: controller ? controller.signal : undefined
        });

        if (resp && resp.type !== 'opaque' && !resp.ok) {
          throw new Error('HTTP ' + resp.status);
        }

        // Success! Clear/reset both inputs, celebrate with sparks + sound, and show success popup!
        this._lastSuggestionAt = Date.now();
        e.suggestionNameInput.value = '';
        e.suggestionInput.value = '';
        TG.Core.audio.playVictory();
        setStatus('Got another idea? Feel free to send more anytime!', 'success');

        const who = check.name ? ('Thanks, ' + check.name + '! ') : 'Awesome! ';
        e.suggestionSuccessMsg.textContent = who + 'Your suggestion was sent to Sanan for the next update!';
        e.suggestionSuccessOverlay.classList.remove('hidden');

        const reduced = TG.Core.storage.getActiveProfile().settings.reducedMotion;
        if (!reduced) {
          const rect = e.suggestionSendBtn.getBoundingClientRect();
          const cx = rect.left + rect.width / 2;
          const cy = rect.top + rect.height / 2;
          const cols = ['#fde047', '#38bdf8', '#f472b6', '#4ade80', '#fb923c'];
          for (let i = 0; i < 16; i++) {
            const sp = document.createElement('span');
            sp.className = 'icon-spark';
            const ang = (Math.PI * 2 * i) / 16;
            const dist = 48 + Math.random() * 38;
            sp.style.left = Math.round(cx - 4) + 'px';
            sp.style.top = Math.round(cy - 4) + 'px';
            sp.style.background = cols[i % cols.length];
            sp.style.setProperty('--dx', Math.round(Math.cos(ang) * dist) + 'px');
            sp.style.setProperty('--dy', Math.round(Math.sin(ang) * dist) + 'px');
            document.body.appendChild(sp);
            setTimeout(() => sp.remove(), 700);
          }
        }
      } catch (err) {
        TG.Core.audio.playStumble();
        const isTimeout = err && err.name === 'AbortError';
        const reason = isTimeout
          ? 'Connection timed out while contacting Google Forms. Please try again!'
          : 'Could not reach Google Forms right now (' + (err && err.message ? err.message : 'network error') + '). Please check your internet and try again!';
        setStatus(reason, 'error');
      } finally {
        if (timeoutId) clearTimeout(timeoutId);
        this._suggestionSending = false;
        e.suggestionSendBtn.disabled = false;
        e.suggestionSendBtn.textContent = origLabel;
      }
    }

    /**
     * Draw crisp, character-specific gameplay preview pictures on all 3 main-menu game cards!
     * @param {string} charId
     */
    _renderGamePreviews(charId) {
      this._drawPlatformerPreview(this._els.previewPlatformer, charId);
      this._drawDungeonPreview(this._els.previewDungeon, charId);
      this._drawFighterPreview(this._els.previewFighter, charId);
      this._drawShooterPreview(this._els.previewShooter, charId);
      this._drawDashPreview(this._els.previewDash, charId);
      this._drawBoss3dPreview(this._els.previewBoss3d, charId);
    }

    _drawBoss3dPreview(canvas, charId) {
      const prep = this._prepPreviewCanvas(canvas);
      if (!prep || !TG.Game.Boss3DArena) return;
      const prof = TG.Core.storage.getActiveProfile();
      const locked = TG.Game.Characters.getClearedGamesCount(prof) < 5;
      TG.Game.Boss3DArena.drawBoss3DPreview(prep.ctx, prep.W, prep.H, charId, 0.85, locked);
    }

    _prepPreviewCanvas(canvas) {
      if (!canvas) return null;
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const W = 340;
      const H = 176;
      canvas.width = Math.round(W * dpr);
      canvas.height = Math.round(H * dpr);
      const ctx = canvas.getContext('2d');
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      return { ctx, W, H };
    }

    _drawPlatformerPreview(canvas, charId) {
      const prep = this._prepPreviewCanvas(canvas);
      if (!prep) return;
      const { ctx, W, H } = prep;
      const isStretchy = TG.Game.Characters.isStretchy(charId);

      // Volcano cavern gradient & jagged walls
      const bg = ctx.createLinearGradient(0, 0, 0, H);
      bg.addColorStop(0, '#1a0b0e');
      bg.addColorStop(0.6, '#431116');
      bg.addColorStop(1, '#8a2010');
      ctx.fillStyle = bg;
      ctx.fillRect(0, 0, W, H);

      ctx.fillStyle = '#240f12';
      ctx.fillRect(0, 0, 26, H);
      ctx.fillRect(W - 26, 0, 26, H);
      ctx.fillStyle = 'rgba(255, 115, 29, 0.28)';
      ctx.fillRect(22, 0, 3, H);
      ctx.fillRect(W - 25, 0, 3, H);

      // Floating volcano embers
      const embers = [[55, 28], [132, 42], [208, 22], [290, 56], [85, 92], [250, 96]];
      for (let i = 0; i < embers.length; i++) {
        ctx.fillStyle = i % 2 === 0 ? '#fb923c' : '#fde047';
        ctx.fillRect(embers[i][0], embers[i][1], 3, 3);
      }

      // Rock slabs spread across the volcano!
      TG.Game.Sprites.drawVolcanoRock(ctx, 88, 126, 92, 16, false);
      TG.Game.Sprites.drawVolcanoRock(ctx, 252, 68, 96, 16, true);
      ctx.fillStyle = '#fde047';
      ctx.font = 'bold 13px monospace';
      ctx.textAlign = 'center';
      ctx.fillText('A', 252, 62);

      // Hero action: Luffy stretches his actual front arm mid-air to grab the next stone slab!
      if (isStretchy) {
        const heroX = 128;
        const heroY = 98;
        TG.Game.Sprites.drawHero(ctx, charId, heroX, heroY, {
          scale: 2.25,
          pose: 'jump',
          time: 0.4,
          facing: 1,
          hideFrontArm: true
        });
        TG.Game.Sprites.drawStretchyArm(ctx, heroX + 13, heroY - 24, 246, 72, {
          variant: charId,
          isGrab: true,
          thickness: charId === 'luffy_g5' ? 7 : 6
        });
      } else {
        // Dotted jump arc + hero leaping mid-air with arms raised high!
        ctx.strokeStyle = 'rgba(254, 240, 138, 0.45)';
        ctx.lineWidth = 2;
        ctx.setLineDash([4, 4]);
        ctx.beginPath();
        ctx.moveTo(92, 122);
        ctx.quadraticCurveTo(170, 36, 242, 68);
        ctx.stroke();
        ctx.setLineDash([]);

        TG.Game.Sprites.drawHero(ctx, charId, 168, 86, {
          scale: 2.3,
          pose: 'jump',
          time: 0.3,
          facing: 1
        });
      }

      // Glowing bubbling lava at bottom
      const lavaY = 148;
      const lg = ctx.createLinearGradient(0, lavaY, 0, H);
      lg.addColorStop(0, '#fde047');
      lg.addColorStop(0.25, '#f97316');
      lg.addColorStop(1, '#b91c1c');
      ctx.fillStyle = lg;
      ctx.fillRect(0, lavaY, W, H - lavaY);
      for (let lx = 4; lx < W; lx += 20) {
        ctx.fillStyle = '#fef08a';
        ctx.fillRect(lx, lavaY - 3 + (lx % 40 === 4 ? 0 : 2), 14, 4);
      }
    }

    _drawDungeonPreview(canvas, charId) {
      const prep = this._prepPreviewCanvas(canvas);
      if (!prep) return;
      const { ctx, W, H } = prep;
      const floorY = 142;

      // Sandstone pyramid backdrop
      const bg = ctx.createLinearGradient(0, 0, 0, H);
      bg.addColorStop(0, '#2a1c0e');
      bg.addColorStop(0.65, '#5c3c1e');
      bg.addColorStop(1, '#3b2512');
      ctx.fillStyle = bg;
      ctx.fillRect(0, 0, W, H);

      // Brick lines & hieroglyph stripe
      ctx.strokeStyle = 'rgba(28, 16, 6, 0.45)';
      ctx.lineWidth = 1.5;
      for (let r = 0; r < 4; r++) {
        for (let bx = 0; bx < W; bx += 56) {
          ctx.strokeRect(bx + (r % 2) * 28 - 20, r * 32 + 8, 56, 32);
        }
      }
      ctx.fillStyle = 'rgba(217, 160, 72, 0.25)';
      ctx.fillRect(0, 46, W, 16);

      // Wall torch glow
      const glow = ctx.createRadialGradient(168, 74, 4, 168, 74, 44);
      glow.addColorStop(0, 'rgba(251, 146, 60, 0.5)');
      glow.addColorStop(1, 'rgba(251, 146, 60, 0)');
      ctx.fillStyle = glow;
      ctx.beginPath();
      ctx.arc(168, 74, 46, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#44403c';
      ctx.fillRect(166, 78, 4, 14);
      ctx.fillStyle = '#f97316';
      ctx.fillRect(164, 68, 8, 10);
      ctx.fillStyle = '#fef08a';
      ctx.fillRect(166, 70, 4, 6);

      // Stone floor
      ctx.fillStyle = '#785028';
      ctx.fillRect(0, floorY, W, H - floorY);
      ctx.fillStyle = '#a16d36';
      ctx.fillRect(0, floorY, W, 5);

      // Swinging axe hanging above + Rolling stone boulder + Spikes!
      ctx.save();
      ctx.translate(182, 0);
      ctx.rotate(-0.24);
      ctx.fillStyle = '#94a3b8';
      ctx.fillRect(-2, 0, 4, 72);
      ctx.fillStyle = '#cbd5e1';
      ctx.fillRect(-18, 64, 36, 16);
      ctx.fillStyle = '#f8fafc';
      ctx.fillRect(-20, 76, 40, 4);
      ctx.restore();

      // Floor spikes in center-right
      ctx.fillStyle = '#334155';
      ctx.fillRect(142, floorY - 4, 44, 5);
      for (let sx = 148; sx <= 178; sx += 10) {
        ctx.fillStyle = '#e2e8f0';
        ctx.beginPath();
        ctx.moveTo(sx - 4, floorY - 4);
        ctx.lineTo(sx, floorY - 24);
        ctx.lineTo(sx + 4, floorY - 4);
        ctx.closePath();
        ctx.fill();
      }

      // Rolling Stone Boulder charging from right!
      ctx.save();
      ctx.translate(274, floorY - 28);
      ctx.fillStyle = '#57534e';
      ctx.beginPath();
      ctx.arc(0, 0, 28, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#78716c';
      ctx.fillRect(-16, -14, 14, 10);
      ctx.fillRect(4, -6, 12, 12);
      ctx.fillStyle = '#292524';
      ctx.fillRect(-4, -20, 4, 16);
      ctx.restore();

      // Hero dodging mid-leap inside the Pyramid!
      TG.Game.Sprites.drawHero(ctx, charId, 86, floorY - 18, {
        scale: 2.35,
        pose: 'jump',
        time: 0.4,
        facing: 1
      });

      // 3 Red Pixel Hearts (authentic Pyramid HUD!)
      for (let i = 0; i < 3; i++) {
        const hx = 10 + i * 20;
        const hy = 10;
        ctx.fillStyle = '#ef4444';
        ctx.fillRect(hx + 2, hy + 1, 5, 5);
        ctx.fillRect(hx + 9, hy + 1, 5, 5);
        ctx.fillRect(hx + 1, hy + 4, 14, 6);
        ctx.fillRect(hx + 4, hy + 10, 8, 3);
        ctx.fillRect(hx + 6, hy + 13, 4, 2);
      }
    }

    _drawFighterPreview(canvas, charId) {
      const prep = this._prepPreviewCanvas(canvas);
      if (!prep) return;
      const { ctx, W, H } = prep;
      const isStretchy = TG.Game.Characters.isStretchy(charId);
      const streetY = 148;

      // Night city sky + buildings
      const sky = ctx.createLinearGradient(0, 0, 0, 120);
      sky.addColorStop(0, '#090d24');
      sky.addColorStop(0.7, '#1e1b4b');
      sky.addColorStop(1, '#3b1d5e');
      ctx.fillStyle = sky;
      ctx.fillRect(0, 0, W, H);

      const bldgs = [[4, 52, 92], [60, 48, 72], [112, 56, 104], [174, 52, 84], [232, 54, 98], [290, 48, 78]];
      for (let i = 0; i < bldgs.length; i++) {
        const b = bldgs[i];
        const by = 124 - b[2];
        ctx.fillStyle = i % 2 === 0 ? '#111827' : '#172038';
        ctx.fillRect(b[0], by, b[1], b[2] + 6);
        for (let wy = by + 8; wy < 114; wy += 14) {
          for (let wx = b[0] + 8; wx < b[0] + b[1] - 10; wx += 12) {
            ctx.fillStyle = (wx + wy + i) % 3 === 0 ? '#38bdf8' : '#fde047';
            ctx.fillRect(wx, wy, 5, 6);
          }
        }
      }

      // Sidewalk & asphalt road with yellow dashed stripes
      ctx.fillStyle = '#475569';
      ctx.fillRect(0, 124, W, 12);
      ctx.fillStyle = '#1f2937';
      ctx.fillRect(0, 136, W, H - 136);
      ctx.fillStyle = '#facc15';
      for (let rx = 12; rx < W; rx += 46) {
        ctx.fillRect(rx, 159, 26, 4);
      }

      // Mini arcade health bars at top
      ctx.fillStyle = '#1e293b';
      ctx.fillRect(10, 10, 105, 8);
      ctx.fillStyle = '#22c55e';
      ctx.fillRect(10, 10, 88, 8);
      ctx.fillStyle = '#1e293b';
      ctx.fillRect(W - 115, 10, 105, 8);
      ctx.fillStyle = '#a855f7';
      ctx.fillRect(W - 85, 10, 75, 8);

      // Character-specific Street Fighter preview!
      const playerX = isStretchy ? 68 : 132;
      const alienX = isStretchy ? 268 : 212;

      TG.Game.Sprites.drawHero(ctx, charId, playerX, streetY, {
        scale: 2.55,
        pose: isStretchy ? 'idle' : 'punch',
        time: 0.4,
        facing: 1,
        punchHand: 1,
        hideFrontArm: isStretchy
      });

      TG.Game.Sprites.drawAlien(ctx, alienX, streetY, {
        level: 1,
        isBoss: false,
        scale: 2.35,
        pose: 'hurt',
        time: 0.4
      });

      if (isStretchy) {
        TG.Game.Sprites.drawStretchyArm(ctx, playerX + 15, streetY - 28, alienX - 18, streetY - 31, {
          variant: charId,
          isGrab: false,
          thickness: charId === 'luffy_g5' ? 8 : 7
        });
      }

      // Impact POW starburst on the alien!
      const sx = alienX - 24;
      const sy = streetY - 34;
      ctx.fillStyle = '#fde047';
      ctx.fillRect(sx - 6, sy - 6, 12, 12);
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(sx - 3, sy - 3, 6, 6);
    }

    _drawShooterPreview(canvas, charId) {
      const prep = this._prepPreviewCanvas(canvas);
      if (!prep) return;
      const { ctx, W, H } = prep;

      // Deep cosmic space gradient + nebula glow
      const sky = ctx.createLinearGradient(0, 0, 0, H);
      sky.addColorStop(0, '#040717');
      sky.addColorStop(0.55, '#0b102c');
      sky.addColorStop(1, '#1a0b3a');
      ctx.fillStyle = sky;
      ctx.fillRect(0, 0, W, H);

      const neb = ctx.createRadialGradient(240, 88, 12, 240, 88, 120);
      neb.addColorStop(0, 'rgba(56, 189, 248, 0.28)');
      neb.addColorStop(1, 'rgba(168, 85, 247, 0)');
      ctx.fillStyle = neb;
      ctx.fillRect(0, 0, W, H);

      // Crisp stars + ringed planet
      ctx.fillStyle = '#e2e8f0';
      for (let i = 0; i < 24; i++) {
        ctx.fillRect((i * 53 + 11) % W, (i * 29 + 7) % (H - 12), 2, 2);
      }
      ctx.fillStyle = '#312e81';
      ctx.beginPath();
      ctx.arc(215, 44, 18, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = 'rgba(125, 211, 252, 0.5)';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.ellipse(215, 45, 32, 6, -0.2, 0, Math.PI * 2);
      ctx.stroke();

      // Twin plasma laser bolts streaking from hero starfighter to alien ship!
      ctx.strokeStyle = '#38bdf8';
      ctx.lineWidth = 5;
      ctx.beginPath();
      ctx.moveTo(116, 78);
      ctx.lineTo(234, 82);
      ctx.moveTo(116, 108);
      ctx.lineTo(234, 102);
      ctx.stroke();
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 2;
      ctx.stroke();

      // Hero piloting their Starfighter + Alien Saucer!
      TG.Game.SpaceStarfighter.drawPlayerStarfighter(ctx, 88, 94, {
        characterId: charId,
        time: 0.4,
        scale: 0.62
      });
      TG.Game.SpaceStarfighter.drawEnemyShip(ctx, 266, 92, {
        shipClass: 'interceptor',
        time: 0.4,
        scale: 0.68,
        hurtFlash: false
      });

      // Laser impact flash on alien ship
      ctx.fillStyle = '#fde047';
      ctx.fillRect(228, 86, 12, 12);
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(231, 89, 6, 6);
    }

    _drawDashPreview(canvas, charId) {
      const prep = this._prepPreviewCanvas(canvas);
      if (!prep) return;
      const { ctx, W, H } = prep;
      const floorY = 136;

      // Iconic Geometry Dash neon grid background
      const bg = ctx.createLinearGradient(0, 0, 0, floorY);
      bg.addColorStop(0, '#081236');
      bg.addColorStop(1, '#26115c');
      ctx.fillStyle = bg;
      ctx.fillRect(0, 0, W, floorY);
      ctx.strokeStyle = 'rgba(56, 189, 248, 0.2)';
      ctx.lineWidth = 1.5;
      for (let gx = 0; gx < W; gx += 34) {
        for (let gy = 0; gy < floorY; gy += 34) {
          ctx.strokeRect(gx + 2, gy + 2, 30, 30);
        }
      }

      // Neon floor + glowing cyan line
      ctx.fillStyle = '#0c1847';
      ctx.fillRect(0, floorY, W, H - floorY);
      ctx.fillStyle = '#38bdf8';
      ctx.fillRect(0, floorY - 2, W, 4);
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(0, floorY - 1, W, 1.5);

      // Glowing Neon Transformation Portal on the left
      TG.Game.GeometryDashGame.drawNeonPortal(ctx, 56, floorY - 46, {
        time: 0.6,
        height: 88,
        width: 32,
        outerColor: '#38bdf8',
        innerColor: '#e879f9'
      });

      // Neon spikes & block ahead
      const spikes = [176, 206, 286];
      for (let i = 0; i < spikes.length; i++) {
        const sx = spikes[i];
        ctx.fillStyle = '#f43f5e';
        ctx.beginPath();
        ctx.moveTo(sx, floorY - 30);
        ctx.lineTo(sx - 13, floorY);
        ctx.lineTo(sx + 13, floorY);
        ctx.closePath();
        ctx.fill();
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = 2;
        ctx.stroke();
      }

      // Hero-themed Geometry Dash Cube flipping mid-air over the spikes!
      TG.Game.GeometryDashGame.drawHeroCube(ctx, charId, 178, floorY - 62, {
        size: 36,
        rot: 0.45,
        time: 0.6
      });
    }

    _formatGameBest(prof, gameId, diffs, maxLvl) {
      let highest = 0;
      let clears = 0;
      for (let i = 0; i < diffs.length; i++) {
        const rec = prof.bestByMode[gameId + ':' + diffs[i]];
        if (rec) {
          highest = Math.max(highest, rec.bestLevel || 0);
          clears += rec.clears || 0;
        }
      }
      if (highest === 0) return 'Best: Not played yet';
      return 'Best: Lvl ' + highest + '/' + maxLvl + (clears > 0 ? ' • Clears: ' + clears : '');
    }

    _dismissTitleSplash() {
      if (this._splashDismissed) return;
      this._splashDismissed = true;
      if (this._splashKeyListener) {
        global.removeEventListener('keydown', this._splashKeyListener, true);
        this._splashKeyListener = null;
      }

      const splash = this._els.titleSplash;
      if (splash) {
        splash.classList.add('is-leaving');
        setTimeout(() => splash.classList.add('hidden'), 290);
      }

      const prof = TG.Core.storage.getActiveProfile();
      const ctx = TG.Core.audio.unlock();
      const startNow = () => {
        TG.Core.audio.playClick();
        if (!this._activeGame && !prof.settings.muted && prof.settings.musicEnabled) {
          TG.Core.music.setWindowInactive(false);
          TG.Core.music.playForGame('menu', prof.selectedMusic);
        }
      };

      if (ctx && ctx.state === 'suspended' && typeof ctx.resume === 'function') {
        ctx.resume().then(startNow).catch(startNow);
      } else {
        startNow();
      }
    }

    _bindMenuMusicAutoUnlock() {
      const tryUnlock = (ev) => {
        if (!this._splashDismissed) return;
        if (ev && ev.target && ev.target.closest && ev.target.closest('#musicBtn, #soundBtn')) {
          return;
        }
        const ctx = TG.Core.audio.unlock();
        if (!ctx) return;

        const finishUnlock = () => {
          if (ctx.state !== 'running') return;
          global.removeEventListener('pointerdown', tryUnlock);
          global.removeEventListener('keydown', tryUnlock);
          if (!this._activeGame && this._els.musicOverlay.classList.contains('hidden')) {
            const prof = TG.Core.storage.getActiveProfile();
            if (!prof.settings.muted && prof.settings.musicEnabled) {
              TG.Core.music.playForGame('menu', prof.selectedMusic);
            }
          }
        };

        if (ctx.state === 'running') {
          finishUnlock();
        } else if (typeof ctx.resume === 'function') {
          ctx.resume().then(finishUnlock).catch(() => {});
        }
      };
      global.addEventListener('pointerdown', tryUnlock);
      global.addEventListener('keydown', tryUnlock);
    }

    _showHub() {
      this._stopGameLoop();
      TG.Core.music.stop();
      this._activeGame = null;
      this._paused = false;
      this._setHubBgScene(null);
      TG.Core.input.setGameplayHandler(null);
      document.body.classList.remove('in-gameplay');

      this._els.playScreen.classList.add('hidden');
      this._els.koOverlay.classList.add('hidden');
      this._els.victoryOverlay.classList.add('hidden');
      this._els.pauseOverlay.classList.add('hidden');
      this._els.hubScreen.classList.remove('hidden');

      this._applyProfileToUI();
      this._startHubMiniPreview();
      // Start Main Menu background music automatically once past the Title Splash
      if (this._splashDismissed) {
        const prof = TG.Core.storage.getActiveProfile();
        TG.Core.music.playForGame('menu', prof.selectedMusic);
      }
    }

    _triggerHubHeroInteraction() {
      const actions = [
        { pose: 'wave', dur: 0.9, label: 'Hi!' },
        { pose: 'jump', dur: 0.65, label: 'Boing!' },
        { pose: 'punch', dur: 0.55, label: 'Pow!' },
        { pose: 'victory', dur: 0.85, label: 'Yeah!' }
      ];
      const pick = actions[this._hubHeroCycle % actions.length];
      this._hubHeroCycle += 1;
      this._hubHeroAction = pick;
      this._hubHeroTimer = pick.dur;

      if (pick.pose === 'jump') TG.Core.audio.playJump();
      else if (pick.pose === 'punch') TG.Core.audio.playPunch();
      else if (pick.pose === 'victory') TG.Core.audio.playKeyHit(9);
      else TG.Core.audio.playKeyHit(4);

      // Little pixel sparkles inside the hero preview box
      const colors = ['#facc15', '#38bdf8', '#4ade80', '#f97316'];
      for (let i = 0; i < 8; i++) {
        const ang = (Math.PI * 2 * i) / 8 + Math.random() * 0.4;
        const spd = 28 + Math.random() * 44;
        this._hubHeroSparks.push({
          x: 39,
          y: 36,
          vx: Math.cos(ang) * spd,
          vy: Math.sin(ang) * spd - 16,
          life: 0.45,
          maxLife: 0.45,
          color: colors[i % colors.length]
        });
      }
    }

    _startHubMiniPreview() {
      if (this._hubMiniRaf) cancelAnimationFrame(this._hubMiniRaf);
      const canvas = this._els.heroMiniCanvas;
      const ctx = canvas.getContext('2d');
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = Math.round(78 * dpr);
      canvas.height = Math.round(78 * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

      let prev = performance.now();
      const tick = (ts) => {
        if (this._els.hubScreen.classList.contains('hidden')) {
          this._hubMiniRaf = null;
          return;
        }
        const dt = Math.min(0.05, (ts - prev) / 1000);
        prev = ts;
        this._hubMiniTime += dt;

        if (this._hubHeroTimer > 0) {
          this._hubHeroTimer = Math.max(0, this._hubHeroTimer - dt);
          if (this._hubHeroTimer === 0) this._hubHeroAction = null;
        }

        ctx.clearRect(0, 0, 78, 78);
        const charId = TG.Core.storage.getActiveProfile().selectedCharacter;
        let pose = 'idle';
        let jumpOffset = 0;
        if (this._hubHeroAction) {
          pose = this._hubHeroAction.pose;
          if (pose === 'jump') {
            const p = 1 - this._hubHeroTimer / this._hubHeroAction.dur;
            jumpOffset = Math.sin(p * Math.PI) * 18;
          }
        }

        TG.Game.Sprites.drawHero(ctx, charId, 39, 68 - jumpOffset, {
          scale: 2.35,
          pose,
          time: this._hubMiniTime,
          facing: 1
        });

        // Draw & update hero reaction sparkles
        for (let i = this._hubHeroSparks.length - 1; i >= 0; i--) {
          const s = this._hubHeroSparks[i];
          s.life -= dt;
          s.x += s.vx * dt;
          s.y += s.vy * dt;
          if (s.life <= 0) {
            this._hubHeroSparks.splice(i, 1);
            continue;
          }
          ctx.globalAlpha = TG.Util.clamp(s.life / s.maxLife, 0, 1);
          ctx.fillStyle = s.color;
          ctx.fillRect(Math.round(s.x), Math.round(s.y), 3, 3);
        }
        ctx.globalAlpha = 1;

        // Cute mini speech pop ("Hi!", "Boing!", "Pow!", "Yeah!")
        if (this._hubHeroAction) {
          ctx.fillStyle = '#fde047';
          ctx.font = 'bold 11px monospace';
          ctx.textAlign = 'center';
          ctx.fillText(this._hubHeroAction.label, 39, 13);
        }

        this._hubMiniRaf = requestAnimationFrame(tick);
      };
      this._hubMiniRaf = requestAnimationFrame(tick);
    }

    /**
     * Launch one of the 3 games at Level 1.
     * @param {'platformer'|'dungeon'|'fighter'} gameId
     * @param {'easy'|'hard'|'ultra'} difficulty
     */
    startGame(gameId, difficulty) {
      this._stopGameLoop();
      if (this._hubMiniRaf) {
        cancelAnimationFrame(this._hubMiniRaf);
        this._hubMiniRaf = null;
      }

      const prof = TG.Core.storage.getActiveProfile();

      // SECRET GAME 6 UNLOCK RULE: Must beat each of the first 5 games at least once!
      if (gameId === 'boss3d') {
        const cleared5 = TG.Game.Characters.getClearedGamesCount(prof);
        if (cleared5 < 5) {
          const needed = [
            { id: 'platformer', title: 'Volcano Platformer' },
            { id: 'dungeon', title: 'Pyramid Dungeon Crawl' },
            { id: 'fighter', title: 'Street Alien Fighter' },
            { id: 'shooter', title: 'Space Starfighter' },
            { id: 'dash', title: 'Geometry Dash' }
          ].filter((g) => {
            const keys = Object.keys(prof.bestByMode || {});
            return !keys.some((k) => k.startsWith(g.id + ':') && prof.bestByMode[k] && prof.bestByMode[k].clears > 0);
          });
          if (this._els.boss3dLockMsg) {
            this._els.boss3dLockMsg.textContent =
              'Beat each of the first 5 games once to unlock the Secret 3D Boss Fight! (' + cleared5 + '/5 cleared — Still needed: ' +
              needed.map((n) => n.title).join(', ') + ')';
          }
          if (this._els.boss3dLockOverlay) {
            this._els.boss3dLockOverlay.classList.remove('hidden');
          }
          TG.Core.audio.playStumble();
          return;
        }
      }

      // GODLY MODE RULE: Only regular Monkey D. Luffy can enter Geometry Dash Godly mode!
      if (gameId === 'dash' && difficulty === 'godly' && prof.selectedCharacter !== 'luffy') {
        const e = this._els;
        const luffyUnlocked = TG.Game.Characters.isUnlocked('luffy', prof);
        if (e.godlyLockMsg) {
          e.godlyLockMsg.textContent = luffyUnlocked
            ? 'Only regular Monkey D. Luffy can challenge Black Nika in Godly Mode! Equip Luffy now to jump in!'
            : 'Only regular Monkey D. Luffy can play Godly Mode! Beat all levels of any 1 game to unlock Luffy first!';
        }
        if (e.godlyEquipLuffyBtn) {
          e.godlyEquipLuffyBtn.classList.toggle('hidden', !luffyUnlocked);
        }
        if (e.godlyLockOverlay) {
          e.godlyLockOverlay.classList.remove('hidden');
        }
        TG.Core.audio.playStumble();
        return;
      }

      this._activeGameId = gameId;
      this._activeDifficulty = difficulty;
      this._paused = false;
      this._lastRenderedWord = '';
      this._lastRenderedCharIdx = -1;

      const commonOpts = {
        difficulty,
        characterId: prof.selectedCharacter,
        reducedMotion: prof.settings.reducedMotion,
        onFinish: (summary) => this._handleRunFinish(summary)
      };

      if (gameId === 'platformer') {
        this._activeGame = new TG.Game.VolcanoPlatformer(commonOpts);
      } else if (gameId === 'dungeon') {
        this._activeGame = new TG.Game.PyramidDungeonCrawl(commonOpts);
      } else if (gameId === 'shooter') {
        this._activeGame = new TG.Game.SpaceStarfighter(commonOpts);
      } else if (gameId === 'dash') {
        this._activeGame = new TG.Game.GeometryDashGame(commonOpts);
      } else if (gameId === 'boss3d') {
        this._activeGame = new TG.Game.Boss3DArena(commonOpts);
      } else {
        this._activeGame = new TG.Game.StreetAlienFighter(commonOpts);
      }

      // Update screen visibility first so stage-wrap has live CSS dimensions
      document.body.classList.add('in-gameplay');
      this._els.hubScreen.classList.add('hidden');
      this._els.koOverlay.classList.add('hidden');
      this._els.victoryOverlay.classList.add('hidden');
      this._els.pauseOverlay.classList.add('hidden');
      this._els.playScreen.classList.remove('hidden');

      // Prepare crisp 1:1 square-pixel HiDPI canvas filling the exact width of the word bar!
      const ctx = this._syncCanvasViewport();

      this._els.playGameLabel.textContent = GAME_TITLES[gameId] || gameId;
      this._els.playDiffPill.textContent = difficulty.toUpperCase();
      this._keyboardHint.setVisible(prof.settings.showKeyboardHint);

      // Re-sync once layout settles after keyboard hint visibility change
      this._syncCanvasViewport();

      // Blur any focused button so Space/Enter never clicks UI accidentally
      if (document.activeElement && document.activeElement.blur) {
        document.activeElement.blur();
      }

      TG.Core.input.setGameplayHandler((evt) => {
        if (!this._activeGame) return;
        if (evt.type === 'escape') {
          const st = this._activeGame.getHudState();
          if (st.phase !== 'ko' && st.phase !== 'victory') {
            this.togglePause(!this._paused);
          }
          return;
        }
        if (this._paused) return;
        if (evt.type === 'char') {
          this._activeGame.handleChar(evt.key);
          this._syncHud();
        }
      });

      this._syncHud();
      TG.Core.music.playForGame(gameId, prof.selectedMusic);
      this._lastTs = performance.now();
      const loop = (ts) => {
        if (!this._activeGame) return;
        const dt = Math.min(0.05, Math.max(0, (ts - this._lastTs) / 1000));
        this._lastTs = ts;

        if (!this._paused) {
          this._activeGame.update(dt);
          this._syncHud();
        }
        const wrap = this._els.gameCanvas.parentElement;
        if (wrap && (wrap.clientWidth !== this._lastCssW || wrap.clientHeight !== this._lastCssH)) {
          this._syncCanvasViewport();
        }
        const liveCtx = this._els.gameCanvas.getContext('2d');
        this._activeGame.render(liveCtx, this._viewW);
        this._rafId = requestAnimationFrame(loop);
      };
      this._rafId = requestAnimationFrame(loop);
    }

    /**
     * Match canvas backing buffer to .stage-wrap with exact 1:1 square pixels (zero stretching!).
     * Logical height stays fixed at 520; logical width adapts to fill the full word-bar width.
     * @returns {CanvasRenderingContext2D}
     */
    _syncCanvasViewport() {
      const canvas = this._els.gameCanvas;
      const wrap = canvas.parentElement;
      const cssW = Math.max(320, wrap ? wrap.clientWidth : 1120);
      const cssH = Math.max(240, wrap ? wrap.clientHeight : 520);
      this._lastCssW = cssW;
      this._lastCssH = cssH;
      const dpr = Math.min(window.devicePixelRatio || 1, 2);

      const logicalH = 520;
      const logicalW = Math.max(900, Math.round((cssW / cssH) * logicalH));
      this._viewW = logicalW;

      canvas.width = Math.round(cssW * dpr);
      canvas.height = Math.round(cssH * dpr);

      const ctx = canvas.getContext('2d');
      const scale = (cssH * dpr) / logicalH; // Identical X and Y scale => true 1:1 square pixels!
      ctx.setTransform(scale, 0, 0, scale, 0, 0);
      return ctx;
    }

    _stopGameLoop() {
      if (this._rafId) {
        cancelAnimationFrame(this._rafId);
        this._rafId = null;
      }
    }

    togglePause(shouldPause) {
      if (!this._activeGame) return;
      this._paused = Boolean(shouldPause);
      this._els.pauseOverlay.classList.toggle('hidden', !this._paused);
      if (this._paused) {
        TG.Core.music.stop();
      } else {
        this._lastTs = performance.now();
        const prof = TG.Core.storage.getActiveProfile();
        TG.Core.music.playForGame(this._activeGameId, prof.selectedMusic);
      }
    }

    retryActiveGame() {
      if (!this._activeGameId || !this._activeDifficulty) {
        this._showHub();
        return;
      }
      TG.Core.audio.playClick();
      this.startGame(this._activeGameId, this._activeDifficulty);
    }

    returnToHub() {
      TG.Core.audio.playClick();
      this._showHub();
    }

    _syncHud() {
      if (!this._activeGame) return;
      const hud = this._activeGame.getHudState();
      const e = this._els;

      e.playLevelPill.textContent = 'LVL ' + hud.level + ' / ' + hud.maxLevel;
      e.playWpmPill.textContent = hud.wpm + ' WPM';
      e.playAccPill.textContent = hud.accuracy + '% ACC';
      e.wordBanner.textContent = hud.bannerText;
      e.wordBanner.classList.toggle('is-urgent', Boolean(hud.bannerUrgent));
      e.wordPanel.classList.toggle('is-urgent', Boolean(hud.bannerUrgent));
      this._keyboardHint.highlight(hud.nextChar);

      // Only rebuild letter tiles when word or charIndex changes (with sliding window for long Godly paragraphs!)
      if (hud.word !== this._lastRenderedWord || hud.charIndex !== this._lastRenderedCharIdx) {
        this._lastRenderedWord = hud.word;
        this._lastRenderedCharIdx = hud.charIndex;
        const isSentence = hud.word.length > 18 || hud.word.includes(' ');
        e.wordLetters.classList.toggle('is-sentence', isSentence);
        e.wordLetters.textContent = '';

        const maxWindow = 64;
        let winStart = 0;
        let winEnd = hud.word.length;
        if (hud.word.length > maxWindow) {
          winStart = Math.max(0, Math.min(hud.word.length - maxWindow, hud.charIndex - 14));
          winEnd = Math.min(hud.word.length, winStart + maxWindow);
        }

        if (winStart > 0) {
          const pre = document.createElement('span');
          pre.className = 'wl-ellipsis';
          pre.textContent = '…';
          e.wordLetters.appendChild(pre);
        }
        for (let i = winStart; i < winEnd; i++) {
          const ch = hud.word[i];
          const span = document.createElement('span');
          span.className = 'wl-char' + (ch === ' ' ? ' wl-space' : '');
          if (i < hud.charIndex) span.classList.add('is-done');
          else if (i === hud.charIndex) span.classList.add('is-current');
          span.textContent = ch === ' ' ? '\u2423' : ch.toUpperCase();
          e.wordLetters.appendChild(span);
        }
        if (winEnd < hud.word.length) {
          const post = document.createElement('span');
          post.className = 'wl-ellipsis';
          post.textContent = '…';
          e.wordLetters.appendChild(post);
        }
      }
    }

    _handleRunFinish(summary) {
      TG.Core.music.stop();
      const result = TG.Core.storage.recordRun(summary);
      const e = this._els;
      const achText =
        result.newlyUnlocked.length > 0
          ? ' • Badge: ' + result.newlyUnlocked.map((a) => a.title).join(', ')
          : '';
      const heroText =
        result.newlyUnlockedHeroes && result.newlyUnlockedHeroes.length > 0
          ? ' • NEW HERO UNLOCKED: ' + result.newlyUnlockedHeroes.join(' & ') + '!'
          : '';

      if (summary.victory) {
        let winLine = 'You conquered ' + GAME_TITLES[summary.gameId] + '!';
        if (summary.gameId === 'platformer') winLine = 'You escaped the Volcano through the Stone Doorway!';
        if (summary.gameId === 'dungeon') winLine = 'You claimed the Pharaoh\'s Golden Treasure Chest!';
        if (summary.gameId === 'shooter') winLine = 'You destroyed the Level 20 Giant Alien Mothership!';
        if (summary.gameId === 'dash') {
          winLine = summary.difficulty === 'godly'
            ? 'LEGENDARY! You survived Black Nika and conquered GODLY Geometry Dash!'
            : (summary.difficulty === 'easy' ? 'You conquered EASY Geometry Dash!' : 'You conquered ULTRA Geometry Dash!');
        }
        if (summary.gameId === 'boss3d') winLine = 'LEGENDARY! You defeated OMEGA OVERLORD 3D in the Secret 3D Boss Arena!';
        if (summary.gameId === 'fighter') winLine = 'You knocked out the Level ' + summary.maxLevel + ' Giant Alien Boss!';

        e.victorySub.textContent = winLine + heroText + achText;
        e.vicLevel.textContent = summary.levelReached + '/' + summary.maxLevel;
        e.vicWpm.textContent = summary.wpm + ' WPM';
        e.vicAcc.textContent = summary.accuracy + '%';
        e.victoryOverlay.classList.remove('hidden');
        this._submitRunToLeaderboard(summary, e.vicLbStatus);
      } else {
        e.koSub.textContent =
          GAME_TITLES[summary.gameId] + ' (' + summary.difficulty.toUpperCase() + ')' + achText;
        e.koLevel.textContent = summary.levelReached + '/' + summary.maxLevel;
        e.koWpm.textContent = summary.wpm + ' WPM';
        e.koAcc.textContent = summary.accuracy + '%';
        e.koOverlay.classList.remove('hidden');
        this._submitRunToLeaderboard(summary, e.koLbStatus);
      }
    }

    _submitRunToLeaderboard(summary, statusEl) {
      if (!statusEl) return;
      statusEl.className = 'lb-submit-status';
      if (!TG.Core.leaderboard) {
        statusEl.textContent = '';
        return;
      }
      if ((Number(summary.correctKeys) || 0) < 3) {
        statusEl.textContent = 'Type at least 3 letters to post to the Global Leaderboard.';
        return;
      }
      const prof = TG.Core.storage.getActiveProfile();
      const heroObj = TG.Game.Characters.getById(summary.characterId, prof);
      const tag = TG.Core.LeaderboardUtil.getPlayerTag(prof.playerId);
      statusEl.textContent = 'Uploading score for ' + prof.name + ' ' + tag + '...';

      TG.Core.leaderboard
        .submitScore({
          profile: prof,
          summary,
          heroName: heroObj ? heroObj.name : summary.characterId
        })
        .then((res) => {
          if (res && res.ok) {
            statusEl.classList.add('is-success');
            if (res.inserted || res.updated) {
              statusEl.textContent = 'New Personal Best posted to the Global Leaderboard!';
            } else {
              statusEl.textContent = 'Synced! Your existing Leaderboard personal best is already higher.';
            }
          } else if (res && res.offline) {
            statusEl.classList.add('is-offline');
            statusEl.textContent = 'Saved locally (Offline — Leaderboard syncs when online).';
          } else if (summary.gameId === 'boss3d' && res && /invalid/i.test(String(res.reason || ''))) {
            statusEl.classList.add('is-offline');
            statusEl.textContent = 'Saved to your Leaderboard locally! (Ask Dad to add "boss3d" to the Google Apps Script for global Game 6 sync.)';
          } else {
            statusEl.classList.add('is-offline');
            statusEl.textContent = 'Saved locally (Leaderboard note: ' + ((res && res.reason) || 'not uploaded') + ').';
          }
        })
        .catch(() => {
          statusEl.classList.add('is-offline');
          statusEl.textContent = 'Saved locally (Leaderboard unreachable right now).';
        });
    }

    _syncLeaderboardFilterPills() {
      const e = this._els;
      if (e.lbGameTabs) {
        e.lbGameTabs.querySelectorAll('[data-lb-game]').forEach((btn) => {
          btn.classList.toggle('is-active', btn.getAttribute('data-lb-game') === this._lbGameFilter);
        });
      }
      if (e.lbDiffTabs) {
        e.lbDiffTabs.querySelectorAll('[data-lb-diff]').forEach((btn) => {
          btn.classList.toggle('is-active', btn.getAttribute('data-lb-diff') === this._lbDiffFilter);
        });
      }
    }

    _openLeaderboardModal(opts) {
      const e = this._els;
      if (!e.leaderboardOverlay) return;
      const o = opts || {};
      this._lbGameFilter = o.game || 'all';
      this._lbDiffFilter = o.difficulty || 'all';
      this._syncLeaderboardFilterPills();

      const active = TG.Core.storage.getActiveProfile();
      const tag = TG.Core.LeaderboardUtil.getPlayerTag(active.playerId);
      if (e.lbPlayerTagInfo) {
        e.lbPlayerTagInfo.textContent =
          'Your Unique ID: ' + active.name + ' ' + tag + ' • Your best run per game & mode uploads automatically!';
      }

      e.leaderboardOverlay.classList.remove('hidden');
      this._loadLeaderboardScores(true);
    }

    _syncLocalScoresToLeaderboard() {
      const e = this._els;
      if (!TG.Core.leaderboard || !e.lbSyncBtn) return;
      const prof = TG.Core.storage.getActiveProfile();
      const tag = TG.Core.LeaderboardUtil.getPlayerTag(prof.playerId);
      e.lbSyncBtn.disabled = true;
      e.lbSyncBtn.textContent = 'Syncing...';
      if (e.lbPlayerTagInfo) {
        e.lbPlayerTagInfo.textContent = 'Syncing saved local best scores for ' + prof.name + ' ' + tag + '...';
      }
      TG.Core.leaderboard
        .syncLocalProfileScores(prof)
        .then((res) => {
          e.lbSyncBtn.disabled = false;
          e.lbSyncBtn.textContent = 'Sync Local Bests';
          if (e.lbPlayerTagInfo) {
            if (res && res.offline) {
              e.lbPlayerTagInfo.textContent = 'Offline right now — could not reach Global Leaderboard.';
            } else if (res && res.synced > 0) {
              e.lbPlayerTagInfo.textContent =
                'Uploaded ' + res.synced + ' local personal best(s) for ' + prof.name + ' ' + tag + '!';
            } else {
              e.lbPlayerTagInfo.textContent =
                'All saved local best scores for ' + prof.name + ' ' + tag + ' are already up to date!';
            }
          }
          this._loadLeaderboardScores(true);
        })
        .catch(() => {
          e.lbSyncBtn.disabled = false;
          e.lbSyncBtn.textContent = 'Sync Local Bests';
          if (e.lbPlayerTagInfo) {
            e.lbPlayerTagInfo.textContent = 'Could not sync right now — please try again.';
          }
        });
    }

    _loadLeaderboardScores(forceRefresh) {
      const e = this._els;
      if (!e.lbBody || !TG.Core.leaderboard) return;

      if (e.lbSourceBadge) {
        e.lbSourceBadge.className = 'lb-status-badge is-loading';
        e.lbSourceBadge.textContent = 'LOADING...';
      }
      e.lbBody.textContent = '';
      const loadingTr = document.createElement('tr');
      const loadingTd = document.createElement('td');
      loadingTd.colSpan = 8;
      loadingTd.textContent = 'Loading Global Leaderboard...';
      loadingTr.appendChild(loadingTd);
      e.lbBody.appendChild(loadingTr);

      TG.Core.leaderboard
        .fetchScores({ forceRefresh: Boolean(forceRefresh) })
        .then((res) => {
          this._lbScores = (res && Array.isArray(res.scores)) ? res.scores : [];
          this._lbSource = (res && res.source) || 'offline';
          if (e.lbSourceBadge) {
            if (this._lbSource === 'online') {
              e.lbSourceBadge.className = 'lb-status-badge is-online';
              e.lbSourceBadge.textContent = 'LIVE ONLINE';
            } else {
              e.lbSourceBadge.className = 'lb-status-badge is-offline';
              e.lbSourceBadge.textContent = 'OFFLINE LOCAL';
            }
          }
          this._renderLeaderboardRows();
        })
        .catch(() => {
          this._lbScores = TG.Core.LeaderboardUtil.buildLocalFallbackScores(TG.Core.storage.getProfiles());
          this._lbSource = 'offline';
          if (e.lbSourceBadge) {
            e.lbSourceBadge.className = 'lb-status-badge is-offline';
            e.lbSourceBadge.textContent = 'OFFLINE LOCAL';
          }
          this._renderLeaderboardRows();
        });
    }

    _renderLeaderboardRows() {
      const e = this._els;
      if (!e.lbBody || !TG.Core.leaderboard) return;

      const active = TG.Core.storage.getActiveProfile();
      const tag = TG.Core.LeaderboardUtil.getPlayerTag(active.playerId);
      const stats = TG.Core.leaderboard.rankWithStats(this._lbScores, {
        game: this._lbGameFilter,
        difficulty: this._lbDiffFilter,
        limit: 20,
        playerId: active.playerId
      });
      const top = stats.rows;

      if (e.lbPlayerTagInfo) {
        const rankSummary = stats.myBestRank
          ? (' • Your Rank: #' + stats.myBestRank + ' of ' + stats.totalCount)
          : (stats.totalCount > 0 ? (' • ' + stats.totalCount + ' ranked entries') : '');
        e.lbPlayerTagInfo.textContent =
          'Your ID: ' + active.name + ' ' + tag + rankSummary + ' • Ranked by Clear → Progress % → Mode → Net Speed';
      }

      e.lbBody.textContent = '';
      if (top.length === 0) {
        const tr = document.createElement('tr');
        const td = document.createElement('td');
        td.colSpan = 8;
        td.textContent = 'No scores posted for this filter yet — play a game to claim #1!';
        tr.appendChild(td);
        e.lbBody.appendChild(tr);
        return;
      }

      for (let i = 0; i < top.length; i++) {
        const s = top[i];
        const isMe = s.playerId === active.playerId;
        const rankNum = s.rank || (i + 1);
        const tr = document.createElement('tr');
        if (isMe) tr.className = 'lb-row-me';

        // Accurate competition rank badge (exact ties share the same rank!)
        const tdRank = document.createElement('td');
        const rankBadge = document.createElement('span');
        rankBadge.className = 'lb-rank-badge' + (rankNum <= 3 ? ' lb-rank-' + rankNum : '');
        rankBadge.textContent = String(rankNum);
        tdRank.appendChild(rankBadge);
        tr.appendChild(tdRank);

        // Player Name + Unique Tag (+ YOU pill)
        const tdPlayer = document.createElement('td');
        const nameStrong = document.createElement('strong');
        nameStrong.textContent = s.name;
        const tagSpan = document.createElement('span');
        tagSpan.className = 'lb-tag';
        tagSpan.textContent = s.tag || TG.Core.LeaderboardUtil.getPlayerTag(s.playerId);
        tdPlayer.appendChild(nameStrong);
        tdPlayer.appendChild(tagSpan);
        if (isMe) {
          const youPill = document.createElement('span');
          youPill.className = 'lb-you-pill';
          youPill.textContent = 'YOU';
          tdPlayer.appendChild(youPill);
        }
        tr.appendChild(tdPlayer);

        // Game
        const tdGame = document.createElement('td');
        tdGame.textContent = GAME_SHORT_TITLES[s.game] || s.game;
        tr.appendChild(tdGame);

        // Mode
        const tdDiff = document.createElement('td');
        tdDiff.textContent = s.difficulty.toUpperCase();
        tr.appendChild(tdDiff);

        // Hero
        const tdHero = document.createElement('td');
        tdHero.textContent = s.hero;
        tr.appendChild(tdHero);

        // Exact Result (shows exact Lvl X/Y & completion %)
        const tdRes = document.createElement('td');
        const maxLvl = s.maxLevel || TG.Core.LeaderboardUtil.getMaxLevelForMode(s.game, s.difficulty);
        tdRes.className = s.victory ? 'lb-win-tag' : 'lb-ko-tag';
        tdRes.textContent = s.victory
          ? ('CLEARED (' + maxLvl + '/' + maxLvl + ')')
          : ('Lvl ' + s.level + '/' + maxLvl + ' (' + (s.progressPct || Math.round((s.level / maxLvl) * 100)) + '%)');
        tr.appendChild(tdRes);

        // WPM (with Net WPM tooltip for full transparency)
        const tdWpm = document.createElement('td');
        const net = typeof s.netWpm === 'number' ? s.netWpm : Math.round(s.wpm * (s.accuracy / 100));
        tdWpm.textContent = s.wpm + ' WPM';
        tdWpm.title = 'Net speed: ' + net + ' WPM (' + s.wpm + ' WPM × ' + s.accuracy + '% acc)';
        tr.appendChild(tdWpm);

        // Accuracy
        const tdAcc = document.createElement('td');
        tdAcc.textContent = s.accuracy + '%';
        tr.appendChild(tdAcc);

        e.lbBody.appendChild(tr);
      }
    }

    _renderProfileModal() {
      const e = this._els;
      const profiles = TG.Core.storage.getProfiles();
      const active = TG.Core.storage.getActiveProfile();

      e.reducedMotionChk.checked = active.settings.reducedMotion;
      e.kbHintChk.checked = active.settings.showKeyboardHint;
      e.backupStatus.textContent = '';
      if (e.secretCodeStatus) e.secretCodeStatus.textContent = '';
      if (e.secretCodeInput) e.secretCodeInput.value = '';

      e.profileList.textContent = '';
      for (let i = 0; i < profiles.length; i++) {
        const p = profiles[i];
        const row = document.createElement('div');
        row.className = 'profile-row' + (p.id === active.id ? ' is-active' : '');

        const left = document.createElement('div');
        const strong = document.createElement('strong');
        const pTag = TG.Core.LeaderboardUtil ? (' ' + TG.Core.LeaderboardUtil.getPlayerTag(p.playerId)) : '';
        strong.textContent = p.name + pTag + (p.id === active.id ? ' (Active)' : '');
        const meta = document.createElement('div');
        meta.style.fontSize = '0.78rem';
        meta.style.color = '#94a3b8';
        meta.textContent =
          'Best ' + p.lifetime.bestWpm + ' WPM • ' + p.lifetime.totalWords + ' words • Hero: ' +
          TG.Game.Characters.getById(p.selectedCharacter, p).name;
        left.appendChild(strong);
        left.appendChild(meta);

        const actions = document.createElement('div');
        actions.style.display = 'flex';
        actions.style.gap = '6px';

        if (p.id !== active.id) {
          const useBtn = document.createElement('button');
          useBtn.className = 'btn btn-sm btn-primary';
          useBtn.textContent = 'Switch';
          useBtn.addEventListener('click', () => {
            TG.Core.storage.selectProfile(p.id);
            this._applyProfileToUI();
            this._renderProfileModal();
          });
          actions.appendChild(useBtn);
        }

        if (profiles.length > 1) {
          const delBtn = document.createElement('button');
          delBtn.className = 'btn btn-sm btn-danger';
          delBtn.textContent = 'Delete';
          delBtn.addEventListener('click', () => {
            TG.Core.storage.deleteProfile(p.id);
            this._applyProfileToUI();
            this._renderProfileModal();
          });
          actions.appendChild(delBtn);
        }

        row.appendChild(left);
        row.appendChild(actions);
        e.profileList.appendChild(row);
      }
    }

    _renderStatsModal() {
      const e = this._els;
      const prof = TG.Core.storage.getActiveProfile();
      const overallAcc =
        prof.lifetime.totalKeys > 0
          ? Math.round((prof.lifetime.totalCorrectKeys / prof.lifetime.totalKeys) * 100)
          : 100;

      e.statsSummary.textContent =
        prof.name + ' • Runs: ' + prof.lifetime.totalRuns +
        ' • Best Speed: ' + prof.lifetime.bestWpm + ' WPM • Lifetime Accuracy: ' + overallAcc + '%';

      // Achievements list
      e.achGrid.textContent = '';
      const allAch = TG.Core.StorageManager.ACHIEVEMENTS;
      for (let i = 0; i < allAch.length; i++) {
        const a = allAch[i];
        const unlocked = prof.achievements.includes(a.id);
        const card = document.createElement('div');
        card.className = 'ach-item' + (unlocked ? ' is-unlocked' : '');
        const title = document.createElement('div');
        title.style.fontWeight = '800';
        title.style.fontSize = '0.88rem';
        title.textContent = (unlocked ? '[UNLOCKED] ' : '[LOCKED] ') + a.title;
        const desc = document.createElement('div');
        desc.style.fontSize = '0.78rem';
        desc.style.color = '#cbd5e1';
        desc.textContent = a.desc;
        card.appendChild(title);
        card.appendChild(desc);
        e.achGrid.appendChild(card);
      }

      // Recent Run Logs
      e.logsBody.textContent = '';
      if (prof.logs.length === 0) {
        const tr = document.createElement('tr');
        const td = document.createElement('td');
        td.colSpan = 5;
        td.textContent = 'No runs recorded yet. Play any game to start logging!';
        tr.appendChild(td);
        e.logsBody.appendChild(tr);
        return;
      }

      const slice = prof.logs.slice(0, 12);
      for (let i = 0; i < slice.length; i++) {
        const l = slice[i];
        const tr = document.createElement('tr');
        const cells = [
          GAME_TITLES[l.gameId] || l.gameId,
          l.difficulty.toUpperCase(),
          (l.victory ? 'WIN ' : 'KO ') + 'Lvl ' + l.levelReached + '/' + l.maxLevel,
          l.wpm + ' WPM',
          l.accuracy + '%'
        ];
        for (let c = 0; c < cells.length; c++) {
          const td = document.createElement('td');
          td.textContent = cells[c];
          tr.appendChild(td);
        }
        e.logsBody.appendChild(tr);
      }
    }

    _openMusicModal() {
      const e = this._els;
      // Pause menu music while auditioning tracks in Music Select
      TG.Core.music.stop();
      const prof = TG.Core.storage.getActiveProfile();
      e.musicEnabledChk.checked = prof.settings.musicEnabled;
      this._buildMusicStudioGrid();
      this._refreshMusicModalUI();
      e.musicOverlay.classList.remove('hidden');
      this._startMusicVizLoop();
    }

    _closeMusicModal() {
      TG.Core.music.stop();
      if (this._musicVizRaf) {
        cancelAnimationFrame(this._musicVizRaf);
        this._musicVizRaf = null;
      }
      this._els.musicOverlay.classList.add('hidden');
      // Resume chosen Main Menu track when closing back to the Hub!
      if (!this._activeGame) {
        const prof = TG.Core.storage.getActiveProfile();
        TG.Core.music.playForGame('menu', prof.selectedMusic);
      }
    }

    _buildMusicStudioGrid() {
      const grid = this._els.musicStudioGrid;
      grid.textContent = '';
      const catalog = TG.Core.MusicPlayer.CATALOG;

      for (let g = 0; g < catalog.length; g++) {
        const group = catalog[g];
        const col = document.createElement('section');
        col.className = 'music-col ' + group.themeClass;

        const heading = document.createElement('h3');
        heading.textContent = group.gameTitle;
        col.appendChild(heading);

        const list = document.createElement('div');
        list.className = 'music-track-list';

        for (let t = 0; t < group.tracks.length; t++) {
          const tr = group.tracks[t];
          const item = document.createElement('div');
          item.className = 'music-track-item';
          item.setAttribute('data-music-game', group.gameId);
          item.setAttribute('data-music-track', tr.id);

          const top = document.createElement('div');
          top.className = 'music-track-top';
          const name = document.createElement('strong');
          name.style.fontSize = '0.9rem';
          name.textContent = tr.name;
          const code = document.createElement('span');
          code.className = 'music-track-code';
          code.textContent = tr.id;
          top.appendChild(name);
          top.appendChild(code);

          const vibe = document.createElement('div');
          vibe.className = 'music-track-vibe';
          vibe.textContent = tr.vibe;

          const btns = document.createElement('div');
          btns.className = 'music-track-btns';

          const playBtn = document.createElement('button');
          playBtn.type = 'button';
          playBtn.className = 'btn btn-gold js-music-play';
          playBtn.textContent = 'Play';
          playBtn.addEventListener('click', () => {
            const cur = TG.Core.music.getCurrentTrack();
            if (cur && cur.id === tr.id && TG.Core.music.isPlaying()) {
              TG.Core.music.stop();
            } else {
              // Auto-unmute if player explicitly clicks preview Play
              const p = TG.Core.storage.getActiveProfile();
              if (p.settings.muted) {
                TG.Core.storage.updateSettings({ muted: false });
                this._applyProfileToUI();
              }
              TG.Core.music.playTrack(tr.id, true);
            }
            this._refreshMusicModalUI();
          });

          const pickBtn = document.createElement('button');
          pickBtn.type = 'button';
          pickBtn.className = 'btn btn-primary js-music-pick';
          pickBtn.textContent = 'Pick';
          pickBtn.addEventListener('click', () => {
            TG.Core.storage.setSelectedMusic(group.gameId, tr.id);
            TG.Core.audio.playClick();
            this._refreshMusicModalUI();
          });

          btns.appendChild(playBtn);
          btns.appendChild(pickBtn);
          item.appendChild(top);
          item.appendChild(vibe);
          item.appendChild(btns);
          list.appendChild(item);
        }

        col.appendChild(list);
        grid.appendChild(col);
      }
    }

    _refreshMusicModalUI() {
      const e = this._els;
      const prof = TG.Core.storage.getActiveProfile();
      const cur = TG.Core.music.getCurrentTrack();
      const playing = TG.Core.music.isPlaying();

      e.musicNowPlaying.textContent =
        playing && cur
          ? 'Playing: ' + cur.id + ' — ' + cur.name + ' (' + cur.bpm + ' BPM)'
          : 'Click Play on any track to preview!';

      const items = e.musicStudioGrid.querySelectorAll('.music-track-item');
      items.forEach((item) => {
        const gid = item.getAttribute('data-music-game');
        const tid = item.getAttribute('data-music-track');
        const isPicked = prof.selectedMusic && prof.selectedMusic[gid] === tid;
        const isPlayingThis = Boolean(playing && cur && cur.id === tid);

        item.classList.toggle('is-picked', isPicked);
        item.classList.toggle('is-playing', isPlayingThis);
        item.querySelector('.js-music-play').textContent = isPlayingThis ? 'Stop' : 'Play';
        item.querySelector('.js-music-pick').textContent = isPicked ? 'Selected!' : 'Pick';
      });
    }

    _startMusicVizLoop() {
      if (this._musicVizRaf) cancelAnimationFrame(this._musicVizRaf);
      const canvas = this._els.musicVizCanvas;
      const ctx = canvas.getContext('2d');
      const draw = () => {
        if (this._els.musicOverlay.classList.contains('hidden')) {
          this._musicVizRaf = null;
          return;
        }
        const bars = TG.Core.music.getVisualizerBars();
        const playing = TG.Core.music.isPlaying();
        ctx.fillStyle = '#060b16';
        ctx.fillRect(0, 0, canvas.width, canvas.height);
        for (let i = 0; i < bars.length; i++) {
          bars[i] = Math.max(4, bars[i] * (playing ? 0.9 : 0.8));
          const h = Math.round(bars[i] * 0.85);
          ctx.fillStyle = playing ? (i % 2 === 0 ? '#facc15' : '#38bdf8') : '#334155';
          ctx.fillRect(5 + i * 13.2, 36 - h, 9, h);
        }
        this._musicVizRaf = requestAnimationFrame(draw);
      };
      this._musicVizRaf = requestAnimationFrame(draw);
    }

    _openSeasonModal() {
      const e = this._els;
      const prof = TG.Core.storage.getActiveProfile();
      const pref = prof.settings.seasonTheme || 'auto';
      const todayTheme = TG.UI.Seasons.getThemeMeta(TG.UI.Seasons.detectThemeForDate(new Date()));
      e.seasonAutoInfo.textContent =
        'Auto (Today) detects: ' + todayTheme.name + ' — or pick any season/holiday below!';

      e.seasonGrid.textContent = '';
      const list = TG.UI.Seasons.THEMES;
      for (let i = 0; i < list.length; i++) {
        const t = list[i];
        const card = document.createElement('button');
        card.type = 'button';
        card.className = 'season-card' + (pref === t.id ? ' is-selected' : '');
        card.setAttribute('data-season-choice', t.id);

        const tag = document.createElement('span');
        tag.className = 'season-card-tag';
        tag.textContent = t.category === 'holiday' ? 'Holiday' : (t.category === 'season' ? 'Season' : 'Mode');

        const title = document.createElement('div');
        title.className = 'season-card-title';
        title.textContent = t.name + (pref === t.id ? ' (Active)' : '');

        const desc = document.createElement('div');
        desc.className = 'season-card-desc';
        desc.textContent = t.desc;

        card.appendChild(tag);
        card.appendChild(title);
        card.appendChild(desc);
        card.addEventListener('click', () => {
          TG.Core.audio.playClick();
          TG.Core.storage.updateSettings({ seasonTheme: t.id });
          this._applyProfileToUI();
          this._openSeasonModal();
        });
        e.seasonGrid.appendChild(card);
      }

      e.seasonOverlay.classList.remove('hidden');
    }

    /**
     * Smoothly display a scenic full-screen background behind the Main Menu when hovering a game tile!
     * @param {'platformer'|'dungeon'|'fighter'|null} scene
     */
    _setHubBgScene(scene) {
      const canvas = this._els.hubBgCanvas;
      if (!canvas) return;
      this._hubBgScene = scene;
      if (!scene) {
        canvas.classList.remove('is-visible');
        return;
      }
      this._drawHubBgScene(scene);
      canvas.classList.add('is-visible');
    }

    _drawHubBgScene(scene) {
      const canvas = this._els.hubBgCanvas;
      if (!canvas) return;
      const W = 640;
      const H = 360;
      canvas.width = W;
      canvas.height = H;
      const ctx = canvas.getContext('2d');

      if (scene === 'platformer') {
        // --- SCENIC ERUPTING VOLCANO BACKDROP ---
        const sky = ctx.createLinearGradient(0, 0, 0, H);
        sky.addColorStop(0, '#14060a');
        sky.addColorStop(0.5, '#4c0f15');
        sky.addColorStop(1, '#9a2410');
        ctx.fillStyle = sky;
        ctx.fillRect(0, 0, W, H);

        // Glowing volcanic crater aura
        const glow = ctx.createRadialGradient(W * 0.5, H * 0.36, 16, W * 0.5, H * 0.36, 220);
        glow.addColorStop(0, 'rgba(254, 240, 138, 0.55)');
        glow.addColorStop(0.45, 'rgba(249, 115, 22, 0.32)');
        glow.addColorStop(1, 'rgba(249, 115, 22, 0)');
        ctx.fillStyle = glow;
        ctx.fillRect(0, 0, W, H);

        // Rising smoke plume
        ctx.fillStyle = 'rgba(30, 15, 20, 0.55)';
        ctx.beginPath();
        ctx.arc(W * 0.5, 92, 48, 0, Math.PI * 2);
        ctx.arc(W * 0.45, 58, 42, 0, Math.PI * 2);
        ctx.arc(W * 0.55, 44, 52, 0, Math.PI * 2);
        ctx.fill();

        // Distant jagged volcanic ridge
        ctx.fillStyle = '#2b0d11';
        ctx.beginPath();
        ctx.moveTo(0, H);
        ctx.lineTo(0, 240);
        ctx.lineTo(120, 195);
        ctx.lineTo(240, 235);
        ctx.lineTo(420, 225);
        ctx.lineTo(540, 185);
        ctx.lineTo(W, 230);
        ctx.lineTo(W, H);
        ctx.closePath();
        ctx.fill();

        // Main towering Volcano cone!
        ctx.fillStyle = '#1f0b0e';
        ctx.beginPath();
        ctx.moveTo(80, H);
        ctx.lineTo(268, 128);
        ctx.lineTo(372, 128);
        ctx.lineTo(560, H);
        ctx.closePath();
        ctx.fill();

        // Glowing lava crater lip + streaming magma rivers down the slopes!
        ctx.fillStyle = '#fde047';
        ctx.fillRect(272, 125, 96, 8);
        ctx.fillStyle = '#f97316';
        ctx.beginPath();
        ctx.moveTo(302, 132);
        ctx.lineTo(252, 240);
        ctx.lineTo(204, H);
        ctx.lineTo(234, H);
        ctx.lineTo(278, 242);
        ctx.lineTo(324, 132);
        ctx.closePath();
        ctx.fill();

        ctx.beginPath();
        ctx.moveTo(336, 132);
        ctx.lineTo(382, 232);
        ctx.lineTo(426, H);
        ctx.lineTo(404, H);
        ctx.lineTo(366, 236);
        ctx.lineTo(324, 132);
        ctx.closePath();
        ctx.fill();

        // Glowing lava lake at bottom & embers
        ctx.fillStyle = '#dc2626';
        ctx.fillRect(0, H - 28, W, 28);
        ctx.fillStyle = '#fb923c';
        ctx.fillRect(0, H - 30, W, 6);
        for (let i = 0; i < 36; i++) {
          ctx.fillStyle = i % 2 === 0 ? '#fde047' : '#fb923c';
          ctx.fillRect((i * 73 + 29) % W, (i * 41 + 17) % (H - 50), 3, 3);
        }
      } else if (scene === 'dungeon') {
        // --- SCENIC ANCIENT PYRAMIDS AT TWILIGHT ---
        const sky = ctx.createLinearGradient(0, 0, 0, H);
        sky.addColorStop(0, '#14132b');
        sky.addColorStop(0.5, '#4c2d19');
        sky.addColorStop(1, '#925420');
        ctx.fillStyle = sky;
        ctx.fillRect(0, 0, W, H);

        // Stars + huge golden desert moon/sun
        ctx.fillStyle = '#fef3c7';
        for (let s = 0; s < 28; s++) {
          ctx.fillRect((s * 83 + 19) % W, (s * 29 + 12) % 140, 2, 2);
        }
        const sunGlow = ctx.createRadialGradient(500, 96, 14, 500, 96, 95);
        sunGlow.addColorStop(0, 'rgba(254, 240, 138, 0.85)');
        sunGlow.addColorStop(0.5, 'rgba(250, 204, 21, 0.25)');
        sunGlow.addColorStop(1, 'rgba(250, 204, 21, 0)');
        ctx.fillStyle = sunGlow;
        ctx.beginPath();
        ctx.arc(500, 96, 95, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#fef08a';
        ctx.beginPath();
        ctx.arc(500, 96, 30, 0, Math.PI * 2);
        ctx.fill();

        // Helper for 2-tone sunlit/shaded 16-bit Pyramid
        const drawPyr = (cx, baseY, halfW, h) => {
          ctx.fillStyle = '#d9913b';
          ctx.beginPath();
          ctx.moveTo(cx, baseY - h);
          ctx.lineTo(cx - halfW, baseY);
          ctx.lineTo(cx + halfW * 0.2, baseY);
          ctx.closePath();
          ctx.fill();

          ctx.fillStyle = '#784418';
          ctx.beginPath();
          ctx.moveTo(cx, baseY - h);
          ctx.lineTo(cx + halfW * 0.2, baseY);
          ctx.lineTo(cx + halfW, baseY);
          ctx.closePath();
          ctx.fill();

          // Horizontal sandstone block lines
          ctx.fillStyle = 'rgba(42, 22, 8, 0.28)';
          for (let y = baseY - h + 18; y < baseY; y += 16) {
            const ratio = (y - (baseY - h)) / h;
            ctx.fillRect(cx - halfW * ratio, y, halfW * 2 * ratio, 2);
          }
        };

        // 3 Iconic Great Pyramids!
        drawPyr(140, 286, 110, 125);
        drawPyr(495, 290, 105, 118);
        drawPyr(320, 304, 165, 188);

        // Glowing golden Pharaoh doorway on the main Pyramid
        ctx.fillStyle = '#1c1008';
        ctx.fillRect(302, 262, 36, 42);
        ctx.fillStyle = 'rgba(250, 204, 21, 0.55)';
        ctx.fillRect(308, 268, 24, 36);

        // Rolling golden desert sand dunes at bottom
        ctx.fillStyle = '#b46924';
        ctx.beginPath();
        ctx.moveTo(0, H);
        ctx.lineTo(0, 292);
        ctx.quadraticCurveTo(180, 266, 360, 298);
        ctx.quadraticCurveTo(520, 322, W, 284);
        ctx.lineTo(W, H);
        ctx.closePath();
        ctx.fill();
      } else if (scene === 'shooter') {
        // --- SCENIC DEEP SPACE STARFIELD, NEBULA, RINGED PLANET & ALIEN FLEET! ---
        const sky = ctx.createLinearGradient(0, 0, 0, H);
        sky.addColorStop(0, '#030616');
        sky.addColorStop(0.55, '#0b1030');
        sky.addColorStop(1, '#1a0b3c');
        ctx.fillStyle = sky;
        ctx.fillRect(0, 0, W, H);

        const neb1 = ctx.createRadialGradient(170, 120, 14, 170, 120, 190);
        neb1.addColorStop(0, 'rgba(56, 189, 248, 0.34)');
        neb1.addColorStop(1, 'rgba(56, 189, 248, 0)');
        ctx.fillStyle = neb1;
        ctx.fillRect(0, 0, W, H);

        const neb2 = ctx.createRadialGradient(470, 210, 14, 470, 210, 200);
        neb2.addColorStop(0, 'rgba(168, 85, 247, 0.35)');
        neb2.addColorStop(1, 'rgba(168, 85, 247, 0)');
        ctx.fillStyle = neb2;
        ctx.fillRect(0, 0, W, H);

        ctx.fillStyle = '#e2e8f0';
        for (let s = 0; s < 64; s++) {
          ctx.fillRect((s * 83 + 17) % W, (s * 41 + 11) % H, s % 4 === 0 ? 3 : 2, s % 4 === 0 ? 3 : 2);
        }

        // Giant ringed sci-fi planet
        ctx.fillStyle = '#312e81';
        ctx.beginPath();
        ctx.arc(465, 118, 46, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#4f46e5';
        ctx.beginPath();
        ctx.arc(455, 108, 34, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = 'rgba(125, 211, 252, 0.6)';
        ctx.lineWidth = 7;
        ctx.beginPath();
        ctx.ellipse(465, 120, 84, 16, -0.22, 0, Math.PI * 2);
        ctx.stroke();

        // Streaking laser beams across space
        ctx.strokeStyle = 'rgba(56, 189, 248, 0.65)';
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.moveTo(110, 230);
        ctx.lineTo(310, 196);
        ctx.moveTo(130, 252);
        ctx.lineTo(330, 218);
        ctx.stroke();
      } else if (scene === 'dash') {
        // --- SCENIC NEON GEOMETRY DASH GRID, SPIKES & SWIRLING PORTAL! ---
        const sky = ctx.createLinearGradient(0, 0, 0, H);
        sky.addColorStop(0, '#070e2e');
        sky.addColorStop(0.55, '#1e1154');
        sky.addColorStop(1, '#3b0764');
        ctx.fillStyle = sky;
        ctx.fillRect(0, 0, W, H);

        ctx.strokeStyle = 'rgba(56, 189, 248, 0.2)';
        ctx.lineWidth = 2;
        for (let gx = 0; gx < W; gx += 48) {
          for (let gy = 0; gy < H; gy += 48) {
            ctx.strokeRect(gx + 3, gy + 3, 42, 42);
          }
        }
        ctx.fillStyle = '#0c1644';
        ctx.fillRect(0, 290, W, H - 290);
        ctx.fillStyle = '#38bdf8';
        ctx.fillRect(0, 288, W, 5);

        TG.Game.GeometryDashGame.drawNeonPortal(ctx, 485, 224, {
          time: 0.7,
          height: 120,
          width: 44,
          outerColor: '#e879f9',
          innerColor: '#38bdf8'
        });

        for (let s = 0; s < 4; s++) {
          const sx = 170 + s * 68;
          ctx.fillStyle = '#f43f5e';
          ctx.beginPath();
          ctx.moveTo(sx, 246);
          ctx.lineTo(sx - 18, 288);
          ctx.lineTo(sx + 18, 288);
          ctx.closePath();
          ctx.fill();
          ctx.strokeStyle = '#ffffff';
          ctx.lineWidth = 2;
          ctx.stroke();
        }
      } else if (scene === 'boss3d') {
        // --- SCENIC 3D OMEGA BOSS COLOSSEUM BACKDROP ---
        const sky = ctx.createLinearGradient(0, 0, 0, H);
        sky.addColorStop(0, '#070214');
        sky.addColorStop(0.55, '#2b082d');
        sky.addColorStop(1, '#12051d');
        ctx.fillStyle = sky;
        ctx.fillRect(0, 0, W, H);

        // Glowing crimson core aurora
        const aura = ctx.createRadialGradient(W / 2, 130, 18, W / 2, 130, 240);
        aura.addColorStop(0, 'rgba(244, 63, 94, 0.42)');
        aura.addColorStop(0.5, 'rgba(139, 92, 246, 0.22)');
        aura.addColorStop(1, 'rgba(15, 23, 42, 0)');
        ctx.fillStyle = aura;
        ctx.fillRect(0, 0, W, H);

        // Perspective 3D Neon Grid
        const horizon = 210;
        ctx.strokeStyle = 'rgba(56, 189, 248, 0.34)';
        ctx.lineWidth = 2;
        for (let i = -8; i <= 8; i++) {
          ctx.beginPath();
          ctx.moveTo(W / 2 + i * 24, horizon);
          ctx.lineTo(W / 2 + i * 115, H);
          ctx.stroke();
        }
        for (let r = 0; r < 7; r++) {
          const t = r / 6;
          const gy = horizon + t * t * (H - horizon);
          ctx.strokeStyle = r % 2 === 0 ? 'rgba(244, 63, 94, 0.36)' : 'rgba(56, 189, 248, 0.26)';
          ctx.beginPath();
          ctx.moveTo(0, gy);
          ctx.lineTo(W, gy);
          ctx.stroke();
        }

        // Giant 3D Crystal Boss Silhouette
        ctx.fillStyle = 'rgba(220, 38, 38, 0.52)';
        ctx.strokeStyle = '#fde047';
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.moveTo(W / 2, 48);
        ctx.lineTo(W / 2 + 64, 134);
        ctx.lineTo(W / 2, 198);
        ctx.lineTo(W / 2 - 64, 134);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
      } else {
        // --- SCENIC NIGHT CITY WITH HOVERING ALIEN SPACESHIP (UFO) & TRACTOR BEAM! ---
        const sky = ctx.createLinearGradient(0, 0, 0, H);
        sky.addColorStop(0, '#05081a');
        sky.addColorStop(0.6, '#1b1444');
        sky.addColorStop(1, '#3b1559');
        ctx.fillStyle = sky;
        ctx.fillRect(0, 0, W, H);

        // Twinkling cosmic stars
        ctx.fillStyle = '#e2e8f0';
        for (let s = 0; s < 42; s++) {
          ctx.fillRect((s * 71 + 13) % W, (s * 37 + 9) % 190, 2, 2);
        }

        // Helper to draw a crisp hovering pixel Alien Spaceship (UFO) + Tractor Beam!
        const drawUfo = (ux, uy, scale) => {
          const beam = ctx.createLinearGradient(ux, uy + 8 * scale, ux, H);
          beam.addColorStop(0, 'rgba(74, 222, 128, 0.62)');
          beam.addColorStop(0.55, 'rgba(56, 189, 248, 0.28)');
          beam.addColorStop(1, 'rgba(56, 189, 248, 0.04)');
          ctx.fillStyle = beam;
          ctx.beginPath();
          ctx.moveTo(ux - 22 * scale, uy + 10 * scale);
          ctx.lineTo(ux + 22 * scale, uy + 10 * scale);
          ctx.lineTo(ux + 95 * scale, H);
          ctx.lineTo(ux - 95 * scale, H);
          ctx.closePath();
          ctx.fill();

          // Glass dome
          ctx.fillStyle = '#38bdf8';
          ctx.beginPath();
          ctx.ellipse(ux, uy - 10 * scale, 28 * scale, 18 * scale, 0, Math.PI, Math.PI * 2);
          ctx.fill();
          ctx.fillStyle = '#bae6fd';
          ctx.fillRect(ux - 14 * scale, uy - 21 * scale, 10 * scale, 5 * scale);
          // Saucer hull
          ctx.fillStyle = '#64748b';
          ctx.beginPath();
          ctx.ellipse(ux, uy, 62 * scale, 15 * scale, 0, 0, Math.PI * 2);
          ctx.fill();
          ctx.fillStyle = '#cbd5e1';
          ctx.beginPath();
          ctx.ellipse(ux, uy - 3 * scale, 52 * scale, 8 * scale, 0, 0, Math.PI * 2);
          ctx.fill();
          // Glowing neon UFO rim lights
          const lights = [-40, -20, 0, 20, 40];
          for (let i = 0; i < lights.length; i++) {
            ctx.fillStyle = i % 2 === 0 ? '#4ade80' : '#f43f5e';
            ctx.fillRect(ux + lights[i] * scale - 3 * scale, uy - 2 * scale, 6 * scale, 5 * scale);
          }
        };

        // Neon City Skyline Silhouettes
        const towers = [
          [0, 72, 175], [76, 62, 130], [142, 82, 205], [228, 66, 155],
          [298, 76, 190], [378, 58, 120], [440, 74, 165], [518, 64, 198], [586, 60, 148]
        ];
        for (let i = 0; i < towers.length; i++) {
          const t = towers[i];
          const ty = H - 36 - t[2];
          ctx.fillStyle = i % 2 === 0 ? '#0c1224' : '#141c36';
          ctx.fillRect(t[0], ty, t[1], t[2] + 36);
          for (let wy = ty + 10; wy < H - 46; wy += 16) {
            for (let wx = t[0] + 10; wx < t[0] + t[1] - 12; wx += 14) {
              if ((wx + wy + i) % 3 !== 0) {
                ctx.fillStyle = (wx + i) % 2 === 0 ? '#fde047' : '#38bdf8';
                ctx.fillRect(wx, wy, 6, 8);
              }
            }
          }
        }

        // City street strip at bottom
        ctx.fillStyle = '#111827';
        ctx.fillRect(0, H - 36, W, 36);
        ctx.fillStyle = '#facc15';
        for (let rx = 14; rx < W; rx += 54) {
          ctx.fillRect(rx, H - 18, 30, 4);
        }

        // Hovering Alien Spaceships clearly visible above the skyline & beside the cards!
        drawUfo(565, 118, 0.85);
        drawUfo(78, 126, 0.72);
        drawUfo(320, 88, 1.0);
      }

      // Subtle dark vignette so Main Menu UI stays crisp while the scenic background shines through!
      ctx.fillStyle = 'rgba(6, 10, 22, 0.28)';
      ctx.fillRect(0, 0, W, H);
    }
  }

  TG.UI.validateSuggestion = validateSuggestion;
  TG.UI.buildSuggestionPayload = buildSuggestionPayload;
  TG.UI.SUGGESTION_FORM = SUGGESTION_FORM;
  TG.UI.AppController = AppController;
})(window);
