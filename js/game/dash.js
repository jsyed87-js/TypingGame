'use strict';

/**
 * @fileoverview Game 5: Geometry Dash (Ultra & Godly Only — 1 Epic Level Each!)
 * - Hero walks through a swirling neon Geometry Portal at the start and transforms
 *   into a unique hero-themed 16-bit Geometry Dash Cube!
 * - Real Geometry Dash scrolling physics & exact jump timing:
 *   - Type the exact next character in the sentence => Cube JUMPS with a 90° flip!
 *   - Type the WRONG letter => Cube does NOT jump and nothing happens!
 *   - Hit a spike, sawblade, or the front side of a block => 1-Hit Cube Shatter KO!
 * - GODLY MODE (Luffy skin ONLY):
 *   - Right after typing the first word + space, BLACK NIKA PAUSES THE GAME!
 *   - Giant Black Nika rises in the background with crimson Haki lightning, resumes the game,
 *     and messes with the terrain (warping ground waves, glitching blocks & crimson chaos)
 *     while looming in the background!
 *   - Reward for beating Godly: Unlocks playable BLACK NIKA!
 */
(function (global) {
  const TG = global.TypingGame;
  const { assertOneOf } = TG.Core.Contracts;

  const MAX_LEVEL = 1;
  const GROUND_Y = 404;
  const SCREEN_CUBE_X = 250;
  const CUBE_SIZE = 44;
  const GRAVITY = 2700;
  const JUMP_VEL = -760;
  const JUMP_BUFFER_SEC = 0.18;

  const OBSTACLE_KINDS = ['spike', 'block', 'double_spike', 'saw', 'block_spike'];
  const GODLY_OBSTACLE_KINDS = ['spike', 'block', 'saw', 'spike', 'block', 'double_spike'];

  const PALETTE_ULTRA = {
    name: 'ULTRA NEON',
    bgTop: '#081236',
    bgBot: '#1d1154',
    grid: 'rgba(56, 189, 248, 0.18)',
    floor: '#0d1847',
    line: '#38bdf8',
    accent: '#e879f9',
    spike: '#f43f5e',
    blockFill: '#1e1b4b',
    blockBorder: '#38bdf8'
  };

  const PALETTE_NIKA = {
    name: 'BLACK NIKA CHAOS',
    bgTop: '#070208',
    bgBot: '#2e050d',
    grid: 'rgba(239, 68, 68, 0.22)',
    floor: '#140409',
    line: '#ef4444',
    accent: '#f8fafc',
    spike: '#dc2626',
    blockFill: '#09090b',
    blockBorder: '#ef4444'
  };

  /**
   * Draw a swirling vertical Geometry Dash transformation or victory portal.
   */
  function drawNeonPortal(ctx, x, y, opts) {
    const o = opts || {};
    const time = o.time || 0;
    const h = o.height || 132;
    const w = o.width || 46;
    const outerColor = o.outerColor || '#38bdf8';
    const innerColor = o.innerColor || '#f0abfc';

    ctx.save();
    ctx.translate(Math.round(x), Math.round(y));

    const aura = ctx.createRadialGradient(0, 0, 8, 0, 0, h * 0.72);
    aura.addColorStop(0, 'rgba(255, 255, 255, 0.55)');
    aura.addColorStop(0.45, outerColor);
    aura.addColorStop(1, 'rgba(56, 189, 248, 0)');
    ctx.globalAlpha = 0.45 + Math.sin(time * 8) * 0.12;
    ctx.fillStyle = aura;
    ctx.beginPath();
    ctx.ellipse(0, 0, w * 1.45, h * 0.75, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.globalAlpha = 1;

    ctx.fillStyle = '#0f172a';
    ctx.beginPath();
    ctx.ellipse(0, 0, w * 0.56, h * 0.52, 0, 0, Math.PI * 2);
    ctx.fill();

    ctx.strokeStyle = outerColor;
    ctx.lineWidth = 6;
    ctx.beginPath();
    ctx.ellipse(0, 0, w * 0.5, h * 0.48, 0, 0, Math.PI * 2);
    ctx.stroke();

    ctx.strokeStyle = innerColor;
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.ellipse(0, 0, w * 0.34, h * 0.36, 0, 0, Math.PI * 2);
    ctx.stroke();

    for (let i = 0; i < 6; i++) {
      const a = time * 4.5 + (i * Math.PI * 2) / 6;
      const sx = Math.cos(a) * (w * 0.54);
      const sy = Math.sin(a) * (h * 0.48);
      ctx.fillStyle = i % 2 === 0 ? '#ffffff' : '#fde047';
      ctx.fillRect(Math.round(sx - 3), Math.round(sy - 3), 6, 6);
    }

    ctx.restore();
  }

  /**
   * Draw each hero's unique, custom-designed 16-bit Geometry Dash Cube!
   */
  function drawHeroCube(ctx, charId, cx, cy, opts) {
    const o = opts || {};
    const size = o.size || CUBE_SIZE;
    const rot = o.rot || 0;
    const time = o.time || 0;
    const half = Math.round(size / 2);
    const u = size / 16;

    const p = (gx, gy, gw, gh, color) => {
      ctx.fillStyle = color;
      ctx.fillRect(
        Math.round(-half + gx * u),
        Math.round(-half + gy * u),
        Math.max(1, Math.round(gw * u)),
        Math.max(1, Math.round(gh * u))
      );
    };

    ctx.save();
    ctx.translate(Math.round(cx), Math.round(cy));
    ctx.rotate(rot);

    if (charId === 'sir_harrington') {
      p(0, 0, 16, 16, '#1e293b');
      p(1, 1, 14, 14, '#cbd5e1');
      p(2, 2, 12, 12, '#94a3b8');
      p(2, 2, 12, 3, '#f8fafc');
      p(4, 0, 8, 2.2, '#e63946');
      p(2.5, 6, 11, 3.6, '#0f172a');
      p(3.5, 6.8, 3.8, 2.0, '#38bdf8');
      p(8.7, 6.8, 3.8, 2.0, '#38bdf8');
      p(3, 11.5, 10, 2, '#475569');
      p(5, 12, 6, 1, '#facc15');
    } else if (charId === 'ninja') {
      p(0, 0, 16, 16, '#020617');
      p(1, 1, 14, 14, '#1e293b');
      p(2, 2, 12, 12, '#0f172a');
      p(1, 2.5, 14, 2.6, '#ff4d6d');
      p(5.5, 2.8, 5, 2, '#cbd5e1');
      p(2.5, 6, 11, 4.4, '#fed7aa');
      p(3.6, 7.2, 3.2, 2.2, '#0f172a');
      p(9.2, 7.2, 3.2, 2.2, '#0f172a');
      p(4.6, 7.6, 1.5, 1.4, '#2ec4b6');
      p(10.2, 7.6, 1.5, 1.4, '#2ec4b6');
      p(2, 11, 12, 3.5, '#334155');
      p(3.5, 12.2, 9, 1.2, '#2ec4b6');
    } else if (charId === 'luffy') {
      p(0, 0, 16, 16, '#7c2d12');
      p(1, 1, 14, 14, '#f1c27d');
      p(1, 1, 14, 3.2, '#facc15');
      p(1, 4.0, 14, 1.7, '#dc2626');
      p(3.2, 6.8, 2.8, 2.8, '#0f172a');
      p(10.0, 6.8, 2.8, 2.8, '#0f172a');
      p(4.2, 7.2, 1.1, 1.1, '#ffffff');
      p(11.0, 7.2, 1.1, 1.1, '#ffffff');
      p(3.6, 11.0, 8.8, 2.6, '#ffffff');
      p(3.6, 10.6, 8.8, 0.7, '#7c2d12');
      p(1, 13.8, 14, 1.4, '#ef4444');
    } else if (charId === 'luffy_g5') {
      const glow = 0.35 + Math.sin(time * 9) * 0.14;
      ctx.fillStyle = 'rgba(216, 180, 254, ' + glow.toFixed(2) + ')';
      ctx.fillRect(-half - 5, -half - 5, size + 10, size + 10);
      p(0, 0, 16, 16, '#a855f7');
      p(1, 1, 14, 14, '#ffffff');
      p(2, 2, 12, 12, '#f8fafc');
      p(2, 1, 3, 2.2, '#e9d5ff');
      p(6.5, 1, 3, 2.8, '#e9d5ff');
      p(11, 1, 3, 2.2, '#e9d5ff');
      p(3.0, 5.8, 3.2, 3.2, '#e11d48');
      p(9.8, 5.8, 3.2, 3.2, '#e11d48');
      p(4.0, 6.4, 1.3, 1.4, '#ffffff');
      p(10.8, 6.4, 1.3, 1.4, '#ffffff');
      p(3.0, 10.5, 10.0, 3.0, '#1e1b4b');
      p(3.8, 11.1, 8.4, 1.8, '#ffffff');
      p(1, 1, 1.6, 1.6, '#fde047');
      p(13.4, 1, 1.6, 1.6, '#fde047');
    } else if (charId === 'black_nika') {
      // BLACK NIKA CUBE: black fur, white hair covering eyes, sharp white fangs & crimson shadow aura!
      const glow = 0.35 + Math.sin(time * 10) * 0.14;
      ctx.fillStyle = 'rgba(239, 68, 68, ' + glow.toFixed(2) + ')';
      ctx.fillRect(-half - 5, -half - 5, size + 10, size + 10);
      p(0, 0, 16, 16, '#dc2626');
      p(1, 1, 14, 14, '#09090b');
      p(2, 2, 12, 12, '#18181b');
      // Thick white hair bangs covering the top half / eyes!
      p(1, 1, 14, 5.2, '#f8fafc');
      p(2, 5.8, 3.2, 2.6, '#e2e8f0');
      p(6.4, 5.8, 3.4, 3.2, '#ffffff');
      p(10.8, 5.8, 3.2, 2.6, '#e2e8f0');
      // Eerie crimson glint under white hair!
      p(4.2, 7.6, 1.8, 1.0, '#ef4444');
      p(10.2, 7.6, 1.8, 1.0, '#ef4444');
      // Wide grinning mouth with SHARP WHITE FANGS!
      p(3.0, 10.4, 10.0, 3.4, '#7f1d1d');
      p(3.6, 10.4, 1.6, 2.2, '#ffffff');
      p(7.2, 10.4, 1.6, 1.4, '#ffffff');
      p(10.8, 10.4, 1.6, 2.2, '#ffffff');
      p(5.4, 12.4, 1.4, 1.4, '#ffffff');
      p(9.2, 12.4, 1.4, 1.4, '#ffffff');
    } else if (charId === 'zoro') {
      // RORONOA ZORO CUBE: moss-green spiky hair, eye scar, green haramaki trim & gold earrings!
      p(0, 0, 16, 16, '#052e16');
      p(1, 1, 14, 14, '#f1c27d');
      p(1, 1, 14, 4.2, '#16a34a');
      p(2, 1, 3, 2.0, '#22c55e');
      p(7, 1, 4, 2.4, '#22c55e');
      // Scarred left eye + sharp fierce right eye
      p(3.2, 7.6, 3.2, 1.1, '#0f172a');
      p(4.4, 5.6, 1.0, 4.8, '#991b1b');
      p(9.8, 6.8, 3.0, 2.6, '#0f172a');
      p(11.0, 7.2, 1.1, 1.1, '#ffffff');
      // Grin + green haramaki bottom stripe + gold earring accents
      p(4.4, 11.2, 7.2, 1.4, '#7c2d12');
      p(1, 13.4, 14, 1.8, '#4ade80');
      p(1, 9.6, 1.2, 2.6, '#facc15');
    } else if (charId === 'sanji') {
      // SANJI CUBE: blonde swept bangs covering left eye, black suit & gold tie + fiery trim!
      p(0, 0, 16, 16, '#020617');
      p(1, 1, 14, 14, '#fde2c4');
      // Swept blonde hair top + bang covering left eye
      p(1, 1, 14, 4.0, '#facc15');
      p(1, 4.6, 7.2, 5.2, '#eab308');
      p(2.2, 1.4, 10.0, 1.6, '#fef08a');
      // Sharp visible right eye + smirk
      p(9.8, 6.8, 2.8, 2.4, '#0f172a');
      p(10.8, 7.2, 1.0, 1.0, '#ffffff');
      p(7.6, 10.8, 4.2, 1.1, '#7c2d12');
      // Black suit collar + blue tie + Diable Jambe flame rim
      p(1, 12.8, 14, 2.4, '#0f172a');
      p(6.4, 12.8, 3.2, 2.4, '#f8fafc');
      p(7.4, 12.8, 1.2, 2.4, '#2563eb');
      p(13.8, 12.8, 1.4, 2.4, '#f97316');
    } else if (charId === 'chopper') {
      // CHOPPER CUBE: bright pink hat with white X cross, antlers, tan fur & iconic BLUE NOSE!
      p(0, 0, 16, 16, '#831843');
      p(1, 1, 14, 14, '#d97706');
      // Pink pirate hat top + white X cross
      p(1, 1, 14, 5.4, '#ec4899');
      p(1, 5.4, 14, 1.2, '#db2777');
      p(6.4, 1.8, 1.1, 1.1, '#ffffff');
      p(8.5, 1.8, 1.1, 1.1, '#ffffff');
      p(7.4, 2.8, 1.2, 1.2, '#ffffff');
      p(6.4, 3.8, 1.1, 1.1, '#ffffff');
      p(8.5, 3.8, 1.1, 1.1, '#ffffff');
      // Cute corner antlers
      p(1, 1, 2.2, 2.4, '#78350f');
      p(12.8, 1, 2.2, 2.4, '#78350f');
      // Big bright eyes + muzzle + ICONIC BLUE NOSE!
      p(3.2, 7.8, 2.8, 2.8, '#0f172a');
      p(10.0, 7.8, 2.8, 2.8, '#0f172a');
      p(4.0, 8.2, 1.1, 1.1, '#ffffff');
      p(10.8, 8.2, 1.1, 1.1, '#ffffff');
      p(4.4, 11.0, 7.2, 3.4, '#fde68a');
      p(6.6, 10.6, 2.8, 2.0, '#2563eb');
      p(7.4, 10.9, 1.0, 0.7, '#93c5fd');
      p(5.6, 13.0, 4.8, 1.0, '#7c2d12');
    } else if (charId === 'cody') {
      // COMMANDER CODY CUBE: White Phase II Clone Helmet with 212th Orange Visor & Black T-Visor!
      p(0, 0, 16, 16, '#334155');
      p(1, 1, 14, 14, '#f8fafc');
      p(1, 1, 14, 2.4, '#f97316'); // 212th orange crown stripe
      p(1, 4.0, 14, 2.0, '#fb923c'); // Iconic orange sun visor
      // Classic Clone black T-visor
      p(2.4, 6.2, 11.2, 2.4, '#0f172a');
      p(6.8, 6.2, 2.4, 6.6, '#0f172a');
      // Orange cheek markings & respirator chin
      p(1.4, 10.6, 3.2, 2.2, '#f97316');
      p(11.4, 10.6, 3.2, 2.2, '#f97316');
      p(5.2, 13.0, 5.6, 1.8, '#475569');
    } else if (charId === 'ronaldo') {
      // RONALDO CUBE: Styled dark hair, crimson & green #7 jersey trim & gold accent!
      p(0, 0, 16, 16, '#7f1d1d');
      p(1, 1, 14, 14, '#e0ac69');
      p(1, 1, 14, 3.8, '#292524');
      p(3, 1, 10, 1.4, '#44403c');
      // Determined eyes + superstar grin
      p(3.4, 6.4, 2.6, 2.6, '#0f172a');
      p(10.0, 6.4, 2.6, 2.6, '#0f172a');
      p(4.2, 6.9, 1.0, 1.0, '#ffffff');
      p(10.8, 6.9, 1.0, 1.0, '#ffffff');
      p(4.4, 10.2, 7.2, 1.8, '#ffffff');
      // Crimson & green #7 jersey strip at bottom
      p(1, 12.6, 14, 2.4, '#dc2626');
      p(1, 13.8, 14, 1.2, '#166534');
      p(6.6, 12.6, 2.8, 1.2, '#facc15');
    } else if (charId === 'link') {
      // LINK CUBE: Green Hero cap, golden-blonde bangs, sharp blue eyes & golden Triforce!
      p(0, 0, 16, 16, '#14532d');
      p(1, 1, 14, 14, '#fde2c4');
      p(1, 1, 14, 3.6, '#16a34a'); // Hero cap top
      p(1, 4.2, 14, 2.2, '#facc15'); // Golden blonde bangs
      p(1, 5.8, 2.4, 3.2, '#eab308');
      p(12.6, 5.8, 2.4, 3.2, '#eab308');
      // Bright blue Hero eyes
      p(3.6, 7.2, 2.8, 2.8, '#0f172a');
      p(9.6, 7.2, 2.8, 2.8, '#0f172a');
      p(4.2, 7.6, 1.6, 1.8, '#2563eb');
      p(10.2, 7.6, 1.6, 1.8, '#2563eb');
      p(4.8, 7.8, 0.7, 0.7, '#ffffff');
      p(10.8, 7.8, 0.7, 0.7, '#ffffff');
      // Green tunic collar & golden Triforce emblem
      p(1, 12.2, 14, 2.8, '#16a34a');
      p(6.8, 12.4, 2.4, 1.2, '#facc15');
      p(5.8, 13.6, 4.4, 1.2, '#facc15');
    } else if (charId === 'lil_timmy') {
      // LIL TIMMY CUBE: Colorful propeller cap (with spinning propeller on top!) & oversized glasses!
      const spinW = 2.0 + Math.abs(Math.sin(time * 24)) * 4.5;
      p(8 - spinW, -1.6, spinW * 2, 1.2, '#facc15');
      p(7.2, -0.8, 1.6, 1.4, '#e2e8f0');
      p(0, 0, 16, 16, '#1d4ed8');
      p(1, 1, 14, 14, '#fde2c4');
      // Colorful 3-panel propeller cap top
      p(1, 1, 4.8, 3.6, '#ef4444');
      p(5.8, 1, 4.4, 3.6, '#facc15');
      p(10.2, 1, 4.8, 3.6, '#22c55e');
      p(1, 4.2, 14, 1.2, '#2563eb');
      // Oversized round glasses
      p(2.2, 6.2, 5.2, 4.4, '#0f172a');
      p(8.6, 6.2, 5.2, 4.4, '#0f172a');
      p(7.2, 7.6, 1.6, 1.2, '#0f172a');
      p(3.0, 7.0, 3.6, 2.8, '#e0f2fe');
      p(9.4, 7.0, 3.6, 2.8, '#e0f2fe');
      p(4.2, 7.6, 1.6, 1.8, '#0f172a');
      p(10.6, 7.6, 1.6, 1.8, '#0f172a');
      // Big goofy toothy grin!
      p(4.4, 11.6, 7.2, 2.4, '#ffffff');
      p(4.4, 11.6, 7.2, 0.7, '#7c2d12');
    } else if (charId === 'omega_overlord') {
      // OMEGA OVERLORD CUBE: Obsidian armored boss core, cyan/violet energy bands & glowing crimson eye!
      p(0, 0, 16, 16, '#0f172a');
      p(1, 1, 14, 14, '#1e293b');
      p(1, 1, 14, 1.8, '#38bdf8');
      p(1, 13.2, 14, 1.8, '#8b5cf6');
      p(1, 6.6, 14, 2.8, '#7c3aed');
      // Glowing crimson cyclops boss visor eye!
      p(3.2, 4.6, 9.6, 6.8, '#020617');
      p(3.2, 4.2, 9.6, 0.8, '#38bdf8');
      p(3.2, 11.0, 9.6, 0.8, '#38bdf8');
      p(5.8, 5.8, 4.4, 4.4, '#e11d48');
      p(6.8, 6.6, 2.4, 2.4, '#fb7185');
      p(7.2, 6.8, 1.2, 1.2, '#ffffff');
    } else if (charId === 'dr_doom') {
      // DOCTOR DOOM CUBE: Emerald green hood border, gleaming silver iron Doom mask, green eyes & grill!
      p(0, 0, 16, 16, '#14532d');
      p(1, 1, 14, 14, '#16a34a');
      p(2.6, 2.6, 10.8, 11.4, '#0f172a');
      p(3.2, 3.2, 9.6, 10.2, '#cbd5e1');
      p(3.2, 3.2, 9.6, 2.0, '#f8fafc');
      // Glowing emerald eyes inside armored eye slits
      p(4.2, 6.2, 3.2, 2.0, '#0f172a');
      p(8.6, 6.2, 3.2, 2.0, '#0f172a');
      p(5.0, 6.6, 1.6, 1.2, '#4ade80');
      p(9.4, 6.6, 1.6, 1.2, '#4ade80');
      // Riveted iron jaw-grill bars
      p(4.6, 10.2, 6.8, 2.2, '#475569');
      p(5.4, 10.5, 1.0, 1.6, '#0f172a');
      p(7.5, 10.5, 1.0, 1.6, '#0f172a');
      p(9.6, 10.5, 1.0, 1.6, '#0f172a');
    } else if (charId === 'custom') {
      const cfg = TG.Game.Characters.getCustomHeroConfig();
      p(0, 0, 16, 16, '#0f172a');
      p(1, 1, 14, 14, cfg.gloveColor);
      p(2.2, 2.2, 11.6, 11.6, cfg.outfitColor);
      if (cfg.headgear === 'crown') {
        p(2.2, 1.6, 2.6, 2.6, cfg.hairColor);
        p(6.7, 1.0, 2.6, 3.2, cfg.hairColor);
        p(11.2, 1.6, 2.6, 2.6, cfg.hairColor);
      } else {
        p(2.2, 2.2, 11.6, 2.6, cfg.hairColor);
      }
      p(3.2, 5.4, 9.6, 6.2, cfg.skinColor);
      if (cfg.accessory === 'visor') {
        p(3.2, 6.2, 9.6, 3.0, '#0f172a');
        p(3.8, 6.8, 8.4, 1.8, cfg.gloveColor);
        p(4.4, 7.1, 3.2, 0.7, '#ffffff');
      } else {
        p(4.2, 6.6, 2.6, 2.6, '#0f172a');
        p(9.2, 6.6, 2.6, 2.6, '#0f172a');
        p(4.7, 7.1, 1.6, 1.6, cfg.eyeColor);
        p(9.7, 7.1, 1.6, 1.6, cfg.eyeColor);
      }
      p(5.2, 10.2, 5.6, 1.1, '#7c2d12');
    } else {
      p(0, 0, 16, 16, '#0284c7');
      p(1, 1, 14, 14, '#00bbf9');
      p(2, 2, 12, 12, '#38bdf8');
      p(2, 1.5, 12, 2.8, '#1e293b');
      p(3.0, 5.8, 3.2, 3.2, '#0f172a');
      p(9.8, 5.8, 3.2, 3.2, '#0f172a');
      p(3.7, 6.4, 1.8, 1.8, '#ffbe0b');
      p(10.5, 6.4, 1.8, 1.8, '#ffbe0b');
      p(3.6, 10.8, 8.8, 2.4, '#0f172a');
      p(4.4, 11.4, 7.2, 1.2, '#fef08a');
    }

    ctx.restore();
  }

  /**
   * Draw GIANT BLACK NIKA looming in the background of Godly Mode!
   * Full manga design: black fur, X-scar on chest, floating cloud scarf, tail,
   * wild white hair covering eyes, sharp white fangs & crackling crimson Haki lightning!
   */
  function drawBackgroundBlackNika(ctx, cx, baseY, time, intensity) {
    ctx.save();
    ctx.globalAlpha = TG.Util.clamp(intensity, 0, 1);

    // Massive crimson shadow halo behind Black Nika
    const halo = ctx.createRadialGradient(cx, baseY - 140, 24, cx, baseY - 140, 240);
    halo.addColorStop(0, 'rgba(220, 38, 38, 0.55)');
    halo.addColorStop(0.55, 'rgba(127, 29, 29, 0.28)');
    halo.addColorStop(1, 'rgba(0, 0, 0, 0)');
    ctx.fillStyle = halo;
    ctx.beginPath();
    ctx.arc(cx, baseY - 140, 240, 0, Math.PI * 2);
    ctx.fill();

    // Crackling crimson-black Conqueror's Haki lightning bolts radiating outward!
    for (let b = 0; b < 4; b++) {
      const ang = -Math.PI * 0.85 + b * 0.56 + Math.sin(time * 9 + b) * 0.08;
      ctx.strokeStyle = b % 2 === 0 ? '#ef4444' : '#f8fafc';
      ctx.lineWidth = 3;
      ctx.beginPath();
      let lx = cx + Math.cos(ang) * 70;
      let ly = baseY - 150 + Math.sin(ang) * 70;
      ctx.moveTo(lx, ly);
      for (let s = 1; s <= 4; s++) {
        lx += Math.cos(ang) * 44 + (s % 2 === 0 ? 16 : -16);
        ly += Math.sin(ang) * 44 + (s % 2 === 0 ? -12 : 12);
        ctx.lineTo(lx, ly);
      }
      ctx.stroke();
    }

    // Draw giant towering Black Nika sprite hovering ominously!
    const swayY = Math.sin(time * 3.8) * 10;
    TG.Game.Sprites.drawHero(ctx, 'black_nika', cx, baseY + swayY, {
      scale: 11.2,
      pose: 'victory',
      time,
      facing: -1
    });

    ctx.restore();
  }

  class GeometryDashGame {
    /**
     * @param {Object} opts
     * @param {'easy'|'ultra'|'godly'} opts.difficulty
     * @param {string} opts.characterId
     * @param {boolean} [opts.reducedMotion=false]
     * @param {Function} [opts.onFinish]
     * @param {Function} [opts.rng]
     */
    constructor(opts) {
      assertOneOf(opts.difficulty, ['easy', 'ultra', 'godly'], 'dash difficulty');
      this.gameId = 'dash';
      this.difficulty = opts.difficulty;
      // Godly mode is Luffy-only!
      this.characterId = this.difficulty === 'godly' ? 'luffy' : (opts.characterId || 'sir_harrington');
      this.reducedMotion = Boolean(opts.reducedMotion);
      this.onFinish = typeof opts.onFinish === 'function' ? opts.onFinish : null;
      this._rng = opts.rng || Math.random;

      this.maxLevel = MAX_LEVEL;
      this.level = 1;
      this.words = TG.Game.WordBank.generateRunWords(1, this.difficulty, this._rng, 'dash');
      this.word = this.words[0];
      this.charIndex = 0;
      this.metrics = new TG.Game.TypingMetrics();

      // Index right after first word + space (for Godly mode Black Nika pause trigger!)
      const firstSpace = this.word.indexOf(' ');
      this.firstWordSpaceEnd = firstSpace >= 0 ? firstSpace + 1 : Math.min(5, this.word.length);

      this.time = 0;
      /**
       * State machine:
       * - 'portal_intro': Hero walks into neon portal & transforms into Hero Cube
       * - 'dashing': Real-physics Geometry Dash scrolling & exact jump timing
       * - 'nika_pause': GODLY MODE ONLY — Black Nika freezes the game after word 1 + space!
       * - 'portal_victory': Cube flies through 100% Finish Portal!
       * - 'cube_shatter_ko': 1-hit shatter explosion -> KO!
       * - 'ko': KO finished & reported
       * - 'victory': Level conquered & reported (unlocks Black Nika in Godly!)
       */
      this.phase = 'portal_intro';
      this.transformedToCube = false;
      this._introT = 0;
      this.runStarted = false;

      // Real Geometry Dash horizontal & vertical physics
      // (Easy is gentle; Godly is tuned fairer so beating Black Nika's paragraph feels exciting & achievable!)
      this.worldX = 0;
      this.runSpeed = this.difficulty === 'godly' ? 255 : (this.difficulty === 'easy' ? 235 : 300);
      this.cubeY = GROUND_Y - CUBE_SIZE / 2;
      this.cubeVy = 0;
      this.grounded = true;
      this.cubeRot = 0;
      this._jumpBuffer = 0;

      // Godly Mode Black Nika Takeover state
      this.nikaTriggered = false;
      this.nikaActive = false;
      this._nikaPauseTimer = 0;
      this._nikaReveal = 0;
      this._terrainChaosTime = 0;
      this._nikaTauntText = '';
      this._nikaTauntTimer = 0;
      this._nikaMilestone = 0;

      // Build mathematically synced real Geometry Dash obstacle course!
      this._obstacles = [];
      this._buildCourse();
      this.finishWorldX = this._obstacles.length > 0
        ? this._obstacles[this._obstacles.length - 1].x + 310
        : 2400;

      this._trail = [];
      this._particles = [];
      this._floatTexts = [];
      this._shakeTimer = 0;
      this._transitionTimer = 0;
      this._finishReported = false;
    }

    _buildCourse() {
      this._obstacles = [];
      const isEasy = this.difficulty === 'easy';
      const isGodly = this.difficulty === 'godly';
      // Easy & Godly give generous breathing room; Ultra packs faster varied obstacles!
      const count = isEasy
        ? Math.max(8, Math.min(20, Math.round(this.word.length * 0.35)))
        : (isGodly
          ? Math.max(12, Math.min(48, Math.round(this.word.length * 0.34)))
          : Math.max(12, Math.min(80, Math.round(this.word.length * 0.48))));
      let cursorX = isEasy ? 640 : (isGodly ? 600 : 520);
      const baseGap = isEasy ? 490 : (isGodly ? 415 : 280);
      const easyKinds = ['spike', 'block', 'spike', 'saw'];

      for (let i = 0; i < count; i++) {
        const kind = isEasy
          ? easyKinds[i % easyKinds.length]
          : (isGodly
            ? GODLY_OBSTACLE_KINDS[i % GODLY_OBSTACLE_KINDS.length]
            : OBSTACLE_KINDS[(i * 3) % OBSTACLE_KINDS.length]);
        this._obstacles.push({
          id: i,
          x: cursorX,
          kind,
          w: kind === 'double_spike' ? 62 : (kind === 'block' ? 58 : (kind === 'block_spike' ? 54 : 38)),
          h: kind === 'block' ? 46 : (kind === 'block_spike' ? 44 : 44),
          chaosPhase: i * 1.15
        });
        cursorX += baseGap + ((i % 3) * (isEasy ? 45 : (isGodly ? 35 : 32)));
      }
    }

    _ensureMoreObstaclesIfNeeded() {
      if (this.charIndex >= this.word.length) return;
      const last = this._obstacles[this._obstacles.length - 1];
      if (!last || this.worldX + 950 > last.x) {
        const nextIdx = this._obstacles.length;
        const isEasy = this.difficulty === 'easy';
        const isGodly = this.difficulty === 'godly';
        const baseGap = isEasy ? 490 : (isGodly ? 415 : 280);
        const kind = isEasy
          ? (nextIdx % 2 === 0 ? 'spike' : 'block')
          : (isGodly
            ? GODLY_OBSTACLE_KINDS[nextIdx % GODLY_OBSTACLE_KINDS.length]
            : OBSTACLE_KINDS[(nextIdx * 3) % OBSTACLE_KINDS.length]);
        const nextX = (last ? last.x : this.worldX + 560) + baseGap;
        this._obstacles.push({
          id: nextIdx,
          x: nextX,
          kind,
          w: kind === 'double_spike' ? 62 : (kind === 'block' ? 58 : 38),
          h: 44,
          chaosPhase: nextIdx * 1.15
        });
        this.finishWorldX = nextX + 310;
      }
    }

    _completePortalTransform() {
      if (this.transformedToCube) return;
      this.transformedToCube = true;
      this.phase = 'dashing';
      const pal = this.nikaActive ? PALETTE_NIKA : PALETTE_ULTRA;
      this._spawnSquareBurst(SCREEN_CUBE_X, GROUND_Y - 36, [pal.line, pal.accent, '#ffffff', '#fde047'], 20);
      this._spawnFloatText('CUBE MODE!', SCREEN_CUBE_X + 20, GROUND_Y - 115, '#fde047');
      TG.Core.audio.playPortalWarp();
    }

    _spawnSquareBurst(screenX, screenY, colors, count) {
      for (let i = 0; i < count; i++) {
        const ang = Math.random() * Math.PI * 2;
        const spd = 85 + Math.random() * 220;
        this._particles.push({
          x: screenX,
          y: screenY,
          vx: Math.cos(ang) * spd,
          vy: Math.sin(ang) * spd - 70,
          life: 0.35 + Math.random() * 0.34,
          maxLife: 0.69,
          color: colors[i % colors.length],
          size: 5 + Math.random() * 7
        });
      }
    }

    _spawnFloatText(text, screenX, screenY, color) {
      this._floatTexts.push({ text, x: screenX, y: screenY, color, life: 0.72, maxLife: 0.72 });
    }

    _executeJump() {
      this.cubeVy = JUMP_VEL;
      this.grounded = false;
      this._jumpBuffer = 0;
      const pal = this.nikaActive ? PALETTE_NIKA : PALETTE_ULTRA;
      this._spawnSquareBurst(SCREEN_CUBE_X - 8, this.cubeY + CUBE_SIZE / 2, [pal.line, '#ffffff'], 6);
      TG.Core.audio.playDashJump(this.charIndex);
    }

    _triggerShatterKO() {
      if (this.phase === 'cube_shatter_ko' || this.phase === 'ko') return;
      const pal = this.nikaActive ? PALETTE_NIKA : PALETTE_ULTRA;
      this.phase = 'cube_shatter_ko';
      this._transitionTimer = 0.76;
      this._shakeTimer = 0.36;
      if (this.nikaActive) {
        this._nikaTauntText = '"HA-HA-HA! NICE TRY, LUFFY!"';
        this._nikaTauntTimer = 1.6;
      }
      this._spawnSquareBurst(SCREEN_CUBE_X, this.cubeY, [pal.line, '#ef4444', '#fde047', '#ffffff'], 28);
      this._spawnFloatText('SHATTERED!', SCREEN_CUBE_X + 16, this.cubeY - 56, '#ef4444');
      TG.Core.audio.playCubeShatter();
    }

    _triggerBlackNikaPause() {
      this.nikaTriggered = true;
      this.phase = 'nika_pause';
      this._nikaPauseTimer = 2.25;
      this._shakeTimer = 0.45;
      this._jumpBuffer = 0;
      this._spawnSquareBurst(SCREEN_CUBE_X + 260, 210, ['#ef4444', '#09090b', '#ffffff', '#dc2626'], 32);
      TG.Core.audio.playBlackNikaLaugh();
    }

    /**
     * Handle a single typed US QWERTY key:
     * - Correct next character => advances sentence & triggers exact Geometry Dash cube jump!
     * - Wrong character => cube does NOT jump and nothing happens!
     * @param {string} ch
     * @returns {{hit: boolean, ignored?: boolean}}
     */
    handleChar(ch) {
      if (this.phase === 'portal_intro') {
        this._completePortalTransform();
      }
      if (this.phase !== 'dashing') {
        return { hit: false, ignored: true };
      }

      const lower = String(ch || '').toLowerCase();
      if (!/^[a-z ]$/.test(lower)) {
        return { hit: false, ignored: true };
      }

      const expected = this.word[this.charIndex];
      if (lower !== expected) {
        // EXACT SANAN RULE: Wrong letter -> cube does NOT jump and NOTHING happens!
        this.metrics.recordWrong();
        return { hit: false };
      }

      // Correct letter! Start scrolling if first letter, advance sentence, and JUMP!
      this.metrics.recordCorrect();
      this.runStarted = true;
      this.charIndex += 1;

      if (this.grounded) {
        this._executeJump();
      } else {
        // Buffer jump cleanly so typing slightly before touchdown leaps the instant you land!
        this._jumpBuffer = JUMP_BUFFER_SEC;
      }

      // GODLY MODE EXCLUSIVE: Right after typing first word + space, BLACK NIKA PAUSES THE GAME!
      if (
        this.difficulty === 'godly' &&
        !this.nikaTriggered &&
        this.charIndex >= this.firstWordSpaceEnd
      ) {
        this._triggerBlackNikaPause();
        return { hit: true, nikaPaused: true };
      }

      // Completed the entire sentence! Pull Finish Portal right ahead for a heroic finish!
      if (this.charIndex >= this.word.length) {
        this.metrics.recordWordComplete();
        this.finishWorldX = Math.min(this.finishWorldX, this.worldX + 220);
        // Clear any remaining obstacles past the finish line so victory is guaranteed!
        this._obstacles = this._obstacles.filter((o) => o.x < this.finishWorldX - 80);
      }

      return { hit: true };
    }

    _reportFinish(victory) {
      if (this._finishReported) return;
      this._finishReported = true;
      if (this.onFinish) {
        const snap = this.metrics.getSnapshot();
        this.onFinish(Object.assign(snap, {
          gameId: this.gameId,
          difficulty: this.difficulty,
          characterId: this.characterId,
          victory: Boolean(victory),
          levelReached: 1,
          maxLevel: MAX_LEVEL
        }));
      }
    }

    /**
     * Get live vertical chaos offset when Black Nika is messing with terrain in Godly mode!
     */
    _getObstacleYShift(obs) {
      if (!this.nikaActive) return 0;
      if (obs.kind === 'block') {
        return Math.round(Math.sin(this._terrainChaosTime * 4.0 + obs.chaosPhase) * 8);
      }
      return Math.round(Math.sin(this._terrainChaosTime * 5.0 + obs.chaosPhase) * 2);
    }

    /**
     * Advance real Geometry Dash physics simulation by rawDt seconds.
     * @param {number} rawDt
     */
    update(rawDt) {
      const dt = Math.min(0.05, Math.max(0, rawDt));
      this.time += dt;

      if (this._shakeTimer > 0) this._shakeTimer = Math.max(0, this._shakeTimer - dt);
      if (this._nikaTauntTimer > 0) this._nikaTauntTimer = Math.max(0, this._nikaTauntTimer - dt);

      for (let i = this._particles.length - 1; i >= 0; i--) {
        const p = this._particles[i];
        p.life -= dt;
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        p.vy += 420 * dt;
        if (p.life <= 0) this._particles.splice(i, 1);
      }

      for (let i = this._floatTexts.length - 1; i >= 0; i--) {
        const ft = this._floatTexts[i];
        ft.life -= dt;
        ft.y -= 42 * dt;
        if (ft.life <= 0) this._floatTexts.splice(i, 1);
      }

      if (this.phase === 'portal_intro') {
        this._introT += dt / 0.85;
        if (this._introT >= 0.75) {
          this._completePortalTransform();
        }
        return;
      }

      // GODLY MODE: Black Nika dramatically freezes gameplay, rises in background, then resumes with twisted terrain!
      if (this.phase === 'nika_pause') {
        this._nikaPauseTimer -= dt;
        this._nikaReveal = TG.Util.clamp(this._nikaReveal + dt * 1.4, 0, 1);
        if (this._nikaPauseTimer <= 0) {
          this.nikaActive = true;
          this.phase = 'dashing';
          this.runSpeed = 270;
          this._nikaTauntText = '"TRY JUMPING NOW, LUFFY! HA-HA-HA!"';
          this._nikaTauntTimer = 2.6;
          // Shift ALL upcoming obstacles together so Luffy gets a clean safe runway
          // without ever stacking two obstacles close together!
          let needsShift = false;
          for (let i = 0; i < this._obstacles.length; i++) {
            if (this._obstacles[i].x > this.worldX - 40 && this._obstacles[i].x < this.worldX + 380) {
              needsShift = true;
              break;
            }
          }
          if (needsShift) {
            for (let i = 0; i < this._obstacles.length; i++) {
              if (this._obstacles[i].x > this.worldX - 40) {
                this._obstacles[i].x += 360;
              }
            }
            this.finishWorldX += 360;
          }
          this._spawnFloatText('TERRAIN CORRUPTED!', SCREEN_CUBE_X + 180, 155, '#ef4444');
        }
        return;
      }

      if (this.phase === 'dashing') {
        if (this.nikaActive) {
          this._terrainChaosTime += dt;
          this._nikaReveal = TG.Util.clamp(this._nikaReveal + dt * 2, 0, 1);
          const pct = this.word.length > 0 ? this.charIndex / this.word.length : 0;
          if (this._nikaMilestone < 1 && pct >= 0.25) {
            this._nikaMilestone = 1;
            this._nikaTauntText = '"KEEP JUMPING, STRAW HAT LUFFY!"';
            this._nikaTauntTimer = 2.8;
          } else if (this._nikaMilestone < 2 && pct >= 0.5) {
            this._nikaMilestone = 2;
            this._nikaTauntText = '"NOT BAD, LUFFY! LET\'S WARP IT MORE!"';
            this._nikaTauntTimer = 2.8;
          } else if (this._nikaMilestone < 3 && pct >= 0.75) {
            this._nikaMilestone = 3;
            this._nikaTauntText = '"NO WAY, LUFFY! YOU\'RE ALMOST THERE?!"';
            this._nikaTauntTimer = 2.8;
          }
        }

        if (this._jumpBuffer > 0) {
          this._jumpBuffer = Math.max(0, this._jumpBuffer - dt);
        }

        if (this.runStarted) {
          this.metrics.tick(dt);
          const prevBottom = this.cubeY + CUBE_SIZE / 2;
          this.worldX += this.runSpeed * dt;
          this._ensureMoreObstaclesIfNeeded();

          // Real vertical Geometry Dash gravity & rotation!
          this.cubeVy += GRAVITY * dt;
          this.cubeY += this.cubeVy * dt;
          this.grounded = false;

          if (this.cubeY >= GROUND_Y - CUBE_SIZE / 2) {
            this.cubeY = GROUND_Y - CUBE_SIZE / 2;
            this.cubeVy = 0;
            this.grounded = true;
            this.cubeRot = Math.round(this.cubeRot / (Math.PI / 2)) * (Math.PI / 2);
          } else {
            // Crisp Geometry Dash mid-air spin (~90 degrees per jump!)
            this.cubeRot += 3.15 * dt;
          }

          // Neon square trail behind cube
          this._trail.push({ x: SCREEN_CUBE_X - 18, y: this.cubeY, life: 0.22, maxLife: 0.22 });
          for (let i = this._trail.length - 1; i >= 0; i--) {
            this._trail[i].life -= dt;
            this._trail[i].x -= this.runSpeed * dt;
            if (this._trail[i].life <= 0) this._trail.splice(i, 1);
          }

          // Check real Geometry Dash obstacle collisions!
          const cHalf = CUBE_SIZE / 2;
          const cLeft = this.worldX - cHalf + 6;
          const cRight = this.worldX + cHalf - 6;
          const cTop = this.cubeY - cHalf + 5;
          const cBottom = this.cubeY + cHalf;

          for (let i = 0; i < this._obstacles.length; i++) {
            const obs = this._obstacles[i];
            if (obs.x + obs.w < this.worldX - 80 || obs.x - obs.w > this.worldX + 80) continue;

            const yShift = this._getObstacleYShift(obs);
            const oLeft = obs.x - obs.w / 2;
            const oRight = obs.x + obs.w / 2;
            const oTop = GROUND_Y - obs.h + yShift;

            if (obs.kind === 'block') {
              // Real GD solid block: safe to land ON TOP, fatal if you slam horizontally into front face!
              if (cRight > oLeft + 4 && cLeft < oRight - 4) {
                if (prevBottom <= oTop + 14 && cBottom >= oTop && this.cubeVy >= 0) {
                  this.cubeY = oTop - cHalf;
                  this.cubeVy = 0;
                  this.grounded = true;
                  this.cubeRot = Math.round(this.cubeRot / (Math.PI / 2)) * (Math.PI / 2);
                } else if (cBottom > oTop + 14 && cTop < GROUND_Y + yShift) {
                  this._triggerShatterKO();
                  return;
                }
              }
            } else if (obs.kind === 'block_spike') {
              // Elevated block (can land on top) with small hazard edge — jump cleanly over!
              const hitLeft = oLeft + 8;
              const hitRight = oRight - 8;
              const hitTop = GROUND_Y - 64 + yShift;
              if (cRight > hitLeft && cLeft < hitRight && cBottom > hitTop + 8) {
                this._triggerShatterKO();
                return;
              }
            } else {
              // Forgiving inner triangle / sawblade hitbox just like real Geometry Dash!
              const isGodly = this.difficulty === 'godly';
              const padX = obs.kind === 'double_spike' ? (isGodly ? 15 : 12) : (isGodly ? 13 : 10);
              const hitTop = GROUND_Y - obs.h + (isGodly ? 16 : 12) + yShift;
              if (cRight > oLeft + padX && cLeft < oRight - padX && cBottom > hitTop) {
                this._triggerShatterKO();
                return;
              }
            }
          }

          // Consume buffered jump the exact frame the cube touches down!
          if (this.grounded && this._jumpBuffer > 0) {
            this._executeJump();
          }

          // Check Finish Portal Victory!
          if (this.charIndex >= this.word.length && this.worldX >= this.finishWorldX) {
            this.phase = 'portal_victory';
            this._transitionTimer = 1.25;
            if (this.difficulty === 'godly') {
              this._nikaTauntText = '"IMPOSSIBLE, LUFFY... YOU BEAT ME!!"';
              this._nikaTauntTimer = 2.2;
            }
            TG.Core.audio.playPortalWarp();
            TG.Core.audio.playVictory();
            this._spawnSquareBurst(SCREEN_CUBE_X + 30, this.cubeY, ['#fde047', '#38bdf8', '#e879f9', '#4ade80', '#ffffff'], 44);
            this._spawnFloatText(
              this.difficulty === 'godly' ? 'BLACK NIKA DEFEATED!' : (this.difficulty === 'easy' ? 'EASY CLEARED!' : 'ULTRA CLEARED!'),
              SCREEN_CUBE_X + 80,
              180,
              '#fde047'
            );
          }
        }
      } else if (this.phase === 'portal_victory') {
        this._transitionTimer -= dt;
        if (this._transitionTimer <= 0) {
          this.phase = 'victory';
          this._reportFinish(true);
        }
      } else if (this.phase === 'cube_shatter_ko') {
        this._transitionTimer -= dt;
        if (this._transitionTimer <= 0) {
          this.phase = 'ko';
          this._reportFinish(false);
        }
      }
    }

    getHudState() {
      const pct = this.word.length > 0 ? Math.round((this.charIndex / this.word.length) * 100) : 0;
      let banner = this.difficulty === 'godly'
        ? 'GODLY MODE (LUFFY ONLY): Time each letter to jump! Beware Black Nika...'
        : (this.difficulty === 'easy'
          ? 'EASY GEOMETRY DASH: Obstacles spaced far apart — type the next letter to jump!'
          : 'ULTRA GEOMETRY DASH: Type the next letter at exact timing to jump! Wrong letter = no jump!');
      let urgent = false;

      if (this.phase === 'portal_intro') {
        banner = 'WALKING INTO GEOMETRY PORTAL... Transforming into Cube Mode!';
      } else if (this.phase === 'nika_pause') {
        banner = 'BLACK NIKA PAUSED THE GAME! BRACE FOR SHADOW TERRAIN CHAOS!';
        urgent = true;
      } else if (this.nikaActive && this.phase === 'dashing') {
        banner = 'BLACK NIKA IS MESSING WITH THE TERRAIN! SURVIVE TO 100%! (' + pct + '%)';
        urgent = true;
      } else if (this.phase === 'portal_victory') {
        banner = this.difficulty === 'godly' ? 'GODLY CONQUERED! BLACK NIKA UNLOCKED!' : 'ULTRA GEOMETRY DASH CLEARED!';
      }

      return {
        level: 1,
        maxLevel: MAX_LEVEL,
        word: this.word,
        charIndex: this.charIndex,
        nextChar: (this.phase === 'dashing' || this.phase === 'portal_intro') ? (this.word[this.charIndex] || null) : null,
        phase: this.phase,
        isBoss: this.difficulty === 'godly',
        bannerText: banner,
        bannerUrgent: urgent,
        wpm: this.metrics.getWpm(),
        accuracy: this.metrics.getAccuracy()
      };
    }

    /**
     * Helper returning the key label ('A'..'Z' or 'SPACE') to display underneath upcoming
     * obstacles ahead of the cube (shown on Easy & Ultra; always returns null in Godly mode!).
     * @param {number} [aheadOffset=0]
     * @returns {string|null}
     */
    getUltraObstacleKeyLabel(aheadOffset) {
      if (this.difficulty !== 'ultra' && this.difficulty !== 'easy') return null;
      const idx = this.charIndex + (aheadOffset || 0);
      if (idx < 0 || idx >= this.word.length) return null;
      const ch = this.word[idx];
      return ch === ' ' ? 'SPACE' : ch.toUpperCase();
    }

    /**
     * Render real-physics Geometry Dash track, portal intro, Black Nika background takeover & chaos terrain!
     */
    render(ctx, viewW) {
      const W = Math.max(1120, viewW || 1120);
      const H = 520;
      const offsetX = Math.round((W - 1120) / 2);
      const pal = (this.nikaActive || this.phase === 'nika_pause') ? PALETTE_NIKA : PALETTE_ULTRA;

      ctx.save();
      if (this._shakeTimer > 0 && !this.reducedMotion) {
        const mag = 7 * (this._shakeTimer / 0.36);
        ctx.translate((Math.random() - 0.5) * mag * 2, (Math.random() - 0.5) * mag * 2);
      }
      // Subtle warped camera tilt when Black Nika is messing with the terrain!
      if (this.nikaActive && !this.reducedMotion) {
        const tilt = Math.sin(this._terrainChaosTime * 2.4) * 0.018;
        ctx.translate(W / 2, H / 2);
        ctx.rotate(tilt);
        ctx.translate(-W / 2, -H / 2);
      }

      // 1. Neon Grid Background
      const bg = ctx.createLinearGradient(0, 0, 0, GROUND_Y);
      bg.addColorStop(0, pal.bgTop);
      bg.addColorStop(1, pal.bgBot);
      ctx.fillStyle = bg;
      ctx.fillRect(0, 0, W, GROUND_Y);

      const tile = 68;
      const scrollBg = (this.worldX * 0.35) % tile;
      ctx.strokeStyle = pal.grid;
      ctx.lineWidth = 2;
      for (let gx = -scrollBg; gx < W + tile; gx += tile) {
        for (let gy = 0; gy < GROUND_Y; gy += tile) {
          const jitterY = this.nikaActive ? Math.sin(this._terrainChaosTime * 5 + gx * 0.02) * 4 : 0;
          ctx.strokeRect(Math.round(gx) + 4, Math.round(gy + jitterY) + 4, tile - 8, tile - 8);
        }
      }

      // 2. GIANT BLACK NIKA LOOMING IN THE BACKGROUND (Active Takeover!)
      if (this.nikaActive && this.phase !== 'nika_pause') {
        drawBackgroundBlackNika(ctx, W * 0.62, GROUND_Y + 26, this.time, this._nikaReveal);
      }

      // Floating glitched shadow blocks in the sky when Black Nika messes with the terrain!
      if (this.nikaActive) {
        for (let g = 0; g < 6; g++) {
          const gx = ((g * 220 - this.worldX * 0.6) % (W + 160) + (W + 160)) % (W + 160) - 80;
          const gy = 110 + ((g * 47) % 120) + Math.sin(this._terrainChaosTime * 5 + g) * 14;
          ctx.fillStyle = 'rgba(239, 68, 68, 0.25)';
          ctx.fillRect(Math.round(gx), Math.round(gy), 36, 36);
          ctx.strokeStyle = '#ef4444';
          ctx.lineWidth = 2;
          ctx.strokeRect(Math.round(gx), Math.round(gy), 36, 36);
        }
      }

      // 3. Neon Geometry Dash Floor (ripples menacingly during Black Nika Chaos!)
      ctx.fillStyle = pal.floor;
      ctx.fillRect(0, GROUND_Y, W, H - GROUND_Y);
      const floorTile = 54;
      const scrollFloor = this.worldX % floorTile;
      ctx.strokeStyle = pal.grid;
      ctx.lineWidth = 2;
      for (let fx = -scrollFloor; fx < W + floorTile; fx += floorTile) {
        ctx.strokeRect(Math.round(fx), GROUND_Y + 6, floorTile - 4, floorTile - 4);
        ctx.strokeRect(Math.round(fx), GROUND_Y + 6 + floorTile, floorTile - 4, floorTile - 4);
      }

      // Glowing neon track line (waves with red-black chaos energy under Black Nika!)
      if (this.nikaActive) {
        ctx.strokeStyle = '#ef4444';
        ctx.lineWidth = 5;
        ctx.beginPath();
        for (let x = 0; x <= W; x += 28) {
          const wy = GROUND_Y + Math.sin(this._terrainChaosTime * 8 + x * 0.03) * 3;
          if (x === 0) ctx.moveTo(x, wy);
          else ctx.lineTo(x, wy);
        }
        ctx.stroke();
      } else {
        ctx.fillStyle = pal.line;
        ctx.fillRect(0, GROUND_Y - 3, W, 5);
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(0, GROUND_Y - 1, W, 2);
      }

      // 4. Real-World Obstacles & Finish Portal (with Ultra-only key hints underneath obstacles!)
      const worldToScreenX = (wx) => Math.round((wx - this.worldX) + SCREEN_CUBE_X + offsetX);
      let upcomingObsIdx = 0;

      for (let i = 0; i < this._obstacles.length; i++) {
        const obs = this._obstacles[i];
        const isAhead = obs.x >= this.worldX - 10;
        const aheadRank = isAhead ? upcomingObsIdx : -1;
        if (isAhead) upcomingObsIdx += 1;

        const sx = worldToScreenX(obs.x);
        if (sx < -90 || sx > W + 90) continue;
        const yShift = this._getObstacleYShift(obs);
        this._drawObstacle(ctx, sx, obs, pal, yShift);

        // Show upcoming keycap hints underneath obstacles on Easy & Ultra (never Godly!).
        // Before the run starts (!this.runStarted), the 1st letter sits right underneath the character,
        // so obstacles ahead preview charIndex + 1, + 2, ... and stay perfectly aligned once you start!
        if ((this.difficulty === 'ultra' || this.difficulty === 'easy') && aheadRank >= 0 && (this.phase === 'dashing' || this.phase === 'portal_intro')) {
          const offset = this.runStarted ? aheadRank : aheadRank + 1;
          const label = this.getUltraObstacleKeyLabel(offset);
          if (label) {
            this._drawObstacleKeyHint(ctx, sx, GROUND_Y + 30, label, this.runStarted && aheadRank === 0);
          }
        }
      }

      // Finish Victory Portal!
      const finishSx = worldToScreenX(this.finishWorldX);
      if (finishSx > -120 && finishSx < W + 140) {
        drawNeonPortal(ctx, finishSx, GROUND_Y - 72, {
          time: this.time,
          height: 152,
          width: 56,
          outerColor: '#fde047',
          innerColor: '#4ade80'
        });
      }

      // 5. Portal Intro (Hero walks into neon portal -> becomes Geometry Dash Cube!) OR Active Cube
      const cubeScreenX = SCREEN_CUBE_X + offsetX;
      if (this.phase === 'portal_intro') {
        const heroX = TG.Util.lerp(cubeScreenX - 140, cubeScreenX, TG.Util.clamp(this._introT / 0.75, 0, 1));
        drawNeonPortal(ctx, cubeScreenX, GROUND_Y - 64, {
          time: this.time,
          height: 132,
          width: 46,
          outerColor: pal.line,
          innerColor: '#fde047'
        });
        TG.Game.Sprites.drawHero(ctx, this.characterId, heroX, GROUND_Y, {
          scale: 3.4,
          pose: 'run',
          time: this.time,
          facing: 1
        });
      } else {
        // Trailing neon squares
        for (let i = 0; i < this._trail.length; i++) {
          const t = this._trail[i];
          const a = TG.Util.clamp(t.life / t.maxLife, 0, 1) * 0.55;
          ctx.fillStyle = pal.accent;
          ctx.globalAlpha = a;
          const sz = Math.round(13 * a + 4);
          ctx.fillRect(Math.round(t.x + offsetX - sz / 2), Math.round(t.y - sz / 2), sz, sz);
        }
        ctx.globalAlpha = 1;

        if (this.phase !== 'cube_shatter_ko' && this.phase !== 'ko') {
          drawHeroCube(ctx, this.characterId, cubeScreenX, this.cubeY, {
            size: CUBE_SIZE,
            rot: this.cubeRot,
            time: this.time
          });
        }
      }

      // Start with the 1st letter right underneath the character before the run begins!
      if (!this.runStarted && this.charIndex === 0 && (this.phase === 'dashing' || this.phase === 'portal_intro') && this.word.length > 0) {
        const firstCh = this.word[0];
        const firstLabel = firstCh === ' ' ? 'SPACE' : firstCh.toUpperCase();
        this._drawObstacleKeyHint(ctx, cubeScreenX, GROUND_Y + 30, firstLabel, true);
      }

      // 6. Particles & Floating Texts
      for (let i = 0; i < this._particles.length; i++) {
        const p = this._particles[i];
        ctx.globalAlpha = TG.Util.clamp(p.life / p.maxLife, 0, 1);
        ctx.fillStyle = p.color;
        ctx.fillRect(Math.round(p.x + offsetX), Math.round(p.y), Math.round(p.size), Math.round(p.size));
      }
      ctx.globalAlpha = 1;

      ctx.font = 'bold 20px monospace';
      ctx.textAlign = 'center';
      for (let i = 0; i < this._floatTexts.length; i++) {
        const ft = this._floatTexts[i];
        ctx.globalAlpha = TG.Util.clamp(ft.life / ft.maxLife, 0, 1);
        ctx.fillStyle = ft.color;
        ctx.fillText(ft.text, ft.x + offsetX, ft.y);
      }
      ctx.globalAlpha = 1;

      // 7. Dramatic BLACK NIKA PAUSE Dialogue Talking Directly to Luffy!
      if (this.phase === 'nika_pause') {
        ctx.fillStyle = 'rgba(0, 0, 0, 0.5)';
        ctx.fillRect(0, 0, W, H);
        drawBackgroundBlackNika(ctx, W * 0.62, GROUND_Y + 22, this.time, 1);

        // Black Nika's boss speech box addressing Straw Hat Luffy!
        const boxW = 680;
        const boxX = Math.round(W / 2 - boxW / 2);
        ctx.fillStyle = 'rgba(15, 2, 6, 0.92)';
        ctx.fillRect(boxX, 74, boxW, 96);
        ctx.strokeStyle = '#ef4444';
        ctx.lineWidth = 3;
        ctx.strokeRect(boxX, 74, boxW, 96);

        ctx.fillStyle = '#ef4444';
        ctx.font = 'bold 22px monospace';
        ctx.textAlign = 'center';
        ctx.fillText('BLACK NIKA:', W / 2, 102);
        ctx.fillStyle = '#fef08a';
        ctx.font = 'bold 16px monospace';
        ctx.fillText('"HEY, STRAW HAT LUFFY! THINK YOU CAN OUTRUN ME?!"', W / 2, 130);
        ctx.fillStyle = '#f8fafc';
        ctx.font = 'bold 15px monospace';
        ctx.fillText('"HA-HA-HA! LET\'S SEE YOU SURVIVE MY TWISTED TERRAIN, LUFFY!"', W / 2, 155);

        // Luffy's shocked reply speech bubble right above Luffy's frozen cube!
        const lx = Math.max(135, cubeScreenX + 18);
        const ly = Math.max(198, Math.round(this.cubeY - 76));
        ctx.fillStyle = 'rgba(15, 23, 42, 0.92)';
        ctx.fillRect(lx - 122, ly - 24, 244, 34);
        ctx.strokeStyle = '#facc15';
        ctx.lineWidth = 2.5;
        ctx.strokeRect(lx - 122, ly - 24, 244, 34);
        ctx.fillStyle = '#fde047';
        ctx.font = 'bold 13px monospace';
        ctx.textAlign = 'center';
        ctx.fillText('LUFFY: "WHOA! WHO ARE YOU?!"', lx, ly - 2);
      } else if (this.nikaActive && this._nikaTauntTimer > 0 && this._nikaTauntText) {
        // Live mid-run anime speech bubble from Giant Black Nika talking to Luffy!
        const tx = Math.round(W * 0.62);
        const ty = 104;
        const bw = 420;
        ctx.save();
        ctx.globalAlpha = TG.Util.clamp(this._nikaTauntTimer / 0.45, 0, 1);
        ctx.fillStyle = 'rgba(15, 2, 6, 0.88)';
        ctx.fillRect(tx - bw / 2, ty - 22, bw, 40);
        ctx.strokeStyle = '#ef4444';
        ctx.lineWidth = 2.5;
        ctx.strokeRect(tx - bw / 2, ty - 22, bw, 40);
        ctx.fillStyle = '#fca5a5';
        ctx.font = 'bold 13px monospace';
        ctx.textAlign = 'center';
        ctx.fillText('BLACK NIKA: ' + this._nikaTauntText, tx, ty + 3);
        ctx.restore();
      }

      // 8. Top HUD (Hero Cube + Mode Badge + Completion %)
      this._drawHud(ctx, W, pal);
      ctx.restore();
    }

    _drawObstacle(ctx, sx, obs, pal, yShift) {
      const gy = GROUND_Y + yShift;
      ctx.save();
      if (obs.kind === 'block') {
        ctx.fillStyle = pal.blockFill;
        ctx.fillRect(sx - obs.w / 2, gy - obs.h, obs.w, obs.h);
        ctx.strokeStyle = pal.blockBorder;
        ctx.lineWidth = 3;
        ctx.strokeRect(sx - obs.w / 2, gy - obs.h, obs.w, obs.h);
        // Inner GD square grid glow
        ctx.strokeStyle = 'rgba(255, 255, 255, 0.25)';
        ctx.lineWidth = 1.5;
        ctx.strokeRect(sx - obs.w / 2 + 8, gy - obs.h + 8, obs.w - 16, obs.h - 16);
      } else if (obs.kind === 'double_spike') {
        for (let k = 0; k < 2; k++) {
          const tx = sx - 16 + k * 32;
          ctx.fillStyle = pal.spike;
          ctx.beginPath();
          ctx.moveTo(tx, gy - obs.h + 4);
          ctx.lineTo(tx - 16, gy);
          ctx.lineTo(tx + 16, gy);
          ctx.closePath();
          ctx.fill();
          ctx.strokeStyle = '#ffffff';
          ctx.lineWidth = 2.5;
          ctx.stroke();
        }
      } else if (obs.kind === 'saw') {
        const cy = gy - 22;
        const r = 24;
        ctx.translate(sx, cy);
        ctx.rotate(this.time * (this.nikaActive ? 14 : 9));
        ctx.fillStyle = pal.spike;
        ctx.beginPath();
        for (let i = 0; i < 16; i++) {
          const rad = i % 2 === 0 ? r : r * 0.66;
          const a = (i * Math.PI) / 8;
          if (i === 0) ctx.moveTo(Math.cos(a) * rad, Math.sin(a) * rad);
          else ctx.lineTo(Math.cos(a) * rad, Math.sin(a) * rad);
        }
        ctx.closePath();
        ctx.fill();
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = 2;
        ctx.stroke();
        ctx.fillStyle = '#09090b';
        ctx.beginPath();
        ctx.arc(0, 0, 8, 0, Math.PI * 2);
        ctx.fill();
      } else if (obs.kind === 'block_spike') {
        ctx.fillStyle = pal.blockFill;
        ctx.fillRect(sx - 20, gy - 34, 40, 34);
        ctx.strokeStyle = pal.blockBorder;
        ctx.lineWidth = 2.5;
        ctx.strokeRect(sx - 20, gy - 34, 40, 34);
        ctx.fillStyle = pal.spike;
        ctx.beginPath();
        ctx.moveTo(sx, gy - 62);
        ctx.lineTo(sx - 14, gy - 34);
        ctx.lineTo(sx + 14, gy - 34);
        ctx.closePath();
        ctx.fill();
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = 2;
        ctx.stroke();
      } else {
        // Single sharp Geometry Dash spike!
        ctx.fillStyle = pal.spike;
        ctx.beginPath();
        ctx.moveTo(sx, gy - obs.h);
        ctx.lineTo(sx - 19, gy);
        ctx.lineTo(sx + 19, gy);
        ctx.closePath();
        ctx.fill();
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = 2.5;
        ctx.stroke();
      }
      ctx.restore();
    }

    /**
     * Draw crisp glowing keycap badge underneath an upcoming obstacle (Ultra mode ONLY).
     */
    _drawObstacleKeyHint(ctx, sx, cy, label, isImmediateNext) {
      const isSpace = label === 'SPACE';
      const boxW = isSpace ? 72 : 34;
      const boxH = 30;
      const left = Math.round(sx - boxW / 2);
      const top = Math.round(cy - boxH / 2);

      ctx.save();
      // Small upward pointer triangle connecting keycap to the obstacle above
      ctx.fillStyle = isImmediateNext ? '#fde047' : '#38bdf8';
      ctx.beginPath();
      ctx.moveTo(sx, top - 7);
      ctx.lineTo(sx - 6, top);
      ctx.lineTo(sx + 6, top);
      ctx.closePath();
      ctx.fill();

      // Glowing neon keycap box
      ctx.fillStyle = isImmediateNext ? 'rgba(30, 20, 5, 0.94)' : 'rgba(11, 17, 38, 0.88)';
      ctx.fillRect(left, top, boxW, boxH);
      ctx.strokeStyle = isImmediateNext ? '#fde047' : '#38bdf8';
      ctx.lineWidth = isImmediateNext ? 2.8 : 2;
      ctx.strokeRect(left, top, boxW, boxH);

      ctx.fillStyle = isImmediateNext ? '#fef08a' : '#bae6fd';
      ctx.font = isSpace ? 'bold 13px monospace' : 'bold 18px monospace';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(label, sx, cy + 1);
      ctx.restore();
    }

    _drawHud(ctx, W, pal) {
      const charName = TG.Game.Characters.getById(this.characterId).name.toUpperCase();
      const pct = this.word.length > 0 ? Math.round((this.charIndex / this.word.length) * 100) : 0;

      // Left: Cube Name + Mode
      ctx.fillStyle = 'rgba(15, 23, 42, 0.82)';
      ctx.fillRect(24, 18, 310, 44);
      ctx.fillStyle = this.difficulty === 'godly' ? '#fca5a5' : '#e2e8f0';
      ctx.font = 'bold 13px monospace';
      ctx.textAlign = 'left';
      const modeLabel = this.difficulty === 'godly' ? 'GODLY (1-HIT)' : (this.difficulty === 'easy' ? 'EASY DASH' : 'ULTRA (1-HIT)');
      ctx.fillText(charName + '  ' + modeLabel, 34, 35);
      ctx.fillStyle = '#94a3b8';
      ctx.font = 'bold 11px monospace';
      ctx.fillText('TYPE EXACT NEXT LETTER TO JUMP!', 34, 52);

      // Right: Progress % Bar (classic Geometry Dash!)
      ctx.fillStyle = 'rgba(15, 23, 42, 0.82)';
      ctx.fillRect(W - 324, 18, 300, 44);
      ctx.fillStyle = pal.accent;
      ctx.font = 'bold 13px monospace';
      ctx.textAlign = 'right';
      ctx.fillText(pal.name + '  ' + pct + '%', W - 34, 34);

      ctx.fillStyle = '#1e293b';
      ctx.fillRect(W - 314, 41, 280, 14);
      ctx.fillStyle = this.nikaActive ? '#ef4444' : '#4ade80';
      ctx.fillRect(W - 314, 41, Math.round(280 * (pct / 100)), 14);
    }
  }

  GeometryDashGame.drawHeroCube = drawHeroCube;
  GeometryDashGame.drawNeonPortal = drawNeonPortal;
  GeometryDashGame.drawBackgroundBlackNika = drawBackgroundBlackNika;

  TG.Game.GeometryDashGame = GeometryDashGame;
})(window);
