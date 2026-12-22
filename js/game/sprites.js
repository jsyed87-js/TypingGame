'use strict';

/**
 * @fileoverview Crisp 16-bit retro pixel-art procedural Canvas sprite renderer.
 * Draws Sir Harrington, Ninja, Sanan, Street Aliens (including Level 20 Giant Boss),
 * Volcano rock platforms & doorway, and Pyramid traps & treasure chest — 100% offline.
 */
(function (global) {
  const TG = global.TypingGame;

  /**
   * Draw a crisp integer-aligned pixel rectangle relative to an anchor.
   * @param {CanvasRenderingContext2D} ctx
   * @param {number} ox Origin X (bottom-center of character)
   * @param {number} oy Origin Y (feet position)
   * @param {number} u Pixel unit size
   * @param {number} gx Grid X (centered around 0)
   * @param {number} gy Grid Y (negative goes UP from feet)
   * @param {number} gw Grid width
   * @param {number} gh Grid height
   * @param {string} color
   */
  function px(ctx, ox, oy, u, gx, gy, gw, gh, color) {
    ctx.fillStyle = color;
    ctx.fillRect(
      Math.round(ox + gx * u),
      Math.round(oy + gy * u),
      Math.max(1, Math.round(gw * u)),
      Math.max(1, Math.round(gh * u))
    );
  }

  /**
   * Shift a #rrggbb hex color darker (negative) or lighter (positive) for crisp 16-bit shading.
   * @param {string} hex
   * @param {number} delta -255..255
   * @returns {string}
   */
  function shadeHex(hex, delta) {
    const m = /^#([0-9a-fA-F]{6})$/.exec(String(hex || ''));
    if (!m) return '#64748b';
    const n = parseInt(m[1], 16);
    const r = TG.Util.clamp(((n >> 16) & 255) + delta, 0, 255);
    const g = TG.Util.clamp(((n >> 8) & 255) + delta, 0, 255);
    const b = TG.Util.clamp((n & 255) + delta, 0, 255);
    return '#' + ((1 << 24) + (r << 16) + (g << 8) + b).toString(16).slice(1);
  }

  /**
   * Draw any of the 3 playable heroes in 16-bit retro pixel style ("not too pixel").
   *
   * @param {CanvasRenderingContext2D} ctx
   * @param {'sir_harrington'|'ninja'|'sanan'|'luffy'|'luffy_g5'} charId
   * @param {number} x Center-bottom X
   * @param {number} y Feet Y
   * @param {Object} [opts]
   * @param {number} [opts.scale=3] Pixel unit size (3 => ~54px tall, 5 => ~90px tall)
   * @param {'idle'|'jump'|'run'|'punch'|'kick'|'wave'|'hurt'|'ko'|'victory'} [opts.pose='idle']
   * @param {number} [opts.time=0] Animation clock in seconds
   * @param {number} [opts.facing=1] 1 = right, -1 = left
   * @param {number} [opts.punchHand=0] 0 = lead jab, 1 = rear cross
   * @param {boolean} [opts.hideFrontArm=false]
   * @param {boolean} [opts.hideFrontLeg=false]
   */
  function drawHero(ctx, charId, x, y, opts) {
    const o = opts || {};
    const u = o.scale || 3;
    const pose = o.pose || 'idle';
    const time = o.time || 0;
    const facing = o.facing === -1 ? -1 : 1;
    const punchHand = o.punchHand || 0;
    const hideFrontArm = Boolean(o.hideFrontArm);
    const hideFrontLeg = Boolean(o.hideFrontLeg);
    const hideTail = Boolean(o.hideTail);
    const silhouette = Boolean(o.silhouette);
    const customHero = o.customHero || null;

    // Mystery locked silhouette mode: render hero cleanly onto an offscreen canvas & tint dark midnight!
    if (silhouette && typeof document !== 'undefined') {
      const padW = Math.ceil(36 * u);
      const padH = Math.ceil(34 * u);
      const off = document.createElement('canvas');
      off.width = padW;
      off.height = padH;
      const octx = off.getContext('2d');
      drawHero(octx, charId, padW / 2, padH - Math.ceil(3 * u), Object.assign({}, o, { silhouette: false }));
      octx.globalCompositeOperation = 'source-in';
      octx.fillStyle = '#0f172a';
      octx.fillRect(0, 0, padW, padH);

      ctx.save();
      ctx.shadowColor = charId === 'black_nika'
        ? 'rgba(239, 68, 68, 0.85)'
        : (charId === 'luffy_g5' ? 'rgba(168, 85, 247, 0.75)' : 'rgba(250, 204, 21, 0.55)');
      ctx.shadowBlur = 10;
      ctx.drawImage(off, Math.round(x - padW / 2), Math.round(y - (padH - Math.ceil(3 * u))));
      ctx.restore();
      return;
    }

    ctx.save();
    ctx.translate(Math.round(x), Math.round(y));
    ctx.scale(facing, 1);

    // KO fallen pose rotates hero flat onto the ground with spinning stars
    if (pose === 'ko') {
      ctx.save();
      ctx.translate(0, -3 * u);
      ctx.rotate(-Math.PI / 2);
      _drawHeroBody(ctx, charId, 0, 6 * u, u, 'hurt', time, punchHand, false, false, customHero);
      ctx.restore();

      // Spinning KO stars above head
      for (let i = 0; i < 3; i++) {
        const ang = time * 4 + (i * Math.PI * 2) / 3;
        const sx = -10 * u + Math.cos(ang) * 5 * u;
        const sy = -9 * u + Math.sin(ang) * 2 * u;
        px(ctx, sx, sy, u * 0.75, -1, -1, 2, 2, '#ffd166');
        px(ctx, sx, sy, u * 0.75, -0.5, -1.5, 1, 3, '#fff3b0');
      }
      ctx.restore();
      return;
    }

    // Ground shadow
    if (pose !== 'jump') {
      ctx.fillStyle = 'rgba(0,0,0,0.32)';
      ctx.beginPath();
      ctx.ellipse(0, 0, 6.5 * u, 1.8 * u, 0, 0, Math.PI * 2);
      ctx.fill();
    }

    let bobY = 0;
    if (pose === 'idle') {
      bobY = Math.sin(time * 5) * 0.45 * u;
    } else if (pose === 'run') {
      bobY = -Math.abs(Math.sin(time * 14)) * 1.4 * u;
    } else if (pose === 'hurt') {
      ctx.translate(-2 * u, 0);
      ctx.rotate(-0.18);
    } else if (pose === 'kick') {
      ctx.rotate(-0.14);
    } else if (pose === 'victory') {
      bobY = -Math.abs(Math.sin(time * 7)) * 2.4 * u;
    }

    _drawHeroBody(ctx, charId, 0, bobY, u, pose, time, punchHand, hideFrontArm, hideFrontLeg, customHero, hideTail);
    ctx.restore();
  }

  /**
   * Internal pixel-art builder for each hero costume.
   */
  function _drawHeroBody(ctx, charId, ox, oy, u, pose, time, punchHand, hideFrontArm, hideFrontLeg, customHeroOpt, hideTail) {
    const isRun = pose === 'run';
    const isJump = pose === 'jump';
    const isPunch = pose === 'punch';
    const isKick = pose === 'kick';
    const isWave = pose === 'wave';
    const isVictory = pose === 'victory';
    const armsUp = isJump || isVictory;
    const stride = isRun ? Math.sin(time * 14) * 2.2 : 0;
    const waveOffset = isWave ? Math.sin(time * 22) * 1.4 : 0;

    // Select palette by character
    if (charId === 'sir_harrington') {
      // --- SIR HARRINGTON (ARMORED KNIGHT) ---
      const capeWave = Math.sin(time * 7) * 1.2 + (isJump || isRun ? 2.5 : 0);
      // Royal blue fluttering cape behind body
      px(ctx, ox, oy, u, -7 - capeWave * 0.5, -13, 4.5 + capeWave * 0.4, 9, '#2563eb');
      px(ctx, ox, oy, u, -7.5 - capeWave * 0.6, -11, 2, 7, '#1d4ed8');

      // Armored legs & boots (with high armored kick!)
      const leftLegY = isJump ? -5.5 : -5;
      const rightLegY = isJump ? -4.5 : -5;
      px(ctx, ox, oy, u, -4 - stride * 0.7, leftLegY, 3, 5, '#64748b');
      px(ctx, ox, oy, u, -4.5 - stride * 0.7, leftLegY + 3.2, 4, 1.8, '#334155');
      if (isKick) {
        px(ctx, ox, oy, u, 2.5, -7.8, 9.5, 3.0, '#94a3b8');
        px(ctx, ox, oy, u, 11.2, -8.4, 3.8, 4.2, '#fbbf24');
      } else {
        px(ctx, ox, oy, u, 1 + stride * 0.7, rightLegY, 3, 5, '#94a3b8');
        px(ctx, ox, oy, u, 0.8 + stride * 0.7, rightLegY + 3.2, 4, 1.8, '#475569');
      }

      // Steel chest plate + gold belt & crest
      px(ctx, ox, oy, u, -5, -13, 10, 8.2, '#cbd5e1');
      px(ctx, ox, oy, u, -5, -13, 2, 8.2, '#94a3b8');
      px(ctx, ox, oy, u, 3, -13, 2, 8.2, '#f1f5f9');
      px(ctx, ox, oy, u, -5, -7, 10, 1.6, '#d97706'); // Gold belt
      px(ctx, ox, oy, u, -1.5, -11.5, 3, 3.5, '#e63946'); // Crimson shield emblem
      px(ctx, ox, oy, u, -0.5, -11, 1, 2.5, '#fbbf24'); // Gold cross

      // Back arm
      const backArmY = armsUp ? -17 : -12;
      px(ctx, ox, oy, u, -7.2, backArmY, 2.5, 5.5, '#94a3b8');
      px(ctx, ox, oy, u, -7.5, backArmY + (armsUp ? -1 : 4.2), 3, 2, '#64748b');

      // Knight Helmet + Crimson Plume
      px(ctx, ox, oy, u, -4.5, -20.5, 9, 7.8, '#e2e8f0');
      px(ctx, ox, oy, u, -4.5, -20.5, 2, 7.8, '#94a3b8');
      px(ctx, ox, oy, u, 2.5, -20.5, 2, 7.8, '#ffffff');
      px(ctx, ox, oy, u, -5, -17.5, 10, 1.2, '#fbbf24'); // Gold brow trim
      // Visor slit + glowing determined eyes
      px(ctx, ox, oy, u, -2, -16.2, 6.2, 2.2, '#0f172a');
      px(ctx, ox, oy, u, -0.5, -15.7, 1.5, 1.2, '#38bdf8');
      px(ctx, ox, oy, u, 2.3, -15.7, 1.5, 1.2, '#38bdf8');
      // Flowing crimson helmet plume
      px(ctx, ox, oy, u, -2, -23.2, 4.5, 3, '#e63946');
      px(ctx, ox, oy, u, -5 - capeWave * 0.3, -22.2, 3.8, 2.5, '#dc2626');
      px(ctx, ox, oy, u, -6.5 - capeWave * 0.4, -20.8, 2.5, 2, '#b91c1c');

      // Front / Punching / Waving Gauntlet
      if (isPunch) {
        const reach = punchHand === 0 ? 11.5 : 13.5;
        px(ctx, ox, oy, u, 4, -12.2, reach - 3.5, 3, '#cbd5e1');
        px(ctx, ox, oy, u, reach, -13, 3.6, 4.4, '#fbbf24'); // Golden armored fist!
        px(ctx, ox, oy, u, reach + 0.6, -12.4, 2.2, 3, '#fef08a');
      } else if (isWave) {
        px(ctx, ox, oy, u, 4.6 + waveOffset * 0.4, -17.8, 2.6, 6.2, '#e2e8f0');
        px(ctx, ox, oy, u, 4.2 + waveOffset, -19.8, 3.4, 2.5, '#fbbf24');
      } else if (armsUp) {
        px(ctx, ox, oy, u, 4.8, -17.5, 2.6, 6, '#e2e8f0');
        px(ctx, ox, oy, u, 4.5, -19.2, 3.2, 2.4, '#fbbf24');
      } else {
        px(ctx, ox, oy, u, 4.8, -12.2, 2.6, 5.5, '#e2e8f0');
        px(ctx, ox, oy, u, 4.6, -7.8, 3, 2.2, '#fbbf24');
      }
      return;
    }

    if (charId === 'ninja') {
      // --- NINJA (SHADOW WARRIOR) ---
      const ribbonWave = Math.sin(time * 9) * 1.4 + (isJump || isRun ? 2.5 : 0);
      // Fluttering crimson headband tails behind head
      px(ctx, ox, oy, u, -8.5 - ribbonWave * 0.5, -18.5, 4.5 + ribbonWave * 0.3, 1.5, '#ff4d6d');
      px(ctx, ox, oy, u, -10 - ribbonWave * 0.6, -17, 4, 1.3, '#e11d48');

      // Agile legs & wrapped shin guards (with flying ninja kick!)
      const leftLegY = isJump ? -5.6 : -5;
      const rightLegY = isJump ? -4.4 : -5;
      px(ctx, ox, oy, u, -4 - stride * 0.9, leftLegY, 2.8, 5, '#1e293b');
      px(ctx, ox, oy, u, -4 - stride * 0.9, leftLegY + 2.5, 2.8, 1.2, '#ff4d6d');
      if (isKick) {
        px(ctx, ox, oy, u, 2.2, -8.2, 10.5, 2.8, '#334155');
        px(ctx, ox, oy, u, 10.5, -8.6, 3.8, 3.6, '#2ec4b6');
      } else {
        px(ctx, ox, oy, u, 1.2 + stride * 0.9, rightLegY, 2.8, 5, '#334155');
        px(ctx, ox, oy, u, 1.2 + stride * 0.9, rightLegY + 2.5, 2.8, 1.2, '#ff4d6d');
      }

      // Stealth tunic & crimson sash
      px(ctx, ox, oy, u, -4.6, -13, 9.2, 8.2, '#1e293b');
      px(ctx, ox, oy, u, -4.6, -13, 2, 8.2, '#0f172a');
      px(ctx, ox, oy, u, 2.4, -13, 2.2, 8.2, '#334155');
      px(ctx, ox, oy, u, -4.8, -7.2, 9.6, 1.8, '#ff4d6d'); // Sash
      px(ctx, ox, oy, u, -3, -12, 6, 1.2, '#2ec4b6'); // Teal chest strap

      // Back arm
      const backArmY = armsUp ? -17 : -12;
      px(ctx, ox, oy, u, -7, backArmY, 2.4, 5.2, '#0f172a');
      px(ctx, ox, oy, u, -7, backArmY + (armsUp ? -1 : 3.8), 2.4, 1.5, '#ff4d6d');

      // Ninja hood & mask
      px(ctx, ox, oy, u, -4.4, -20.4, 8.8, 7.8, '#1e293b');
      px(ctx, ox, oy, u, -4.4, -20.4, 2, 7.8, '#0f172a');
      px(ctx, ox, oy, u, -4.6, -18.8, 9.2, 1.6, '#ff4d6d'); // Crimson headband
      px(ctx, ox, oy, u, 1.5, -18.7, 2, 1.4, '#cbd5e1'); // Metal headband plate
      // Eye opening + fierce glowing eyes
      px(ctx, ox, oy, u, -2, -16.8, 6.2, 2.4, '#fed7aa');
      px(ctx, ox, oy, u, -0.6, -16.1, 1.6, 1.2, '#0f172a');
      px(ctx, ox, oy, u, 2.2, -16.1, 1.6, 1.2, '#0f172a');
      px(ctx, ox, oy, u, 0.2, -16.1, 0.7, 0.7, '#2ec4b6');
      px(ctx, ox, oy, u, 3.0, -16.1, 0.7, 0.7, '#2ec4b6');

      // Front / Striking / Waving Fist
      if (isPunch) {
        const reach = punchHand === 0 ? 12 : 14;
        px(ctx, ox, oy, u, 3.8, -12, reach - 3.5, 2.6, '#334155');
        px(ctx, ox, oy, u, reach, -12.7, 3.5, 3.8, '#2ec4b6'); // Energy ninja strike!
        px(ctx, ox, oy, u, reach + 0.6, -12, 2, 2.4, '#ccfbf1');
      } else if (isWave) {
        px(ctx, ox, oy, u, 4.4 + waveOffset * 0.4, -17.6, 2.4, 6, '#334155');
        px(ctx, ox, oy, u, 4.1 + waveOffset, -19.6, 3, 2.2, '#ff4d6d');
      } else if (armsUp) {
        px(ctx, ox, oy, u, 4.6, -17.5, 2.4, 6, '#334155');
        px(ctx, ox, oy, u, 4.4, -19, 2.8, 2, '#ff4d6d');
      } else {
        px(ctx, ox, oy, u, 4.6, -12, 2.4, 5.2, '#334155');
        px(ctx, ox, oy, u, 4.6, -8, 2.4, 1.8, '#ff4d6d');
      }
      return;
    }

    if (charId === 'luffy') {
      // --- MONKEY D. LUFFY (STRAW HAT CAPTAIN — WITH STRETCHY RUBBER PUNCH!) ---
      const leftLegY = isJump ? -5.6 : -5;
      const rightLegY = isJump ? -4.4 : -5;

      // Blue denim shorts with white fuzzy cuffs + shins + sandals (lift whole front leg + shorts cuff on Gum-Gum Whip!)
      px(ctx, ox, oy, u, -4.4 - stride * 0.8, leftLegY, 3.4, 2.4, '#2563eb');
      px(ctx, ox, oy, u, -4.4 - stride * 0.8, leftLegY + 2.2, 3.4, 0.8, '#f8fafc');
      px(ctx, ox, oy, u, -3.8 - stride * 0.8, leftLegY + 3, 2.2, 1.3, '#f1c27d');
      px(ctx, ox, oy, u, -4.4 - stride * 0.8, leftLegY + 4.1, 3.6, 1, '#92400e');
      if (hideFrontLeg || isKick) {
        // Raised horizontal shorts leg + white fuzzy cuff lifted up at the hip!
        px(ctx, ox, oy, u, 1.0, -7.2, 3.6, 2.8, '#3b82f6');
        px(ctx, ox, oy, u, 4.2, -7.2, 0.9, 2.8, '#f8fafc');
        if (!hideFrontLeg) {
          px(ctx, ox, oy, u, 5.0, -6.9, 11.2, 2.2, '#f1c27d');
          px(ctx, ox, oy, u, 15.6, -7.5, 3.6, 3.4, '#92400e');
        }
      } else {
        px(ctx, ox, oy, u, 1 + stride * 0.8, rightLegY, 3.4, 2.4, '#3b82f6');
        px(ctx, ox, oy, u, 1 + stride * 0.8, rightLegY + 2.2, 3.4, 0.8, '#f8fafc');
        px(ctx, ox, oy, u, 1.6 + stride * 0.8, rightLegY + 3, 2.2, 1.3, '#f1c27d');
        px(ctx, ox, oy, u, 1.1 + stride * 0.8, rightLegY + 4.1, 3.6, 1, '#92400e');
      }

      // Open red pirate vest + golden buttons + iconic X chest scar + yellow waist sash
      px(ctx, ox, oy, u, -4.8, -13, 9.6, 8.2, '#f1c27d');
      px(ctx, ox, oy, u, -4.8, -13, 2.7, 8.2, '#dc2626');
      px(ctx, ox, oy, u, 2.1, -13, 2.7, 8.2, '#ef4444');
      // Iconic X-shaped chest scar!
      px(ctx, ox, oy, u, -1.4, -11.9, 0.9, 0.9, '#b45309');
      px(ctx, ox, oy, u, 0.7, -11.9, 0.9, 0.9, '#b45309');
      px(ctx, ox, oy, u, -0.4, -10.8, 1.0, 1.0, '#9a3412');
      px(ctx, ox, oy, u, -1.4, -9.7, 0.9, 0.9, '#b45309');
      px(ctx, ox, oy, u, 0.7, -9.7, 0.9, 0.9, '#b45309');
      px(ctx, ox, oy, u, -2.9, -11.4, 0.8, 0.8, '#facc15');
      px(ctx, ox, oy, u, -2.9, -9.2, 0.8, 0.8, '#facc15');
      px(ctx, ox, oy, u, -5, -7.2, 10, 2.2, '#facc15');
      px(ctx, ox, oy, u, -5, -6, 10, 0.7, '#eab308');

      // Back arm
      const backArmY = armsUp ? -17.2 : -12;
      px(ctx, ox, oy, u, -7, backArmY, 2.4, 2.6, '#dc2626');
      px(ctx, ox, oy, u, -7, backArmY + (armsUp ? -2.2 : 2.4), 2.4, 3.2, '#f1c27d');

      // Head + messy black hair + grin + scar
      px(ctx, ox, oy, u, -4.2, -19.8, 8.4, 7.2, '#f1c27d');
      px(ctx, ox, oy, u, -4.8, -20.2, 2.0, 3.2, '#0f172a');
      px(ctx, ox, oy, u, 3.0, -20.2, 1.8, 2.4, '#0f172a');
      px(ctx, ox, oy, u, -3.4, -20.4, 7.2, 1.6, '#0f172a');
      px(ctx, ox, oy, u, -0.5, -17.2, 1.5, 1.8, '#0f172a');
      px(ctx, ox, oy, u, 2.3, -17.2, 1.5, 1.8, '#0f172a');
      px(ctx, ox, oy, u, 0.2, -17.1, 0.6, 0.6, '#ffffff');
      px(ctx, ox, oy, u, 3.0, -17.1, 0.6, 0.6, '#ffffff');
      px(ctx, ox, oy, u, 2.1, -15.0, 1.8, 0.6, '#9a3412');
      px(ctx, ox, oy, u, -0.2, -14.3, 3.8, 1.4, '#ffffff');
      px(ctx, ox, oy, u, -0.2, -14.5, 3.8, 0.4, '#7c2d12');

      // ICONIC STRAW HAT
      px(ctx, ox, oy, u, -7.8, -21.0, 15.6, 1.8, '#facc15');
      px(ctx, ox, oy, u, -7.0, -20.0, 14.0, 0.8, '#ca8a04');
      px(ctx, ox, oy, u, -4.8, -22.2, 9.6, 1.4, '#dc2626');
      px(ctx, ox, oy, u, -4.6, -24.8, 9.2, 2.8, '#fde047');
      px(ctx, ox, oy, u, -3.4, -25.4, 6.8, 1.0, '#fef08a');

      // Front / Stretchy Rubber Punch / Wave / Jump Arms-Up
      if (hideFrontArm) {
        // Sleeve stub only — the external drawStretchyArm connects directly as Luffy's real arm!
        px(ctx, ox, oy, u, 4.4, -12.2, 2.4, 2.6, '#ef4444');
      } else if (isPunch) {
        const reach = punchHand === 0 ? 17.5 : 19.5;
        px(ctx, ox, oy, u, 4, -12.2, 2.6, 2.8, '#ef4444');
        px(ctx, ox, oy, u, 6.2, -11.7, reach - 5.5, 1.9, '#f1c27d');
        px(ctx, ox, oy, u, reach, -13.0, 4.0, 4.4, '#f1c27d');
        px(ctx, ox, oy, u, reach + 0.8, -12.4, 2.4, 3.0, '#fef08a');
      } else if (isWave) {
        px(ctx, ox, oy, u, 4.4 + waveOffset * 0.4, -15.2, 2.4, 3.0, '#ef4444');
        px(ctx, ox, oy, u, 4.2 + waveOffset, -19.6, 2.8, 4.8, '#f1c27d');
      } else if (armsUp) {
        px(ctx, ox, oy, u, 4.6, -15.2, 2.4, 3.0, '#ef4444');
        px(ctx, ox, oy, u, 4.5, -19.6, 2.6, 4.8, '#f1c27d');
      } else {
        px(ctx, ox, oy, u, 4.6, -12, 2.4, 2.6, '#ef4444');
        px(ctx, ox, oy, u, 4.6, -9.6, 2.4, 3.6, '#f1c27d');
      }
      return;
    }

    if (charId === 'luffy_g5') {
      // --- MONKEY D. LUFFY (GEAR 5 — WHITE FLAME HAIR, CLOUD SCARF & GIANT RUBBER PUNCH!) ---
      const leftLegY = isJump ? -5.6 : -5;
      const rightLegY = isJump ? -4.4 : -5;
      const cloudBob = Math.sin(time * 7) * 1.1;

      ctx.fillStyle = 'rgba(233, 213, 255, ' + (0.2 + Math.sin(time * 8) * 0.08).toFixed(2) + ')';
      ctx.beginPath();
      ctx.ellipse(ox, oy - 12 * u, 9.8 * u, 12.8 * u, 0, 0, Math.PI * 2);
      ctx.fill();

      // Floating white Hagoromo cloud scarf
      px(ctx, ox, oy, u, -8.8, -16.5 + cloudBob * 0.5, 4.2, 2.8, '#f8fafc');
      px(ctx, ox, oy, u, -9.8, -14.2 + cloudBob * 0.4, 3.2, 2.8, '#e2e8f0');
      px(ctx, ox, oy, u, -8.2, -18.2 + cloudBob * 0.6, 5.0, 2.0, '#ffffff');
      px(ctx, ox, oy, u, 4.6, -16.5 - cloudBob * 0.5, 4.2, 2.8, '#f8fafc');
      px(ctx, ox, oy, u, 6.4, -14.2 - cloudBob * 0.4, 3.2, 2.8, '#e2e8f0');
      px(ctx, ox, oy, u, 3.2, -18.2 - cloudBob * 0.6, 5.0, 2.0, '#ffffff');

      // White shorts + bare shins + sandals (lift whole front leg + shorts cuff on Gear 5 Whip!)
      px(ctx, ox, oy, u, -4.4 - stride * 0.8, leftLegY, 3.4, 2.8, '#f8fafc');
      px(ctx, ox, oy, u, -3.8 - stride * 0.8, leftLegY + 2.8, 2.2, 1.4, '#f1c27d');
      px(ctx, ox, oy, u, -4.4 - stride * 0.8, leftLegY + 4.1, 3.6, 1, '#92400e');
      if (hideFrontLeg || isKick) {
        // Raised horizontal white shorts leg lifted up at the hip!
        px(ctx, ox, oy, u, 1.0, -7.2, 3.8, 2.8, '#e2e8f0');
        px(ctx, ox, oy, u, 4.1, -7.2, 0.9, 2.8, '#ffffff');
        if (!hideFrontLeg) {
          px(ctx, ox, oy, u, 5.0, -6.9, 11.6, 2.4, '#f8fafc');
          px(ctx, ox, oy, u, 16.0, -7.9, 4.0, 4.2, '#ffffff');
        }
      } else {
        px(ctx, ox, oy, u, 1 + stride * 0.8, rightLegY, 3.4, 2.8, '#e2e8f0');
        px(ctx, ox, oy, u, 1.6 + stride * 0.8, rightLegY + 2.8, 2.2, 1.4, '#f1c27d');
        px(ctx, ox, oy, u, 1.1 + stride * 0.8, rightLegY + 4.1, 3.6, 1, '#92400e');
      }

      // Open white pirate coat + iconic X chest scar + glowing purple waist sash
      px(ctx, ox, oy, u, -4.8, -13, 9.6, 8.2, '#f1c27d');
      px(ctx, ox, oy, u, -4.8, -13, 2.7, 8.2, '#f8fafc');
      px(ctx, ox, oy, u, 2.1, -13, 2.7, 8.2, '#ffffff');
      // Iconic X-shaped chest scar!
      px(ctx, ox, oy, u, -1.4, -11.9, 0.9, 0.9, '#b45309');
      px(ctx, ox, oy, u, 0.7, -11.9, 0.9, 0.9, '#b45309');
      px(ctx, ox, oy, u, -0.4, -10.8, 1.0, 1.0, '#9a3412');
      px(ctx, ox, oy, u, -1.4, -9.7, 0.9, 0.9, '#b45309');
      px(ctx, ox, oy, u, 0.7, -9.7, 0.9, 0.9, '#b45309');
      px(ctx, ox, oy, u, -5, -7.2, 10, 2.3, '#a855f7');
      px(ctx, ox, oy, u, -5, -6, 10, 0.8, '#d8b4fe');

      // Back arm
      const backArmY = armsUp ? -17.2 : -12;
      px(ctx, ox, oy, u, -7, backArmY, 2.4, 2.6, '#ffffff');
      px(ctx, ox, oy, u, -7, backArmY + (armsUp ? -2.2 : 2.4), 2.4, 3.2, '#f1c27d');

      // Head + joyful Gear 5 grin + crimson eyes + white eyebrows
      px(ctx, ox, oy, u, -4.2, -19.8, 8.4, 7.2, '#f1c27d');
      px(ctx, ox, oy, u, -0.8, -18.2, 2.0, 0.7, '#ffffff');
      px(ctx, ox, oy, u, 2.0, -18.2, 2.0, 0.7, '#ffffff');
      px(ctx, ox, oy, u, -0.4, -17.1, 1.6, 1.8, '#e11d48');
      px(ctx, ox, oy, u, 2.3, -17.1, 1.6, 1.8, '#e11d48');
      px(ctx, ox, oy, u, 0.1, -16.7, 0.7, 0.9, '#ffffff');
      px(ctx, ox, oy, u, 2.8, -16.7, 0.7, 0.9, '#ffffff');
      px(ctx, ox, oy, u, 2.1, -15.0, 1.8, 0.6, '#9a3412');
      px(ctx, ox, oy, u, -0.6, -14.3, 4.4, 1.6, '#ffffff');
      px(ctx, ox, oy, u, -0.6, -14.5, 4.4, 0.4, '#7c2d12');

      // Wild glowing white flame hair
      const flameWave = Math.sin(time * 11) * 0.6;
      px(ctx, ox, oy, u, -5.6, -22.2, 11.2, 3.0, '#ffffff');
      px(ctx, ox, oy, u, -6.2, -20.5, 2.2, 3.4, '#f1f5f9');
      px(ctx, ox, oy, u, 4.0, -20.5, 2.2, 3.2, '#f1f5f9');
      px(ctx, ox, oy, u, -4.8 + flameWave * 0.4, -24.8, 3.0, 3.0, '#ffffff');
      px(ctx, ox, oy, u, -1.5 - flameWave * 0.3, -26.2, 3.4, 4.4, '#ffffff');
      px(ctx, ox, oy, u, 2.0 + flameWave * 0.4, -24.6, 3.0, 2.8, '#f8fafc');
      px(ctx, ox, oy, u, -0.8, -26.9, 2.2, 1.5, '#e9d5ff');

      // Front / Giant Gear 5 Rubber Punch / Wave / Jump Arms-Up
      if (hideFrontArm) {
        // Sleeve stub only — the external drawStretchyArm connects directly as Gear 5's real arm!
        px(ctx, ox, oy, u, 4.4, -12.2, 2.4, 2.6, '#ffffff');
      } else if (isPunch) {
        const reach = punchHand === 0 ? 18 : 20;
        px(ctx, ox, oy, u, 4, -12.2, 2.6, 2.8, '#ffffff');
        px(ctx, ox, oy, u, 6.2, -11.7, reach - 5.5, 2.0, '#f8fafc');
        px(ctx, ox, oy, u, reach, -13.6, 4.8, 5.4, '#ffffff');
        px(ctx, ox, oy, u, reach + 0.8, -12.8, 3.0, 3.6, '#d8b4fe');
      } else if (isWave) {
        px(ctx, ox, oy, u, 4.4 + waveOffset * 0.4, -15.2, 2.4, 3.0, '#ffffff');
        px(ctx, ox, oy, u, 4.2 + waveOffset, -19.6, 2.8, 4.8, '#f1c27d');
      } else if (armsUp) {
        px(ctx, ox, oy, u, 4.6, -15.2, 2.4, 3.0, '#ffffff');
        px(ctx, ox, oy, u, 4.5, -19.6, 2.6, 4.8, '#f1c27d');
      } else {
        px(ctx, ox, oy, u, 4.6, -12, 2.4, 2.6, '#ffffff');
        px(ctx, ox, oy, u, 4.6, -9.6, 2.4, 3.6, '#f1c27d');
      }
      return;
    }

    if (charId === 'black_nika') {
      // --- BLACK NIKA (MANGA SHADOW SUN GOD: BLACK FUR, TAIL, X-SCAR, CLOUD SCARF, WHITE HAIR COVERING EYES & SHARP FANGS!) ---
      const leftLegY = isJump ? -5.6 : -5;
      const rightLegY = isJump ? -4.4 : -5;
      const cloudBob = Math.sin(time * 7) * 1.1;
      const tailWag = Math.sin(time * 9) * 1.4;

      // Dark crimson-black shadow aura
      ctx.fillStyle = 'rgba(220, 38, 38, ' + (0.18 + Math.sin(time * 8) * 0.08).toFixed(2) + ')';
      ctx.beginPath();
      ctx.ellipse(ox, oy - 12 * u, 10.2 * u, 13.2 * u, 0, 0, Math.PI * 2);
      ctx.fill();

      // Animated black furry tail curling behind him (hidden while stretching out to grab platforms!)
      if (!hideTail) {
        px(ctx, ox, oy, u, -8.2, -7.2 + tailWag * 0.25, 3.8, 1.8, '#09090b');
        px(ctx, ox, oy, u, -10.8, -8.8 + tailWag * 0.55, 3.2, 2.2, '#18181b');
        px(ctx, ox, oy, u, -11.4, -11.2 + tailWag * 0.85, 2.6, 2.8, '#09090b');
        px(ctx, ox, oy, u, -9.8, -12.6 + tailWag, 2.4, 1.8, '#27272a');
      }

      // Floating shadowy-white Hagoromo cloud scarf
      px(ctx, ox, oy, u, -9.0, -16.6 + cloudBob * 0.5, 4.4, 2.8, '#cbd5e1');
      px(ctx, ox, oy, u, -10.0, -14.2 + cloudBob * 0.4, 3.4, 2.8, '#475569');
      px(ctx, ox, oy, u, -8.2, -18.2 + cloudBob * 0.6, 5.0, 2.0, '#f8fafc');
      px(ctx, ox, oy, u, 4.6, -16.6 - cloudBob * 0.5, 4.4, 2.8, '#cbd5e1');
      px(ctx, ox, oy, u, 6.4, -14.2 - cloudBob * 0.4, 3.4, 2.8, '#475569');
      px(ctx, ox, oy, u, 3.2, -18.2 - cloudBob * 0.6, 5.0, 2.0, '#f8fafc');

      // Dark tattered shorts + black furred legs & clawed feet (lifts whole front leg on whip kick!)
      px(ctx, ox, oy, u, -4.4 - stride * 0.8, leftLegY, 3.4, 2.6, '#27272a');
      px(ctx, ox, oy, u, -3.9 - stride * 0.8, leftLegY + 2.5, 2.4, 1.8, '#09090b');
      px(ctx, ox, oy, u, -4.4 - stride * 0.8, leftLegY + 4.1, 3.6, 1.0, '#18181b');
      if (hideFrontLeg || isKick) {
        px(ctx, ox, oy, u, 1.0, -7.2, 3.8, 2.8, '#27272a');
        px(ctx, ox, oy, u, 4.1, -7.2, 0.9, 2.8, '#52525b');
        if (!hideFrontLeg) {
          px(ctx, ox, oy, u, 5.0, -6.9, 11.6, 2.4, '#09090b');
          px(ctx, ox, oy, u, 16.0, -7.9, 4.0, 4.2, '#dc2626');
        }
      } else {
        px(ctx, ox, oy, u, 1 + stride * 0.8, rightLegY, 3.4, 2.6, '#3f3f46');
        px(ctx, ox, oy, u, 1.5 + stride * 0.8, rightLegY + 2.5, 2.4, 1.8, '#09090b');
        px(ctx, ox, oy, u, 1.1 + stride * 0.8, rightLegY + 4.1, 3.6, 1.0, '#18181b');
      }

      // Black furry torso + shaggy shoulder fur tufts + ICONIC X CHEST SCAR + crimson sash!
      px(ctx, ox, oy, u, -5.0, -13.2, 10.0, 8.4, '#09090b');
      px(ctx, ox, oy, u, -5.4, -12.6, 1.4, 2.6, '#18181b'); // Shaggy fur tuft L
      px(ctx, ox, oy, u, 4.0, -12.6, 1.4, 2.6, '#27272a');  // Shaggy fur tuft R
      px(ctx, ox, oy, u, -3.2, -12.6, 6.4, 6.2, '#18181b'); // Chest fur highlight
      // Iconic X-shaped chest scar standing out boldly on the black fur!
      px(ctx, ox, oy, u, -1.8, -12.0, 1.1, 1.1, '#ef4444');
      px(ctx, ox, oy, u, 0.8, -12.0, 1.1, 1.1, '#ef4444');
      px(ctx, ox, oy, u, -0.5, -10.8, 1.2, 1.2, '#fca5a5');
      px(ctx, ox, oy, u, -1.8, -9.6, 1.1, 1.1, '#ef4444');
      px(ctx, ox, oy, u, 0.8, -9.6, 1.1, 1.1, '#ef4444');
      // Dark crimson waist sash
      px(ctx, ox, oy, u, -5.0, -7.2, 10.0, 2.2, '#991b1b');
      px(ctx, ox, oy, u, -5.0, -6.0, 10.0, 0.8, '#ef4444');

      // Back black-furred arm
      const backArmY = armsUp ? -17.2 : -12;
      px(ctx, ox, oy, u, -7.2, backArmY, 2.6, 5.8, '#09090b');
      px(ctx, ox, oy, u, -7.2, backArmY + (armsUp ? -1.4 : 4.4), 2.6, 1.6, '#27272a');

      // Head: Black fur face + SHARP WHITE FANGS grin + WILD WHITE HAIR COVERING HIS EYES!
      px(ctx, ox, oy, u, -4.4, -19.8, 8.8, 7.2, '#09090b');
      px(ctx, ox, oy, u, -4.8, -17.6, 1.0, 2.2, '#18181b'); // Cheek fur tuft
      // Wicked wide grin with SHARP WHITE FANGS!
      px(ctx, ox, oy, u, -1.4, -15.4, 5.4, 2.2, '#7f1d1d'); // Open dark crimson mouth
      px(ctx, ox, oy, u, -1.0, -15.4, 1.0, 1.5, '#ffffff'); // Left upper fang!
      px(ctx, ox, oy, u, 0.7, -15.4, 0.9, 1.0, '#ffffff');  // Center tooth
      px(ctx, ox, oy, u, 2.4, -15.4, 1.0, 1.5, '#ffffff');  // Right upper fang!
      px(ctx, ox, oy, u, -0.3, -14.1, 0.9, 0.9, '#ffffff'); // Lower fang L
      px(ctx, ox, oy, u, 1.7, -14.1, 0.9, 0.9, '#ffffff');  // Lower fang R

      // WILD WHITE HAIR COVERING HIS EYES (thick white bangs hanging right down over the eye line!)
      const flameWave = Math.sin(time * 11) * 0.6;
      px(ctx, ox, oy, u, -5.8, -22.2, 11.6, 3.4, '#f8fafc');
      px(ctx, ox, oy, u, -6.2, -20.4, 2.4, 4.2, '#e2e8f0');
      px(ctx, ox, oy, u, 3.8, -20.4, 2.4, 4.0, '#e2e8f0');
      // Wild top white flame spikes
      px(ctx, ox, oy, u, -4.8 + flameWave * 0.4, -24.8, 3.0, 3.0, '#ffffff');
      px(ctx, ox, oy, u, -1.5 - flameWave * 0.3, -26.4, 3.4, 4.6, '#ffffff');
      px(ctx, ox, oy, u, 2.2 + flameWave * 0.4, -24.6, 2.8, 2.8, '#ffffff');
      // Heavy white bangs draped DOWN across his eyes!
      px(ctx, ox, oy, u, -4.4, -19.2, 9.0, 2.6, '#ffffff');
      px(ctx, ox, oy, u, -3.6, -17.0, 2.0, 1.5, '#f1f5f9'); // Left bang tip covering eye
      px(ctx, ox, oy, u, -0.8, -17.0, 2.2, 1.8, '#ffffff'); // Center bang tip
      px(ctx, ox, oy, u, 2.0, -17.0, 2.2, 1.5, '#f1f5f9');  // Right bang tip covering eye
      // Subtle eerie crimson eye-glint peeking beneath the white bangs!
      px(ctx, ox, oy, u, 0.8, -16.4, 0.9, 0.5, '#ef4444');
      px(ctx, ox, oy, u, 3.1, -16.4, 0.9, 0.5, '#ef4444');

      // Front black-furred stretchy arm
      if (hideFrontArm) {
        px(ctx, ox, oy, u, 4.4, -12.2, 2.4, 2.6, '#18181b');
      } else if (isPunch) {
        const reach = punchHand === 0 ? 18 : 20;
        px(ctx, ox, oy, u, 4.0, -12.2, reach - 3.5, 2.4, '#09090b');
        px(ctx, ox, oy, u, reach, -13.6, 4.8, 5.4, '#18181b');
        px(ctx, ox, oy, u, reach + 0.8, -12.8, 3.0, 3.6, '#ef4444');
      } else if (isWave) {
        px(ctx, ox, oy, u, 4.4 + waveOffset * 0.4, -15.2, 2.4, 3.0, '#18181b');
        px(ctx, ox, oy, u, 4.2 + waveOffset, -19.6, 2.8, 4.8, '#09090b');
      } else if (armsUp) {
        px(ctx, ox, oy, u, 4.6, -15.2, 2.4, 3.0, '#18181b');
        px(ctx, ox, oy, u, 4.5, -19.6, 2.6, 4.8, '#09090b');
      } else {
        px(ctx, ox, oy, u, 4.6, -12, 2.4, 5.8, '#09090b');
        px(ctx, ox, oy, u, 4.6, -7.4, 2.4, 1.4, '#27272a');
      }
      return;
    }

    if (charId === 'zoro') {
      // --- RORONOA ZORO (THREE-SWORD SWORDSMAN — SANTORYU!) ---
      const leftLegY = isJump ? -5.5 : -5;
      const rightLegY = isJump ? -4.5 : -5;
      const bandanaOn = isPunch || isKick || isVictory;

      // Three katana scabbards angled behind his hip (Wado Ichimonji white, Enma purple, Kitetsu dark red)
      px(ctx, ox, oy, u, -9.8, -7.8, 6.2, 1.1, '#f8fafc');
      px(ctx, ox, oy, u, -9.4, -6.5, 6.0, 1.1, '#7e22ce');
      px(ctx, ox, oy, u, -9.0, -5.2, 5.8, 1.1, '#7f1d1d');
      // Gold tsuba sword hilts poking behind hip
      px(ctx, ox, oy, u, -4.4, -8.0, 1.0, 1.5, '#facc15');
      px(ctx, ox, oy, u, -4.1, -6.7, 1.0, 1.5, '#facc15');
      px(ctx, ox, oy, u, -3.8, -5.4, 1.0, 1.5, '#facc15');

      // Dark samurai pants & black boots
      px(ctx, ox, oy, u, -4 - stride * 0.8, leftLegY, 3.0, 3.4, '#1e293b');
      px(ctx, ox, oy, u, -4.3 - stride * 0.8, leftLegY + 3.1, 3.8, 1.9, '#09090b');
      if (isKick) {
        px(ctx, ox, oy, u, 2.2, -7.8, 9.2, 2.9, '#1e293b');
        px(ctx, ox, oy, u, 10.6, -8.3, 4.0, 3.8, '#09090b');
        // Emerald sword-wind kick arc!
        px(ctx, ox, oy, u, 13.8, -10.0, 2.4, 7.0, '#4ade80');
      } else {
        px(ctx, ox, oy, u, 1.0 + stride * 0.8, rightLegY, 3.0, 3.4, '#1e293b');
        px(ctx, ox, oy, u, 0.8 + stride * 0.8, rightLegY + 3.1, 3.8, 1.9, '#09090b');
      }

      // Dark green samurai coat + open chest with diagonal scar + green haramaki + red sash
      px(ctx, ox, oy, u, -5.0, -13.0, 10.0, 8.2, '#14532d');
      px(ctx, ox, oy, u, -5.0, -13.0, 2.2, 8.2, '#052e16');
      px(ctx, ox, oy, u, 2.8, -13.0, 2.2, 8.2, '#166534');
      // Open V-chest + iconic chest scar
      px(ctx, ox, oy, u, -1.8, -13.0, 4.2, 4.2, '#f1c27d');
      px(ctx, ox, oy, u, -1.2, -12.2, 3.0, 0.7, '#b91c1c');
      // Iconic light-green haramaki belly band + crimson sash
      px(ctx, ox, oy, u, -4.8, -8.2, 9.6, 2.6, '#4ade80');
      px(ctx, ox, oy, u, -4.8, -7.0, 9.6, 0.7, '#22c55e');
      px(ctx, ox, oy, u, -5.1, -6.2, 10.2, 1.4, '#dc2626');

      // Back arm (holds second katana aloft on attack/victory!)
      const backArmY = armsUp ? -17.2 : -12.0;
      px(ctx, ox, oy, u, -7.0, backArmY, 2.4, 4.8, '#14532d');
      px(ctx, ox, oy, u, -7.0, backArmY + (armsUp ? -1.4 : 4.2), 2.4, 1.8, '#f1c27d');
      if (isPunch || isVictory) {
        // Off-hand katana gleaming upward/back!
        px(ctx, ox, oy, u, -9.8, backArmY - 5.6, 1.4, 6.8, '#e2e8f0');
        px(ctx, ox, oy, u, -10.2, backArmY - 5.8, 0.8, 6.2, '#4ade80');
        px(ctx, ox, oy, u, -9.9, backArmY + 0.8, 2.4, 0.9, '#facc15');
      }

      // Head + tan skin + vertical left-eye scar + sharp right eye + 3 gold earrings
      px(ctx, ox, oy, u, -4.2, -19.8, 8.4, 7.2, '#f1c27d');
      // Left closed scarred eye
      px(ctx, ox, oy, u, -0.8, -16.8, 1.8, 0.7, '#0f172a');
      px(ctx, ox, oy, u, -0.1, -18.0, 0.7, 3.1, '#991b1b');
      // Sharp fierce right eye
      px(ctx, ox, oy, u, 2.1, -17.1, 1.7, 1.5, '#0f172a');
      px(ctx, ox, oy, u, 2.8, -17.0, 0.6, 0.6, '#ffffff');
      // 3 tiny gold earrings on ear
      px(ctx, ox, oy, u, -4.6, -15.6, 0.8, 2.2, '#facc15');
      // Confident grin / Wado Ichimonji gripped in teeth during Three-Sword attack!
      if (isPunch) {
        px(ctx, ox, oy, u, 0.0, -14.6, 3.4, 1.1, '#ffffff');
        // Mouth katana blade gleaming forward!
        px(ctx, ox, oy, u, 3.4, -14.7, 11.5, 1.1, '#f8fafc');
        px(ctx, ox, oy, u, 3.6, -15.0, 11.2, 0.5, '#86efac');
        px(ctx, ox, oy, u, 2.8, -15.3, 1.0, 2.2, '#facc15');
      } else {
        px(ctx, ox, oy, u, 0.4, -14.4, 2.8, 0.8, '#7c2d12');
      }

      // Iconic spiky moss-green hair (with dark combat bandana when attacking/victory!)
      if (bandanaOn) {
        px(ctx, ox, oy, u, -4.5, -20.6, 9.0, 3.0, '#052e16');
        px(ctx, ox, oy, u, -4.6, -18.8, 9.2, 1.3, '#14532d');
        px(ctx, ox, oy, u, -7.4, -19.0, 3.0, 1.1, '#052e16');
      } else {
        px(ctx, ox, oy, u, -4.6, -20.6, 9.2, 2.4, '#15803d');
        px(ctx, ox, oy, u, -3.6, -22.2, 2.2, 2.0, '#16a34a');
        px(ctx, ox, oy, u, -0.8, -22.8, 2.6, 2.6, '#22c55e');
        px(ctx, ox, oy, u, 2.2, -22.0, 2.2, 2.0, '#16a34a');
        px(ctx, ox, oy, u, -4.6, -18.8, 1.6, 2.4, '#15803d');
      }

      // Front arm + gleaming Santoryu Emerald Katana slash (alternating high & low slashes!)
      if (isPunch) {
        const reach = punchHand === 0 ? 11.4 : 13.0;
        const slashY = punchHand === 0 ? -12.0 : -14.0;
        px(ctx, ox, oy, u, 4.0, slashY, 4.6, 2.6, '#166534');
        px(ctx, ox, oy, u, 8.2, slashY - 0.2, 2.2, 2.6, '#f1c27d');
        // Katana hilt + gold guard + gleaming emerald-edged blade!
        px(ctx, ox, oy, u, 10.0, slashY - 1.0, 1.1, 4.2, '#facc15');
        px(ctx, ox, oy, u, 11.0, slashY + 0.1, reach - 1.5, 1.6, '#f8fafc');
        px(ctx, ox, oy, u, 11.4, slashY - 0.5, reach - 1.0, 0.8, '#4ade80');
        // Emerald slash crescent at tip!
        px(ctx, ox, oy, u, 11.0 + reach - 2.6, slashY - 3.6, 2.4, 8.8, '#22c55e');
        px(ctx, ox, oy, u, 11.0 + reach - 1.6, slashY - 2.4, 1.3, 6.2, '#bbf7d0');
      } else if (isWave) {
        px(ctx, ox, oy, u, 4.4 + waveOffset * 0.4, -17.6, 2.4, 5.8, '#166534');
        px(ctx, ox, oy, u, 4.2 + waveOffset, -19.6, 2.8, 2.2, '#f1c27d');
      } else if (armsUp) {
        px(ctx, ox, oy, u, 4.6, -17.5, 2.4, 5.8, '#166534');
        px(ctx, ox, oy, u, 4.5, -19.4, 2.6, 2.2, '#f1c27d');
      } else {
        px(ctx, ox, oy, u, 4.6, -12.0, 2.4, 4.8, '#166534');
        px(ctx, ox, oy, u, 4.6, -7.8, 2.4, 1.9, '#f1c27d');
      }
      return;
    }

    if (charId === 'sanji') {
      // --- SANJI (BLACK LEG CHEF — BLAZING DIABLE JAMBE KICKS!) ---
      const leftLegY = isJump ? -5.6 : -5;
      const rightLegY = isJump ? -4.4 : -5;
      // Sanji NEVER uses his hands in combat — both punch & kick unleash fiery Black Leg kicks!
      const isBlackLegAttack = isKick || isPunch;

      // Sleek black dress slacks & polished black shoes
      px(ctx, ox, oy, u, -4 - stride * 0.85, leftLegY, 2.8, 3.8, '#0f172a');
      px(ctx, ox, oy, u, -4.3 - stride * 0.85, leftLegY + 3.4, 3.8, 1.6, '#020617');
      if (isBlackLegAttack) {
        const kickReach = isKick ? 11.5 : (punchHand === 0 ? 10.5 : 12.2);
        const kickY = isKick ? -9.2 : -7.6;
        // Extended Black Leg suit trouser + shoe
        px(ctx, ox, oy, u, 2.0, kickY, kickReach, 2.8, '#0f172a');
        px(ctx, ox, oy, u, 2.0 + kickReach - 0.6, kickY - 0.4, 3.8, 3.6, '#1e293b');
        // BLAZING DIABLE JAMBE FIRE wrapping his kicking leg!
        const flicker = Math.sin(time * 28) * 1.1;
        px(ctx, ox, oy, u, 5.0, kickY - 1.6 + flicker * 0.4, kickReach + 1.5, 1.6, '#f97316');
        px(ctx, ox, oy, u, 7.2, kickY + 2.6 - flicker * 0.4, kickReach - 0.5, 1.4, '#ea580c');
        px(ctx, ox, oy, u, 2.0 + kickReach + 0.6, kickY - 2.0, 4.4, 6.4, '#f97316');
        px(ctx, ox, oy, u, 2.0 + kickReach + 1.6, kickY - 1.2, 3.0, 4.6, '#facc15');
        px(ctx, ox, oy, u, 2.0 + kickReach + 2.4, kickY - 0.4, 1.6, 2.8, '#fef08a');
      } else {
        px(ctx, ox, oy, u, 1.1 + stride * 0.85, rightLegY, 2.8, 3.8, '#1e293b');
        px(ctx, ox, oy, u, 0.9 + stride * 0.85, rightLegY + 3.4, 3.8, 1.6, '#020617');
      }

      // Black double-breasted suit jacket + crisp white shirt + dark tie + gold buttons
      px(ctx, ox, oy, u, -4.8, -13.0, 9.6, 8.2, '#0f172a');
      px(ctx, ox, oy, u, -4.8, -13.0, 2.0, 8.2, '#020617');
      px(ctx, ox, oy, u, 2.8, -13.0, 2.0, 8.2, '#1e293b');
      // White dress shirt collar + dark blue-black tie
      px(ctx, ox, oy, u, -1.4, -13.0, 3.4, 3.6, '#f8fafc');
      px(ctx, ox, oy, u, -0.2, -12.6, 1.1, 3.2, '#1d4ed8');
      // Double-breasted gold suit buttons
      px(ctx, ox, oy, u, -2.0, -9.2, 0.9, 0.9, '#facc15');
      px(ctx, ox, oy, u, 1.2, -9.2, 0.9, 0.9, '#facc15');
      px(ctx, ox, oy, u, -2.0, -7.2, 0.9, 0.9, '#facc15');
      px(ctx, ox, oy, u, 1.2, -7.2, 0.9, 0.9, '#facc15');

      // Back arm (coolly poised / raised on jump & victory)
      const backArmY = armsUp ? -17.2 : -12.0;
      px(ctx, ox, oy, u, -6.9, backArmY, 2.3, 4.8, '#020617');
      px(ctx, ox, oy, u, -6.9, backArmY + (armsUp ? -1.4 : 4.2), 2.3, 1.7, '#fde2c4');

      // Head + iconic golden-blonde swept bangs covering one eye!
      px(ctx, ox, oy, u, -4.1, -19.8, 8.2, 7.2, '#fde2c4');
      // Sharp visible right eye + curly brow hint
      px(ctx, ox, oy, u, 1.9, -17.1, 1.7, 1.6, '#0f172a');
      px(ctx, ox, oy, u, 2.6, -17.0, 0.6, 0.6, '#ffffff');
      px(ctx, ox, oy, u, 1.5, -18.2, 2.4, 0.7, '#ca8a04');
      // Cool confident smirk
      px(ctx, ox, oy, u, 0.3, -14.5, 2.8, 0.8, '#7c2d12');
      // Golden-blonde swept hair covering the left eye!
      px(ctx, ox, oy, u, -4.5, -21.2, 9.0, 2.8, '#facc15');
      px(ctx, ox, oy, u, -3.6, -22.2, 6.8, 1.4, '#fef08a');
      px(ctx, ox, oy, u, -4.6, -19.0, 5.2, 3.6, '#eab308'); // Signature swept bangs over left eye!
      px(ctx, ox, oy, u, -3.2, -16.0, 3.0, 1.4, '#facc15');

      // Front arm (kept coolly at side / pocket during Black Leg kicks, waves cheerfully on wave!)
      if (isWave) {
        px(ctx, ox, oy, u, 4.4 + waveOffset * 0.4, -17.6, 2.3, 5.8, '#1e293b');
        px(ctx, ox, oy, u, 4.2 + waveOffset, -19.6, 2.7, 2.1, '#fde2c4');
      } else if (armsUp) {
        px(ctx, ox, oy, u, 4.5, -17.5, 2.3, 5.8, '#1e293b');
        px(ctx, ox, oy, u, 4.4, -19.3, 2.6, 2.0, '#fde2c4');
      } else {
        px(ctx, ox, oy, u, 4.4, -12.0, 2.3, 4.8, '#1e293b');
        px(ctx, ox, oy, u, 4.4, -7.8, 2.3, 1.8, '#fde2c4');
      }
      return;
    }

    if (charId === 'chopper') {
      // --- TONY TONY CHOPPER (STRAW HAT DOCTOR — CUTE REINDEER PIRATE!) ---
      const leftLegY = isJump ? -4.8 : -4.2;
      const rightLegY = isJump ? -3.8 : -4.2;

      // Cute tan reindeer legs + dark brown hooves + maroon shorts!
      px(ctx, ox, oy, u, -3.6 - stride * 0.75, leftLegY, 2.6, 2.6, '#d97706');
      px(ctx, ox, oy, u, -3.8 - stride * 0.75, leftLegY + 2.4, 3.0, 1.8, '#451a03');
      if (isKick) {
        px(ctx, ox, oy, u, 2.0, -6.6, 7.6, 2.5, '#d97706');
        px(ctx, ox, oy, u, 9.0, -7.1, 3.4, 3.4, '#451a03');
        px(ctx, ox, oy, u, 12.0, -7.6, 2.0, 4.2, '#f472b6'); // Cute pink hoof-spark!
      } else {
        px(ctx, ox, oy, u, 1.0 + stride * 0.75, rightLegY, 2.6, 2.6, '#d97706');
        px(ctx, ox, oy, u, 0.8 + stride * 0.75, rightLegY + 2.4, 3.0, 1.8, '#451a03');
      }

      // Compact furry reindeer torso + iconic maroon shorts + cute blue backpack peek
      px(ctx, ox, oy, u, -6.2, -10.4, 2.2, 4.4, '#38bdf8'); // Cute blue doctor pack!
      px(ctx, ox, oy, u, -4.4, -11.2, 8.8, 4.6, '#d97706');
      px(ctx, ox, oy, u, -2.6, -10.8, 5.4, 3.8, '#f59e0b');
      px(ctx, ox, oy, u, -4.6, -7.0, 9.2, 3.2, '#991b1b'); // Iconic maroon shorts
      px(ctx, ox, oy, u, -4.6, -7.0, 9.2, 0.9, '#b91c1c');

      // Back arm & hoof
      const backArmY = armsUp ? -14.8 : -10.4;
      px(ctx, ox, oy, u, -6.4, backArmY, 2.2, 3.6, '#b45309');
      px(ctx, ox, oy, u, -6.5, backArmY + (armsUp ? -1.2 : 3.2), 2.4, 1.7, '#451a03');

      // Cute reindeer head + light tan muzzle + ICONIC BLUE NOSE + big sparkling eyes!
      px(ctx, ox, oy, u, -4.6, -17.6, 9.2, 6.8, '#d97706');
      px(ctx, ox, oy, u, -2.4, -14.4, 6.6, 3.2, '#fde68a'); // Light muzzle
      // Big bright joyful eyes
      px(ctx, ox, oy, u, -1.6, -16.4, 2.0, 2.2, '#0f172a');
      px(ctx, ox, oy, u, 2.0, -16.4, 2.0, 2.2, '#0f172a');
      px(ctx, ox, oy, u, -1.1, -16.2, 0.9, 0.9, '#ffffff');
      px(ctx, ox, oy, u, 2.5, -16.2, 0.9, 0.9, '#ffffff');
      // ICONIC BLUE REINDEER NOSE!
      px(ctx, ox, oy, u, 0.6, -14.4, 2.0, 1.5, '#2563eb');
      px(ctx, ox, oy, u, 1.1, -14.2, 0.8, 0.6, '#93c5fd');
      // Cheerful happy smile
      px(ctx, ox, oy, u, -0.2, -12.6, 3.2, 1.0, '#7c2d12');

      // Branched reindeer antlers poking out on BOTH sides of his hat!
      px(ctx, ox, oy, u, -8.4, -20.6, 3.6, 1.2, '#78350f');
      px(ctx, ox, oy, u, -8.6, -22.6, 1.2, 2.4, '#92400e');
      px(ctx, ox, oy, u, -6.6, -22.2, 1.1, 2.0, '#92400e');
      px(ctx, ox, oy, u, 4.8, -20.6, 3.6, 1.2, '#78350f');
      px(ctx, ox, oy, u, 7.4, -22.6, 1.2, 2.4, '#92400e');
      px(ctx, ox, oy, u, 5.5, -22.2, 1.1, 2.0, '#92400e');

      // ICONIC BIG PINK PIRATE HAT WITH WHITE 'X' CROSS!
      px(ctx, ox, oy, u, -6.2, -18.8, 12.4, 1.8, '#db2777'); // Wide pink brim
      px(ctx, ox, oy, u, -5.0, -24.2, 10.0, 5.6, '#ec4899'); // Tall plush pink crown
      px(ctx, ox, oy, u, -4.4, -24.2, 8.8, 1.4, '#f472b6'); // Soft top highlight
      // Crisp white X medical cross on front of hat!
      px(ctx, ox, oy, u, -1.4, -22.8, 1.1, 1.1, '#ffffff');
      px(ctx, ox, oy, u, 1.3, -22.8, 1.1, 1.1, '#ffffff');
      px(ctx, ox, oy, u, -0.1, -21.6, 1.2, 1.2, '#ffffff');
      px(ctx, ox, oy, u, -1.4, -20.4, 1.1, 1.1, '#ffffff');
      px(ctx, ox, oy, u, 1.3, -20.4, 1.1, 1.1, '#ffffff');

      // Front arm & hoof (powered-up Kung Fu Point punch on punch!)
      if (isPunch) {
        const reach = punchHand === 0 ? 10.6 : 12.2;
        px(ctx, ox, oy, u, 3.8, -10.6, reach - 3.0, 2.5, '#d97706');
        px(ctx, ox, oy, u, reach, -11.5, 3.8, 4.2, '#451a03');
        px(ctx, ox, oy, u, reach + 1.0, -10.7, 2.0, 2.4, '#f472b6');
      } else if (isWave) {
        px(ctx, ox, oy, u, 4.0 + waveOffset * 0.4, -15.4, 2.2, 5.0, '#d97706');
        px(ctx, ox, oy, u, 3.8 + waveOffset, -17.2, 2.6, 2.0, '#451a03');
      } else if (armsUp) {
        px(ctx, ox, oy, u, 4.2, -15.2, 2.2, 4.8, '#d97706');
        px(ctx, ox, oy, u, 4.0, -16.8, 2.6, 1.9, '#451a03');
      } else {
        px(ctx, ox, oy, u, 4.2, -10.4, 2.2, 3.6, '#d97706');
        px(ctx, ox, oy, u, 4.1, -7.2, 2.4, 1.8, '#451a03');
      }
      return;
    }

    if (charId === 'cody') {
      // --- COMMANDER CODY (212TH CLONE COMMANDER — DC-15 BLASTER & JETPACK!) ---
      const leftLegY = isJump ? -5.5 : -5;
      const rightLegY = isJump ? -4.5 : -5;
      const isFiring = isPunch || isKick;

      // Tactical Republic Jetpack on back (ignites with flames during jump!)
      px(ctx, ox, oy, u, -7.8, -13.0, 3.0, 6.4, '#64748b');
      px(ctx, ox, oy, u, -7.4, -12.4, 2.2, 2.0, '#f97316');
      px(ctx, ox, oy, u, -7.5, -6.8, 2.4, 1.0, '#334155');
      if (isJump) {
        const jFlame = 2.4 + Math.sin(time * 32) * 0.8;
        px(ctx, ox, oy, u, -7.2, -5.8, 1.8, jFlame, '#f97316');
        px(ctx, ox, oy, u, -6.9, -5.8, 1.1, jFlame * 0.65, '#38bdf8');
      }

      // White Clone plastoid legs + 212th orange knee/shin markings + dark joints
      px(ctx, ox, oy, u, -4 - stride * 0.8, leftLegY, 3.0, 4.8, '#e2e8f0');
      px(ctx, ox, oy, u, -4 - stride * 0.8, leftLegY + 1.4, 3.0, 1.1, '#f97316');
      px(ctx, ox, oy, u, -4.2 - stride * 0.8, leftLegY + 3.8, 3.6, 1.2, '#cbd5e1');
      if (isKick) {
        px(ctx, ox, oy, u, 2.0, -7.6, 8.8, 2.8, '#f8fafc');
        px(ctx, ox, oy, u, 5.2, -7.6, 2.2, 2.8, '#f97316');
        px(ctx, ox, oy, u, 10.2, -8.0, 3.4, 3.5, '#cbd5e1');
      } else {
        px(ctx, ox, oy, u, 1.0 + stride * 0.8, rightLegY, 3.0, 4.8, '#f8fafc');
        px(ctx, ox, oy, u, 1.0 + stride * 0.8, rightLegY + 1.4, 3.0, 1.1, '#f97316');
        px(ctx, ox, oy, u, 0.8 + stride * 0.8, rightLegY + 3.8, 3.6, 1.2, '#cbd5e1');
      }

      // 212th Attack Battalion white & bright-orange Clone chest armor + tactical belt
      px(ctx, ox, oy, u, -4.9, -13.0, 9.8, 8.2, '#f8fafc');
      px(ctx, ox, oy, u, -4.9, -13.0, 2.0, 8.2, '#cbd5e1');
      px(ctx, ox, oy, u, -4.8, -13.0, 9.6, 2.4, '#f97316'); // 212th orange shoulder/collar band!
      px(ctx, ox, oy, u, -2.0, -10.8, 4.4, 2.4, '#fb923c'); // Chest emblem plate
      px(ctx, ox, oy, u, -1.2, -10.2, 2.8, 1.2, '#e2e8f0');
      px(ctx, ox, oy, u, -4.9, -7.2, 9.8, 1.8, '#1e293b'); // Black tactical belt
      px(ctx, ox, oy, u, -3.4, -7.0, 1.4, 1.4, '#f8fafc');
      px(ctx, ox, oy, u, 2.0, -7.0, 1.4, 1.4, '#f8fafc');

      // Back armored arm + orange pauldron
      const backArmY = armsUp ? -17.2 : -12.0;
      px(ctx, ox, oy, u, -7.0, backArmY, 2.4, 5.2, '#e2e8f0');
      px(ctx, ox, oy, u, -7.1, backArmY, 2.5, 1.8, '#f97316');
      px(ctx, ox, oy, u, -7.0, backArmY + (armsUp ? -1.4 : 4.2), 2.4, 1.6, '#0f172a');

      // Iconic Phase II Clone Commander Helmet: white shell, 212th orange visor, black T-visor & antenna!
      px(ctx, ox, oy, u, -4.8, -23.0, 1.0, 4.0, '#64748b'); // Side helmet antenna!
      px(ctx, ox, oy, u, -4.5, -20.6, 9.0, 8.0, '#f8fafc');
      px(ctx, ox, oy, u, -4.5, -20.6, 2.0, 8.0, '#cbd5e1');
      px(ctx, ox, oy, u, -1.2, -21.4, 3.0, 1.4, '#f97316'); // Top crest fin
      // Signature orange sun visor brim sticking forward!
      px(ctx, ox, oy, u, -4.6, -18.8, 10.6, 1.6, '#f97316');
      px(ctx, ox, oy, u, -4.6, -18.8, 9.4, 0.7, '#fb923c');
      // Classic Clone Trooper black T-visor!
      px(ctx, ox, oy, u, -1.6, -17.1, 6.0, 1.5, '#0f172a');
      px(ctx, ox, oy, u, 1.1, -17.1, 1.6, 3.8, '#0f172a');
      // Chin respirator vent
      px(ctx, ox, oy, u, -0.4, -13.9, 4.4, 1.1, '#475569');

      // Front arm + DC-15 Blaster Rifle (blasts glowing cyan-blue Republic plasma!)
      if (isFiring) {
        const reach = punchHand === 0 ? 11.4 : 12.6;
        px(ctx, ox, oy, u, 4.0, -12.0, 4.4, 2.5, '#f8fafc');
        px(ctx, ox, oy, u, 4.0, -12.0, 2.0, 2.5, '#f97316');
        px(ctx, ox, oy, u, 8.0, -12.1, 1.8, 2.4, '#0f172a');
        // Sleek DC-15 Blaster Rifle barrel!
        px(ctx, ox, oy, u, 8.6, -12.4, 7.6, 2.2, '#1e293b');
        px(ctx, ox, oy, u, 10.6, -12.8, 4.8, 0.9, '#64748b');
        // Blazing cyan-blue Republic plasma bolt streaking from muzzle!
        px(ctx, ox, oy, u, 16.0, -12.3, reach - 3.0, 2.0, '#38bdf8');
        px(ctx, ox, oy, u, 16.4, -11.9, reach - 3.6, 1.0, '#ffffff');
      } else if (isWave) {
        px(ctx, ox, oy, u, 4.4 + waveOffset * 0.4, -17.6, 2.4, 5.8, '#f8fafc');
        px(ctx, ox, oy, u, 4.2 + waveOffset, -19.6, 2.6, 2.0, '#0f172a');
      } else if (armsUp) {
        px(ctx, ox, oy, u, 4.6, -17.5, 2.4, 5.8, '#f8fafc');
        px(ctx, ox, oy, u, 4.5, -19.4, 2.5, 2.0, '#0f172a');
        // Blaster held triumphantly aloft!
        px(ctx, ox, oy, u, 5.4, -23.0, 2.0, 4.8, '#1e293b');
      } else {
        px(ctx, ox, oy, u, 4.6, -12.0, 2.4, 4.8, '#f8fafc');
        px(ctx, ox, oy, u, 4.6, -12.0, 2.4, 1.8, '#f97316');
        px(ctx, ox, oy, u, 4.6, -7.8, 2.4, 1.7, '#0f172a');
        // DC-15 Blaster held ready at hip!
        px(ctx, ox, oy, u, 6.0, -8.8, 6.2, 1.9, '#1e293b');
        px(ctx, ox, oy, u, 7.6, -9.2, 3.6, 0.7, '#64748b');
      }
      return;
    }

    if (charId === 'ronaldo') {
      // --- RONALDO (SOCCER LEGEND #7 — FLAMING BICYCLE KICK & SIUUU!) ---
      const leftLegY = isJump ? -5.6 : -5;
      const rightLegY = isJump ? -4.4 : -5;
      const isSoccerAttack = isKick || isPunch;

      // Dark-green athletic shorts + tan legs + crimson socks + gleaming gold cleats!
      px(ctx, ox, oy, u, -4.1 - stride * 0.85, leftLegY, 3.0, 2.2, '#14532d');
      px(ctx, ox, oy, u, -3.8 - stride * 0.85, leftLegY + 2.0, 2.4, 1.1, '#e0ac69');
      px(ctx, ox, oy, u, -3.9 - stride * 0.85, leftLegY + 3.0, 2.6, 1.2, '#b91c1c');
      px(ctx, ox, oy, u, -4.3 - stride * 0.85, leftLegY + 4.0, 3.8, 1.1, '#facc15');
      if (isSoccerAttack) {
        const kickReach = isKick ? 10.6 : (punchHand === 0 ? 9.6 : 11.2);
        const kickY = isKick ? -8.6 : -7.2;
        px(ctx, ox, oy, u, 1.6, kickY, 3.2, 2.7, '#166534');
        px(ctx, ox, oy, u, 4.6, kickY + 0.3, kickReach - 4.4, 2.2, '#e0ac69');
        px(ctx, ox, oy, u, 4.6 + kickReach - 6.6, kickY + 0.2, 2.4, 2.3, '#dc2626');
        px(ctx, ox, oy, u, 2.0 + kickReach - 0.8, kickY - 0.2, 3.6, 3.2, '#facc15');
        // Fiery soccer ball blasting off his gold cleat!
        const bx = 2.0 + kickReach + 3.2;
        const by = kickY - 0.8;
        px(ctx, ox, oy, u, bx - 0.6, by - 0.6, 4.6, 4.6, '#f97316');
        px(ctx, ox, oy, u, bx, by, 3.4, 3.4, '#f8fafc');
        px(ctx, ox, oy, u, bx + 1.0, by + 1.0, 1.4, 1.4, '#0f172a');
      } else {
        px(ctx, ox, oy, u, 1.1 + stride * 0.85, rightLegY, 3.0, 2.2, '#166534');
        px(ctx, ox, oy, u, 1.4 + stride * 0.85, rightLegY + 2.0, 2.4, 1.1, '#e0ac69');
        px(ctx, ox, oy, u, 1.3 + stride * 0.85, rightLegY + 3.0, 2.6, 1.2, '#dc2626');
        px(ctx, ox, oy, u, 0.9 + stride * 0.85, rightLegY + 4.0, 3.8, 1.1, '#facc15');
      }

      // Iconic Crimson & Dark-Green #7 Soccer Jersey with Gold Trim!
      px(ctx, ox, oy, u, -4.8, -13.0, 9.6, 8.2, '#dc2626');
      px(ctx, ox, oy, u, -4.8, -13.0, 2.0, 8.2, '#991b1b');
      px(ctx, ox, oy, u, -4.8, -7.8, 9.6, 2.8, '#166534'); // Green diagonal/bottom sash!
      px(ctx, ox, oy, u, -4.8, -8.2, 9.6, 0.6, '#facc15'); // Gold stripe
      // Crisp white/gold '#7' crest on chest!
      px(ctx, ox, oy, u, -1.2, -11.6, 2.8, 0.8, '#fef08a');
      px(ctx, ox, oy, u, 0.8, -10.8, 0.9, 1.0, '#fef08a');
      px(ctx, ox, oy, u, 0.2, -9.8, 0.9, 1.1, '#fef08a');

      // Back arm (wide-out iconic SIUUU celebration on victory!)
      if (isVictory) {
        px(ctx, ox, oy, u, -9.0, -12.6, 4.4, 2.2, '#991b1b');
        px(ctx, ox, oy, u, -10.6, -12.4, 2.0, 2.0, '#e0ac69');
      } else {
        const backArmY = armsUp ? -17.2 : -12.0;
        px(ctx, ox, oy, u, -6.9, backArmY, 2.3, 2.8, '#991b1b');
        px(ctx, ox, oy, u, -6.9, backArmY + (armsUp ? -2.2 : 2.6), 2.3, 3.2, '#e0ac69');
      }

      // Athletic head + styled dark-brown fade hair + bright confident grin!
      px(ctx, ox, oy, u, -4.1, -19.8, 8.2, 7.2, '#e0ac69');
      // Sharp determined eyes
      px(ctx, ox, oy, u, -0.7, -17.2, 1.6, 1.7, '#0f172a');
      px(ctx, ox, oy, u, 2.1, -17.2, 1.6, 1.7, '#0f172a');
      px(ctx, ox, oy, u, -0.1, -17.0, 0.6, 0.6, '#ffffff');
      px(ctx, ox, oy, u, 2.7, -17.0, 0.6, 0.6, '#ffffff');
      // Bright superstar smile
      px(ctx, ox, oy, u, 0.2, -14.6, 3.2, 1.1, '#ffffff');
      // Styled dark-brown hair with crisp spiky top
      px(ctx, ox, oy, u, -4.4, -20.8, 8.8, 2.4, '#292524');
      px(ctx, ox, oy, u, -3.2, -22.1, 6.8, 1.6, '#44403c');
      px(ctx, ox, oy, u, -4.4, -18.8, 1.5, 2.0, '#292524');

      // Front arm (iconic wide-open SIUUU victory pose, cheerful wave, or athletic balance!)
      if (isVictory) {
        px(ctx, ox, oy, u, 4.6, -12.6, 4.4, 2.2, '#dc2626');
        px(ctx, ox, oy, u, 8.6, -12.4, 2.0, 2.0, '#e0ac69');
      } else if (isWave) {
        px(ctx, ox, oy, u, 4.4 + waveOffset * 0.4, -17.4, 2.3, 5.6, '#e0ac69');
        px(ctx, ox, oy, u, 4.4 + waveOffset * 0.2, -13.6, 2.3, 2.4, '#dc2626');
      } else if (armsUp) {
        px(ctx, ox, oy, u, 4.5, -17.4, 2.3, 5.6, '#e0ac69');
        px(ctx, ox, oy, u, 4.5, -13.6, 2.3, 2.4, '#dc2626');
      } else {
        px(ctx, ox, oy, u, 4.5, -12.0, 2.3, 2.8, '#dc2626');
        px(ctx, ox, oy, u, 4.5, -9.4, 2.3, 3.2, '#e0ac69');
      }
      return;
    }

    if (charId === 'link') {
      // --- LINK (HERO OF TIME — MASTER SWORD & HYLIAN SHIELD!) ---
      const leftLegY = isJump ? -5.5 : -5;
      const rightLegY = isJump ? -4.5 : -5;
      const capWave = Math.sin(time * 8) * 1.1 + (isJump || isRun ? 2.0 : 0);

      // Iconic Blue Hylian Shield strapped cleanly on back / off-side!
      px(ctx, ox, oy, u, -8.4, -13.4, 4.6, 7.6, '#cbd5e1'); // Silver rim
      px(ctx, ox, oy, u, -7.8, -12.8, 3.4, 6.4, '#1d4ed8'); // Royal Hylian blue
      px(ctx, ox, oy, u, -7.2, -12.0, 2.2, 1.4, '#facc15'); // Golden Triforce crest
      px(ctx, ox, oy, u, -7.2, -9.8, 2.2, 2.2, '#dc2626');  // Crimson loftwing crest

      // White Hero tights & brown leather adventuring boots!
      px(ctx, ox, oy, u, -4 - stride * 0.8, leftLegY, 2.9, 2.5, '#f8fafc');
      px(ctx, ox, oy, u, -4.3 - stride * 0.8, leftLegY + 2.3, 3.6, 2.7, '#78350f');
      px(ctx, ox, oy, u, -4.3 - stride * 0.8, leftLegY + 2.3, 3.6, 0.8, '#92400e');
      if (isKick) {
        px(ctx, ox, oy, u, 2.2, -7.6, 8.6, 2.8, '#f8fafc');
        px(ctx, ox, oy, u, 9.8, -8.2, 3.8, 3.6, '#78350f');
      } else {
        px(ctx, ox, oy, u, 1.1 + stride * 0.8, rightLegY, 2.9, 2.5, '#f8fafc');
        px(ctx, ox, oy, u, 0.8 + stride * 0.8, rightLegY + 2.3, 3.6, 2.7, '#78350f');
        px(ctx, ox, oy, u, 0.8 + stride * 0.8, rightLegY + 2.3, 3.6, 0.8, '#92400e');
      }

      // Forest-green Hero of Time Tunic + brown leather cross-strap & golden belt buckle!
      px(ctx, ox, oy, u, -5.0, -13.0, 10.0, 8.6, '#16a34a');
      px(ctx, ox, oy, u, -5.0, -13.0, 2.2, 8.6, '#15803d');
      px(ctx, ox, oy, u, 2.8, -13.0, 2.2, 8.6, '#22c55e');
      // White undershirt collar
      px(ctx, ox, oy, u, -1.6, -13.0, 3.6, 1.6, '#f8fafc');
      // Brown leather shoulder strap + belt + gold buckle
      px(ctx, ox, oy, u, -3.6, -12.6, 1.4, 5.8, '#78350f');
      px(ctx, ox, oy, u, -5.0, -7.4, 10.0, 1.7, '#78350f');
      px(ctx, ox, oy, u, -1.1, -7.6, 2.4, 2.0, '#facc15');

      // Back arm
      const backArmY = armsUp ? -17.2 : -12.0;
      px(ctx, ox, oy, u, -7.0, backArmY, 2.3, 4.8, '#15803d');
      px(ctx, ox, oy, u, -7.0, backArmY + (armsUp ? -1.4 : 4.2), 2.3, 1.8, '#fde2c4');

      // Pointed green Hero's Cap fluttering behind head!
      px(ctx, ox, oy, u, -9.8 - capWave * 0.45, -19.8, 6.2 + capWave * 0.3, 3.0, '#15803d');
      px(ctx, ox, oy, u, -11.4 - capWave * 0.6, -18.4, 3.2, 2.0, '#166534');

      // Head + golden-blonde Hero hair + pointed Hylian ear + bright blue eyes!
      px(ctx, ox, oy, u, -4.1, -19.8, 8.2, 7.2, '#fde2c4');
      px(ctx, ox, oy, u, -5.4, -17.2, 1.6, 1.3, '#fde2c4'); // Pointed Hylian ear!
      // Heroic blue eyes
      px(ctx, ox, oy, u, -0.7, -17.1, 1.6, 1.8, '#0f172a');
      px(ctx, ox, oy, u, 2.1, -17.1, 1.6, 1.8, '#0f172a');
      px(ctx, ox, oy, u, -0.4, -16.8, 1.0, 1.2, '#2563eb');
      px(ctx, ox, oy, u, 2.4, -16.8, 1.0, 1.2, '#2563eb');
      px(ctx, ox, oy, u, 0.1, -17.0, 0.5, 0.5, '#ffffff');
      px(ctx, ox, oy, u, 2.9, -17.0, 0.5, 0.5, '#ffffff');
      px(ctx, ox, oy, u, 0.5, -14.4, 2.4, 0.8, '#9a3412');
      // Golden-blonde sideburns & parted bangs + green cap crown!
      px(ctx, ox, oy, u, -4.4, -19.8, 8.8, 2.2, '#facc15');
      px(ctx, ox, oy, u, -4.4, -18.4, 2.0, 3.6, '#eab308');
      px(ctx, ox, oy, u, 2.6, -18.4, 1.8, 2.2, '#fde047');
      px(ctx, ox, oy, u, -4.6, -22.2, 9.2, 3.0, '#16a34a');
      px(ctx, ox, oy, u, -3.6, -22.8, 7.2, 1.2, '#22c55e');

      // Front arm + ICONIC MASTER SWORD (blue winged hilt, gold gem, gleaming cyan-silver blade!)
      if (isPunch) {
        const reach = punchHand === 0 ? 11.8 : 13.4;
        const slashY = punchHand === 0 ? -12.0 : -14.0;
        px(ctx, ox, oy, u, 4.0, slashY, 4.2, 2.5, '#22c55e');
        px(ctx, ox, oy, u, 8.0, slashY - 0.1, 2.0, 2.4, '#fde2c4');
        // Winged Royal-Blue Master Sword crossguard + gold Triforce gem!
        px(ctx, ox, oy, u, 9.6, slashY - 2.0, 1.6, 6.2, '#3b82f6');
        px(ctx, ox, oy, u, 9.9, slashY + 0.4, 1.0, 1.4, '#facc15');
        // Gleaming Master Sword blade + sacred cyan-gold slash arc!
        px(ctx, ox, oy, u, 11.2, slashY - 0.1, reach - 1.2, 2.1, '#e2e8f0');
        px(ctx, ox, oy, u, 11.4, slashY + 0.4, reach - 1.6, 0.9, '#ffffff');
        px(ctx, ox, oy, u, 11.2 + reach - 2.4, slashY - 3.6, 2.4, 9.0, '#38bdf8');
        px(ctx, ox, oy, u, 11.2 + reach - 1.4, slashY - 2.4, 1.2, 6.4, '#fef08a');
      } else if (isWave) {
        px(ctx, ox, oy, u, 4.4 + waveOffset * 0.4, -17.6, 2.3, 5.8, '#22c55e');
        px(ctx, ox, oy, u, 4.2 + waveOffset, -19.6, 2.6, 2.1, '#fde2c4');
      } else if (armsUp) {
        // Holding the Master Sword triumphantly skyward!
        px(ctx, ox, oy, u, 4.6, -17.5, 2.3, 5.8, '#22c55e');
        px(ctx, ox, oy, u, 4.5, -19.4, 2.5, 2.0, '#fde2c4');
        px(ctx, ox, oy, u, 3.0, -21.0, 5.6, 1.5, '#3b82f6');
        px(ctx, ox, oy, u, 5.1, -20.8, 1.3, 1.1, '#facc15');
        px(ctx, ox, oy, u, 4.8, -30.5, 2.0, 9.6, '#e2e8f0');
        px(ctx, ox, oy, u, 5.4, -30.2, 0.8, 9.0, '#ffffff');
      } else {
        px(ctx, ox, oy, u, 4.6, -12.0, 2.3, 4.8, '#22c55e');
        px(ctx, ox, oy, u, 4.6, -7.8, 2.3, 1.8, '#fde2c4');
        // Master Sword held ready at his side!
        px(ctx, ox, oy, u, 5.8, -9.6, 1.4, 4.4, '#3b82f6');
        px(ctx, ox, oy, u, 7.2, -8.2, 7.2, 1.6, '#e2e8f0');
      }
      return;
    }

    if (charId === 'lil_timmy') {
      // --- LIL TIMMY (HALF-SIZE TINY KID WITH SPINNING PROPELLER CAP & IPAD!) ---
      // Intentionally scaled to ~54% height so he is genuinely HALF the size of a normal hero!
      const tu = u * 0.54;
      const leftLegY = isJump ? -5.5 : -5;
      const rightLegY = isJump ? -4.5 : -5;

      // Tiny denim overalls legs + oversized chunky red-and-white kid sneakers!
      px(ctx, ox, oy, tu, -4.0 - stride * 0.85, leftLegY, 3.0, 2.6, '#1d4ed8');
      px(ctx, ox, oy, tu, -4.8 - stride * 0.85, leftLegY + 2.4, 4.8, 2.6, '#ef4444');
      px(ctx, ox, oy, tu, -4.8 - stride * 0.85, leftLegY + 4.0, 4.8, 1.0, '#ffffff');
      if (isKick) {
        px(ctx, ox, oy, tu, 2.2, -7.4, 8.2, 2.8, '#2563eb');
        px(ctx, ox, oy, tu, 9.2, -8.2, 5.0, 4.0, '#ef4444');
        px(ctx, ox, oy, tu, 9.2, -5.2, 5.0, 1.0, '#ffffff');
      } else {
        px(ctx, ox, oy, tu, 1.0 + stride * 0.85, rightLegY, 3.0, 2.6, '#2563eb');
        px(ctx, ox, oy, tu, 0.4 + stride * 0.85, rightLegY + 2.4, 4.8, 2.6, '#ef4444');
        px(ctx, ox, oy, tu, 0.4 + stride * 0.85, rightLegY + 4.0, 4.8, 1.0, '#ffffff');
      }

      // Bright orange-and-cyan striped kid shirt + blue overalls with yellow buttons!
      px(ctx, ox, oy, tu, -5.0, -13.0, 10.0, 8.2, '#f97316');
      px(ctx, ox, oy, tu, -5.0, -11.4, 10.0, 1.6, '#38bdf8');
      px(ctx, ox, oy, tu, -5.0, -8.8, 10.0, 4.0, '#2563eb');
      px(ctx, ox, oy, tu, -3.4, -12.6, 1.8, 4.2, '#1d4ed8');
      px(ctx, ox, oy, tu, 1.6, -12.6, 1.8, 4.2, '#1d4ed8');
      px(ctx, ox, oy, tu, -3.1, -9.4, 1.2, 1.2, '#facc15');
      px(ctx, ox, oy, tu, 1.9, -9.4, 1.2, 1.2, '#facc15');

      // Back tiny arm
      const backArmY = armsUp ? -17.4 : -12.0;
      px(ctx, ox, oy, tu, -7.2, backArmY, 2.4, 4.6, '#ea580c');
      px(ctx, ox, oy, tu, -7.2, backArmY + (armsUp ? -1.4 : 4.0), 2.4, 1.8, '#fde2c4');

      // Cute slightly big kid head + OVERSIZED ROUND GLASSES + cheeky goofy grin!
      px(ctx, ox, oy, tu, -4.8, -20.6, 9.6, 8.0, '#fde2c4');
      // Oversized round black-framed glasses!
      px(ctx, ox, oy, tu, -3.2, -18.2, 3.6, 3.4, '#0f172a');
      px(ctx, ox, oy, tu, 1.0, -18.2, 3.6, 3.4, '#0f172a');
      px(ctx, ox, oy, tu, 0.2, -17.0, 1.0, 0.9, '#0f172a'); // Bridge
      px(ctx, ox, oy, tu, -2.5, -17.5, 2.2, 2.0, '#e0f2fe');
      px(ctx, ox, oy, tu, 1.7, -17.5, 2.2, 2.0, '#e0f2fe');
      px(ctx, ox, oy, tu, -1.6, -17.1, 1.1, 1.3, '#0f172a'); // Pupils
      px(ctx, ox, oy, tu, 2.6, -17.1, 1.1, 1.3, '#0f172a');
      // Huge goofy toothy grin!
      px(ctx, ox, oy, tu, -1.2, -14.2, 4.4, 1.8, '#ffffff');
      px(ctx, ox, oy, tu, -1.2, -14.2, 4.4, 0.5, '#7c2d12');

      // ICONIC COLORFUL 4-PANEL PROPELLER CAP + SPINNING PROPELLER ON TOP!
      px(ctx, ox, oy, tu, -5.2, -23.6, 3.4, 3.4, '#ef4444'); // Red panel
      px(ctx, ox, oy, tu, -1.8, -23.6, 3.4, 3.4, '#facc15'); // Yellow panel
      px(ctx, ox, oy, tu, 1.6, -23.6, 3.6, 3.4, '#22c55e');  // Green panel
      px(ctx, ox, oy, tu, -5.2, -20.8, 12.6, 1.4, '#2563eb'); // Blue cap brim!
      // Yellow propeller post + rapidly spinning propeller blades!
      px(ctx, ox, oy, tu, -0.7, -25.4, 1.4, 2.0, '#facc15');
      const spinW = 2.4 + Math.abs(Math.sin(time * 26)) * 6.8;
      px(ctx, ox, oy, tu, -spinW, -26.2, spinW * 2, 1.2, '#e2e8f0');
      px(ctx, ox, oy, tu, -spinW * 0.7, -26.2, spinW * 1.4, 0.8, '#facc15');

      // Front arm + GLOWING BLUE IPAD (almost half his size!)
      if (isPunch) {
        px(ctx, ox, oy, tu, 4.4, -12.4, 4.6, 2.4, '#fde2c4');
        // Swinging glowing iPad forward!
        px(ctx, ox, oy, tu, 8.6, -16.8, 6.2, 8.6, '#1e293b');
        px(ctx, ox, oy, tu, 9.4, -16.0, 4.6, 7.0, '#38bdf8');
        px(ctx, ox, oy, tu, 10.2, -15.0, 1.4, 1.4, '#facc15');
        px(ctx, ox, oy, tu, 12.0, -15.0, 1.4, 1.4, '#4ade80');
        px(ctx, ox, oy, tu, 10.2, -12.8, 1.4, 1.4, '#f472b6');
      } else if (isWave) {
        px(ctx, ox, oy, tu, 4.6 + waveOffset * 0.4, -17.6, 2.4, 5.6, '#fde2c4');
      } else if (armsUp) {
        px(ctx, ox, oy, tu, 4.8, -17.6, 2.4, 5.6, '#fde2c4');
      } else {
        px(ctx, ox, oy, tu, 4.8, -12.0, 2.4, 4.6, '#f97316');
        px(ctx, ox, oy, tu, 4.8, -7.8, 2.4, 1.8, '#fde2c4');
        // Holding his trusty glowing iPad!
        px(ctx, ox, oy, tu, 6.2, -11.4, 4.6, 6.0, '#1e293b');
        px(ctx, ox, oy, tu, 6.8, -10.8, 3.4, 4.8, '#38bdf8');
      }
      return;
    }

    if (charId === 'omega_overlord') {
      // --- OMEGA OVERLORD (PLAYABLE 16-BIT 3D ARENA BOSS TITAN!) ---
      const hover = isJump ? -3.0 : Math.sin(time * 5.2) * 1.3;
      const pulse = Math.sin(time * 8);
      const isFiring = isPunch || isKick;

      // Glowing violet-cyan hover energy ring beneath core
      px(ctx, ox, oy, u, -4.4, -2.0 + hover * 0.3, 8.8, 1.1, '#7c3aed');
      px(ctx, ox, oy, u, -3.0, -1.7 + hover * 0.3, 6.0, 0.7, '#38bdf8');

      // Back hovering armored gauntlet
      const backGx = -9.6;
      const backGy = (armsUp ? -18.8 : -11.6) + hover + Math.cos(time * 5.2) * 0.9;
      px(ctx, ox, oy, u, backGx, backGy, 3.6, 4.0, '#1e293b');
      px(ctx, ox, oy, u, backGx + 0.5, backGy + 0.5, 2.6, 1.3, '#475569');
      px(ctx, ox, oy, u, backGx - 0.3, backGy + 1.6, 4.2, 0.9, '#38bdf8');
      px(ctx, ox, oy, u, backGx + 0.9, backGy + 4.0, 1.8, 1.4, '#8b5cf6');

      // Back half of orbiting gyroscope energy ring
      const ringTilt = Math.sin(time * 3.4) * 1.4;
      px(ctx, ox, oy, u, -8.8, -13.6 + hover - ringTilt, 17.6, 1.5, '#0284c7');
      px(ctx, ox, oy, u, -8.2, -13.3 + hover - ringTilt, 16.4, 0.8, '#38bdf8');

      // Crown & lower obsidian armor spikes!
      px(ctx, ox, oy, u, -2.0, -23.8 + hover, 4.0, 2.6, '#1e293b');
      px(ctx, ox, oy, u, -1.0, -25.4 + hover, 2.0, 2.0, '#64748b');
      px(ctx, ox, oy, u, -1.8, -5.6 + hover, 3.6, 2.0, '#1e293b');
      px(ctx, ox, oy, u, -0.9, -4.0 + hover, 1.8, 1.4, '#8b5cf6');

      // Central Obsidian Armored Sphere Core (layered 16-bit shading!)
      px(ctx, ox, oy, u, -5.8, -20.6 + hover, 11.6, 14.4, '#0f172a');
      px(ctx, ox, oy, u, -6.6, -18.8 + hover, 13.2, 10.8, '#1e293b');
      px(ctx, ox, oy, u, -5.2, -19.8 + hover, 10.4, 12.6, '#334155');
      // Crisp anime/16-bit metallic top sheen highlight
      px(ctx, ox, oy, u, -3.6, -19.2 + hover, 5.2, 2.4, '#64748b');
      px(ctx, ox, oy, u, -2.4, -18.8 + hover, 2.6, 1.2, '#cbd5e1');

      // Glowing Equatorial Violet/Cyan Core Belt!
      px(ctx, ox, oy, u, -6.8, -14.0 + hover, 13.6, 2.2, '#8b5cf6');
      px(ctx, ox, oy, u, -6.2, -13.6 + hover, 12.4, 1.0, '#c084fc');

      // Iconic Glowing Crimson Tracking Boss Visor Eye!
      px(ctx, ox, oy, u, -2.6, -15.6 + hover, 7.6, 4.2, '#020617');
      px(ctx, ox, oy, u, -2.2, -15.2 + hover, 6.8, 3.4, '#0f172a');
      px(ctx, ox, oy, u, -2.6, -15.8 + hover, 7.6, 0.7, '#38bdf8');
      px(ctx, ox, oy, u, -2.6, -11.4 + hover, 7.6, 0.7, '#38bdf8');
      const eyeShift = isFiring ? 1.2 : Math.sin(time * 2.5) * 0.6;
      px(ctx, ox, oy, u, 0.2 + eyeShift, -14.8 + hover, 3.0, 2.6, '#e11d48');
      px(ctx, ox, oy, u, 0.8 + eyeShift, -14.4 + hover, 1.8, 1.8, '#fb7185');
      px(ctx, ox, oy, u, 1.0 + eyeShift, -14.2 + hover, 0.9, 0.9, '#ffffff');

      // Orbiting mini radiant cyan orbs around crown!
      const orbX = Math.cos(time * 4.2) * 7.8;
      px(ctx, ox, oy, u, orbX - 1.0, -21.6 + hover + pulse * 0.6, 2.0, 2.0, '#38bdf8');
      px(ctx, ox, oy, u, -orbX - 1.0, -21.2 + hover - pulse * 0.6, 1.8, 1.8, '#e879f9');

      // Front diagonal gyroscope ring stripe
      px(ctx, ox, oy, u, -6.0, -10.8 + hover + ringTilt * 0.6, 12.6, 1.2, '#38bdf8');

      // Front floating armored gauntlet (blasts cyan-crimson beam on punch/kick!)
      if (isFiring) {
        const reach = punchHand === 0 ? 11.4 : 13.0;
        px(ctx, ox, oy, u, 6.8, -13.6 + hover, 4.4, 4.2, '#1e293b');
        px(ctx, ox, oy, u, 7.4, -13.0 + hover, 3.2, 1.6, '#64748b');
        px(ctx, ox, oy, u, 6.5, -11.6 + hover, 5.0, 1.0, '#38bdf8');
        // Blazing crimson-violet plasma blast!
        px(ctx, ox, oy, u, 11.2, -13.0 + hover, reach - 2.6, 3.0, '#8b5cf6');
        px(ctx, ox, oy, u, 11.4, -12.4 + hover, reach - 3.0, 1.8, '#38bdf8');
        px(ctx, ox, oy, u, 11.8, -11.9 + hover, reach - 4.0, 0.8, '#ffffff');
      } else if (isWave) {
        px(ctx, ox, oy, u, 6.6 + waveOffset * 0.6, -18.8 + hover, 3.8, 4.2, '#1e293b');
        px(ctx, ox, oy, u, 6.3 + waveOffset * 0.6, -16.8 + hover, 4.4, 1.0, '#38bdf8');
      } else if (armsUp) {
        px(ctx, ox, oy, u, 6.8, -19.2 + hover, 3.8, 4.2, '#1e293b');
        px(ctx, ox, oy, u, 6.5, -17.2 + hover, 4.4, 1.0, '#fde047');
      } else {
        const frontGy = -11.4 + hover - Math.cos(time * 5.2) * 0.9;
        px(ctx, ox, oy, u, 6.4, frontGy, 3.8, 4.2, '#1e293b');
        px(ctx, ox, oy, u, 6.9, frontGy + 0.5, 2.8, 1.4, '#64748b');
        px(ctx, ox, oy, u, 6.1, frontGy + 1.8, 4.4, 1.0, '#38bdf8');
        px(ctx, ox, oy, u, 7.4, frontGy + 4.2, 1.8, 1.4, '#8b5cf6');
      }
      return;
    }

    if (charId === 'dr_doom') {
      // --- DOCTOR DOOM (IRON SOVEREIGN — SILVER MASK, EMERALD CLOAK & DOOMBOT SUMMONER!) ---
      const leftLegY = isJump ? -5.5 : -5;
      const rightLegY = isJump ? -4.5 : -5;
      const capeWave = Math.sin(time * 8.5) * 1.1;
      const isBlast = isPunch || isKick;

      // Billowing royal emerald-green Latverian cape behind Doom!
      px(ctx, ox, oy, u, -8.8 - capeWave * 0.45, -14.0, 5.0, 12.2, '#14532d');
      px(ctx, ox, oy, u, -7.8 - capeWave * 0.25, -13.6, 3.4, 11.4, '#15803d');
      px(ctx, ox, oy, u, -6.8 - capeWave * 0.15, -13.2, 1.8, 10.6, '#16a34a');

      // Armored steel legs & heavy metallic Doom boots
      px(ctx, ox, oy, u, -4.1 - stride * 0.8, leftLegY, 3.1, 4.0, '#64748b');
      px(ctx, ox, oy, u, -4.4 - stride * 0.8, leftLegY + 3.4, 3.9, 1.7, '#94a3b8');
      px(ctx, ox, oy, u, -4.4 - stride * 0.8, leftLegY + 4.4, 3.9, 0.7, '#334155');
      if (isKick) {
        px(ctx, ox, oy, u, 2.2, -7.8, 9.2, 3.0, '#94a3b8');
        px(ctx, ox, oy, u, 10.6, -8.3, 4.0, 3.6, '#cbd5e1');
        // Green arcane boot shockwave!
        px(ctx, ox, oy, u, 14.4, -8.0, 2.6, 3.0, '#22c55e');
      } else {
        px(ctx, ox, oy, u, 1.0 + stride * 0.8, rightLegY, 3.1, 4.0, '#94a3b8');
        px(ctx, ox, oy, u, 0.8 + stride * 0.8, rightLegY + 3.4, 3.9, 1.7, '#cbd5e1');
        px(ctx, ox, oy, u, 0.8 + stride * 0.8, rightLegY + 4.4, 3.9, 0.7, '#475569');
      }

      // Emerald-green Sovereign Tunic over brushed Steel Chestplate + Twin Golden Cape Clasps!
      px(ctx, ox, oy, u, -5.0, -13.4, 10.0, 8.6, '#15803d');
      px(ctx, ox, oy, u, -5.0, -13.4, 2.2, 8.6, '#14532d');
      px(ctx, ox, oy, u, -3.2, -13.0, 6.4, 4.2, '#94a3b8'); // Steel chest armor plate
      px(ctx, ox, oy, u, -2.4, -12.6, 4.8, 1.6, '#cbd5e1'); // Metallic highlight
      // Twin Iconic Golden Circular Cape Clasps on chest!
      px(ctx, ox, oy, u, -4.2, -12.8, 2.1, 2.1, '#facc15');
      px(ctx, ox, oy, u, 2.1, -12.8, 2.1, 2.1, '#facc15');
      px(ctx, ox, oy, u, -3.7, -12.3, 1.0, 1.0, '#fef08a');
      px(ctx, ox, oy, u, 2.6, -12.3, 1.0, 1.0, '#fef08a');
      // Heavy brown & gold sovereign utility belt + tunic skirt tab
      px(ctx, ox, oy, u, -5.1, -7.6, 10.2, 1.9, '#78350f');
      px(ctx, ox, oy, u, -1.4, -7.8, 2.8, 2.2, '#facc15');
      px(ctx, ox, oy, u, -2.2, -5.8, 4.4, 2.6, '#16a34a');

      // Back armored gauntlet
      const backArmY = armsUp ? -17.8 : -12.2;
      px(ctx, ox, oy, u, -7.3, backArmY, 2.5, 4.8, '#94a3b8');
      px(ctx, ox, oy, u, -7.4, backArmY + (armsUp ? -1.4 : 4.2), 2.7, 2.0, '#cbd5e1');
      if (armsUp) {
        px(ctx, ox, oy, u, -8.0, backArmY - 2.6, 3.8, 2.0, '#4ade80');
      }

      // ICONIC EMERALD-GREEN HOOD & GLEAMING SILVER IRON DOOM MASK!
      px(ctx, ox, oy, u, -5.4, -21.8, 10.8, 9.2, '#14532d'); // Deep outer hood
      px(ctx, ox, oy, u, -4.9, -21.4, 9.8, 8.6, '#16a34a');  // Emerald hood top & cowl
      px(ctx, ox, oy, u, -4.4, -21.6, 8.8, 1.5, '#22c55e');  // Hood ridge highlight
      // Inner shadowed hood recess + Gleaming Silver Iron Faceplate Mask!
      px(ctx, ox, oy, u, -3.6, -19.8, 8.2, 7.0, '#0f172a');
      px(ctx, ox, oy, u, -3.0, -19.4, 7.2, 6.4, '#cbd5e1');  // Silver iron mask!
      px(ctx, ox, oy, u, -3.0, -19.4, 1.6, 6.4, '#94a3b8');  // Mask cheek shadow
      px(ctx, ox, oy, u, 0.2, -19.4, 2.4, 1.4, '#f8fafc');   // Metallic forehead glint
      // Fierce glowing emerald eyes inside dark armored eye slits!
      px(ctx, ox, oy, u, -1.8, -17.6, 2.4, 1.5, '#0f172a');
      px(ctx, ox, oy, u, 1.4, -17.6, 2.4, 1.5, '#0f172a');
      px(ctx, ox, oy, u, -1.2, -17.3, 1.3, 0.9, '#4ade80');
      px(ctx, ox, oy, u, 2.0, -17.3, 1.3, 0.9, '#4ade80');
      // Riveted iron mouth-plate grill!
      px(ctx, ox, oy, u, -1.4, -14.8, 4.6, 1.5, '#475569');
      px(ctx, ox, oy, u, -0.8, -14.6, 0.7, 1.1, '#0f172a');
      px(ctx, ox, oy, u, 0.6, -14.6, 0.7, 1.1, '#0f172a');
      px(ctx, ox, oy, u, 2.0, -14.6, 0.7, 1.1, '#0f172a');

      // Front Steel Gauntlet crackling with Emerald-Green Arcane Plasma!
      if (isBlast) {
        const reach = punchHand === 0 ? 11.4 : 13.0;
        px(ctx, ox, oy, u, 4.4, -12.4, 4.8, 2.7, '#94a3b8');
        px(ctx, ox, oy, u, 8.8, -12.8, 2.4, 3.4, '#cbd5e1');
        // Blazing emerald Doom arcane blast!
        px(ctx, ox, oy, u, 11.0, -13.2, reach - 2.4, 4.0, '#16a34a');
        px(ctx, ox, oy, u, 11.4, -12.4, reach - 3.0, 2.4, '#4ade80');
        px(ctx, ox, oy, u, 11.8, -11.7, reach - 4.0, 1.0, '#ffffff');
      } else if (isWave) {
        px(ctx, ox, oy, u, 4.6 + waveOffset * 0.4, -17.8, 2.5, 5.8, '#94a3b8');
        px(ctx, ox, oy, u, 4.4 + waveOffset, -19.8, 2.8, 2.2, '#cbd5e1');
      } else if (armsUp) {
        px(ctx, ox, oy, u, 4.8, -17.8, 2.5, 5.8, '#94a3b8');
        px(ctx, ox, oy, u, 4.6, -19.8, 2.8, 2.2, '#cbd5e1');
        px(ctx, ox, oy, u, 3.8, -21.8, 4.4, 2.2, '#4ade80');
        px(ctx, ox, oy, u, 4.8, -21.2, 2.4, 1.0, '#ffffff');
      } else {
        px(ctx, ox, oy, u, 4.8, -12.2, 2.5, 4.8, '#94a3b8');
        px(ctx, ox, oy, u, 4.7, -7.8, 2.8, 2.0, '#cbd5e1');
        // Subtle glowing emerald arcane spark on gauntlet!
        px(ctx, ox, oy, u, 5.4, -7.4, 1.4, 1.2, '#4ade80');
      }
      return;
    }

    if (charId === 'custom') {
      // --- CUSTOM HERO (PLAYER-BUILT 16-BIT ARCADE HERO!) ---
      const cfg = TG.Game.Characters.normalizeCustomHero(
        customHeroOpt || TG.Game.Characters.getCustomHeroConfig()
      );
      const outfitDark = shadeHex(cfg.outfitColor, -34);
      const outfitLight = shadeHex(cfg.outfitColor, 32);
      const pantsDark = shadeHex(cfg.pantsColor, -26);
      const hairDark = shadeHex(cfg.hairColor, -28);
      const hairLight = shadeHex(cfg.hairColor, 34);
      const gloveDark = shadeHex(cfg.gloveColor, -26);
      const gloveLight = shadeHex(cfg.gloveColor, 58);

      const leftLegY = isJump ? -5.5 : -5;
      const rightLegY = isJump ? -4.5 : -5;

      // Behind-hero accessories (Cape, Backpack, or Floating Cloud Scarf)
      if (cfg.accessory === 'cape') {
        const capeWave = Math.sin(time * 9) * 1.1;
        px(ctx, ox, oy, u, -8.2 - capeWave * 0.4, -12.6, 4.2, 8.8, gloveDark);
        px(ctx, ox, oy, u, -7.2 - capeWave * 0.25, -12.2, 2.8, 7.8, cfg.gloveColor);
      } else if (cfg.accessory === 'backpack') {
        px(ctx, ox, oy, u, -7.2, -12.5, 2.8, 6.4, gloveDark);
        px(ctx, ox, oy, u, -6.8, -11.9, 2.0, 4.6, cfg.gloveColor);
        px(ctx, ox, oy, u, -6.6, -10.8, 1.6, 0.8, '#ffffff');
      } else if (cfg.accessory === 'scarf') {
        const cloudBob = Math.sin(time * 7) * 0.9;
        px(ctx, ox, oy, u, -8.6, -16.2 + cloudBob * 0.5, 4.0, 2.6, '#f8fafc');
        px(ctx, ox, oy, u, -9.4, -14.0 + cloudBob * 0.4, 3.0, 2.6, '#e2e8f0');
        px(ctx, ox, oy, u, -7.8, -17.6 + cloudBob * 0.6, 4.6, 1.8, '#ffffff');
        px(ctx, ox, oy, u, 4.4, -16.2 - cloudBob * 0.5, 4.0, 2.6, '#f8fafc');
        px(ctx, ox, oy, u, 6.0, -14.0 - cloudBob * 0.4, 3.0, 2.6, '#e2e8f0');
      }

      // Legs & Arcade Sneakers (with full high kick!)
      px(ctx, ox, oy, u, -4 - stride * 0.8, leftLegY, 3, 4.1, pantsDark);
      px(ctx, ox, oy, u, -4.4 - stride * 0.8, leftLegY + 3.2, 4, 1.8, cfg.gloveColor);
      px(ctx, ox, oy, u, -4.4 - stride * 0.8, leftLegY + 4.3, 4, 0.7, '#ffffff');
      if (isKick) {
        px(ctx, ox, oy, u, 2.4, -7.8, 9.2, 3.0, cfg.pantsColor);
        px(ctx, ox, oy, u, 10.8, -8.4, 4.2, 3.8, cfg.gloveColor);
        px(ctx, ox, oy, u, 10.8, -5.4, 4.2, 0.9, '#ffffff');
      } else {
        px(ctx, ox, oy, u, 1 + stride * 0.8, rightLegY, 3, 4.1, cfg.pantsColor);
        px(ctx, ox, oy, u, 0.8 + stride * 0.8, rightLegY + 3.2, 4, 1.8, cfg.gloveColor);
        px(ctx, ox, oy, u, 0.8 + stride * 0.8, rightLegY + 4.3, 4, 0.7, '#ffffff');
      }

      // Shaded Hero Torso + Belt + Chest Emblem
      px(ctx, ox, oy, u, -4.8, -13, 9.6, 8.2, cfg.outfitColor);
      px(ctx, ox, oy, u, -4.8, -13, 2.1, 8.2, outfitDark);
      px(ctx, ox, oy, u, 2.7, -13, 2.1, 8.2, outfitLight);
      px(ctx, ox, oy, u, -4.9, -7.2, 9.8, 1.7, gloveDark); // Belt
      px(ctx, ox, oy, u, -1.2, -7.3, 2.4, 1.9, cfg.gloveColor); // Belt buckle
      px(ctx, ox, oy, u, -1.5, -11.4, 3.0, 2.2, gloveLight); // Chest emblem

      // Back arm & glove
      const backArmY = armsUp ? -17.2 : -12;
      px(ctx, ox, oy, u, -7, backArmY, 2.4, 4.6, outfitDark);
      px(ctx, ox, oy, u, -7, backArmY + (armsUp ? -1.4 : 4.0), 2.4, 1.9, cfg.gloveColor);

      // Head + Custom Skin Tone + Custom Eye Color + Smile
      px(ctx, ox, oy, u, -4.2, -19.8, 8.4, 7.2, cfg.skinColor);
      if (cfg.accessory === 'visor') {
        // Sleek glowing arcade laser visor!
        px(ctx, ox, oy, u, -1.8, -17.6, 6.4, 2.3, '#0f172a');
        px(ctx, ox, oy, u, -1.4, -17.2, 5.6, 1.5, cfg.gloveColor);
        px(ctx, ox, oy, u, -0.8, -17.0, 2.2, 0.6, '#ffffff');
      } else {
        px(ctx, ox, oy, u, -0.6, -17.3, 1.6, 1.9, '#0f172a');
        px(ctx, ox, oy, u, 2.2, -17.3, 1.6, 1.9, '#0f172a');
        px(ctx, ox, oy, u, -0.3, -17.0, 1.0, 1.3, cfg.eyeColor);
        px(ctx, ox, oy, u, 2.5, -17.0, 1.0, 1.3, cfg.eyeColor);
        px(ctx, ox, oy, u, 0.2, -17.2, 0.5, 0.5, '#ffffff');
        px(ctx, ox, oy, u, 3.0, -17.2, 0.5, 0.5, '#ffffff');
      }
      px(ctx, ox, oy, u, 0.3, -14.4, 2.8, 0.9, '#7c2d12');

      // Headgear / Hair Styles (6 distinct retro pixel styles!)
      if (cfg.headgear === 'cap') {
        px(ctx, ox, oy, u, -4.8, -21.8, 9.6, 3.0, cfg.hairColor);
        px(ctx, ox, oy, u, -3.6, -22.6, 7.2, 1.2, hairLight);
        px(ctx, ox, oy, u, 0.4, -19.4, 6.2, 1.2, hairDark); // Cap brim
        px(ctx, ox, oy, u, 1.2, -21.2, 2.0, 1.4, cfg.gloveColor); // Cap badge
      } else if (cfg.headgear === 'crown') {
        // Hair fringe under the crown
        px(ctx, ox, oy, u, -4.6, -20.4, 9.2, 1.8, hairDark);
        px(ctx, ox, oy, u, -4.8, -19.8, 1.6, 2.8, hairDark);
        // Royal 3-point Crown!
        px(ctx, ox, oy, u, -4.6, -22.0, 9.2, 1.8, cfg.hairColor);
        px(ctx, ox, oy, u, -4.4, -24.2, 2.0, 2.4, hairLight);
        px(ctx, ox, oy, u, -1.0, -24.8, 2.2, 3.0, hairLight);
        px(ctx, ox, oy, u, 2.4, -24.2, 2.0, 2.4, hairLight);
        px(ctx, ox, oy, u, -0.5, -21.6, 1.2, 1.1, cfg.gloveColor); // Center jewel
      } else if (cfg.headgear === 'helmet') {
        px(ctx, ox, oy, u, -4.8, -21.4, 9.6, 3.4, cfg.hairColor);
        px(ctx, ox, oy, u, -4.8, -19.8, 2.0, 7.2, hairDark);
        px(ctx, ox, oy, u, -4.6, -13.6, 9.2, 1.2, hairDark); // Chin guard
        px(ctx, ox, oy, u, -1.2, -24.4, 3.2, 3.2, cfg.gloveColor); // Helmet plume
        px(ctx, ox, oy, u, -3.4, -23.6, 2.4, 2.2, gloveDark);
      } else if (cfg.headgear === 'bandana') {
        const tailWave = Math.sin(time * 12) * 0.7;
        // Spiky hair + Ninja headband + fluttering tails!
        px(ctx, ox, oy, u, -4.6, -21.4, 9.2, 2.6, hairDark);
        px(ctx, ox, oy, u, -2.6, -22.8, 2.6, 1.8, hairLight);
        px(ctx, ox, oy, u, 0.8, -22.6, 2.6, 1.6, hairDark);
        px(ctx, ox, oy, u, -4.8, -19.4, 9.6, 1.8, cfg.hairColor);
        px(ctx, ox, oy, u, 1.0, -19.2, 2.4, 1.4, '#cbd5e1'); // Metal plate
        px(ctx, ox, oy, u, -7.8, -18.8 + tailWave, 3.2, 1.2, cfg.hairColor);
        px(ctx, ox, oy, u, -8.4, -17.4 - tailWave * 0.6, 3.4, 1.1, hairDark);
      } else if (cfg.headgear === 'hood') {
        px(ctx, ox, oy, u, -5.0, -21.2, 10.0, 3.0, cfg.hairColor);
        px(ctx, ox, oy, u, -5.0, -19.2, 2.2, 6.8, hairDark);
        px(ctx, ox, oy, u, 3.2, -19.2, 1.8, 6.8, cfg.hairColor);
        px(ctx, ox, oy, u, -4.6, -13.8, 9.2, 1.4, hairDark);
      } else {
        // Default: Spiky Hero Hair
        px(ctx, ox, oy, u, -4.6, -21.2, 9.4, 3.0, cfg.hairColor);
        px(ctx, ox, oy, u, -5.0, -19.8, 2.1, 3.4, hairDark);
        px(ctx, ox, oy, u, -3.0, -22.8, 2.5, 2.0, cfg.hairColor);
        px(ctx, ox, oy, u, 0.2, -23.1, 2.8, 2.2, hairLight);
        px(ctx, ox, oy, u, 3.0, -22.0, 2.2, 1.8, cfg.hairColor);
      }

      // Front / Power Punch / Wave / Jump Arm with custom Glove/Weapon energy glow!
      if (isPunch) {
        const reach = punchHand === 0 ? 12 : 14;
        px(ctx, ox, oy, u, 4.0, -12, reach - 3.5, 2.7, outfitLight);
        px(ctx, ox, oy, u, reach, -13.0, 3.8, 4.4, cfg.gloveColor);
        px(ctx, ox, oy, u, reach + 0.7, -12.2, 2.2, 2.8, '#ffffff');
      } else if (isWave) {
        px(ctx, ox, oy, u, 4.4 + waveOffset * 0.4, -17.4, 2.4, 5.6, outfitLight);
        px(ctx, ox, oy, u, 4.1 + waveOffset, -19.5, 3.0, 2.3, cfg.gloveColor);
      } else if (armsUp) {
        px(ctx, ox, oy, u, 4.6, -17.5, 2.4, 5.5, outfitLight);
        px(ctx, ox, oy, u, 4.4, -19.2, 2.8, 2.2, cfg.gloveColor);
      } else {
        px(ctx, ox, oy, u, 4.6, -12, 2.4, 4.6, outfitLight);
        px(ctx, ox, oy, u, 4.6, -7.8, 2.4, 1.9, cfg.gloveColor);
      }
      return;
    }

    // --- SANAN (REGULAR HERO — COOL HOODIE & SNEAKERS) ---
    const leftLegY = isJump ? -5.5 : -5;
    const rightLegY = isJump ? -4.5 : -5;
    // Dark jeans & fresh red/white arcade sneakers (with high kick!)
    px(ctx, ox, oy, u, -4 - stride * 0.8, leftLegY, 3, 4.2, '#1e3a8a');
    px(ctx, ox, oy, u, -4.4 - stride * 0.8, leftLegY + 3.2, 4, 1.8, '#ef4444');
    px(ctx, ox, oy, u, -4.4 - stride * 0.8, leftLegY + 4.3, 4, 0.7, '#ffffff');
    if (isKick) {
      px(ctx, ox, oy, u, 2.4, -7.8, 9.2, 3.0, '#2563eb');
      px(ctx, ox, oy, u, 10.8, -8.4, 4.2, 3.8, '#ef4444');
      px(ctx, ox, oy, u, 10.8, -5.4, 4.2, 0.9, '#ffffff');
    } else {
      px(ctx, ox, oy, u, 1 + stride * 0.8, rightLegY, 3, 4.2, '#2563eb');
      px(ctx, ox, oy, u, 0.8 + stride * 0.8, rightLegY + 3.2, 4, 1.8, '#ef4444');
      px(ctx, ox, oy, u, 0.8 + stride * 0.8, rightLegY + 4.3, 4, 0.7, '#ffffff');
    }

    // Cyan zip hoodie + white strings & backpack
    px(ctx, ox, oy, u, -6.8, -12.4, 2.5, 6.2, '#f59e0b'); // Golden backpack
    px(ctx, ox, oy, u, -4.8, -13, 9.6, 8.2, '#00bbf9');
    px(ctx, ox, oy, u, -4.8, -13, 2, 8.2, '#0284c7');
    px(ctx, ox, oy, u, 2.8, -13, 2, 8.2, '#38bdf8');
    px(ctx, ox, oy, u, -0.4, -12.8, 0.9, 8, '#0f172a'); // Zipper
    px(ctx, ox, oy, u, -1.8, -12.6, 0.7, 3.2, '#ffffff'); // Hoodie string L
    px(ctx, ox, oy, u, 1.2, -12.6, 0.7, 3.2, '#ffffff'); // Hoodie string R

    // Back arm
    const backArmY = armsUp ? -17 : -12;
    px(ctx, ox, oy, u, -6.8, backArmY, 2.4, 4.8, '#0284c7');
    px(ctx, ox, oy, u, -6.8, backArmY + (armsUp ? -1 : 4.2), 2.4, 1.8, '#f1c27d');

    // Head + expressive spiky dark hair
    px(ctx, ox, oy, u, -4.2, -19.8, 8.6, 7.2, '#f1c27d');
    px(ctx, ox, oy, u, -4.6, -21.2, 9.4, 3.2, '#1e293b'); // Hair top
    px(ctx, ox, oy, u, -5, -19.8, 2.2, 3.5, '#1e293b'); // Sideburn
    px(ctx, ox, oy, u, -3, -22.6, 2.5, 1.8, '#1e293b'); // Spike 1
    px(ctx, ox, oy, u, 0.2, -22.8, 2.8, 2, '#334155'); // Spike 2
    px(ctx, ox, oy, u, 3, -21.8, 2.2, 1.6, '#1e293b'); // Spike 3
    // Eyes & smile
    px(ctx, ox, oy, u, -0.4, -17.2, 1.5, 1.8, '#0f172a');
    px(ctx, ox, oy, u, 2.4, -17.2, 1.5, 1.8, '#0f172a');
    px(ctx, ox, oy, u, 0.4, -17.1, 0.6, 0.6, '#ffffff');
    px(ctx, ox, oy, u, 3.2, -17.1, 0.6, 0.6, '#ffffff');
    px(ctx, ox, oy, u, 0.4, -14.4, 2.8, 0.9, '#9a3412');

    // Front / Punching / Waving arm
    if (isPunch) {
      const reach = punchHand === 0 ? 11.5 : 13.5;
      px(ctx, ox, oy, u, 4, -12, reach - 3.5, 2.8, '#38bdf8');
      px(ctx, ox, oy, u, reach, -12.8, 3.6, 4.2, '#ffbe0b'); // Power punch glow!
      px(ctx, ox, oy, u, reach + 0.6, -12.1, 2.2, 2.8, '#fef9c3');
    } else if (isWave) {
      px(ctx, ox, oy, u, 4.4 + waveOffset * 0.4, -17.4, 2.4, 5.6, '#38bdf8');
      px(ctx, ox, oy, u, 4.2 + waveOffset, -19.4, 3, 2.4, '#f1c27d');
    } else if (armsUp) {
      px(ctx, ox, oy, u, 4.6, -17.5, 2.4, 5.5, '#38bdf8');
      px(ctx, ox, oy, u, 4.5, -19.2, 2.8, 2.2, '#f1c27d');
    } else {
      px(ctx, ox, oy, u, 4.6, -12, 2.4, 4.8, '#38bdf8');
      px(ctx, ox, oy, u, 4.6, -7.6, 2.4, 1.8, '#f1c27d');
    }
  }

  /**
   * Draw an Alien Fighter enemy (or Level 20 Giant Alien Boss) facing left.
   *
   * @param {CanvasRenderingContext2D} ctx
   * @param {number} x
   * @param {number} y
   * @param {Object} opts
   */
  function drawAlien(ctx, x, y, opts) {
    const o = opts || {};
    const level = o.level || 1;
    const isBoss = Boolean(o.isBoss);
    const u = o.scale || (isBoss ? 5.2 : 3.6);
    const pose = o.pose || 'idle'; // idle | windup | punch | hurt | ko
    const time = o.time || 0;

    // Color themes rotate across the 20 levels; Level 20 Giant Boss is regal crimson-gold-purple!
    const palettes = [
      { skin: '#4ade80', dark: '#15803d', suit: '#4c1d95', eye: '#fef08a', glow: '#a3e635' },
      { skin: '#38bdf8', dark: '#0369a1', suit: '#701a75', eye: '#fb7185', glow: '#67e8f9' },
      { skin: '#c084fc', dark: '#6b21a8', suit: '#1e293b', eye: '#34d399', glow: '#e879f9' },
      { skin: '#fb923c', dark: '#c2410c', suit: '#312e81', eye: '#fef08a', glow: '#fdba74' }
    ];
    const pal = isBoss
      ? { skin: '#ef4444', dark: '#991b1b', suit: '#1e1b4b', eye: '#facc15', glow: '#f43f5e' }
      : palettes[(level - 1) % palettes.length];

    ctx.save();
    ctx.translate(Math.round(x), Math.round(y));

    if (pose === 'ko') {
      ctx.translate(0, -3 * u);
      ctx.rotate(Math.PI / 2);
      _drawAlienBody(ctx, pal, u, 'hurt', time, isBoss);
      ctx.restore();
      return;
    }

    // Shadow
    ctx.fillStyle = 'rgba(0,0,0,0.35)';
    ctx.beginPath();
    ctx.ellipse(0, 0, (isBoss ? 9 : 6.8) * u, 2 * u, 0, 0, Math.PI * 2);
    ctx.fill();

    // Boss menacing aura
    if (isBoss) {
      const pulse = 0.22 + Math.sin(time * 6) * 0.08;
      ctx.fillStyle = 'rgba(244, 63, 94, ' + pulse.toFixed(2) + ')';
      ctx.beginPath();
      ctx.ellipse(0, -12 * u, 11 * u, 13 * u, 0, 0, Math.PI * 2);
      ctx.fill();
    }

    let bobY = Math.sin(time * 5.5 + 1) * 0.55 * u;
    if (pose === 'hurt') {
      ctx.translate(2.6 * u, 0);
      ctx.rotate(0.16);
    } else if (pose === 'windup') {
      ctx.translate(1.8 * u, 0);
    }
    ctx.translate(0, bobY);

    _drawAlienBody(ctx, pal, u, pose, time, isBoss);
    ctx.restore();
  }

  function _drawAlienBody(ctx, pal, u, pose, time, isBoss) {
    // Facing LEFT toward the player
    // Legs
    px(ctx, 0, 0, u, -4.2, -5.2, 3, 5.2, pal.suit);
    px(ctx, 0, 0, u, 1.2, -5.2, 3, 5.2, pal.suit);
    px(ctx, 0, 0, u, -4.8, -1.6, 3.8, 1.6, pal.dark);
    px(ctx, 0, 0, u, 0.8, -1.6, 3.8, 1.6, pal.dark);

    // Armored space torso
    px(ctx, 0, 0, u, -5.2, -13.4, 10.4, 8.4, pal.suit);
    px(ctx, 0, 0, u, -2, -11.4, 4, 4, pal.glow); // Glowing chest core
    px(ctx, 0, 0, u, -1, -10.4, 2, 2, '#ffffff');
    // Shoulder pads
    px(ctx, 0, 0, u, -6.4, -13.6, 3, 2.8, pal.dark);
    px(ctx, 0, 0, u, 3.4, -13.6, 3, 2.8, pal.dark);

    // Alien Head & Antennae
    px(ctx, 0, 0, u, -5.2, -21, 10.4, 7.8, pal.skin);
    px(ctx, 0, 0, u, 2.8, -21, 2.4, 7.8, pal.dark);
    const antWave = Math.sin(time * 8) * 0.8;
    // Antennae (or Boss Crown!)
    if (isBoss) {
      px(ctx, 0, 0, u, -4.5, -23.5, 9, 2.6, '#facc15');
      px(ctx, 0, 0, u, -4.5, -25.2, 2, 2, '#facc15');
      px(ctx, 0, 0, u, -1, -26, 2, 2.8, '#facc15');
      px(ctx, 0, 0, u, 2.5, -25.2, 2, 2, '#facc15');
      px(ctx, 0, 0, u, -0.5, -24.4, 1, 1, '#38bdf8');
    } else {
      px(ctx, 0, 0, u, -3.2 + antWave * 0.4, -24, 1.2, 3.2, pal.dark);
      px(ctx, 0, 0, u, -3.8 + antWave * 0.4, -25.2, 2.4, 1.8, pal.glow);
      px(ctx, 0, 0, u, 2 - antWave * 0.4, -24, 1.2, 3.2, pal.dark);
      px(ctx, 0, 0, u, 1.4 - antWave * 0.4, -25.2, 2.4, 1.8, pal.glow);
    }

    // Big alien eyes + mouth
    px(ctx, 0, 0, u, -4.2, -18.2, 2.8, 2.6, '#0f172a');
    px(ctx, 0, 0, u, -0.4, -18.2, 2.8, 2.6, '#0f172a');
    px(ctx, 0, 0, u, -3.7, -17.6, 1.6, 1.4, pal.eye);
    px(ctx, 0, 0, u, 0.1, -17.6, 1.6, 1.4, pal.eye);
    // Fierce mouth
    px(ctx, 0, 0, u, -3.2, -14.6, 4.4, 1.1, '#0f172a');
    if (isBoss) {
      px(ctx, 0, 0, u, -2.6, -14.6, 1, 1.4, '#ffffff');
      px(ctx, 0, 0, u, -0.4, -14.6, 1, 1.4, '#ffffff');
    }

    // Alien Punching / Guarding Arms
    if (pose === 'punch') {
      const reach = isBoss ? 15 : 13;
      px(ctx, 0, 0, u, -reach + 2, -12.4, reach - 5, 3.2, pal.skin);
      px(ctx, 0, 0, u, -reach - 2.2, -13.4, 4.2, 5, pal.glow); // Huge alien fist!
      px(ctx, 0, 0, u, -reach - 1.4, -12.6, 2.4, 3.2, '#ffffff');
    } else if (pose === 'windup') {
      // Clear visual windup warning!
      px(ctx, 0, 0, u, 4.5, -13.2, 4.2, 4.4, pal.glow);
      px(ctx, 0, 0, u, -7.2, -12, 2.8, 4.5, pal.skin);
    } else {
      // Boxing guard stance
      px(ctx, 0, 0, u, -7.4, -12.4, 3.2, 4.6, pal.skin);
      px(ctx, 0, 0, u, -8, -13.2, 3.4, 3.2, pal.dark);
      px(ctx, 0, 0, u, 4.4, -11.6, 2.8, 4.6, pal.skin);
    }
  }

  /**
   * Draw a crisp retro 16-bit volcanic rock platform.
   */
  function drawVolcanoRock(ctx, x, y, w, h, highlight) {
    const rx = Math.round(x - w / 2);
    const ry = Math.round(y);
    // Dark basalt body
    ctx.fillStyle = '#3b2f2f';
    ctx.fillRect(rx, ry, w, h);
    // Top crust highlight
    ctx.fillStyle = highlight ? '#f59e0b' : '#786258';
    ctx.fillRect(rx + 2, ry, w - 4, 5);
    ctx.fillStyle = highlight ? '#fde68a' : '#a89082';
    ctx.fillRect(rx + 4, ry, w - 8, 2);
    // Pixel rock cracks / shading
    ctx.fillStyle = '#241b1b';
    ctx.fillRect(rx + 4, ry + h - 5, w - 8, 5);
    ctx.fillRect(rx + Math.round(w * 0.28), ry + 6, 4, h - 10);
    ctx.fillRect(rx + Math.round(w * 0.66), ry + 8, 4, h - 12);
    // Warm lava underglow
    ctx.fillStyle = 'rgba(255, 107, 53, 0.45)';
    ctx.fillRect(rx + 6, ry + h - 2, w - 12, 2);
  }

  /**
   * Draw the Level 10 Volcano Escape Stone Doorway!
   */
  function drawStoneDoorway(ctx, cx, baseY, glowPulse) {
    const w = 96;
    const h = 112;
    const left = Math.round(cx - w / 2);
    const top = Math.round(baseY - h);

    // Outer stone pillar arch
    ctx.fillStyle = '#57534e';
    ctx.fillRect(left, top, w, h);
    ctx.fillStyle = '#78716c';
    ctx.fillRect(left + 4, top + 4, w - 8, 12);
    ctx.fillRect(left + 4, top + 4, 14, h - 4);
    ctx.fillRect(left + w - 18, top + 4, 14, h - 4);

    // Carved block seams
    ctx.fillStyle = '#292524';
    for (let by = top + 20; by < baseY; by += 22) {
      ctx.fillRect(left, by, 18, 2);
      ctx.fillRect(left + w - 18, by, 18, 2);
    }

    // Bright sky-blue daylight freedom portal inside the doorway!
    const innerL = left + 20;
    const innerT = top + 20;
    const innerW = w - 40;
    const innerH = h - 20;
    const grad = ctx.createLinearGradient(innerL, innerT, innerL, baseY);
    grad.addColorStop(0, '#7dd3fc');
    grad.addColorStop(0.55, '#bae6fd');
    grad.addColorStop(1, '#fef9c3');
    ctx.fillStyle = grad;
    ctx.fillRect(innerL, innerT, innerW, innerH);

    // Subtle sunlight aura
    ctx.fillStyle = 'rgba(254, 249, 195, ' + (0.22 + Math.sin(glowPulse * 4) * 0.1).toFixed(2) + ')';
    ctx.beginPath();
    ctx.arc(cx, baseY - h * 0.45, 70, 0, Math.PI * 2);
    ctx.fill();

    // EXIT plaque
    ctx.fillStyle = '#fbbf24';
    ctx.font = 'bold 13px monospace';
    ctx.textAlign = 'center';
    ctx.fillText('EXIT', cx, top + 14);
  }

  /**
   * Draw the Level 10 Pyramid Golden Treasure Chest!
   */
  function drawTreasureChest(ctx, cx, baseY, time) {
    const w = 90;
    const h = 62;
    const left = Math.round(cx - w / 2);
    const top = Math.round(baseY - h);

    // Golden aura
    const glow = 0.25 + Math.sin(time * 5) * 0.1;
    ctx.fillStyle = 'rgba(250, 204, 21, ' + glow.toFixed(2) + ')';
    ctx.beginPath();
    ctx.arc(cx, baseY - h * 0.5, 68, 0, Math.PI * 2);
    ctx.fill();

    // Wooden chest body + gold bands
    ctx.fillStyle = '#78350f';
    ctx.fillRect(left, top + 18, w, h - 18);
    ctx.fillStyle = '#92400e';
    ctx.fillRect(left + 4, top + 2, w - 8, 18);

    // Gleaming gold trim & lock
    ctx.fillStyle = '#facc15';
    ctx.fillRect(left, top + 16, w, 6);
    ctx.fillRect(left, top + h - 7, w, 7);
    ctx.fillRect(left, top + 16, 8, h - 16);
    ctx.fillRect(left + w - 8, top + 16, 8, h - 16);
    ctx.fillRect(cx - 8, top + 20, 16, 16);
    ctx.fillStyle = '#fef08a';
    ctx.fillRect(cx - 4, top + 24, 8, 8);
  }

  /**
   * Draw a crisp 16-bit stretched rubber arm + grabbing/punching fist between two points!
   * Used for Luffy & Gear 5 Luffy platform-grabs (Volcano) and long-range punches (Street Fighter).
   *
   * @param {CanvasRenderingContext2D} ctx
   * @param {number} x1 Shoulder X
   * @param {number} y1 Shoulder Y
   * @param {number} x2 Target X (rock edge or alien face)
   * @param {number} y2 Target Y
   * @param {Object} [opts]
   * @param {boolean} [opts.isGear5=false]
   * @param {boolean} [opts.isGrab=false]
   * @param {number} [opts.thickness=9]
   */
  function drawStretchyArm(ctx, x1, y1, x2, y2, opts) {
    const o = opts || {};
    const variant = o.variant || (o.isGear5 ? 'luffy_g5' : 'luffy');
    const isGrab = Boolean(o.isGrab);
    const isKick = Boolean(o.isKick);
    const isTail = Boolean(o.isTail);
    const whipCurve = typeof o.whipCurve === 'number' ? o.whipCurve : -68;

    const styles = {
      luffy:      { outline: '#7c2d12', arm: '#f1c27d', fistOut: '#9a3412', fist: isKick ? '#92400e' : '#f1c27d', hi: isKick ? '#f1c27d' : '#fef08a', trail: 'rgba(254, 240, 138, 0.72)', thick: 9,  fistSize: isGrab ? 18 : 22 },
      luffy_g5:   { outline: '#7e22ce', arm: '#f8fafc', fistOut: '#a855f7', fist: isKick ? '#e2e8f0' : '#ffffff', hi: '#e9d5ff', trail: 'rgba(216, 180, 254, 0.8)', thick: 12, fistSize: isGrab ? 22 : 30 },
      black_nika: { outline: '#dc2626', arm: '#09090b', fistOut: '#ef4444', fist: isKick ? '#18181b' : '#09090b', hi: '#fca5a5', trail: 'rgba(239, 68, 68, 0.82)', thick: 12, fistSize: isGrab ? 22 : 30 }
    };
    const st = styles[variant] || styles.luffy;
    const thick = o.thickness || st.thick;

    ctx.save();
    if (isTail) {
      // BLACK NIKA SHADOW TAIL GRAB: sweeping curved dark furry tail coiling onto the volcano rock!
      const dx = x2 - x1;
      const dy = y2 - y1;
      const ctrlX = Math.round((x1 + x2) * 0.5 - Math.sign(dx || 1) * 34);
      const ctrlY = Math.round((y1 + y2) * 0.5 + 32);

      // Crimson Haki shadow trail along the tail
      ctx.strokeStyle = st.trail;
      ctx.lineWidth = 4;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(Math.round(x1), Math.round(y1));
      ctx.quadraticCurveTo(ctrlX - 8, ctrlY + 12, Math.round(x2), Math.round(y2));
      ctx.stroke();

      // Crimson outline + sleek black furry tail shaft
      ctx.strokeStyle = st.outline;
      ctx.lineWidth = 13;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(Math.round(x1), Math.round(y1));
      ctx.quadraticCurveTo(ctrlX, ctrlY, Math.round(x2), Math.round(y2));
      ctx.stroke();

      ctx.strokeStyle = '#09090b';
      ctx.lineWidth = 8.5;
      ctx.stroke();

      ctx.strokeStyle = '#27272a';
      ctx.lineWidth = 2.5;
      ctx.stroke();

      // Coiled tail-tip hook gripping right around the stone slab!
      const curlDir = dx >= 0 ? 1 : -1;
      ctx.strokeStyle = st.outline;
      ctx.lineWidth = 11;
      ctx.beginPath();
      ctx.arc(Math.round(x2 + curlDir * 5), Math.round(y2 + 4), 10, Math.PI * 0.9, Math.PI * 2.25);
      ctx.stroke();
      ctx.strokeStyle = '#09090b';
      ctx.lineWidth = 6.5;
      ctx.stroke();

      // Glowing crimson grip spark at the coiled tail tip!
      ctx.fillStyle = '#fca5a5';
      ctx.fillRect(Math.round(x2 - 3), Math.round(y2 - 3), 6, 6);
      ctx.restore();
      return;
    }

    if (isKick) {
      // GOMU GOMU NO WHIP: sweeping curved rubber leg arc + glowing wind-slash motion trails!
      const ctrlX = Math.round((x1 + x2) * 0.52);
      const ctrlY = Math.round((y1 + y2) * 0.5 + whipCurve);

      // Sweeping wind-slash motion trails behind the whip!
      ctx.strokeStyle = st.trail;
      ctx.lineWidth = 4;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(Math.round(x1 + 30), Math.round(y1 - 12));
      ctx.quadraticCurveTo(ctrlX, ctrlY - 22, Math.round(x2 + 12), Math.round(y2 - 22));
      ctx.stroke();

      ctx.strokeStyle = 'rgba(255, 255, 255, 0.5)';
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.moveTo(Math.round(x1 + 50), Math.round(y1 + 6));
      ctx.quadraticCurveTo(ctrlX + 10, ctrlY + 18, Math.round(x2 + 8), Math.round(y2 + 14));
      ctx.stroke();

      // Curved stretched rubber leg outline
      ctx.strokeStyle = st.outline;
      ctx.lineWidth = thick + 4;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(Math.round(x1), Math.round(y1));
      ctx.quadraticCurveTo(ctrlX, ctrlY, Math.round(x2), Math.round(y2));
      ctx.stroke();

      // Curved stretched rubber leg fill
      ctx.strokeStyle = st.arm;
      ctx.lineWidth = thick;
      ctx.beginPath();
      ctx.moveTo(Math.round(x1), Math.round(y1));
      ctx.quadraticCurveTo(ctrlX, ctrlY, Math.round(x2), Math.round(y2));
      ctx.stroke();

      // Snapping Whip Foot / Sandal at impact point!
      const footW = Math.round(st.fistSize * 1.25);
      const footH = Math.round(st.fistSize * 0.7);
      ctx.translate(Math.round(x2), Math.round(y2));
      ctx.rotate(whipCurve < 0 ? 0.28 : -0.28);
      ctx.fillStyle = st.fistOut;
      ctx.fillRect(-footW / 2 - 2, -footH / 2 - 2, footW + 4, footH + 4);
      ctx.fillStyle = st.fist;
      ctx.fillRect(-footW / 2, -footH / 2, footW, footH);
      ctx.fillStyle = st.hi;
      ctx.fillRect(-footW / 2 + 4, -footH / 2 + 3, Math.max(4, footW - 10), Math.max(4, footH - 7));
      ctx.restore();
      return;
    }

    ctx.strokeStyle = st.outline;
    ctx.lineWidth = thick + 4;
    ctx.lineCap = 'square';
    ctx.beginPath();
    ctx.moveTo(Math.round(x1), Math.round(y1));
    ctx.lineTo(Math.round(x2), Math.round(y2));
    ctx.stroke();

    ctx.strokeStyle = st.arm;
    ctx.lineWidth = thick;
    ctx.beginPath();
    ctx.moveTo(Math.round(x1), Math.round(y1));
    ctx.lineTo(Math.round(x2), Math.round(y2));
    ctx.stroke();

    const fistSize = st.fistSize;
    const fx = Math.round(x2 - fistSize / 2);
    const fy = Math.round(y2 - fistSize / 2);
    ctx.fillStyle = st.fistOut;
    ctx.fillRect(fx - 2, fy - 2, fistSize + 4, fistSize + 4);
    ctx.fillStyle = st.fist;
    ctx.fillRect(fx, fy, fistSize, fistSize);
    ctx.fillStyle = st.hi;
    ctx.fillRect(fx + 4, fy + 4, Math.max(4, fistSize - 10), Math.max(4, fistSize - 10));
    ctx.restore();
  }

  /**
   * Draw a crisp 5-pointed cartoon star (used for Gear 5's Gum-Gum Star Gun!).
   */
  function drawStarShape(ctx, cx, cy, outerR, innerR, rot, fill, stroke) {
    ctx.save();
    ctx.translate(Math.round(cx), Math.round(cy));
    ctx.rotate(rot || 0);
    ctx.beginPath();
    for (let i = 0; i < 10; i++) {
      const r = i % 2 === 0 ? outerR : innerR;
      const a = (i * Math.PI) / 5 - Math.PI / 2;
      const sx = Math.cos(a) * r;
      const sy = Math.sin(a) * r;
      if (i === 0) ctx.moveTo(sx, sy);
      else ctx.lineTo(sx, sy);
    }
    ctx.closePath();
    ctx.fillStyle = fill || '#fde047';
    ctx.fill();
    if (stroke) {
      ctx.strokeStyle = stroke;
      ctx.lineWidth = 2;
      ctx.stroke();
    }
    ctx.restore();
  }

  /**
   * Draw Gear 5 Luffy's iconic GUM-GUM STAR GUN (White Star Gun)!
   * Giant inflated blazing white + Haki fist with swirling wind rings,
   * crackling Conqueror's lightning, and a glowing star crest!
   */
  function drawStarGunPunch(ctx, x1, y1, x2, y2, opts) {
    const o = opts || {};
    const isBlackNika = o.variant === 'black_nika';
    const inflate = TG.Util.clamp(typeof o.inflate === 'number' ? o.inflate : 1, 0.35, 1.3);
    const time = o.time || 0;
    const dx = x2 - x1;
    const dy = y2 - y1;
    const dist = Math.max(1, Math.hypot(dx, dy));
    const ang = Math.atan2(dy, dx);

    ctx.save();
    // 1. Thick blazing stretched forearm (White for Gear 5, Shadow Black Fur + Crimson for Black Nika!)
    const armThick = Math.round(14 + 6 * inflate);
    ctx.lineCap = 'round';
    ctx.strokeStyle = isBlackNika ? '#dc2626' : '#7e22ce';
    ctx.lineWidth = armThick + 6;
    ctx.beginPath();
    ctx.moveTo(Math.round(x1), Math.round(y1));
    ctx.lineTo(Math.round(x2), Math.round(y2));
    ctx.stroke();

    ctx.strokeStyle = isBlackNika ? '#09090b' : '#ffffff';
    ctx.lineWidth = armThick;
    ctx.beginPath();
    ctx.moveTo(Math.round(x1), Math.round(y1));
    ctx.lineTo(Math.round(x2), Math.round(y2));
    ctx.stroke();

    // 2. Swirling wind-spin rings & crackling crimson/gold Haki lightning along the arm!
    const ringCount = Math.max(2, Math.floor(dist / 68));
    for (let r = 1; r <= ringCount; r++) {
      const frac = r / (ringCount + 0.6);
      const rx = x1 + dx * frac;
      const ry = y1 + dy * frac;
      const pulse = 1 + Math.sin(time * 28 + r * 2) * 0.14;
      ctx.save();
      ctx.translate(Math.round(rx), Math.round(ry));
      ctx.rotate(ang);
      ctx.strokeStyle = r % 2 === 0 ? 'rgba(254, 240, 138, 0.85)' : 'rgba(233, 213, 255, 0.85)';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.ellipse(0, 0, 7, Math.round((18 + 7 * inflate) * pulse), 0, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }

    // Crimson-black Conqueror's Haki lightning arcs crackling from shoulder to fist
    ctx.strokeStyle = '#ef4444';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(Math.round(x1), Math.round(y1));
    for (let s = 1; s <= 5; s++) {
      const frac = s / 6;
      const jitter = (s % 2 === 0 ? 1 : -1) * (14 + Math.sin(time * 40 + s * 3) * 6);
      ctx.lineTo(
        Math.round(x1 + dx * frac - Math.sin(ang) * jitter),
        Math.round(y1 + dy * frac + Math.cos(ang) * jitter)
      );
    }
    ctx.lineTo(Math.round(x2), Math.round(y2));
    ctx.stroke();

    ctx.strokeStyle = '#111827';
    ctx.lineWidth = 1.6;
    ctx.stroke();

    // 3. MASSIVE INFLATED STAR GUN FIST!
    const fistR = Math.round(28 * inflate);
    ctx.save();
    ctx.translate(Math.round(x2), Math.round(y2));
    ctx.rotate(ang);

    // Outer blazing white/gold Gear 5 flame aura
    const aura = ctx.createRadialGradient(0, 0, fistR * 0.4, 0, 0, fistR * 1.9);
    aura.addColorStop(0, 'rgba(254, 249, 195, 0.92)');
    aura.addColorStop(0.5, 'rgba(216, 180, 254, 0.52)');
    aura.addColorStop(1, 'rgba(255, 255, 255, 0)');
    ctx.fillStyle = aura;
    ctx.beginPath();
    ctx.arc(0, 0, fistR * 1.9, 0, Math.PI * 2);
    ctx.fill();

    // Blazing white flame spikes around the fist
    ctx.fillStyle = '#ffffff';
    for (let f = 0; f < 6; f++) {
      const fa = (f * Math.PI) / 3 + time * 12;
      const fx = Math.cos(fa) * (fistR * 0.92);
      const fy = Math.sin(fa) * (fistR * 0.92);
      ctx.fillRect(Math.round(fx - 6), Math.round(fy - 6), 12, 12);
    }

    // Giant blocky 16-bit Haki-coated white/obsidian fist
    const fw = Math.round(fistR * 2.1);
    const fh = Math.round(fistR * 1.85);
    ctx.fillStyle = '#111827';
    ctx.fillRect(-fw / 2 - 4, -fh / 2 - 4, fw + 8, fh + 8);
    ctx.fillStyle = '#dc2626';
    ctx.fillRect(-fw / 2 - 2, -fh / 2 - 2, fw + 4, fh + 4);
    ctx.fillStyle = isBlackNika ? '#09090b' : '#f8fafc';
    ctx.fillRect(-fw / 2, -fh / 2, fw, fh);
    // Haki knuckle armor bands on front of fist
    ctx.fillStyle = isBlackNika ? '#7f1d1d' : '#1e1b4b';
    ctx.fillRect(Math.round(fw * 0.08), -fh / 2 + 2, Math.round(fw * 0.42), fh - 4);
    ctx.fillStyle = '#ef4444';
    ctx.fillRect(Math.round(fw * 0.04), -fh / 2 + 4, 4, fh - 8);
    // Knuckle dividers
    ctx.fillStyle = isBlackNika ? '#fca5a5' : '#e9d5ff';
    ctx.fillRect(Math.round(fw * 0.14), -Math.round(fh * 0.22), Math.round(fw * 0.3), 3);
    ctx.fillRect(Math.round(fw * 0.14), Math.round(fh * 0.14), Math.round(fw * 0.3), 3);

    // Glowing Star Gun crest right on the giant fist!
    drawStarShape(ctx, -Math.round(fw * 0.14), 0, Math.round(fistR * 0.56), Math.round(fistR * 0.24), time * 9, isBlackNika ? '#ef4444' : '#fde047', '#ffffff');

    ctx.restore();
    ctx.restore();
  }

  /**
   * Draw crackling storm clouds at the top of the sky for Gear 5's Gum-Gum Lightning!
   */
  function drawStormClouds(ctx, cx, y, width, time, alpha) {
    ctx.save();
    ctx.globalAlpha = TG.Util.clamp(alpha == null ? 1 : alpha, 0, 1);
    const puffs = 7;
    for (let i = 0; i < puffs; i++) {
      const frac = i / (puffs - 1) - 0.5;
      const px = Math.round(cx + frac * width);
      const py = Math.round(y + Math.sin(i * 1.9 + time * 4) * 6);
      const rx = 56 + (i % 2) * 16;
      const ry = 26 + (i % 3) * 6;
      ctx.fillStyle = i % 2 === 0 ? '#1e1b4b' : '#312e81';
      ctx.beginPath();
      ctx.ellipse(px, py, rx, ry, 0, 0, Math.PI * 2);
      ctx.fill();
      // Electric golden-cyan underlighting on cloud bellies!
      ctx.fillStyle = Math.floor(time * 16 + i) % 3 === 0
        ? 'rgba(253, 224, 71, 0.35)'
        : 'rgba(56, 189, 248, 0.22)';
      ctx.beginPath();
      ctx.ellipse(px, py + 10, rx * 0.72, ry * 0.42, 0, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  /**
   * Draw a blazing 16-bit jagged golden-white rubber lightning bolt spear between (x1,y1) and (x2,y2)!
   * Used when Gear 5 grabs lightning out of the sky and hurls it down at the alien!
   */
  function drawLightningBolt(ctx, x1, y1, x2, y2, opts) {
    const o = opts || {};
    const thickness = o.thickness || 11;
    const jag = o.jag || 18;
    const segments = o.segments || 6;
    const time = o.time || 0;
    const tipSpear = Boolean(o.tipSpear);

    const dx = x2 - x1;
    const dy = y2 - y1;
    const dist = Math.max(1, Math.hypot(dx, dy));
    const nx = -dy / dist;
    const ny = dx / dist;

    const pts = [{ x: x1, y: y1 }];
    for (let i = 1; i < segments; i++) {
      const frac = i / segments;
      const dir = i % 2 === 0 ? 1 : -1;
      const wobble = jag * (0.72 + Math.sin(time * 38 + i * 2.3) * 0.28);
      pts.push({
        x: x1 + dx * frac + nx * dir * wobble,
        y: y1 + dy * frac + ny * dir * wobble
      });
    }
    pts.push({ x: x2, y: y2 });

    const trace = () => {
      ctx.beginPath();
      ctx.moveTo(Math.round(pts[0].x), Math.round(pts[0].y));
      for (let i = 1; i < pts.length; i++) {
        ctx.lineTo(Math.round(pts[i].x), Math.round(pts[i].y));
      }
    };

    ctx.save();
    ctx.lineJoin = 'miter';
    ctx.lineCap = 'round';

    // Outer glowing electric gold aura
    ctx.strokeStyle = 'rgba(250, 204, 21, 0.45)';
    ctx.lineWidth = thickness + 14;
    trace();
    ctx.stroke();

    // Crisp bright golden bolt body
    ctx.strokeStyle = '#facc15';
    ctx.lineWidth = thickness + 4;
    trace();
    ctx.stroke();

    // White-hot electric core
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = Math.max(3, thickness - 3);
    trace();
    ctx.stroke();

    // Sharp blazing lightning spearhead at the thrown tip!
    if (tipSpear) {
      const ang = Math.atan2(dy, dx);
      ctx.translate(Math.round(x2), Math.round(y2));
      ctx.rotate(ang);
      ctx.fillStyle = '#fde047';
      ctx.beginPath();
      ctx.moveTo(22, 0);
      ctx.lineTo(-10, -14);
      ctx.lineTo(-4, 0);
      ctx.lineTo(-10, 14);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.moveTo(14, 0);
      ctx.lineTo(-4, -7);
      ctx.lineTo(-4, 7);
      ctx.closePath();
      ctx.fill();
    }

    ctx.restore();
  }

  /**
   * Draw Black Nika's Legendary Lightning Sword — a bold solid golden sword blade
   * forged with sharp lightning-bolt kinks, white-hot bevel ridge, and razor tip!
   */
  function drawLegendarySword(ctx, x1, y1, x2, y2, opts) {
    const o = opts || {};
    const time = o.time || 0;
    const dx = x2 - x1;
    const dy = y2 - y1;
    const len = Math.max(56, Math.hypot(dx, dy));
    const ang = Math.atan2(dy, dx);
    const bladeLen = Math.max(36, len - 22);

    ctx.save();
    ctx.translate(Math.round(x1), Math.round(y1));
    ctx.rotate(ang);

    // Subtle electric golden aura around the sword blade
    ctx.fillStyle = 'rgba(250, 204, 21, ' + (0.22 + Math.sin(time * 24) * 0.06).toFixed(2) + ')';
    ctx.beginPath();
    ctx.ellipse(22 + bladeLen * 0.5, 0, bladeLen * 0.58, 22, 0, 0, Math.PI * 2);
    ctx.fill();

    // Solid jagged Lightning Broadsword Blade (wide sword base -> sharp lightning zigs -> razor sword point!)
    const traceBlade = (pad) => {
      const b0 = 20;
      const b1 = b0 + bladeLen * 0.30;
      const b2 = b0 + bladeLen * 0.44;
      const b3 = b0 + bladeLen * 0.68;
      const b4 = b0 + bladeLen * 0.80;
      const tip = b0 + bladeLen + 10 + pad;
      ctx.beginPath();
      // Upper jagged lightning-sword edge
      ctx.moveTo(b0, -11 - pad);
      ctx.lineTo(b1, -15 - pad);
      ctx.lineTo(b2, -5 - pad);
      ctx.lineTo(b3, -13 - pad);
      ctx.lineTo(b4, -5 - pad);
      ctx.lineTo(tip, 0);
      // Lower jagged lightning-sword edge (parallel bolt thickness tapering to tip!)
      ctx.lineTo(b4, 7 + pad);
      ctx.lineTo(b3, 1 + pad);
      ctx.lineTo(b2, 13 + pad);
      ctx.lineTo(b1, 5 + pad);
      ctx.lineTo(b0, 11 + pad);
      ctx.closePath();
    };

    // Fiery golden-orange blade border
    traceBlade(3);
    ctx.fillStyle = '#f59e0b';
    ctx.fill();

    // Bright solid golden lightning blade body
    traceBlade(0);
    ctx.fillStyle = '#fde047';
    ctx.fill();

    // Crisp white-hot center sword bevel ridge running along the lightning kinks!
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 4;
    ctx.lineJoin = 'miter';
    ctx.beginPath();
    ctx.moveTo(22, 0);
    ctx.lineTo(20 + bladeLen * 0.30, -5);
    ctx.lineTo(20 + bladeLen * 0.44, 4);
    ctx.lineTo(20 + bladeLen * 0.68, -6);
    ctx.lineTo(20 + bladeLen * 0.80, 1);
    ctx.lineTo(20 + bladeLen + 4, 0);
    ctx.stroke();

    // Sleek golden hilt & crossguard
    ctx.fillStyle = '#facc15';
    ctx.fillRect(-14, -5, 8, 10);
    ctx.fillStyle = '#92400e';
    ctx.fillRect(-7, -3.5, 22, 7);
    ctx.fillStyle = '#b45309';
    ctx.fillRect(14, -20, 8, 40);
    ctx.fillStyle = '#fde047';
    ctx.fillRect(16, -17, 4, 34);

    ctx.restore();
  }

  /**
   * Draw Black Nika's Legendary Sun-Shield — shaped like a blazing radiant golden Sun!
   */
  function drawLegendaryShield(ctx, cx, cy, opts) {
    const o = opts || {};
    const radius = o.radius || 32;
    const time = o.time || 0;
    const blockFlash = o.blockFlash || 0;

    ctx.save();
    ctx.translate(Math.round(cx), Math.round(cy));

    // Radiant solar halo glow
    const haloR = radius * 1.75 + Math.sin(time * 12) * 3;
    const aura = ctx.createRadialGradient(0, 0, radius * 0.3, 0, 0, haloR);
    aura.addColorStop(0, blockFlash > 0 ? 'rgba(255, 255, 255, 0.9)' : 'rgba(254, 240, 138, 0.65)');
    aura.addColorStop(0.55, 'rgba(249, 115, 22, 0.35)');
    aura.addColorStop(1, 'rgba(250, 204, 21, 0)');
    ctx.fillStyle = aura;
    ctx.beginPath();
    ctx.arc(0, 0, haloR, 0, Math.PI * 2);
    ctx.fill();

    // 12 pointed golden-orange sun rays radiating all around the Sun Shield!
    const rayCount = 12;
    const spin = time * 1.4;
    for (let i = 0; i < rayCount; i++) {
      const a = spin + (i * Math.PI * 2) / rayCount;
      const tipR = radius * (i % 2 === 0 ? 1.48 : 1.28);
      const baseR = radius * 0.88;
      const spread = 0.16;
      ctx.fillStyle = i % 2 === 0 ? '#fde047' : '#f97316';
      ctx.beginPath();
      ctx.moveTo(Math.cos(a) * tipR, Math.sin(a) * tipR);
      ctx.lineTo(Math.cos(a - spread) * baseR, Math.sin(a - spread) * baseR);
      ctx.lineTo(Math.cos(a + spread) * baseR, Math.sin(a + spread) * baseR);
      ctx.closePath();
      ctx.fill();
    }

    // Blazing round golden Sun disc!
    ctx.fillStyle = '#f97316';
    ctx.beginPath();
    ctx.arc(0, 0, radius * 0.94, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = blockFlash > 0 ? '#ffffff' : '#facc15';
    ctx.beginPath();
    ctx.arc(0, 0, radius * 0.8, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = '#fef08a';
    ctx.beginPath();
    ctx.arc(-radius * 0.12, -radius * 0.12, radius * 0.48, 0, Math.PI * 2);
    ctx.fill();

    // Crisp bright sun rim
    ctx.strokeStyle = blockFlash > 0 ? '#ffffff' : '#fef9c3';
    ctx.lineWidth = blockFlash > 0 ? 4 : 2.5;
    ctx.beginPath();
    ctx.arc(0, 0, radius * 0.94, 0, Math.PI * 2);
    ctx.stroke();

    ctx.restore();
  }

  /**
   * Draw Link's iconic Hylian Shield (pointed kite shield with silver rim, royal blue face,
   * golden Triforce crest & crimson Loftwing emblem — raised via SPACE to block attacks!).
   */
  function drawHylianShield(ctx, cx, cy, opts) {
    const o = opts || {};
    const radius = o.radius || 34;
    const time = o.time || 0;
    const blockFlash = o.blockFlash || 0;
    const w = radius * 0.92;
    const h = radius * 1.18;

    ctx.save();
    ctx.translate(Math.round(cx), Math.round(cy));

    // Sacred Hylian cyan-gold guard aura
    const auraR = radius * 1.65 + Math.sin(time * 12) * 3;
    const aura = ctx.createRadialGradient(0, 0, radius * 0.25, 0, 0, auraR);
    aura.addColorStop(0, blockFlash > 0 ? 'rgba(255, 255, 255, 0.92)' : 'rgba(56, 189, 248, 0.55)');
    aura.addColorStop(0.55, blockFlash > 0 ? 'rgba(250, 204, 21, 0.65)' : 'rgba(37, 99, 235, 0.30)');
    aura.addColorStop(1, 'rgba(37, 99, 235, 0)');
    ctx.fillStyle = aura;
    ctx.beginPath();
    ctx.arc(0, 0, auraR, 0, Math.PI * 2);
    ctx.fill();

    // Iconic kite-shaped Hylian Shield silhouette (silver steel border + royal blue face)
    const shieldPath = (scale) => {
      const sw = w * scale;
      const sh = h * scale;
      ctx.beginPath();
      ctx.moveTo(0, -sh);
      ctx.lineTo(sw, -sh * 0.72);
      ctx.lineTo(sw * 0.88, sh * 0.22);
      ctx.lineTo(0, sh);
      ctx.lineTo(-sw * 0.88, sh * 0.22);
      ctx.lineTo(-sw, -sh * 0.72);
      ctx.closePath();
    };

    // Silver outer steel rim
    shieldPath(1.0);
    ctx.fillStyle = blockFlash > 0 ? '#ffffff' : '#cbd5e1';
    ctx.fill();
    ctx.strokeStyle = '#0f172a';
    ctx.lineWidth = 2.5;
    ctx.stroke();

    // Royal Hylian blue inner shield field
    shieldPath(0.82);
    ctx.fillStyle = blockFlash > 0 ? '#38bdf8' : '#1d4ed8';
    ctx.fill();
    ctx.strokeStyle = '#e2e8f0';
    ctx.lineWidth = 1.5;
    ctx.stroke();

    // Golden 3-triangle Triforce crest at the top of the shield!
    const drawMiniTri = (tx, ty, sz) => {
      ctx.fillStyle = '#facc15';
      ctx.beginPath();
      ctx.moveTo(tx, ty - sz);
      ctx.lineTo(tx - sz, ty + sz * 0.75);
      ctx.lineTo(tx + sz, ty + sz * 0.75);
      ctx.closePath();
      ctx.fill();
    };
    drawMiniTri(0, -h * 0.42, radius * 0.16);
    drawMiniTri(-radius * 0.17, -h * 0.19, radius * 0.16);
    drawMiniTri(radius * 0.17, -h * 0.19, radius * 0.16);

    // Crimson winged Loftwing emblem beneath the Triforce!
    ctx.fillStyle = '#dc2626';
    ctx.beginPath();
    ctx.moveTo(0, h * 0.05);
    ctx.lineTo(w * 0.56, h * 0.16);
    ctx.lineTo(w * 0.28, h * 0.36);
    ctx.lineTo(0, h * 0.58);
    ctx.lineTo(-w * 0.28, h * 0.36);
    ctx.lineTo(-w * 0.56, h * 0.16);
    ctx.closePath();
    ctx.fill();

    // Tiny golden lower-tip accent triangle
    drawMiniTri(0, h * 0.70, radius * 0.12);

    ctx.restore();
  }

  TG.Game.Sprites = {
    drawHero,
    drawAlien,
    drawStretchyArm,
    drawStarShape,
    drawStarGunPunch,
    drawStormClouds,
    drawLightningBolt,
    drawLegendarySword,
    drawLegendaryShield,
    drawHylianShield,
    drawVolcanoRock,
    drawStoneDoorway,
    drawTreasureChest
  };
})(window);
