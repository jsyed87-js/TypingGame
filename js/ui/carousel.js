'use strict';

/**
 * @fileoverview Smooth rotating 3D-style Character Select Carousel!
 * Displays Sir Harrington, Ninja, and Sanan on a rotating turntable pedestal
 * with Left/Right controls (buttons + Arrow keys), outfit details, and live pixel animation.
 */
(function (global) {
  const TG = global.TypingGame;

  class CharacterCarousel {
    /**
     * @param {Object} els DOM elements for the carousel modal/view
     */
    constructor(els) {
      this._canvas = els.canvas;
      this._ctx = els.canvas.getContext('2d');
      this._nameEl = els.nameEl;
      this._roleEl = els.roleEl;
      this._outfitEl = els.outfitEl;
      this._badgeEl = els.badgeEl;
      this._selectBtn = els.selectBtn;
      this._buildBtn = els.buildBtn || null;

      const roster = TG.Game.Characters.ROSTER;
      const savedId = TG.Core.storage.getActiveProfile().selectedCharacter;
      this._index = TG.Game.Characters.getIndex(savedId);
      this._visualAngle = (this._index * Math.PI * 2) / roster.length;
      this._targetAngle = this._visualAngle;
      this._animTime = 0;
      this._rafId = null;
      this._lastTs = 0;
      this._active = false;
      this._reactPose = null;
      this._reactTimer = 0;
      this._reactCycle = 0;

      this._canvas.style.cursor = 'pointer';
      this._canvas.title = 'Click hero to make them wave or jump!';
      this._canvas.addEventListener('click', () => this.triggerHeroReaction());
    }

    triggerHeroReaction() {
      const char = TG.Game.Characters.ROSTER[this._index];
      const prof = TG.Core.storage.getActiveProfile();
      if (!TG.Game.Characters.isUnlocked(char.id, prof)) {
        TG.Core.audio.playStumble();
        return;
      }
      const poses = ['wave', 'jump', 'punch'];
      this._reactPose = poses[this._reactCycle % poses.length];
      this._reactCycle += 1;
      this._reactTimer = 0.72;
      if (this._reactPose === 'jump') TG.Core.audio.playJump();
      else if (this._reactPose === 'punch') TG.Core.audio.playPunch();
      else TG.Core.audio.playKeyHit(6);
    }

    open() {
      const savedId = TG.Core.storage.getActiveProfile().selectedCharacter;
      this._index = TG.Game.Characters.getIndex(savedId);
      const step = (Math.PI * 2) / TG.Game.Characters.ROSTER.length;
      this._visualAngle = this._index * step;
      this._targetAngle = this._visualAngle;
      this._active = true;
      this._lastTs = performance.now();
      this._updateLabels();
      this._resizeCanvas();
      this._loop(this._lastTs);
    }

    close() {
      this._active = false;
      if (this._rafId) {
        cancelAnimationFrame(this._rafId);
        this._rafId = null;
      }
    }

    /**
     * Rotate carousel to next (+1) or previous (-1) character smoothly.
     * @param {number} dir +1 or -1
     */
    rotate(dir) {
      const count = TG.Game.Characters.ROSTER.length;
      this._index = (this._index + dir + count) % count;
      const step = (Math.PI * 2) / count;
      this._targetAngle += dir * step;
      TG.Core.audio.playCarouselSpin();
      this._updateLabels();
    }

    /**
     * Confirm and save the currently highlighted character (blocks locked heroes).
     * @returns {Object|null}
     */
    confirmSelection() {
      const char = TG.Game.Characters.ROSTER[this._index];
      const prof = TG.Core.storage.getActiveProfile();
      if (!TG.Game.Characters.isUnlocked(char.id, prof)) {
        TG.Core.audio.playStumble();
        return null;
      }
      TG.Core.storage.setSelectedCharacter(char.id);
      TG.Core.audio.playLevelClear();
      this._updateLabels();
      return char;
    }

    getCurrentCharacter() {
      const raw = TG.Game.Characters.ROSTER[this._index];
      return TG.Game.Characters.getById(raw.id);
    }

    /**
     * Focus a specific hero ID on the turntable and refresh labels (e.g., after building Custom Hero).
     * @param {string} [charId]
     */
    focusCharacter(charId) {
      if (charId) {
        this._index = TG.Game.Characters.getIndex(charId);
        const step = (Math.PI * 2) / TG.Game.Characters.ROSTER.length;
        this._targetAngle = this._index * step;
        this._visualAngle = this._targetAngle;
      }
      this._updateLabels();
    }

    _updateLabels() {
      const rawChar = TG.Game.Characters.ROSTER[this._index];
      const prof = TG.Core.storage.getActiveProfile();
      const char = TG.Game.Characters.getById(rawChar.id, prof);
      const unlocked = TG.Game.Characters.isUnlocked(char.id, prof);
      const isEquipped = unlocked && char.id === prof.selectedCharacter;

      if (this._buildBtn) {
        this._buildBtn.textContent = char.id === 'custom' ? 'Customize ' + char.name : 'Build / Edit Custom Hero';
        this._buildBtn.classList.toggle('btn-primary', char.id === 'custom');
      }

      if (!unlocked) {
        const cleared = TG.Game.Characters.getClearedGamesCount(prof);
        const isGodlySecret = char.unlockRule === 'clear_dash_godly';
        const isDashUnlock = char.unlockRule === 'clear_dash_any';
        const need = char.unlockRule === 'clear_all_3_games' ? 3 : 1;
        this._nameEl.textContent = '???';
        this._roleEl.textContent = isGodlySecret
          ? 'GODLY SECRET BOSS HERO'
          : (isDashUnlock ? 'GEOMETRY DASH UNLOCK HERO' : (char.unlockRule === 'clear_all_3_games' ? 'LOCKED SECRET HERO' : 'LOCKED HERO'));
        this._outfitEl.textContent = TG.Game.Characters.getUnlockHint(char.id, prof);
        this._badgeEl.textContent = isGodlySecret
          ? 'BEAT GODLY TO UNLOCK'
          : (isDashUnlock ? 'BEAT GEOMETRY DASH' : 'LOCKED (' + Math.min(need, cleared) + '/' + need + ')');
        this._badgeEl.className = 'carousel-badge is-locked';
        this._selectBtn.textContent = isGodlySecret
          ? 'Locked — Beat Geometry Dash Godly!'
          : (isDashUnlock ? 'Locked — Beat Geometry Dash!' : 'Locked — Complete More Games!');
        this._selectBtn.disabled = true;
        return;
      }

      this._selectBtn.disabled = false;
      this._nameEl.textContent = char.name;
      this._roleEl.textContent = char.role;
      this._outfitEl.textContent = 'Outfit: ' + char.outfit;
      this._badgeEl.textContent = isEquipped ? 'EQUIPPED' : 'READY TO SELECT';
      this._badgeEl.className = 'carousel-badge ' + (isEquipped ? 'is-equipped' : '');
      this._selectBtn.textContent = isEquipped ? 'Equipped! (Keep Hero)' : 'Choose ' + char.name;
    }

    _resizeCanvas() {
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const cssW = 540;
      const cssH = 260;
      this._canvas.width = Math.round(cssW * dpr);
      this._canvas.height = Math.round(cssH * dpr);
      this._ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      this._w = cssW;
      this._h = cssH;
    }

    _loop(ts) {
      if (!this._active) return;
      const dt = Math.min(0.05, Math.max(0.001, (ts - this._lastTs) / 1000));
      this._lastTs = ts;
      this._animTime += dt;
      if (this._reactTimer > 0) {
        this._reactTimer = Math.max(0, this._reactTimer - dt);
        if (this._reactTimer === 0) this._reactPose = null;
      }

      // Smooth spring rotation toward target angle
      const diff = this._targetAngle - this._visualAngle;
      this._visualAngle += diff * Math.min(1, dt * 10);
      if (Math.abs(diff) < 0.001) {
        this._visualAngle = this._targetAngle;
      }

      this._render();
      this._rafId = requestAnimationFrame((nextTs) => this._loop(nextTs));
    }

    _render() {
      const ctx = this._ctx;
      const w = this._w;
      const h = this._h;
      const cx = w / 2;
      const cy = h * 0.72;
      const roster = TG.Game.Characters.ROSTER;
      const count = roster.length;
      const step = (Math.PI * 2) / count;
      const current = TG.Game.Characters.getById(roster[this._index].id);

      // Background spotlight gradient
      const bg = ctx.createRadialGradient(cx, h * 0.42, 20, cx, h * 0.5, w * 0.6);
      bg.addColorStop(0, '#1e293b');
      bg.addColorStop(1, '#0b1120');
      ctx.fillStyle = bg;
      ctx.fillRect(0, 0, w, h);

      // Rotating turntable disc
      ctx.save();
      ctx.fillStyle = '#172033';
      ctx.strokeStyle = current.accentColor;
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.ellipse(cx, cy + 10, 195, 44, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      // Turntable spokes that visibly rotate as carousel spins!
      ctx.strokeStyle = 'rgba(255,255,255,0.14)';
      ctx.lineWidth = 2;
      for (let s = 0; s < 6; s++) {
        const a = -this._visualAngle + (s * Math.PI) / 3;
        ctx.beginPath();
        ctx.moveTo(cx, cy + 10);
        ctx.lineTo(cx + Math.cos(a) * 190, cy + 10 + Math.sin(a) * 42);
        ctx.stroke();
      }
      ctx.restore();

      // Compute 3D-projected positions for all characters and depth-sort back-to-front
      const items = roster.map((char, idx) => {
        const relAngle = idx * step - this._visualAngle;
        const depth = Math.cos(relAngle); // +1 front, -1 back
        const side = Math.sin(relAngle);  // -1 left, +1 right
        const scale = 2.9 + ((depth + 1) / 2) * 2.6; // 2.9 back -> 5.5 front
        const pxX = cx + side * 172;
        const pxY = cy + depth * 28;
        return { char, idx, depth, scale, x: pxX, y: pxY };
      });

      items.sort((a, b) => a.depth - b.depth);

      const prof = TG.Core.storage.getActiveProfile();
      for (let i = 0; i < items.length; i++) {
        const item = items[i];
        const isFront = item.idx === this._index;
        const unlocked = TG.Game.Characters.isUnlocked(item.char.id, prof);
        ctx.save();
        ctx.globalAlpha = 0.35 + ((item.depth + 1) / 2) * 0.65;

        // Glowing pedestal ring under front character
        if (isFront) {
          ctx.fillStyle = unlocked ? 'rgba(255, 255, 255, 0.14)' : 'rgba(239, 68, 68, 0.18)';
          ctx.beginPath();
          ctx.ellipse(item.x, item.y + 4, 46, 12, 0, 0, Math.PI * 2);
          ctx.fill();
        }

        let frontPose = unlocked ? 'victory' : 'idle';
        let jumpLift = 0;
        if (unlocked && isFront && this._reactPose) {
          frontPose = this._reactPose;
          if (this._reactPose === 'jump') {
            const p = 1 - this._reactTimer / 0.72;
            jumpLift = Math.sin(p * Math.PI) * 34;
          }
        }

        TG.Game.Sprites.drawHero(ctx, item.char.id, item.x, item.y - jumpLift, {
          scale: item.scale,
          pose: isFront ? frontPose : 'idle',
          time: this._animTime,
          facing: 1,
          silhouette: !unlocked
        });

        // Mystery '?' badge floating cleanly on locked silhouettes!
        if (!unlocked) {
          ctx.fillStyle = item.char.id === 'luffy_g5' ? '#d8b4fe' : '#fde047';
          ctx.font = 'bold ' + Math.round(item.scale * 5.2) + 'px monospace';
          ctx.textAlign = 'center';
          ctx.fillText('?', item.x, item.y - item.scale * 10);
        }
        ctx.restore();
      }
    }
  }

  TG.UI.CharacterCarousel = CharacterCarousel;
})(window);
