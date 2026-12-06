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
    const silhouette = Boolean(o.silhouette);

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
      ctx.shadowColor = charId === 'luffy_g5' ? 'rgba(168, 85, 247, 0.75)' : 'rgba(250, 204, 21, 0.55)';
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
      _drawHeroBody(ctx, charId, 0, 6 * u, u, 'hurt', time, punchHand);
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

    _drawHeroBody(ctx, charId, 0, bobY, u, pose, time, punchHand, hideFrontArm, hideFrontLeg);
    ctx.restore();
  }

  /**
   * Internal pixel-art builder for each hero costume.
   */
  function _drawHeroBody(ctx, charId, ox, oy, u, pose, time, punchHand, hideFrontArm, hideFrontLeg) {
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

      // Blue denim shorts with white fuzzy cuffs + shins + sandals (hide front leg when stretching kick!)
      px(ctx, ox, oy, u, -4.4 - stride * 0.8, leftLegY, 3.4, 2.4, '#2563eb');
      px(ctx, ox, oy, u, -4.4 - stride * 0.8, leftLegY + 2.2, 3.4, 0.8, '#f8fafc');
      px(ctx, ox, oy, u, -3.8 - stride * 0.8, leftLegY + 3, 2.2, 1.3, '#f1c27d');
      px(ctx, ox, oy, u, -4.4 - stride * 0.8, leftLegY + 4.1, 3.6, 1, '#92400e');
      px(ctx, ox, oy, u, 1 + stride * 0.8, rightLegY, 3.4, 2.4, '#3b82f6');
      px(ctx, ox, oy, u, 1 + stride * 0.8, rightLegY + 2.2, 3.4, 0.8, '#f8fafc');
      if (!hideFrontLeg) {
        if (isKick) {
          px(ctx, ox, oy, u, 4.2, -7.2, 12.0, 2.2, '#f1c27d');
          px(ctx, ox, oy, u, 15.6, -7.8, 3.6, 3.4, '#92400e');
        } else {
          px(ctx, ox, oy, u, 1.6 + stride * 0.8, rightLegY + 3, 2.2, 1.3, '#f1c27d');
          px(ctx, ox, oy, u, 1.1 + stride * 0.8, rightLegY + 4.1, 3.6, 1, '#92400e');
        }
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

      // White shorts + bare shins + sandals (hide front leg when stretching Gear 5 kick!)
      px(ctx, ox, oy, u, -4.4 - stride * 0.8, leftLegY, 3.4, 2.8, '#f8fafc');
      px(ctx, ox, oy, u, -3.8 - stride * 0.8, leftLegY + 2.8, 2.2, 1.4, '#f1c27d');
      px(ctx, ox, oy, u, -4.4 - stride * 0.8, leftLegY + 4.1, 3.6, 1, '#92400e');
      px(ctx, ox, oy, u, 1 + stride * 0.8, rightLegY, 3.4, 2.8, '#e2e8f0');
      if (!hideFrontLeg) {
        if (isKick) {
          px(ctx, ox, oy, u, 4.2, -7.2, 12.4, 2.4, '#f8fafc');
          px(ctx, ox, oy, u, 16.0, -8.2, 4.0, 4.2, '#ffffff');
        } else {
          px(ctx, ox, oy, u, 1.6 + stride * 0.8, rightLegY + 2.8, 2.2, 1.4, '#f1c27d');
          px(ctx, ox, oy, u, 1.1 + stride * 0.8, rightLegY + 4.1, 3.6, 1, '#92400e');
        }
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
    const whipCurve = typeof o.whipCurve === 'number' ? o.whipCurve : -68;

    const styles = {
      luffy:    { outline: '#7c2d12', arm: '#f1c27d', fistOut: '#9a3412', fist: isKick ? '#92400e' : '#f1c27d', hi: isKick ? '#f1c27d' : '#fef08a', trail: 'rgba(254, 240, 138, 0.72)', thick: 9,  fistSize: isGrab ? 18 : 22 },
      luffy_g5: { outline: '#7e22ce', arm: '#f8fafc', fistOut: '#a855f7', fist: isKick ? '#e2e8f0' : '#ffffff', hi: '#e9d5ff', trail: 'rgba(216, 180, 254, 0.8)', thick: 12, fistSize: isGrab ? 22 : 30 }
    };
    const st = styles[variant] || styles.luffy;
    const thick = o.thickness || st.thick;

    ctx.save();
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

  TG.Game.Sprites = {
    drawHero,
    drawAlien,
    drawStretchyArm,
    drawVolcanoRock,
    drawStoneDoorway,
    drawTreasureChest
  };
})(window);
