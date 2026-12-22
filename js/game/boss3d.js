'use strict';

/**
 * @fileoverview Game 6: 3D Boss Arena — OMEGA OVERLORD 3D! (Unlockable Secret Game!)
 * - Unlocks ONLY after beating each of the first 5 games at least once!
 * - 1 Epic True-3D Skill-Testing Boss Fight rendered with real 3D perspective projection,
 *   lit solid 3D polyhedral meshes, floating 3D Colosseum grid, and 3D depth-scaled hero!
 * - Controls:
 *   - Type letters (A-Z) => launch glowing 3D attacks into the Boss's crystalline core!
 *   - Move with Arrow Keys or WASD => weave across the 3D arena floor!
 *     (Smart WASD: if the next expected letter is W/A/S/D it attacks; otherwise WASD moves freely with NO typo penalty!)
 *   - Press SPACE => Invincible 3D Dodge Roll / Dash (0.45s i-frames) to dodge Meteors, Lasers, Shockwaves & Orbs!
 */
(function (global) {
  const TG = global.TypingGame;
  const { assertOneOf } = TG.Core.Contracts;

  const MAX_LEVEL = 1;
  const ARENA_HALF_X = 5.4;
  const PLAYER_MIN_Z = 2.0;
  const PLAYER_MAX_Z = 8.4;
  const BOSS_Z = 13.6;

  // Real 3D Mesh primitives (vertices + triangle/quad faces) for true lit 3D solid rendering!
  const OCTA_VERTS = [
    [0, 1.35, 0],
    [1, 0, 0],
    [0, 0, 1],
    [-1, 0, 0],
    [0, 0, -1],
    [0, -1.35, 0]
  ];
  const OCTA_FACES = [
    [0, 1, 2], [0, 2, 3], [0, 3, 4], [0, 4, 1],
    [5, 2, 1], [5, 3, 2], [5, 4, 3], [5, 1, 4]
  ];

  const CUBE_VERTS = [
    [-1, -1, -1], [1, -1, -1], [1, 1, -1], [-1, 1, -1],
    [-1, -1, 1],  [1, -1, 1],  [1, 1, 1],  [-1, 1, 1]
  ];
  const CUBE_FACES = [
    [0, 1, 2, 3], [5, 4, 7, 6],
    [4, 0, 3, 7], [1, 5, 6, 2],
    [3, 2, 6, 7], [4, 5, 1, 0]
  ];

  /**
   * Ensure every face of a closed convex-ish mesh has strictly outward-facing winding
   * so backface culling & smooth directional shading are 100% accurate.
   */
  function orientOutward(verts, faces) {
    const out = [];
    for (let i = 0; i < faces.length; i++) {
      const f = faces[i].slice();
      const a = verts[f[0]], b = verts[f[1]], c = verts[f[2]];
      const ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2];
      const vx = c[0] - a[0], vy = c[1] - a[1], vz = c[2] - a[2];
      const nx = uy * vz - uz * vy;
      const ny = uz * vx - ux * vz;
      const nz = ux * vy - uy * vx;
      let cx = 0, cy = 0, cz = 0;
      for (let k = 0; k < f.length; k++) {
        cx += verts[f[k]][0]; cy += verts[f[k]][1]; cz += verts[f[k]][2];
      }
      if (nx * cx + ny * cy + nz * cz < 0) f.reverse();
      out.push(f);
    }
    return { verts, faces: out };
  }

  /** Smooth 3D UV-Sphere (rounded heads, shoulders, clouds, helmets, soccer ball). */
  function makeSphereMesh(lonSegs, latSegs) {
    const verts = [[0, 1, 0]];
    for (let j = 1; j < latSegs; j++) {
      const phi = (j / latSegs) * Math.PI;
      const y = Math.cos(phi);
      const r = Math.sin(phi);
      for (let i = 0; i < lonSegs; i++) {
        const th = (i / lonSegs) * Math.PI * 2;
        verts.push([Math.cos(th) * r, y, Math.sin(th) * r]);
      }
    }
    const botIdx = verts.length;
    verts.push([0, -1, 0]);
    const faces = [];
    for (let i = 0; i < lonSegs; i++) {
      const ni = (i + 1) % lonSegs;
      faces.push([0, 1 + ni, 1 + i]);
    }
    for (let j = 0; j < latSegs - 2; j++) {
      const r0 = 1 + j * lonSegs;
      const r1 = r0 + lonSegs;
      for (let i = 0; i < lonSegs; i++) {
        const ni = (i + 1) % lonSegs;
        faces.push([r0 + i, r0 + ni, r1 + ni, r1 + i]);
      }
    }
    const lastRow = 1 + (latSegs - 2) * lonSegs;
    for (let i = 0; i < lonSegs; i++) {
      const ni = (i + 1) % lonSegs;
      faces.push([lastRow + i, lastRow + ni, botIdx]);
    }
    return orientOutward(verts, faces);
  }

  /** Smooth tapered 3D cylinder / athletic torso / round brim / shield. */
  function makeTaperedMesh(segs, topR, botR) {
    const verts = [[0, 1, 0]];
    for (let i = 0; i < segs; i++) {
      const th = (i / segs) * Math.PI * 2;
      verts.push([Math.cos(th) * topR, 1, Math.sin(th) * topR]);
    }
    for (let i = 0; i < segs; i++) {
      const th = (i / segs) * Math.PI * 2;
      verts.push([Math.cos(th) * botR, -1, Math.sin(th) * botR]);
    }
    const botCenter = verts.length;
    verts.push([0, -1, 0]);
    const faces = [];
    for (let i = 0; i < segs; i++) {
      const ni = (i + 1) % segs;
      const t0 = 1 + i, t1 = 1 + ni;
      const b0 = 1 + segs + i, b1 = 1 + segs + ni;
      faces.push([0, t1, t0]);
      faces.push([t0, t1, b1, b0]);
      faces.push([b0, b1, botCenter]);
    }
    return orientOutward(verts, faces);
  }

  /** Smooth 3D rounded capsule (arms, legs, boots, jetpack thrusters, tail segments). */
  function makeCapsuleMesh(segs) {
    const rings = [
      { y: 1.0, r: 0.0 },
      { y: 0.84, r: 0.72 },
      { y: 0.56, r: 1.0 },
      { y: -0.56, r: 1.0 },
      { y: -0.84, r: 0.72 },
      { y: -1.0, r: 0.0 }
    ];
    const verts = [[0, 1, 0]];
    for (let r = 1; r <= 4; r++) {
      for (let i = 0; i < segs; i++) {
        const th = (i / segs) * Math.PI * 2;
        verts.push([Math.cos(th) * rings[r].r, rings[r].y, Math.sin(th) * rings[r].r]);
      }
    }
    const botIdx = verts.length;
    verts.push([0, -1, 0]);
    const faces = [];
    for (let i = 0; i < segs; i++) {
      const ni = (i + 1) % segs;
      faces.push([0, 1 + ni, 1 + i]);
    }
    for (let r = 0; r < 3; r++) {
      const a0 = 1 + r * segs;
      const b0 = a0 + segs;
      for (let i = 0; i < segs; i++) {
        const ni = (i + 1) % segs;
        faces.push([a0 + i, a0 + ni, b0 + ni, b0 + i]);
      }
    }
    const last = 1 + 3 * segs;
    for (let i = 0; i < segs; i++) {
      const ni = (i + 1) % segs;
      faces.push([last + i, last + ni, botIdx]);
    }
    return orientOutward(verts, faces);
  }

  /** Smooth 3D cone (pointed Link cap, anime hair spikes, sword tips). */
  function makeConeMesh(segs) {
    const verts = [[0, 1, 0]];
    for (let i = 0; i < segs; i++) {
      const th = (i / segs) * Math.PI * 2;
      verts.push([Math.cos(th), -1, Math.sin(th)]);
    }
    const botCenter = verts.length;
    verts.push([0, -1, 0]);
    const faces = [];
    for (let i = 0; i < segs; i++) {
      const ni = (i + 1) % segs;
      faces.push([0, 1 + ni, 1 + i]);
      faces.push([1 + i, 1 + ni, botCenter]);
    }
    return orientOutward(verts, faces);
  }

  /** Smooth 3D Torus ring for modern gyroscopic boss energy halos! */
  function makeTorusMesh(majSegs, minSegs, R, r) {
    const verts = [];
    for (let i = 0; i < majSegs; i++) {
      const u = (i / majSegs) * Math.PI * 2;
      const cu = Math.cos(u), su = Math.sin(u);
      for (let j = 0; j < minSegs; j++) {
        const v = (j / minSegs) * Math.PI * 2;
        const cv = Math.cos(v), sv = Math.sin(v);
        const rad = R + r * cv;
        verts.push([rad * cu, r * sv, rad * su]);
      }
    }
    const faces = [];
    for (let i = 0; i < majSegs; i++) {
      const ni = (i + 1) % majSegs;
      for (let j = 0; j < minSegs; j++) {
        const nj = (j + 1) % minSegs;
        const a = i * minSegs + j;
        const b = ni * minSegs + j;
        const c = ni * minSegs + nj;
        const d = i * minSegs + nj;
        faces.push([a, b, c, d]);
      }
    }
    return { verts, faces };
  }

  const HERO_MESHES = {
    sphere: makeSphereMesh(14, 8),
    head: makeSphereMesh(14, 8),
    capsule: makeCapsuleMesh(12),
    torso: makeTaperedMesh(12, 1.08, 0.76),
    disc: makeTaperedMesh(16, 1.0, 1.0),
    cone: makeConeMesh(12),
    shield: makeTaperedMesh(10, 1.02, 0.36),
    torus: makeTorusMesh(18, 6, 1.0, 0.12),
    octa: orientOutward(OCTA_VERTS, OCTA_FACES),
    cube: orientOutward(CUBE_VERTS, CUBE_FACES)
  };

  /* ============================================================================
   * ZERO-DEPENDENCY GPU WEBGL ANIME CEL-SHADED 3D RENDERER
   * (Breath of the Wild / One Piece / Brawl Stars Style!)
   * - Two-Pass GPU Inverted-Hull Bold Black Ink Outlines!
   * - Crisp 3-Tone Stepped Anime Cel Shading + Sharp Rim Highlight + Specular Gleam!
   * - UV-Mapped Hand-Drawn 256x256 Anime Face & Outfit Textures per Character!
   * - Automatically falls back to Canvas 2D if WebGL is unavailable.
   * ============================================================================ */
  const WebGLHeroRenderer = (function () {
    let glCanvas = null;
    let gl = null;
    let prog = null;
    let loc = null;
    let buffers = null;
    let whiteTex = null;
    const texCache = Object.create(null);
    let initFailed = false;

    const VS_SRC = [
      'precision mediump float;',
      'attribute vec3 aPos;',
      'attribute vec3 aNorm;',
      'attribute vec2 aUV;',
      'uniform vec3 uPartPos;',
      'uniform vec3 uPartScale;',
      'uniform vec3 uPartRot;',
      'uniform vec3 uRigPos;',
      'uniform vec3 uRigRot;',
      'uniform float uRigScale;',
      'uniform float uPivotY;',
      'uniform vec3 uCamPos;',
      'uniform vec2 uViewport;',
      'uniform float uFocal;',
      'uniform float uHorizon;',
      'uniform float uOutline;',
      'varying vec3 vNormal;',
      'varying vec3 vWorldPos;',
      'varying vec2 vUV;',
      'vec3 rotXYZ(vec3 v, vec3 r) {',
      '  if (r.x != 0.0) { float cx = cos(r.x); float sx = sin(r.x); v = vec3(v.x, v.y*cx - v.z*sx, v.y*sx + v.z*cx); }',
      '  if (r.y != 0.0) { float cy = cos(r.y); float sy = sin(r.y); v = vec3(v.x*cy + v.z*sy, v.y, -v.x*sy + v.z*cy); }',
      '  if (r.z != 0.0) { float cz = cos(r.z); float sz = sin(r.z); v = vec3(v.x*cz - v.y*sz, v.x*sz + v.y*cz, v.z); }',
      '  return v;',
      '}',
      'void main() {',
      '  vec3 ps = uPartScale * uRigScale;',
      '  vec3 p = rotXYZ(aPos * ps, uPartRot) + uPartPos * uRigScale - vec3(0.0, uPivotY, 0.0);',
      '  vec3 worldPos = rotXYZ(p, uRigRot) + uRigPos + vec3(0.0, uPivotY, 0.0);',
      '  vec3 nLocal = normalize(aNorm / max(vec3(0.001), abs(ps)));',
      '  vec3 wNorm = normalize(rotXYZ(rotXYZ(nLocal, uPartRot), uRigRot));',
      '  if (uOutline > 0.0) {',
      '    worldPos += wNorm * uOutline;',
      '  }',
      '  vNormal = wNorm;',
      '  vWorldPos = worldPos;',
      '  vUV = aUV;',
      '  float dz = max(0.35, worldPos.z - uCamPos.z);',
      '  float sc = uFocal / dz;',
      '  float ndcX = ((worldPos.x - uCamPos.x) * sc) / (uViewport.x * 0.5);',
      '  float ndcY = (1.0 - 2.0 * uHorizon) + ((worldPos.y - uCamPos.y) * sc) / (uViewport.y * 0.5);',
      '  float ndcZ = clamp((dz - 0.35) / 28.0, 0.0, 1.0) * 2.0 - 1.0;',
      '  gl_Position = vec4(ndcX * dz, ndcY * dz, ndcZ * dz, dz);',
      '}'
    ].join('\n');

    const FS_SRC = [
      'precision mediump float;',
      'varying vec3 vNormal;',
      'varying vec3 vWorldPos;',
      'varying vec2 vUV;',
      'uniform vec3 uColor;',
      'uniform vec3 uCamPos;',
      'uniform vec3 uRimColor;',
      'uniform float uMetallic;',
      'uniform float uEmissive;',
      'uniform float uFlash;',
      'uniform float uOutlinePass;',
      'uniform float uUseTex;',
      'uniform sampler2D uTex;',
      'void main() {',
      '  if (uOutlinePass > 0.5) {',
      '    gl_FragColor = vec4(0.05, 0.07, 0.14, 1.0);',
      '    return;',
      '  }',
      '  if (uFlash > 0.5) { gl_FragColor = vec4(1.0, 1.0, 1.0, 1.0); return; }',
      '  vec3 baseCol = uUseTex > 0.5 ? texture2D(uTex, vUV).rgb : uColor;',
      '  vec3 N = normalize(gl_FrontFacing ? vNormal : -vNormal);',
      '  vec3 V = normalize(uCamPos - vWorldPos);',
      '  if (uEmissive > 0.5) {',
      '    gl_FragColor = vec4(clamp(baseCol * 1.15 + vec3(0.14), 0.0, 1.0), 1.0);',
      '    return;',
      '  }',
      '  // Crisp 3-Tone Anime Cel Shading (Breath of the Wild / One Piece / Brawl Stars!)',
      '  vec3 L = normalize(vec3(-0.42, 0.78, -0.46));',
      '  float ndl = dot(N, L);',
      '  // Smooth tiny anti-aliased transition between crisp anime cel bands!',
      '  float bandHi = smoothstep(0.44, 0.50, ndl);',
      '  float bandMid = smoothstep(-0.10, -0.04, ndl);',
      '  vec3 shadowTint = baseCol * vec3(0.66, 0.64, 0.78);',
      '  vec3 midTone = baseCol * 0.98;',
      '  vec3 hiTone = clamp(baseCol * 1.13 + vec3(0.06, 0.05, 0.03), 0.0, 1.0);',
      '  vec3 col = mix(shadowTint, midTone, bandMid);',
      '  col = mix(col, hiTone, bandHi);',
      '  // Crisp Anime Specular Band (especially bright on metallic swords, shields & armor!)',
      '  vec3 H = normalize(L + V);',
      '  float spec = smoothstep(0.88, 0.92, max(dot(N, H), 0.0)) * mix(0.16, 0.62, uMetallic);',
      '  col += vec3(1.0, 0.99, 0.95) * spec;',
      '  // Crisp Stepped Anime Rim-Light Edge Highlight!',
      '  float rimBand = smoothstep(0.66, 0.72, 1.0 - max(dot(N, V), 0.0)) * mix(0.24, 0.45, uMetallic);',
      '  col += uRimColor * rimBand;',
      '  gl_FragColor = vec4(clamp(col, 0.0, 1.0), 1.0);',
      '}'
    ].join('\n');

    /** Build high-res smooth surface of revolution with analytical smooth normals & UVs! */
    function buildSmoothLathe(profile, segs) {
      const pos = [];
      const norm = [];
      const uv = [];
      const idx = [];
      const rows = profile.length;
      const pNorms = [];
      for (let r = 0; r < rows; r++) {
        const pPrev = profile[Math.max(0, r - 1)];
        const pNext = profile[Math.min(rows - 1, r + 1)];
        const dr = pNext[0] - pPrev[0];
        const dy = pNext[1] - pPrev[1];
        let nr = -dy;
        let ny = dr;
        const l = Math.hypot(nr, ny) || 1;
        pNorms.push([nr / l, ny / l]);
      }
      for (let r = 0; r < rows; r++) {
        const rad = profile[r][0];
        const y = profile[r][1];
        const nr = pNorms[r][0];
        const ny = pNorms[r][1];
        const vCoord = r / (rows - 1);
        for (let s = 0; s <= segs; s++) {
          const uCoord = s / segs;
          const th = (uCoord - 0.5) * Math.PI * 2 + Math.PI * 0.5;
          const c = Math.cos(th);
          const sn = Math.sin(th);
          pos.push(rad * c, y, rad * sn);
          norm.push(nr * c, ny, nr * sn);
          uv.push(uCoord, vCoord);
        }
      }
      const stride = segs + 1;
      for (let r = 0; r < rows - 1; r++) {
        for (let s = 0; s < segs; s++) {
          const a = r * stride + s;
          const b = a + 1;
          const c = a + stride;
          const d = c + 1;
          idx.push(a, b, c, b, d, c);
        }
      }
      return {
        positions: new Float32Array(pos),
        normals: new Float32Array(norm),
        uvs: new Float32Array(uv),
        indices: new Uint16Array(idx)
      };
    }

    function buildSmoothTorus(majSegs, minSegs, R, r) {
      const pos = [];
      const norm = [];
      const uv = [];
      const idx = [];
      for (let i = 0; i <= majSegs; i++) {
        const u = (i / majSegs) * Math.PI * 2;
        const cu = Math.cos(u), su = Math.sin(u);
        for (let j = 0; j <= minSegs; j++) {
          const v = (j / minSegs) * Math.PI * 2;
          const cv = Math.cos(v), sv = Math.sin(v);
          const rad = R + r * cv;
          pos.push(rad * cu, r * sv, rad * su);
          norm.push(cv * cu, sv, cv * su);
          uv.push(i / majSegs, j / minSegs);
        }
      }
      const st = minSegs + 1;
      for (let i = 0; i < majSegs; i++) {
        for (let j = 0; j < minSegs; j++) {
          const a = i * st + j, b = a + 1, c = a + st, d = c + 1;
          idx.push(a, b, c, b, d, c);
        }
      }
      return { positions: new Float32Array(pos), normals: new Float32Array(norm), uvs: new Float32Array(uv), indices: new Uint16Array(idx) };
    }

    /** Compute smooth averaged vertex normals for any sculpted triangle mesh! */
    function computeSmoothNormals(pos, idx) {
      const norm = new Float32Array(pos.length);
      for (let i = 0; i < idx.length; i += 3) {
        const i0 = idx[i] * 3, i1 = idx[i + 1] * 3, i2 = idx[i + 2] * 3;
        const ax = pos[i0], ay = pos[i0 + 1], az = pos[i0 + 2];
        const bx = pos[i1], by = pos[i1 + 1], bz = pos[i1 + 2];
        const cx = pos[i2], cy = pos[i2 + 1], cz = pos[i2 + 2];
        const ux = bx - ax, uy = by - ay, uz = bz - az;
        const vx = cx - ax, vy = cy - ay, vz = cz - az;
        const nx = uy * vz - uz * vy;
        const ny = uz * vx - ux * vz;
        const nz = ux * vy - uy * vx;
        norm[i0] += nx; norm[i0 + 1] += ny; norm[i0 + 2] += nz;
        norm[i1] += nx; norm[i1 + 1] += ny; norm[i1 + 2] += nz;
        norm[i2] += nx; norm[i2 + 1] += ny; norm[i2 + 2] += nz;
      }
      for (let i = 0; i < norm.length; i += 3) {
        const l = Math.hypot(norm[i], norm[i + 1], norm[i + 2]) || 1;
        norm[i] /= l; norm[i + 1] /= l; norm[i + 2] /= l;
      }
      return norm;
    }

    /**
     * Build a sculpted asymmetric organic 3D loft from rings: [y, rx, rz, zOffset].
     * Creates realistic human heads, chests, limbs, shoes, curved hair locks & draped caps!
     */
    function buildSculptedLoft(rings, segs) {
      const pos = [];
      const uv = [];
      const idx = [];
      const rows = rings.length;
      for (let r = 0; r < rows; r++) {
        const y = rings[r][0], rx = rings[r][1], rz = rings[r][2], zOff = rings[r][3] || 0;
        const vCoord = r / (rows - 1);
        for (let s = 0; s <= segs; s++) {
          const uCoord = s / segs;
          // u = 0.5 lands dead center on FRONT (+Z), u = 0 / 1 on BACK (-Z)!
          const th = (uCoord - 0.5) * Math.PI * 2 + Math.PI * 0.5;
          pos.push(Math.cos(th) * rx, y, Math.sin(th) * rz + zOff);
          uv.push(uCoord, vCoord);
        }
      }
      const stride = segs + 1;
      for (let r = 0; r < rows - 1; r++) {
        for (let s = 0; s < segs; s++) {
          const a = r * stride + s, b = a + 1, c = a + stride, d = c + 1;
          idx.push(a, b, c, b, d, c);
        }
      }
      const pArr = new Float32Array(pos);
      const iArr = new Uint16Array(idx);
      return { positions: pArr, normals: computeSmoothNormals(pArr, iArr), uvs: new Float32Array(uv), indices: iArr };
    }

    /** Build a crisp flat beveled double-edged metallic sword blade (ZERO cones!). */
    function buildSwordBlade() {
      const rings = [
        [1.00, 0.00, 0.00, 0],
        [0.78, 0.68, 0.42, 0],
        [0.10, 0.96, 0.56, 0],
        [-0.96, 1.00, 0.60, 0],
        [-1.00, 0.00, 0.00, 0]
      ];
      return buildSculptedLoft(rings, 4);
    }

    /** Build a sleek gently curved thin fabric cape sheet! */
    function buildClothCape() {
      const pos = [];
      const uv = [];
      const idx = [];
      const rows = 8;
      const cols = 8;
      for (let r = 0; r <= rows; r++) {
        const v = r / rows;
        const y = 1.0 - v * 2.0;
        const halfW = 0.68 + v * 0.42;
        const drapeZ = -v * v * 0.55;
        for (let c = 0; c <= cols; c++) {
          const u = (c / cols) * 2 - 1;
          const x = u * halfW;
          const archZ = -(1 - u * u) * 0.18 + Math.cos(u * Math.PI) * 0.06 * v;
          pos.push(x, y, drapeZ + archZ);
          uv.push(c / cols, v);
        }
      }
      const st = cols + 1;
      for (let r = 0; r < rows; r++) {
        for (let c = 0; c < cols; c++) {
          const a = r * st + c, b = a + 1, cc = a + st, d = cc + 1;
          idx.push(a, cc, b, b, cc, d);
        }
      }
      const pArr = new Float32Array(pos);
      const iArr = new Uint16Array(idx);
      return { positions: pArr, normals: computeSmoothNormals(pArr, iArr), uvs: new Float32Array(uv), indices: iArr };
    }

    function buildSmoothCube() {
      const faces = [
        { n: [0, 0, 1], v: [[-1,-1,1],[1,-1,1],[1,1,1],[-1,1,1]] },
        { n: [0, 0, -1], v: [[1,-1,-1],[-1,-1,-1],[-1,1,-1],[1,1,-1]] },
        { n: [0, 1, 0], v: [[-1,1,1],[1,1,1],[1,1,-1],[-1,1,-1]] },
        { n: [0, -1, 0], v: [[-1,-1,-1],[1,-1,-1],[1,-1,1],[-1,-1,1]] },
        { n: [1, 0, 0], v: [[1,-1,1],[1,-1,-1],[1,1,-1],[1,1,1]] },
        { n: [-1, 0, 0], v: [[-1,-1,-1],[-1,-1,1],[-1,1,1],[-1,1,-1]] }
      ];
      const pos = [], norm = [], uv = [], idx = [];
      const uvs4 = [[0,1],[1,1],[1,0],[0,0]];
      for (let i = 0; i < faces.length; i++) {
        const base = i * 4;
        for (let k = 0; k < 4; k++) {
          pos.push(faces[i].v[k][0], faces[i].v[k][1], faces[i].v[k][2]);
          norm.push(faces[i].n[0], faces[i].n[1], faces[i].n[2]);
          uv.push(uvs4[k][0], uvs4[k][1]);
        }
        idx.push(base, base + 1, base + 2, base, base + 2, base + 3);
      }
      return { positions: new Float32Array(pos), normals: new Float32Array(norm), uvs: new Float32Array(uv), indices: new Uint16Array(idx) };
    }

    function uploadMesh(g, data) {
      const pBuf = g.createBuffer();
      g.bindBuffer(g.ARRAY_BUFFER, pBuf);
      g.bufferData(g.ARRAY_BUFFER, data.positions, g.STATIC_DRAW);
      const nBuf = g.createBuffer();
      g.bindBuffer(g.ARRAY_BUFFER, nBuf);
      g.bufferData(g.ARRAY_BUFFER, data.normals, g.STATIC_DRAW);
      const uBuf = g.createBuffer();
      g.bindBuffer(g.ARRAY_BUFFER, uBuf);
      g.bufferData(g.ARRAY_BUFFER, data.uvs, g.STATIC_DRAW);
      const iBuf = g.createBuffer();
      g.bindBuffer(g.ELEMENT_ARRAY_BUFFER, iBuf);
      g.bufferData(g.ELEMENT_ARRAY_BUFFER, data.indices, g.STATIC_DRAW);
      return { pBuf, nBuf, uBuf, iBuf, count: data.indices.length };
    }

    function rgbCss(rgb) {
      return 'rgb(' + rgb[0] + ',' + rgb[1] + ',' + rgb[2] + ')';
    }

    function uploadCanvasTex(g, c) {
      const tex = g.createTexture();
      g.bindTexture(g.TEXTURE_2D, tex);
      g.texParameteri(g.TEXTURE_2D, g.TEXTURE_WRAP_S, g.CLAMP_TO_EDGE);
      g.texParameteri(g.TEXTURE_2D, g.TEXTURE_WRAP_T, g.CLAMP_TO_EDGE);
      g.texParameteri(g.TEXTURE_2D, g.TEXTURE_MIN_FILTER, g.LINEAR);
      g.texParameteri(g.TEXTURE_2D, g.TEXTURE_MAG_FILTER, g.LINEAR);
      g.texImage2D(g.TEXTURE_2D, 0, g.RGBA, g.RGBA, g.UNSIGNED_BYTE, c);
      return tex;
    }

    /**
     * Paint crisp 256x256 Anime Face & Outfit UV Textures per character!
     * Front center is x=128 (u=0.5), back center is x=0/256 (u=0/1)!
     */
    function getHeroTextures(charId, style) {
      const key = charId === 'custom'
        ? 'custom_' + style.skin.join(',') + '_' + style.torso.join(',') + '_' + style.hair.join(',') + '_' + style.belt.join(',')
        : charId;
      if (texCache[key]) return texCache[key];

      // --- 1. ANIME FACE TEXTURE (256x256) ---
      const fc = document.createElement('canvas');
      fc.width = 256; fc.height = 256;
      const f = fc.getContext('2d');
      f.fillStyle = rgbCss(style.skin);
      f.fillRect(0, 0, 256, 256);

      if (charId === 'cody') {
        // Painted 212th Orange Clone Trooper Helmet Face + Sharp Black T-Visor!
        f.fillStyle = '#f1f5f9'; f.fillRect(0, 0, 256, 256);
        f.fillStyle = '#f97316';
        f.fillRect(112, 0, 32, 92);
        f.fillRect(62, 84, 132, 22);
        f.fillStyle = '#0f172a';
        f.fillRect(72, 108, 112, 24);
        f.fillRect(118, 128, 20, 56);
        f.fillStyle = '#334155';
        f.fillRect(92, 184, 72, 16);
        f.strokeStyle = '#0f172a'; f.lineWidth = 5;
        f.strokeRect(72, 108, 112, 24);
      } else if (charId === 'sir_harrington') {
        // Shining Steel Knight Helmet + Glowing Cyan Visor Slit & Breather Grills!
        f.fillStyle = '#cbd5e1'; f.fillRect(0, 0, 256, 256);
        f.fillStyle = '#0f172a'; f.fillRect(68, 106, 120, 26);
        f.fillStyle = '#38bdf8'; f.fillRect(78, 113, 100, 12);
        f.fillStyle = '#475569';
        for (let gx = 92; gx <= 164; gx += 18) f.fillRect(gx - 3, 152, 6, 30);
      } else if (charId === 'ninja') {
        // Midnight Ninja Mask + Crimson Headband + Silver Shinobi Plate + Fierce Anime Eyes!
        f.fillStyle = '#111827'; f.fillRect(0, 0, 256, 256);
        f.fillStyle = rgbCss(style.skin); f.fillRect(76, 104, 104, 34);
        f.fillStyle = '#ef4444'; f.fillRect(0, 68, 256, 32);
        f.fillStyle = '#cbd5e1'; f.fillRect(96, 72, 64, 24);
        f.strokeStyle = '#0f172a'; f.lineWidth = 4; f.strokeRect(96, 72, 64, 24);
        // Fierce anime eyes
        for (const sx of [-1, 1]) {
          const ex = 128 + sx * 24;
          f.fillStyle = '#ffffff'; f.beginPath(); f.ellipse(ex, 122, 13, 8, sx * -0.15, 0, Math.PI * 2); f.fill();
          f.fillStyle = '#0f172a'; f.beginPath(); f.arc(ex, 122, 6, 0, Math.PI * 2); f.fill();
          f.fillStyle = '#ffffff'; f.beginPath(); f.arc(ex - 2, 119, 2.5, 0, Math.PI * 2); f.fill();
          f.strokeStyle = '#0f172a'; f.lineWidth = 4;
          f.beginPath(); f.moveTo(ex - 14, 113 + sx * 3); f.lineTo(ex + 14, 113 - sx * 3); f.stroke();
        }
      } else {
        // Expressive Anime Character Face (Breath of the Wild / One Piece / Brawl Stars!)
        // Soft warm anime cheek blush
        if (charId !== 'black_nika') {
          f.fillStyle = 'rgba(244, 114, 182, 0.22)';
          f.beginPath(); f.ellipse(90, 154, 13, 7, 0, 0, Math.PI * 2); f.fill();
          f.beginPath(); f.ellipse(166, 154, 13, 7, 0, 0, Math.PI * 2); f.fill();
        }
        const irisCol = charId === 'black_nika' ? '#ef4444'
          : (charId === 'luffy_g5' ? '#facc15'
            : (charId === 'link' ? '#0284c7'
              : (charId === 'zoro' ? '#15803d'
                : (charId === 'sanan' ? '#0284c7' : '#1e293b'))));
        for (const sx of [-1, 1]) {
          const ex = 128 + sx * 25;
          const ey = 126;
          // Crisp anime eye white + thick black upper lash!
          f.fillStyle = charId === 'black_nika' ? '#18181b' : '#ffffff';
          f.beginPath(); f.ellipse(ex, ey, 14, 15, 0, 0, Math.PI * 2); f.fill();
          f.fillStyle = irisCol;
          f.beginPath(); f.ellipse(ex, ey + 1, 9.5, 11.5, 0, 0, Math.PI * 2); f.fill();
          f.fillStyle = '#090d16';
          f.beginPath(); f.arc(ex, ey + 2, 5, 0, Math.PI * 2); f.fill();
          // Big anime eye sparkle catchlights!
          f.fillStyle = '#ffffff';
          f.beginPath(); f.arc(ex - 4, ey - 4, 4, 0, Math.PI * 2); f.fill();
          f.beginPath(); f.arc(ex + 3, ey + 5, 2, 0, Math.PI * 2); f.fill();
          // Bold ink upper eyelash arch
          f.strokeStyle = '#0b0f1d'; f.lineWidth = 5; f.lineCap = 'round';
          f.beginPath(); f.arc(ex, ey + 2, 15, Math.PI * 1.12, Math.PI * 1.88); f.stroke();
          // Expressive anime eyebrow
          f.strokeStyle = charId === 'black_nika' ? '#f8fafc' : rgbCss(style.hair);
          f.lineWidth = 5;
          f.beginPath();
          f.moveTo(ex - 14, ey - 20 - sx * 3);
          f.lineTo(ex + 14, ey - 20 + sx * 3);
          f.stroke();
        }

        // Signature character face marks!
        if (charId === 'luffy' || charId === 'luffy_g5') {
          // Luffy under-eye scar
          f.strokeStyle = '#7f1d1d'; f.lineWidth = 3;
          f.beginPath(); f.moveTo(92, 146); f.lineTo(108, 149); f.stroke();
        } else if (charId === 'zoro') {
          f.strokeStyle = '#7f1d1d'; f.lineWidth = 3.5;
          f.beginPath(); f.moveTo(102, 102); f.lineTo(104, 148); f.stroke();
        } else if (charId === 'chopper') {
          // Chopper cute blue reindeer nose!
          f.fillStyle = '#0284c7';
          f.beginPath(); f.ellipse(128, 148, 12, 9, 0, 0, Math.PI * 2); f.fill();
          f.fillStyle = '#bae6fd';
          f.beginPath(); f.arc(124, 145, 3, 0, Math.PI * 2); f.fill();
        } else if (charId === 'lil_timmy') {
          // Lil Timmy's big cartoon glasses!
          f.strokeStyle = '#0f172a'; f.lineWidth = 6;
          f.strokeRect(84, 106, 38, 36);
          f.strokeRect(134, 106, 38, 36);
          f.beginPath(); f.moveTo(122, 122); f.lineTo(134, 122); f.stroke();
        } else if (style.visor) {
          f.fillStyle = rgbCss(style.visorColor || [56, 189, 248]);
          f.fillRect(74, 110, 108, 28);
          f.strokeStyle = '#0f172a'; f.lineWidth = 4;
          f.strokeRect(74, 110, 108, 28);
        }

        // Anime Mouth / Confident Grin!
        if (charId === 'black_nika') {
          f.fillStyle = '#ffffff';
          f.beginPath(); f.arc(128, 162, 24, 0.1 * Math.PI, 0.9 * Math.PI); f.closePath(); f.fill();
          f.strokeStyle = '#ef4444'; f.lineWidth = 4; f.stroke();
        } else if (charId === 'luffy' || charId === 'luffy_g5' || charId === 'lil_timmy') {
          f.fillStyle = '#ffffff';
          f.beginPath(); f.arc(128, 160, 20, 0.08 * Math.PI, 0.92 * Math.PI); f.closePath(); f.fill();
          f.strokeStyle = '#0b0f1d'; f.lineWidth = 4; f.stroke();
        } else {
          f.strokeStyle = '#0b0f1d'; f.lineWidth = 4.5; f.lineCap = 'round';
          f.beginPath(); f.arc(128, 158, 14, 0.18 * Math.PI, 0.82 * Math.PI); f.stroke();
        }
      }

      // --- 2. ANIME OUTFIT TORSO TEXTURE (256x256; x=128 front, x=0/256 back!) ---
      const tc = document.createElement('canvas');
      tc.width = 256; tc.height = 256;
      const t = tc.getContext('2d');
      t.fillStyle = rgbCss(style.torso);
      t.fillRect(0, 0, 256, 256);

      // Bold ink waist belt strip painted cleanly around bottom of torso
      t.fillStyle = rgbCss(style.belt);
      t.fillRect(0, 208, 256, 28);
      t.strokeStyle = '#0b0f1d'; t.lineWidth = 5;
      t.beginPath(); t.moveTo(0, 208); t.lineTo(256, 208); t.moveTo(0, 236); t.lineTo(256, 236); t.stroke();
      t.fillStyle = '#facc15'; t.fillRect(114, 206, 28, 32); t.strokeRect(114, 206, 28, 32);

      if (charId === 'link') {
        // Diagonal leather chest strap + silver buckle + emerald tunic collar!
        t.fillStyle = '#fef3c7';
        t.beginPath(); t.moveTo(106, 24); t.lineTo(150, 24); t.lineTo(128, 72); t.closePath(); t.fill();
        t.strokeStyle = '#0b0f1d'; t.lineWidth = 4; t.stroke();
        t.strokeStyle = '#78350f'; t.lineWidth = 22;
        t.beginPath(); t.moveTo(82, 22); t.lineTo(176, 212); t.stroke();
        t.beginPath(); t.moveTo(222, 22); t.lineTo(256, 110); t.moveTo(0, 110); t.lineTo(36, 212); t.stroke();
        t.strokeStyle = '#0b0f1d'; t.lineWidth = 4;
        t.beginPath(); t.moveTo(72, 22); t.lineTo(166, 212); t.moveTo(92, 22); t.lineTo(186, 212); t.stroke();
        t.fillStyle = '#cbd5e1'; t.fillRect(116, 106, 24, 22); t.strokeRect(116, 106, 24, 22);
      } else if (charId === 'luffy' || charId === 'luffy_g5') {
        // Open pirate vest + chest X-scar + gold buttons!
        t.fillStyle = rgbCss(style.skin);
        t.fillRect(102, 20, 52, 184);
        t.strokeStyle = '#0b0f1d'; t.lineWidth = 5; t.strokeRect(102, 20, 52, 184);
        t.strokeStyle = '#991b1b'; t.lineWidth = 6;
        t.beginPath(); t.moveTo(110, 74); t.lineTo(146, 114); t.moveTo(146, 74); t.lineTo(110, 114); t.stroke();
        t.fillStyle = '#facc15';
        for (const by of [70, 120, 170]) { t.beginPath(); t.arc(92, by, 7, 0, Math.PI * 2); t.fill(); t.strokeStyle = '#0b0f1d'; t.lineWidth = 3; t.stroke(); }
      } else if (charId === 'black_nika') {
        // Glowing crimson X-scar across obsidian chest!
        t.strokeStyle = '#ef4444'; t.lineWidth = 10;
        t.beginPath(); t.moveTo(102, 68); t.lineTo(154, 134); t.moveTo(154, 68); t.lineTo(102, 134); t.stroke();
      } else if (charId === 'ronaldo') {
        // Crisp crimson/green #7 Portugal kit on front AND back!
        t.fillStyle = '#15803d'; t.fillRect(0, 0, 256, 40);
        t.fillStyle = '#fde047'; t.font = '900 84px system-ui, sans-serif'; t.textAlign = 'center';
        t.strokeStyle = '#0b0f1d'; t.lineWidth = 6;
        t.strokeText('7', 128, 152); t.fillText('7', 128, 152);
        // Back #7 (split at wrap seam x=0 / x=256!)
        t.strokeText('7', 0, 152); t.fillText('7', 0, 152);
        t.strokeText('7', 256, 152); t.fillText('7', 256, 152);
      } else if (charId === 'sanji') {
        // Double-breasted black suit + crisp white shirt + cyan tie + gold buttons!
        t.fillStyle = '#f8fafc'; t.beginPath(); t.moveTo(104, 22); t.lineTo(152, 22); t.lineTo(128, 108); t.closePath(); t.fill();
        t.fillStyle = '#38bdf8'; t.fillRect(122, 26, 12, 82);
        t.fillStyle = '#facc15';
        for (const bx of [104, 152]) for (const by of [126, 166]) { t.beginPath(); t.arc(bx, by, 6, 0, Math.PI * 2); t.fill(); }
      } else if (charId === 'cody') {
        // 212th Orange Clone Chest Armor Markings!
        t.fillStyle = '#f97316';
        t.fillRect(72, 42, 112, 42);
        t.fillRect(92, 92, 72, 34);
        t.strokeStyle = '#0b0f1d'; t.lineWidth = 5;
        t.strokeRect(72, 42, 112, 42);
        t.strokeRect(92, 92, 72, 34);
      } else if (charId === 'sir_harrington') {
        // Gleaming Knight Cuirass + Crimson & Gold Cross Crest!
        t.fillStyle = '#dc2626';
        t.fillRect(118, 52, 20, 116);
        t.fillRect(88, 86, 80, 22);
        t.strokeStyle = '#facc15'; t.lineWidth = 4;
        t.strokeRect(118, 52, 20, 116);
        t.strokeRect(88, 86, 80, 22);
      } else if (charId === 'sanan' || charId === 'custom') {
        // Modern Zip-Up Hoodie with bright zipper & drawstrings!
        t.strokeStyle = '#ffffff'; t.lineWidth = 6;
        t.beginPath(); t.moveTo(128, 28); t.lineTo(128, 206); t.stroke();
        t.strokeStyle = '#0b0f1d'; t.lineWidth = 3;
        t.beginPath(); t.moveTo(123, 28); t.lineTo(123, 206); t.moveTo(133, 28); t.lineTo(133, 206); t.stroke();
        t.fillStyle = '#facc15'; t.beginPath(); t.arc(112, 86, 5, 0, Math.PI * 2); t.arc(144, 86, 5, 0, Math.PI * 2); t.fill();
      } else if (charId === 'lil_timmy') {
        // Bright playful striped tee!
        t.fillStyle = '#fde047'; t.fillRect(0, 74, 256, 26);
        t.fillStyle = '#f43f5e'; t.fillRect(0, 128, 256, 26);
      } else if (charId === 'zoro') {
        // Samurai kimono V-wrap + bright green haramaki waist wrap!
        t.strokeStyle = '#0b0f1d'; t.lineWidth = 6;
        t.beginPath(); t.moveTo(96, 24); t.lineTo(154, 152); t.moveTo(160, 24); t.lineTo(106, 152); t.stroke();
        t.fillStyle = '#4ade80'; t.fillRect(0, 152, 256, 56);
        t.strokeStyle = '#15803d'; t.lineWidth = 4;
        t.beginPath(); t.moveTo(0, 170); t.lineTo(256, 170); t.moveTo(0, 190); t.lineTo(256, 190); t.stroke();
      } else if (charId === 'ninja') {
        t.strokeStyle = '#2ec4b6'; t.lineWidth = 14;
        t.beginPath(); t.moveTo(84, 26); t.lineTo(174, 204); t.moveTo(174, 26); t.lineTo(84, 204); t.stroke();
      }

      const bundle = { face: uploadCanvasTex(gl, fc), torso: uploadCanvasTex(gl, tc) };
      texCache[key] = bundle;
      return bundle;
    }

    function ensureInit() {
      if (initFailed) return false;
      if (gl && prog && buffers) return true;
      try {
        if (typeof document === 'undefined') { initFailed = true; return false; }
        glCanvas = document.createElement('canvas');
        const glOpts = { alpha: true, antialias: true, premultipliedAlpha: false, preserveDrawingBuffer: true };
        gl = glCanvas.getContext('webgl', glOpts) || glCanvas.getContext('experimental-webgl', glOpts);
        if (!gl) { initFailed = true; return false; }

        const compile = (type, src) => {
          const sh = gl.createShader(type);
          gl.shaderSource(sh, src);
          gl.compileShader(sh);
          if (!gl.getShaderParameter(sh, gl.COMPILE_STATUS)) return null;
          return sh;
        };
        const vs = compile(gl.VERTEX_SHADER, VS_SRC);
        const fs = compile(gl.FRAGMENT_SHADER, FS_SRC);
        if (!vs || !fs) { initFailed = true; return false; }

        prog = gl.createProgram();
        gl.attachShader(prog, vs);
        gl.attachShader(prog, fs);
        gl.linkProgram(prog);
        if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) { initFailed = true; return false; }

        loc = {
          aPos: gl.getAttribLocation(prog, 'aPos'),
          aNorm: gl.getAttribLocation(prog, 'aNorm'),
          aUV: gl.getAttribLocation(prog, 'aUV'),
          uPartPos: gl.getUniformLocation(prog, 'uPartPos'),
          uPartScale: gl.getUniformLocation(prog, 'uPartScale'),
          uPartRot: gl.getUniformLocation(prog, 'uPartRot'),
          uRigPos: gl.getUniformLocation(prog, 'uRigPos'),
          uRigRot: gl.getUniformLocation(prog, 'uRigRot'),
          uRigScale: gl.getUniformLocation(prog, 'uRigScale'),
          uPivotY: gl.getUniformLocation(prog, 'uPivotY'),
          uCamPos: gl.getUniformLocation(prog, 'uCamPos'),
          uViewport: gl.getUniformLocation(prog, 'uViewport'),
          uFocal: gl.getUniformLocation(prog, 'uFocal'),
          uHorizon: gl.getUniformLocation(prog, 'uHorizon'),
          uOutline: gl.getUniformLocation(prog, 'uOutline'),
          uOutlinePass: gl.getUniformLocation(prog, 'uOutlinePass'),
          uColor: gl.getUniformLocation(prog, 'uColor'),
          uRimColor: gl.getUniformLocation(prog, 'uRimColor'),
          uMetallic: gl.getUniformLocation(prog, 'uMetallic'),
          uEmissive: gl.getUniformLocation(prog, 'uEmissive'),
          uFlash: gl.getUniformLocation(prog, 'uFlash'),
          uUseTex: gl.getUniformLocation(prog, 'uUseTex'),
          uTex: gl.getUniformLocation(prog, 'uTex')
        };

        // Default 1x1 white texture so texture unit 0 is always bound safely
        const wc = document.createElement('canvas');
        wc.width = 2; wc.height = 2;
        const wctx = wc.getContext('2d');
        wctx.fillStyle = '#ffffff'; wctx.fillRect(0, 0, 2, 2);
        whiteTex = uploadCanvasTex(gl, wc);

        // Sculpted High-Poly Smooth Organic Profiles (top +Y -> bottom -Y)!
        const sphereProf = [];
        for (let i = 0; i <= 16; i++) {
          const a = (i / 16) * Math.PI;
          sphereProf.push([Math.sin(a), Math.cos(a)]);
        }
        // Stylized modern head: fuller cranium/cheeks tapering softly to sculpted chin
        const headProf = [
          [0.0, 1.0], [0.46, 0.92], [0.80, 0.72], [0.98, 0.40], [1.02, 0.08],
          [0.95, -0.26], [0.78, -0.60], [0.54, -0.84], [0.24, -0.97], [0.0, -1.0]
        ];
        // Athletic sculpted chest/torso: broad rounded shoulders tapering to sleek waist
        const torsoProf = [
          [0.0, 1.0], [0.68, 0.96], [1.06, 0.76], [1.10, 0.42], [1.00, 0.05],
          [0.86, -0.35], [0.78, -0.74], [0.72, -0.96], [0.0, -1.0]
        ];
        // Sculpted athletic rounded capsule limb
        const capsuleProf = [
          [0.0, 1.0], [0.58, 0.92], [0.94, 0.74], [1.02, 0.32], [0.96, -0.28],
          [0.86, -0.74], [0.52, -0.93], [0.0, -1.0]
        ];
        // Smooth beveled disc (straw hat brim, belts, sun shield, glossy collar!)
        const discProf = [
          [0.0, 1.0], [0.84, 1.0], [0.98, 0.65], [1.0, 0.0], [0.98, -0.65], [0.84, -1.0], [0.0, -1.0]
        ];
        // Smooth curved cone (hair locks, Link cap tail, sleek sword blade!)
        const coneProf = [
          [0.0, 1.0], [0.16, 0.72], [0.42, 0.30], [0.72, -0.22], [0.96, -0.72], [0.92, -0.94], [0.0, -1.0]
        ];
        // Sculpted domed heraldic shield
        const shieldProf = [
          [0.0, 1.0], [0.82, 0.94], [1.04, 0.62], [0.98, 0.12], [0.80, -0.38], [0.48, -0.78], [0.16, -0.96], [0.0, -1.0]
        ];

        // Realistic sculpted asymmetric human head (fuller cranium, sculpted jaw & chin!)
        const humanHeadRings = [
          [1.00, 0.00, 0.00, -0.04],
          [0.92, 0.52, 0.56, -0.05],
          [0.74, 0.86, 0.92, -0.05],
          [0.44, 1.00, 1.04, -0.04],
          [0.10, 0.98, 1.00, 0.00],
          [-0.24, 0.90, 0.94, 0.04],
          [-0.56, 0.74, 0.82, 0.08],
          [-0.82, 0.48, 0.58, 0.11],
          [-0.96, 0.20, 0.28, 0.10],
          [-1.00, 0.00, 0.00, 0.08]
        ];
        // Realistic athletic human torso (sloping trapezius shoulders -> chest -> slim waist -> hips!)
        const humanTorsoRings = [
          [1.00, 0.00, 0.00, 0.00],
          [0.96, 0.46, 0.36, 0.00],
          [0.82, 0.96, 0.62, 0.02],
          [0.56, 1.12, 0.74, 0.06],
          [0.24, 1.02, 0.72, 0.05],
          [-0.12, 0.86, 0.64, 0.01],
          [-0.48, 0.78, 0.60, 0.00],
          [-0.82, 0.88, 0.66, -0.01],
          [-0.96, 0.68, 0.52, 0.00],
          [-1.00, 0.00, 0.00, 0.00]
        ];
        // Sculpted athletic human limb (natural muscle curve tapering cleanly into joints!)
        const humanLimbRings = [
          [1.00, 0.00, 0.00, 0.00],
          [0.92, 0.72, 0.72, 0.00],
          [0.64, 1.02, 1.04, 0.02],
          [0.22, 0.96, 1.00, 0.03],
          [-0.26, 0.84, 0.88, 0.01],
          [-0.72, 0.74, 0.76, 0.00],
          [-0.94, 0.54, 0.56, 0.00],
          [-1.00, 0.00, 0.00, 0.00]
        ];
        // Realistic sculpted asymmetric sneaker / boot (heel at -Z, rounded toe extending +Z!)
        const humanBootRings = [
          [1.00, 0.00, 0.00, -0.18],
          [0.86, 0.66, 0.68, -0.18],
          [0.44, 0.78, 0.88, -0.06],
          [0.02, 0.94, 1.18, 0.20],
          [-0.46, 1.02, 1.32, 0.28],
          [-0.86, 1.00, 1.30, 0.26],
          [-1.00, 0.00, 0.00, 0.20]
        ];
        // Curved organic swept anime/Pixar hair lock (curved spine, flat-oval cross-section — NO CONES!)
        const hairSweepRings = [
          [1.00, 0.00, 0.00, -0.62],
          [0.82, 0.26, 0.16, -0.44],
          [0.46, 0.62, 0.36, -0.18],
          [0.00, 0.94, 0.54, 0.04],
          [-0.48, 0.98, 0.58, 0.14],
          [-0.86, 0.68, 0.42, 0.12],
          [-1.00, 0.00, 0.00, 0.08]
        ];
        // Curved draped fabric Hero cap tail (arcs smoothly backward & downward — NO rigid cone!)
        const capDrapeRings = [
          [1.00, 0.00, 0.00, 0.10],
          [0.84, 0.98, 0.96, 0.06],
          [0.46, 0.92, 0.88, -0.22],
          [0.02, 0.74, 0.68, -0.64],
          [-0.44, 0.50, 0.44, -1.04],
          [-0.82, 0.24, 0.20, -1.32],
          [-1.00, 0.00, 0.00, -1.44]
        ];

        buffers = {
          sphere: uploadMesh(gl, buildSmoothLathe(sphereProf, 26)),
          head: uploadMesh(gl, buildSculptedLoft(humanHeadRings, 28)),
          humanHead: uploadMesh(gl, buildSculptedLoft(humanHeadRings, 28)),
          torso: uploadMesh(gl, buildSmoothLathe(torsoProf, 26)),
          humanTorso: uploadMesh(gl, buildSculptedLoft(humanTorsoRings, 28)),
          capsule: uploadMesh(gl, buildSmoothLathe(capsuleProf, 22)),
          humanLimb: uploadMesh(gl, buildSculptedLoft(humanLimbRings, 24)),
          humanBoot: uploadMesh(gl, buildSculptedLoft(humanBootRings, 22)),
          hairSweep: uploadMesh(gl, buildSculptedLoft(hairSweepRings, 18)),
          capDrape: uploadMesh(gl, buildSculptedLoft(capDrapeRings, 22)),
          clothCape: uploadMesh(gl, buildClothCape()),
          swordBlade: uploadMesh(gl, buildSwordBlade()),
          disc: uploadMesh(gl, buildSmoothLathe(discProf, 28)),
          cone: uploadMesh(gl, buildSmoothLathe(coneProf, 22)),
          shield: uploadMesh(gl, buildSmoothLathe(shieldProf, 22)),
          torus: uploadMesh(gl, buildSmoothTorus(30, 14, 1.0, 0.12)),
          cube: uploadMesh(gl, buildSmoothCube())
        };
        return true;
      } catch (_err) {
        initFailed = true;
        return false;
      }
    }

    function renderParts(ctx, parts, rigOpts) {
      if (!ensureInit()) return false;
      const W = Math.max(64, Math.round(rigOpts.W || 1080));
      const H = Math.max(64, Math.round(rigOpts.H || 520));
      const dpr = Math.min(2, (typeof window !== 'undefined' && window.devicePixelRatio) || 1);
      const pw = Math.round(W * dpr);
      const ph = Math.round(H * dpr);
      if (glCanvas.width !== pw || glCanvas.height !== ph) {
        glCanvas.width = pw;
        glCanvas.height = ph;
      }

      gl.viewport(0, 0, pw, ph);
      gl.clearColor(0, 0, 0, 0);
      gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
      gl.enable(gl.DEPTH_TEST);
      gl.depthFunc(gl.LEQUAL);
      // Camera looks down +Z (left-handed NDC), so outward-wound meshes project CW!
      gl.frontFace(gl.CW);

      gl.useProgram(prog);
      const rigScale = rigOpts.scale || 1;
      const pivotY = (rigOpts.pivotY || 0) * rigScale;
      const focal = Math.min(W * 0.58, 600);
      const rimRgb = rigOpts.rimRgb || [56, 189, 248];
      const outlineThick = (typeof rigOpts.outlineThickness === 'number' ? rigOpts.outlineThickness : 0.024) * rigScale;
      const heroTex = (rigOpts.charId && rigOpts.heroStyle) ? getHeroTextures(rigOpts.charId, rigOpts.heroStyle) : null;

      gl.uniform3f(loc.uRigPos, rigOpts.wx || 0, rigOpts.wy || 0, rigOpts.wz || 0);
      gl.uniform3f(loc.uRigRot, rigOpts.pitch || 0, rigOpts.yaw || 0, rigOpts.roll || 0);
      gl.uniform1f(loc.uRigScale, rigScale);
      gl.uniform1f(loc.uPivotY, pivotY);
      gl.uniform3f(loc.uCamPos, rigOpts.camX || 0, rigOpts.camY || 3.55, rigOpts.camZ || -4.6);
      gl.uniform2f(loc.uViewport, W, H);
      gl.uniform1f(loc.uFocal, focal);
      gl.uniform1f(loc.uHorizon, 0.30);
      gl.uniform3f(loc.uRimColor, rimRgb[0] / 255, rimRgb[1] / 255, rimRgb[2] / 255);
      gl.uniform1f(loc.uFlash, rigOpts.flash ? 1.0 : 0.0);

      gl.activeTexture(gl.TEXTURE0);
      gl.bindTexture(gl.TEXTURE_2D, whiteTex);
      gl.uniform1i(loc.uTex, 0);

      gl.enableVertexAttribArray(loc.aPos);
      gl.enableVertexAttribArray(loc.aNorm);
      gl.enableVertexAttribArray(loc.aUV);

      function bindShape(shapeKey, lastKey) {
        const mesh = buffers[shapeKey];
        if (shapeKey !== lastKey) {
          gl.bindBuffer(gl.ARRAY_BUFFER, mesh.pBuf);
          gl.vertexAttribPointer(loc.aPos, 3, gl.FLOAT, false, 0, 0);
          gl.bindBuffer(gl.ARRAY_BUFFER, mesh.nBuf);
          gl.vertexAttribPointer(loc.aNorm, 3, gl.FLOAT, false, 0, 0);
          gl.bindBuffer(gl.ARRAY_BUFFER, mesh.uBuf);
          gl.vertexAttribPointer(loc.aUV, 2, gl.FLOAT, false, 0, 0);
          gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, mesh.iBuf);
        }
        return mesh;
      }

      // PASS 1: Bold Black Anime Ink Outlines (GPU Inverted-Hull Culling!)
      let lastShape = null;
      if (outlineThick > 0.001 && !rigOpts.flash) {
        gl.enable(gl.CULL_FACE);
        gl.cullFace(gl.FRONT);
        gl.uniform1f(loc.uOutlinePass, 1.0);
        gl.uniform1f(loc.uUseTex, 0.0);
        for (let i = 0; i < parts.length; i++) {
          const p = parts[i];
          if (p.noOutline || p.emissive || p.shape === 'clothCape') continue;
          const shapeKey = buffers[p.shape] ? p.shape : 'capsule';
          const mesh = bindShape(shapeKey, lastShape);
          lastShape = shapeKey;
          gl.uniform1f(loc.uOutline, typeof p.outline === 'number' ? p.outline * rigScale : outlineThick);
          gl.uniform3f(loc.uPartPos, p.x || 0, p.y || 0, p.z || 0);
          gl.uniform3f(loc.uPartScale, p.sx || 0.2, p.sy || 0.2, p.sz || 0.2);
          gl.uniform3f(loc.uPartRot, p.rx || 0, p.ry || 0, p.rz || 0);
          gl.drawElements(gl.TRIANGLES, mesh.count, gl.UNSIGNED_SHORT, 0);
        }
      }

      // PASS 2: Crisp 3-Tone Anime Cel-Shaded Fill + Hand-Drawn UV Face & Outfit Textures!
      gl.uniform1f(loc.uOutlinePass, 0.0);
      gl.uniform1f(loc.uOutline, 0.0);
      let boundTex = whiteTex;
      let cullingEnabled = true;
      gl.enable(gl.CULL_FACE);
      gl.cullFace(gl.BACK);

      for (let i = 0; i < parts.length; i++) {
        const p = parts[i];
        const shapeKey = buffers[p.shape] ? p.shape : 'capsule';
        const mesh = bindShape(shapeKey, lastShape);
        lastShape = shapeKey;

        const twoSided = shapeKey === 'clothCape' || shapeKey === 'torus';
        if (twoSided && cullingEnabled) {
          gl.disable(gl.CULL_FACE);
          cullingEnabled = false;
        } else if (!twoSided && !cullingEnabled) {
          gl.enable(gl.CULL_FACE);
          gl.cullFace(gl.BACK);
          cullingEnabled = true;
        }

        const wantTex = (p.texKind && heroTex && heroTex[p.texKind]) ? heroTex[p.texKind] : whiteTex;
        if (wantTex !== boundTex) {
          gl.bindTexture(gl.TEXTURE_2D, wantTex);
          boundTex = wantTex;
        }
        gl.uniform1f(loc.uUseTex, wantTex !== whiteTex ? 1.0 : 0.0);

        const rgb = p.rgb || [148, 163, 184];
        gl.uniform3f(loc.uPartPos, p.x || 0, p.y || 0, p.z || 0);
        gl.uniform3f(loc.uPartScale, p.sx || 0.2, p.sy || 0.2, p.sz || 0.2);
        gl.uniform3f(loc.uPartRot, p.rx || 0, p.ry || 0, p.rz || 0);
        gl.uniform3f(loc.uColor, rgb[0] / 255, rgb[1] / 255, rgb[2] / 255);
        gl.uniform1f(loc.uMetallic, p.metallic ? 0.85 : 0.08);
        gl.uniform1f(loc.uEmissive, p.emissive ? 1.0 : 0.0);
        gl.drawElements(gl.TRIANGLES, mesh.count, gl.UNSIGNED_SHORT, 0);
      }

      ctx.drawImage(glCanvas, 0, 0, W, H);
      return true;
    }

    return { renderParts };
  })();

  /**
   * Rotate a 3D point around X, Y, Z axes.
   */
  function rotate3D(v, rx, ry, rz) {
    let x = v[0];
    let y = v[1];
    let z = v[2];
    if (rx) {
      const c = Math.cos(rx);
      const s = Math.sin(rx);
      const ny = y * c - z * s;
      const nz = y * s + z * c;
      y = ny;
      z = nz;
    }
    if (ry) {
      const c = Math.cos(ry);
      const s = Math.sin(ry);
      const nx = x * c + z * s;
      const nz = -x * s + z * c;
      x = nx;
      z = nz;
    }
    if (rz) {
      const c = Math.cos(rz);
      const s = Math.sin(rz);
      const nx = x * c - y * s;
      const ny = x * s + y * c;
      x = nx;
      y = ny;
    }
    return [x, y, z];
  }

  /**
   * Project world 3D coordinates (wx, wy, wz) onto 2D canvas screen coordinates.
   * Camera looks forward along +Z from (camX, camY, camZ).
   */
  function project3D(wx, wy, wz, W, H, camX, camY, camZ) {
    const dz = wz - camZ;
    if (dz <= 0.35) return null;
    const focal = Math.min(W * 0.58, 600);
    const scale = focal / dz;
    const sx = W * 0.5 + (wx - camX) * scale;
    const sy = H * 0.30 - (wy - camY) * scale;
    return { x: sx, y: sy, scale, depth: dz };
  }

  /**
   * Draw a real lit 3D polygon mesh with Painter's algorithm depth-sorting and directional shading!
   */
  function drawMesh3D(ctx, verts, faces, opts) {
    const o = opts || {};
    const cx = o.x || 0;
    const cy = o.y || 0;
    const cz = o.z || 10;
    const sx = o.scaleX || o.scale || 1;
    const sy = o.scaleY || o.scale || 1;
    const sz = o.scaleZ || o.scale || 1;
    const rx = o.rx || 0;
    const ry = o.ry || 0;
    const rz = o.rz || 0;
    const W = o.W;
    const H = o.H;
    const camX = o.camX;
    const camY = o.camY;
    const camZ = o.camZ;
    const rgb = o.rgb || [220, 38, 38];
    const stroke = o.stroke || '#fde047';
    const flash = Boolean(o.flash);

    const worldVerts = verts.map((v) => {
      const r = rotate3D([v[0] * sx, v[1] * sy, v[2] * sz], rx, ry, rz);
      return [r[0] + cx, r[1] + cy, r[2] + cz];
    });

    const projected = worldVerts.map((wv) => project3D(wv[0], wv[1], wv[2], W, H, camX, camY, camZ));

    // Light direction (upper-front-left)
    const lx = -0.35;
    const ly = 0.78;
    const lz = -0.52;

    const polys = [];
    for (let i = 0; i < faces.length; i++) {
      const f = faces[i];
      const pts = [];
      let avgDepth = 0;
      let valid = true;
      for (let k = 0; k < f.length; k++) {
        const p = projected[f[k]];
        if (!p) { valid = false; break; }
        pts.push(p);
        avgDepth += p.depth;
      }
      if (!valid) continue;
      avgDepth /= f.length;

      // Face normal in world space for real 3D shading!
      const v0 = worldVerts[f[0]];
      const v1 = worldVerts[f[1]];
      const v2 = worldVerts[f[2]];
      const ax = v1[0] - v0[0];
      const ay = v1[1] - v0[1];
      const az = v1[2] - v0[2];
      const bx = v2[0] - v0[0];
      const by = v2[1] - v0[1];
      const bz = v2[2] - v0[2];
      let nx = ay * bz - az * by;
      let ny = az * bx - ax * bz;
      let nz = ax * by - ay * bx;
      const len = Math.hypot(nx, ny, nz) || 1;
      nx /= len; ny /= len; nz /= len;
      const shade = TG.Util.clamp(0.42 + Math.max(0, Math.abs(nx * lx + ny * ly + nz * lz)) * 0.75, 0.35, 1.15);
      polys.push({ pts, avgDepth, shade });
    }

    polys.sort((a, b) => b.avgDepth - a.avgDepth);

    ctx.save();
    ctx.lineJoin = 'round';
    for (let i = 0; i < polys.length; i++) {
      const poly = polys[i];
      ctx.beginPath();
      ctx.moveTo(poly.pts[0].x, poly.pts[0].y);
      for (let k = 1; k < poly.pts.length; k++) {
        ctx.lineTo(poly.pts[k].x, poly.pts[k].y);
      }
      ctx.closePath();
      if (flash) {
        ctx.fillStyle = '#ffffff';
      } else {
        const r = Math.min(255, Math.round(rgb[0] * poly.shade));
        const g = Math.min(255, Math.round(rgb[1] * poly.shade));
        const b = Math.min(255, Math.round(rgb[2] * poly.shade));
        ctx.fillStyle = 'rgb(' + r + ',' + g + ',' + b + ')';
      }
      ctx.fill();
      if (stroke) {
        ctx.strokeStyle = flash ? '#fef08a' : stroke;
        ctx.lineWidth = 1.8;
        ctx.stroke();
      }
    }
    ctx.restore();
  }

  /**
   * Parse a 6-digit #RRGGBB hex string into an [r, g, b] array.
   */
  function hexToRgb(hex, fallback) {
    if (typeof hex === 'string' && /^#[0-9a-fA-F]{6}$/.test(hex)) {
      return [
        parseInt(hex.slice(1, 3), 16),
        parseInt(hex.slice(3, 5), 16),
        parseInt(hex.slice(5, 7), 16)
      ];
    }
    return fallback || [148, 163, 184];
  }

  /**
   * Resolve a 3D voxel style profile for every single one of the 14 heroes (Game 6 ONLY!).
   * @param {string} charId
   * @param {Object|null} [customHeroOverride]
   */
  function getHero3DStyle(charId, customHeroOverride) {
    const id = charId || 'sir_harrington';
    const styles = {
      sir_harrington: {
        scale: 1.0,
        skin: [203, 213, 225],
        hair: [220, 38, 38],
        torso: [148, 163, 184],
        pants: [71, 85, 105],
        boots: [51, 65, 85],
        arms: [180, 194, 212],
        belt: [250, 204, 21],
        stroke: '#e2e8f0',
        headgear: 'knight_helm',
        backGear: 'cape',
        backColor: [37, 99, 235],
        weapon: 'knight_sword',
        shield: null
      },
      ninja: {
        scale: 1.0,
        skin: [241, 194, 125],
        hair: [15, 23, 42],
        torso: [24, 30, 48],
        pants: [15, 23, 42],
        boots: [30, 41, 59],
        arms: [24, 30, 48],
        belt: [46, 196, 182],
        stroke: '#475569',
        headgear: 'ninja_band',
        headAccent: [239, 68, 68],
        backGear: 'twin_katanas',
        weapon: 'katana',
        shield: null
      },
      sanan: {
        scale: 1.0,
        skin: [224, 172, 105],
        hair: [24, 24, 32],
        torso: [0, 187, 249],
        pants: [30, 58, 138],
        boots: [239, 68, 68],
        arms: [0, 166, 224],
        belt: [255, 190, 11],
        stroke: '#7dd3fc',
        headgear: 'spiky',
        backGear: 'hood_pack',
        backColor: [2, 132, 199],
        weapon: null,
        shield: null
      },
      luffy: {
        scale: 1.0,
        skin: [241, 194, 125],
        hair: [20, 20, 28],
        torso: [220, 38, 38],
        pants: [37, 99, 235],
        boots: [180, 120, 60],
        arms: [241, 194, 125],
        belt: [250, 204, 21],
        stroke: '#fde047',
        headgear: 'straw_hat',
        backGear: null,
        weapon: null,
        shield: null
      },
      luffy_g5: {
        scale: 1.04,
        skin: [248, 228, 204],
        hair: [248, 250, 252],
        torso: [241, 245, 249],
        pants: [248, 250, 252],
        boots: [226, 232, 240],
        arms: [248, 240, 232],
        belt: [147, 51, 234],
        stroke: '#e9d5ff',
        headgear: 'g5_flames',
        backGear: 'cloud_scarf',
        backColor: [248, 250, 252],
        weapon: null,
        shield: null
      },
      black_nika: {
        scale: 1.06,
        skin: [20, 18, 26],
        hair: [248, 250, 252],
        torso: [16, 14, 22],
        pants: [14, 12, 20],
        boots: [28, 22, 34],
        arms: [18, 16, 24],
        belt: [220, 38, 38],
        stroke: '#ef4444',
        headgear: 'nika_hair',
        backGear: 'nika_cloud_tail',
        backColor: [127, 29, 29],
        weapon: 'lightning_sword',
        shield: 'sun_shield'
      },
      zoro: {
        scale: 1.02,
        skin: [238, 192, 134],
        hair: [34, 197, 94],
        torso: [21, 128, 61],
        pants: [20, 28, 38],
        boots: [15, 23, 32],
        arms: [22, 101, 52],
        belt: [74, 222, 128],
        stroke: '#4ade80',
        headgear: 'spiky',
        backGear: 'hip_katanas',
        weapon: 'katana',
        shield: null
      },
      sanji: {
        scale: 1.0,
        skin: [244, 202, 152],
        hair: [250, 204, 21],
        torso: [24, 26, 36],
        pants: [18, 20, 28],
        boots: [249, 115, 22],
        arms: [24, 26, 36],
        belt: [56, 189, 248],
        stroke: '#fbbf24',
        headgear: 'swept_hair',
        backGear: null,
        weapon: null,
        shield: null,
        fieryBoot: true
      },
      chopper: {
        scale: 0.78,
        skin: [180, 122, 74],
        hair: [160, 102, 58],
        torso: [168, 112, 66],
        pants: [185, 28, 28],
        boots: [92, 56, 30],
        arms: [168, 112, 66],
        belt: [236, 72, 153],
        stroke: '#f472b6',
        headgear: 'chopper_hat',
        backGear: 'backpack',
        backColor: [56, 189, 248],
        weapon: null,
        shield: null
      },
      cody: {
        scale: 1.02,
        skin: [241, 245, 249],
        hair: [249, 115, 22],
        torso: [241, 245, 249],
        pants: [226, 232, 240],
        boots: [249, 115, 22],
        arms: [249, 115, 22],
        belt: [51, 65, 85],
        stroke: '#fb923c',
        headgear: 'clone_helm',
        backGear: 'jetpack',
        backColor: [249, 115, 22],
        weapon: 'dc15_blaster',
        shield: null
      },
      ronaldo: {
        scale: 1.02,
        skin: [226, 174, 122],
        hair: [28, 25, 23],
        torso: [220, 38, 38],
        pants: [21, 128, 61],
        boots: [250, 204, 21],
        arms: [220, 38, 38],
        belt: [250, 204, 21],
        stroke: '#fde047',
        headgear: 'spiky',
        backGear: 'jersey_7',
        weapon: null,
        shield: null,
        soccerOrb: true
      },
      link: {
        scale: 1.0,
        skin: [245, 205, 158],
        hair: [250, 204, 21],
        torso: [22, 163, 74],
        pants: [226, 232, 240],
        boots: [120, 68, 34],
        arms: [22, 163, 74],
        belt: [146, 64, 14],
        stroke: '#86efac',
        headgear: 'link_cap',
        backGear: null,
        weapon: 'master_sword',
        shield: 'hylian_shield'
      },
      lil_timmy: {
        scale: 0.56,
        skin: [248, 210, 170],
        hair: [120, 72, 36],
        torso: [56, 189, 248],
        pants: [37, 99, 235],
        boots: [239, 68, 68],
        arms: [56, 189, 248],
        belt: [250, 204, 21],
        stroke: '#fde047',
        headgear: 'propeller_cap',
        backGear: null,
        weapon: 'ipad',
        shield: null,
        glasses: true
      },
      omega_overlord: {
        scale: 1.05,
        skin: [30, 41, 66],
        hair: [139, 92, 246],
        torso: [30, 41, 66],
        pants: [15, 23, 42],
        boots: [56, 189, 248],
        arms: [51, 65, 85],
        belt: [56, 189, 248],
        stroke: '#38bdf8',
        headgear: 'knight_helm',
        backGear: null,
        weapon: null,
        shield: null
      },
      dr_doom: {
        scale: 1.02,
        skin: [203, 213, 225],
        hair: [22, 163, 74],
        torso: [22, 163, 74],
        pants: [71, 85, 105],
        boots: [100, 116, 139],
        arms: [148, 163, 184],
        belt: [120, 68, 34],
        stroke: '#4ade80',
        headgear: 'shadow_hood',
        backGear: 'cape',
        backColor: [21, 128, 61],
        weapon: null,
        shield: null
      }
    };

    if (id === 'custom') {
      const cfg = customHeroOverride ||
        (TG.Game && TG.Game.Characters && typeof TG.Game.Characters.getCustomHeroConfig === 'function'
          ? TG.Game.Characters.getCustomHeroConfig()
          : {
              headgear: 'spiky',
              hairColor: '#1e293b',
              skinColor: '#f1c27d',
              eyeColor: '#38bdf8',
              outfitColor: '#8b5cf6',
              pantsColor: '#1e3a8a',
              gloveColor: '#facc15',
              accessory: 'cape'
            });
      const headMap = {
        spiky: 'spiky',
        cap: 'arcade_cap',
        crown: 'crown',
        helmet: 'knight_helm',
        bandana: 'ninja_band',
        hood: 'shadow_hood'
      };
      const accMap = {
        none: null,
        cape: 'cape',
        visor: null,
        scarf: 'cloud_scarf',
        backpack: 'backpack'
      };
      return {
        scale: 1.0,
        skin: hexToRgb(cfg.skinColor, [241, 194, 125]),
        hair: hexToRgb(cfg.hairColor, [30, 41, 59]),
        torso: hexToRgb(cfg.outfitColor, [139, 92, 246]),
        pants: hexToRgb(cfg.pantsColor, [30, 58, 138]),
        boots: hexToRgb(cfg.gloveColor, [250, 204, 21]),
        arms: hexToRgb(cfg.outfitColor, [139, 92, 246]),
        belt: hexToRgb(cfg.gloveColor, [250, 204, 21]),
        stroke: cfg.gloveColor || '#fde047',
        headgear: headMap[cfg.headgear] || 'spiky',
        headAccent: hexToRgb(cfg.gloveColor, [250, 204, 21]),
        backGear: accMap[cfg.accessory] || null,
        backColor: hexToRgb(cfg.gloveColor, [250, 204, 21]),
        weapon: null,
        shield: null,
        visor: cfg.accessory === 'visor',
        visorColor: hexToRgb(cfg.eyeColor, [56, 189, 248])
      };
    }

    return styles[id] || styles.sir_harrington;
  }

  /**
   * Render a collection of smooth 3D spheres, capsules, cones & tapered meshes as ONE unified
   * globally depth-sorted 3D character with outward backface culling & specular shading!
   */
  function drawBoxList3D(ctx, parts, rigOpts) {
    // Use real GPU WebGL smooth per-pixel PBR shading whenever available (silky smooth, zero facets!)
    if (WebGLHeroRenderer.renderParts(ctx, parts, rigOpts)) {
      return;
    }
    const W = rigOpts.W;
    const H = rigOpts.H;
    const camX = rigOpts.camX;
    const camY = rigOpts.camY;
    const camZ = rigOpts.camZ;
    const wx = rigOpts.wx;
    const wy = rigOpts.wy;
    const wz = rigOpts.wz;
    const rigScale = rigOpts.scale || 1;
    const rigPitch = rigOpts.pitch || 0;
    const rigYaw = rigOpts.yaw || 0;
    const rigRoll = rigOpts.roll || 0;
    const pivotY = (rigOpts.pivotY || 0.85) * rigScale;
    const flash = Boolean(rigOpts.flash);
    // Top-left-front directional light + half-vector for smooth glossy highlights!
    const lx = -0.34;
    const ly = 0.78;
    const lz = -0.52;
    const hx = -0.18;
    const hy = 0.48;
    const hz = -0.86;

    const polys = [];

    for (let pIdx = 0; pIdx < parts.length; pIdx++) {
      const part = parts[pIdx];
      const mesh = HERO_MESHES[part.shape || 'capsule'] || HERO_MESHES.capsule;
      const baseVerts = mesh.verts;
      const baseFaces = mesh.faces;
      const sx = (part.sx || 0.2) * rigScale;
      const sy = (part.sy || 0.2) * rigScale;
      const sz = (part.sz || 0.2) * rigScale;
      const lx0 = (part.x || 0) * rigScale;
      const ly0 = (part.y || 0) * rigScale;
      const lz0 = (part.z || 0) * rigScale;
      const prx = part.rx || 0;
      const pry = part.ry || 0;
      const prz = part.rz || 0;

      const worldVerts = [];
      for (let i = 0; i < baseVerts.length; i++) {
        const v = baseVerts[i];
        let pt = rotate3D([v[0] * sx, v[1] * sy, v[2] * sz], prx, pry, prz);
        pt = [pt[0] + lx0, pt[1] + ly0 - pivotY, pt[2] + lz0];
        pt = rotate3D(pt, rigPitch, rigYaw, rigRoll);
        worldVerts.push([pt[0] + wx, pt[1] + wy + pivotY, pt[2] + wz]);
      }

      for (let fIdx = 0; fIdx < baseFaces.length; fIdx++) {
        const f = baseFaces[fIdx];
        const a = worldVerts[f[0]];
        const b = worldVerts[f[1]];
        const c = worldVerts[f[2]];
        const ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2];
        const vx = c[0] - a[0], vy = c[1] - a[1], vz = c[2] - a[2];
        const nx = uy * vz - uz * vy;
        const ny = uz * vx - ux * vz;
        const nz = ux * vy - uy * vx;

        // Backface cull strictly away-facing polygons (skip for non-convex torus rings)
        if (part.shape !== 'torus') {
          const fcx = (a[0] + b[0] + c[0]) / 3;
          const fcy = (a[1] + b[1] + c[1]) / 3;
          const fcz = (a[2] + b[2] + c[2]) / 3;
          if ((fcx - camX) * nx + (fcy - camY) * ny + (fcz - camZ) * nz > 0.02) {
            continue;
          }
        }

        const pts = [];
        let depthSum = 0;
        let visible = true;
        for (let k = 0; k < f.length; k++) {
          const wv = worldVerts[f[k]];
          const pr = project3D(wv[0], wv[1], wv[2], W, H, camX, camY, camZ);
          if (!pr) {
            visible = false;
            break;
          }
          pts.push(pr);
          depthSum += pr.depth;
        }
        if (!visible) continue;

        const len = Math.hypot(nx, ny, nz) || 1;
        const nnx = nx / len;
        const nny = ny / len;
        const nnz = nz / len;
        const diff = Math.max(0, nnx * lx + nny * ly + nnz * lz);
        const skyBounce = Math.max(0, nny) * 0.14;
        const rim = Math.pow(Math.max(0, 1 - Math.abs(nnz)), 1.6) * 0.24;
        const spec = Math.pow(Math.max(0, nnx * hx + nny * hy + nnz * hz), 14) * (part.metallic ? 0.42 : 0.28);
        const shade = TG.Util.clamp(0.42 + diff * 0.64 + skyBounce + rim * 0.6, 0.32, 1.2);
        polys.push({
          pts,
          avgDepth: depthSum / f.length,
          shade,
          spec,
          rim,
          rimRgb: rigOpts.rimRgb || [96, 165, 250],
          emissive: Boolean(part.emissive),
          rgb: part.rgb || [148, 163, 184],
          stroke: part.stroke || null
        });
      }
    }

    polys.sort((a, b) => b.avgDepth - a.avgDepth);

    ctx.save();
    ctx.lineJoin = 'round';
    for (let i = 0; i < polys.length; i++) {
      const poly = polys[i];
      ctx.beginPath();
      ctx.moveTo(poly.pts[0].x, poly.pts[0].y);
      for (let k = 1; k < poly.pts.length; k++) {
        ctx.lineTo(poly.pts[k].x, poly.pts[k].y);
      }
      ctx.closePath();
      let fillStyle;
      if (flash) {
        fillStyle = '#ffffff';
      } else if (poly.emissive) {
        fillStyle = 'rgb(' + poly.rgb[0] + ',' + poly.rgb[1] + ',' + poly.rgb[2] + ')';
      } else {
        const boost = Math.round(poly.spec * 255);
        const rimAmt = poly.rim * 0.32;
        const r = Math.min(255, Math.round(poly.rgb[0] * poly.shade + poly.rimRgb[0] * rimAmt) + boost);
        const g = Math.min(255, Math.round(poly.rgb[1] * poly.shade + poly.rimRgb[1] * rimAmt) + boost);
        const b = Math.min(255, Math.round(poly.rgb[2] * poly.shade + poly.rimRgb[2] * rimAmt) + boost);
        fillStyle = 'rgb(' + r + ',' + g + ',' + b + ')';
      }
      ctx.fillStyle = fillStyle;
      ctx.fill();
      ctx.strokeStyle = poly.stroke ? (flash ? '#fef08a' : poly.stroke) : fillStyle;
      ctx.lineWidth = poly.stroke ? 1.05 : 0.72;
      ctx.stroke();
    }
    ctx.restore();
  }

  /**
   * Draw a realistic, animated modern 3D HUMAN Hero (6-head heroic proportions, seamless sculpted
   * torso/shoulders, natural 2-segment human arms & legs, sculpted sneakers/boots, expressive human
   * face, curved hair sweeps, draped cloth capes & flat metallic swords — ZERO cone shapes!).
   * Used ONLY in Game 6 (in-game + Game 6 preview card); Games 1-5 stay classic 16-bit pixel art!
   */
  function drawHero3D(ctx, charId, wx, wy, wz, opts) {
    const o = opts || {};
    const time = o.time || 0;
    const pose = o.pose || 'idle';
    const walkPhase = o.walkPhase || 0;
    const isMoving = Boolean(o.isMoving);
    const dodgeProgress = o.dodgeProgress || 0;
    const style = getHero3DStyle(charId, o.customHero);
    const id = charId || 'sir_harrington';

    // Realistic animated human motion: breathing, hip sway, natural knee-bend run cycle!
    const breath = Math.sin(time * 2.8) * 0.016;
    const stride = isMoving ? Math.sin(walkPhase) * 0.52 : 0;
    const kneeL = isMoving ? Math.max(0, -Math.sin(walkPhase)) * 0.56 : 0.05;
    const kneeR = isMoving ? Math.max(0, Math.sin(walkPhase)) * 0.56 : 0.05;
    const bob = pose === 'victory'
      ? Math.abs(Math.sin(time * 6.5)) * 0.26
      : (pose === 'jump'
        ? Math.sin(dodgeProgress * Math.PI) * 0.64
        : (isMoving ? Math.abs(Math.sin(walkPhase)) * 0.065 : Math.sin(time * 2.8) * 0.018));

    const lLegRx = pose === 'jump' ? 0.58 : stride;
    const rLegRx = pose === 'jump' ? -0.58 : -stride;
    const lArmRx = pose === 'victory' ? -2.65 : (pose === 'jump' ? -0.82 : (-0.18 - stride * 0.62));
    const rArmRx = pose === 'victory' ? -2.65 : (pose === 'punch' ? -1.42 : (pose === 'jump' ? -0.82 : (-0.24 + stride * 0.62)));

    let rigPitch = pose === 'ko' ? Math.PI * 0.48 : (pose === 'punch' ? 0.14 : (isMoving ? 0.11 : 0.02));
    let rigRoll = isMoving ? Math.sin(walkPhase) * 0.035 : Math.sin(time * 1.6) * 0.015;
    let rigYaw = (o.yaw || 0) + (isMoving ? Math.sin(walkPhase) * 0.06 : 0);
    if (pose === 'jump' && dodgeProgress > 0) {
      const dir = o.dodgeDir || 1;
      rigRoll = dodgeProgress * Math.PI * 2 * -dir;
      rigPitch = 0.28;
    } else if (pose === 'victory') {
      rigYaw = Math.sin(time * 3.2) * 0.45;
    }

    const isArmored = id === 'sir_harrington' || id === 'cody';
    const parts = [];

    // 1. REALISTIC HUMAN LEGS (Long athletic thighs + tapered shins + sculpted asymmetric boots/sneakers!)
    const leftBootRgb = style.boots;
    const rightBootRgb = style.fieryBoot ? [249, 115, 22] : style.boots;
    const lThighZ = Math.sin(lLegRx) * 0.13;
    const rThighZ = Math.sin(rLegRx) * 0.13;
    const lShinZ = lThighZ + Math.sin(lLegRx - kneeL) * 0.15;
    const rShinZ = rThighZ + Math.sin(rLegRx - kneeR) * 0.15;
    const shinRgb = (id === 'luffy' || id === 'ronaldo' || id === 'chopper') ? style.skin : style.pants;

    // Seamless athletic thighs & calves (NO golf-ball knee joints!)
    parts.push({ shape: 'humanLimb', x: -0.125, y: 0.64, z: lThighZ, sx: 0.095, sy: 0.24, sz: 0.102, rx: lLegRx, rgb: style.pants, metallic: isArmored, roughness: 0.62 });
    parts.push({ shape: 'humanLimb', x: 0.125, y: 0.64, z: rThighZ, sx: 0.095, sy: 0.24, sz: 0.102, rx: rLegRx, rgb: style.pants, metallic: isArmored, roughness: 0.62 });
    parts.push({ shape: 'humanLimb', x: -0.125, y: 0.28, z: lShinZ, sx: 0.074, sy: 0.22, sz: 0.080, rx: lLegRx - kneeL, rgb: shinRgb, roughness: 0.58 });
    parts.push({ shape: 'humanLimb', x: 0.125, y: 0.28, z: rShinZ, sx: 0.074, sy: 0.22, sz: 0.080, rx: rLegRx - kneeR, rgb: shinRgb, roughness: 0.58 });
    // Realistic sculpted asymmetric shoes/boots with forward toe-box & clean sole!
    parts.push({ shape: 'humanBoot', x: -0.125, y: 0.09, z: lShinZ + 0.02, sx: 0.088, sy: 0.085, sz: 0.115, rx: (lLegRx - kneeL) * 0.35, rgb: leftBootRgb, metallic: isArmored, roughness: 0.38 });
    parts.push({ shape: 'humanBoot', x: 0.125, y: 0.09, z: rShinZ + 0.02, sx: 0.088, sy: 0.085, sz: 0.115, rx: (rLegRx - kneeR) * 0.35, rgb: rightBootRgb, metallic: isArmored, emissive: Boolean(style.fieryBoot), roughness: 0.38 });
    if (style.fieryBoot) {
      parts.push({ shape: 'hairSweep', x: 0.125, y: 0.28 + Math.sin(time * 16) * 0.04, z: rShinZ - 0.04, sx: 0.09, sy: 0.22, sz: 0.10, rgb: [251, 146, 60], emissive: true });
    }

    // 2. ANIME CEL-SHADED HERO TORSO (UV-mapped hand-drawn outfit texture + bold ink outlines!)
    const hasTunicHem = id === 'link' || id === 'zoro' || id === 'sanji' || id === 'sanan' || id === 'luffy_g5';
    if (hasTunicHem) {
      parts.push({ shape: 'humanTorso', x: 0, y: 0.78, z: 0, sx: 0.232, sy: 0.15, sz: 0.215, rx: Math.PI, rgb: style.torso });
    }
    parts.push({
      shape: 'humanTorso',
      x: 0, y: 1.14, z: 0,
      sx: 0.262 + breath, sy: 0.345, sz: 0.228 + breath,
      rgb: style.torso, metallic: isArmored, texKind: 'torso'
    });
    // Clean collar trim for collared outfits
    if (id === 'link') {
      parts.push({ shape: 'disc', x: 0, y: 1.44, z: 0, sx: 0.145, sy: 0.04, sz: 0.13, rgb: [21, 128, 61] });
    } else if (!isArmored && id !== 'luffy' && id !== 'black_nika' && id !== 'sanji') {
      parts.push({ shape: 'disc', x: 0, y: 1.44, z: -0.01, sx: 0.145, sy: 0.04, sz: 0.135, rgb: style.belt });
    }
    // Natural slender human neck
    parts.push({ shape: 'humanLimb', x: 0, y: 1.51, z: 0.01, sx: 0.072, sy: 0.095, sz: 0.074, rgb: style.skin });

    // 3. STYLIZED ANIME ARMS (Clean athletic shoulders, elbow bend, tapered forearm & bold hands!)
    const armX = 0.295;
    const lArmZ = -Math.sin(lArmRx) * 0.14;
    const rArmZ = -Math.sin(rArmRx) * 0.18 + (pose === 'punch' ? 0.22 : 0);
    const lArmY = pose === 'victory' ? 1.54 : 1.23;
    const rArmY = pose === 'victory' ? 1.54 : (pose === 'punch' ? 1.30 : 1.23);
    const forearmRgb = (id === 'luffy' || id === 'zoro' || id === 'ronaldo') ? style.skin : style.arms;
    const gloveRgb = (id === 'sir_harrington' || id === 'cody' || id === 'ninja') ? style.boots : style.skin;

    parts.push({ shape: 'humanLimb', x: -armX, y: lArmY, z: lArmZ * 0.5, sx: 0.076, sy: 0.188, sz: 0.080, rx: lArmRx, rz: 0.14, rgb: style.arms, metallic: isArmored });
    parts.push({ shape: 'humanLimb', x: armX, y: rArmY, z: rArmZ * 0.5, sx: 0.076, sy: 0.188, sz: 0.080, rx: rArmRx, rz: -0.14, rgb: style.arms, metallic: isArmored });

    const lForeY = pose === 'victory' ? 1.76 : lArmY - 0.23;
    const rForeY = pose === 'victory' ? 1.76 : (pose === 'punch' ? rArmY + 0.04 : rArmY - 0.23);
    const lForeZ = lArmZ + (pose === 'victory' ? 0 : 0.12);
    const rForeZ = rArmZ + (pose === 'victory' ? 0 : (pose === 'punch' ? 0.26 : 0.14));
    parts.push({ shape: 'humanLimb', x: -armX - 0.035, y: lForeY, z: lForeZ, sx: 0.064, sy: 0.168, sz: 0.068, rx: pose === 'victory' ? -2.75 : (lArmRx - 0.52), rgb: forearmRgb });
    parts.push({ shape: 'humanLimb', x: armX + 0.035, y: rForeY, z: rForeZ, sx: 0.064, sy: 0.168, sz: 0.068, rx: pose === 'victory' ? -2.75 : (pose === 'punch' ? -1.52 : (rArmRx - 0.52)), rgb: forearmRgb });

    const lHandY = pose === 'victory' ? 1.92 : lForeY - 0.11;
    const rHandY = pose === 'victory' ? 1.92 : (pose === 'punch' ? rForeY + 0.02 : rForeY - 0.11);
    const lHandZ = lForeZ + (pose === 'victory' ? 0 : 0.10);
    const rHandZ = rForeZ + (pose === 'victory' ? 0 : (pose === 'punch' ? 0.16 : 0.11));
    parts.push({ shape: 'sphere', x: -armX - 0.04, y: lHandY, z: lHandZ, sx: 0.070, sy: 0.074, sz: 0.080, rgb: gloveRgb, metallic: isArmored });
    parts.push({ shape: 'sphere', x: armX + 0.04, y: rHandY, z: rHandZ, sx: 0.070, sy: 0.074, sz: 0.080, rgb: gloveRgb, metallic: isArmored });

    // 4. ANIME CEL-SHADED HEAD + UV-MAPPED HAND-DRAWN ANIME FACE (Breath of the Wild / Brawl Stars!)
    const headY = 1.78;
    const hg = style.headgear;
    const isFullHelmOrMask = hg === 'knight_helm' || hg === 'clone_helm' || hg === 'ninja_band';
    parts.push({
      shape: 'humanHead',
      x: 0, y: headY, z: 0.01,
      sx: isFullHelmOrMask ? 0.258 : 0.248,
      sy: isFullHelmOrMask ? 0.275 : 0.264,
      sz: isFullHelmOrMask ? 0.260 : 0.246,
      rgb: style.skin,
      metallic: isArmored,
      texKind: 'face'
    });
    if (!isFullHelmOrMask) {
      // Clean stylized anime ears (Link & Chopper get distinctive silhouette!)
      const earSx = id === 'chopper' ? 0.088 : (id === 'link' ? 0.068 : 0.044);
      parts.push({ shape: 'sphere', x: -0.242, y: headY, z: -0.01, sx: earSx, sy: 0.064, sz: 0.048, rgb: style.skin });
      parts.push({ shape: 'sphere', x: 0.242, y: headY, z: -0.01, sx: earSx, sy: 0.064, sz: 0.048, rgb: style.skin });
    }

    // 5. BOLD ANIME CEL-SHADED HAIRSTYLES & DRAPED HEADGEAR (ZERO CONE SHAPES!)
    if (hg === 'knight_helm') {
      // Curved horsehair knight plume (smooth draped cloth curve!)
      parts.push({ shape: 'capDrape', x: 0, y: headY + 0.24, z: -0.04, sx: 0.078, sy: 0.25, sz: 0.24, rgb: style.hair });
    } else if (hg === 'ninja_band') {
      const fl = Math.sin(time * 8) * 0.14;
      parts.push({ shape: 'hairSweep', x: -0.06, y: headY - 0.04, z: -0.34, sx: 0.06, sy: 0.25, sz: 0.13, rx: -0.45 + fl, rgb: style.headAccent || [239, 68, 68] });
      parts.push({ shape: 'hairSweep', x: 0.06, y: headY - 0.08, z: -0.36, sx: 0.06, sy: 0.23, sz: 0.13, rx: -0.55 - fl, rgb: style.headAccent || [239, 68, 68] });
    } else if (hg === 'straw_hat') {
      // Luffy's iconic anime hair bangs + wide golden Straw Hat with red ribbon!
      parts.push({ shape: 'humanHead', x: 0, y: headY + 0.05, z: -0.035, sx: 0.262, sy: 0.24, sz: 0.255, rgb: style.hair });
      parts.push({ shape: 'hairSweep', x: -0.15, y: headY - 0.06, z: -0.16, sx: 0.11, sy: 0.17, sz: 0.13, rz: 0.22, rgb: style.hair });
      parts.push({ shape: 'hairSweep', x: 0.15, y: headY - 0.06, z: -0.16, sx: 0.11, sy: 0.17, sz: 0.13, rz: -0.22, rgb: style.hair });
      parts.push({ shape: 'disc', x: 0, y: headY + 0.19, z: -0.01, sx: 0.56, sy: 0.036, sz: 0.56, rgb: [250, 204, 21] });
      parts.push({ shape: 'disc', x: 0, y: headY + 0.24, z: -0.01, sx: 0.29, sy: 0.052, sz: 0.29, rgb: [220, 38, 38] });
      parts.push({ shape: 'sphere', x: 0, y: headY + 0.28, z: -0.01, sx: 0.28, sy: 0.16, sz: 0.28, rgb: [250, 204, 21] });
    } else if (hg === 'g5_flames' || hg === 'nika_hair') {
      // Flowing wavy white anime flame hair locks!
      const hairRgb = [248, 250, 252];
      const em = hg === 'g5_flames';
      parts.push({ shape: 'humanHead', x: 0, y: headY + 0.09, z: -0.04, sx: 0.275, sy: 0.24, sz: 0.265, rgb: hairRgb });
      const locks = [
        [-0.20, 0.23, -0.04, 0.45, -0.2], [0, 0.31, -0.06, 0, -0.25], [0.20, 0.23, -0.04, -0.45, -0.2],
        [-0.20, 0.07, -0.20, 0.35, -0.5], [0, 0.11, -0.24, 0, -0.55], [0.20, 0.07, -0.20, -0.35, -0.5],
        [-0.16, -0.08, -0.20, 0.25, -0.3], [0.16, -0.08, -0.20, -0.25, -0.3]
      ];
      for (let s = 0; s < locks.length; s++) {
        const lk = locks[s];
        parts.push({ shape: 'hairSweep', x: lk[0], y: headY + lk[1], z: lk[2], sx: 0.12, sy: 0.19, sz: 0.15, rz: lk[3], rx: lk[4], rgb: hairRgb, emissive: em });
      }
    } else if (hg === 'chopper_hat') {
      parts.push({ shape: 'disc', x: 0, y: headY + 0.18, z: 0, sx: 0.48, sy: 0.046, sz: 0.48, rgb: [236, 72, 153] });
      parts.push({ shape: 'disc', x: 0, y: headY + 0.33, z: 0, sx: 0.29, sy: 0.15, sz: 0.29, rgb: [236, 72, 153] });
      parts.push({ shape: 'sphere', x: 0, y: headY + 0.46, z: 0, sx: 0.28, sy: 0.08, sz: 0.28, rgb: [236, 72, 153] });
      parts.push({ shape: 'humanLimb', x: 0, y: headY + 0.33, z: 0.28, sx: 0.026, sy: 0.12, sz: 0.016, rz: 0.78, rgb: [255, 255, 255], emissive: true });
      parts.push({ shape: 'humanLimb', x: 0, y: headY + 0.33, z: 0.28, sx: 0.026, sy: 0.12, sz: 0.016, rz: -0.78, rgb: [255, 255, 255], emissive: true });
      parts.push({ shape: 'humanLimb', x: -0.40, y: headY + 0.28, z: 0, sx: 0.042, sy: 0.17, sz: 0.042, rz: 0.85, rgb: [120, 68, 34] });
      parts.push({ shape: 'humanLimb', x: 0.40, y: headY + 0.28, z: 0, sx: 0.042, sy: 0.17, sz: 0.042, rz: -0.85, rgb: [120, 68, 34] });
      parts.push({ shape: 'humanLimb', x: -0.49, y: headY + 0.40, z: 0, sx: 0.034, sy: 0.13, sz: 0.034, rz: 0.2, rgb: [120, 68, 34] });
      parts.push({ shape: 'humanLimb', x: 0.49, y: headY + 0.40, z: 0, sx: 0.034, sy: 0.13, sz: 0.034, rz: -0.2, rgb: [120, 68, 34] });
    } else if (hg === 'clone_helm') {
      // 212th Orange Clone Trooper Helmet Visor Brow, Ridge Fin & Antenna!
      parts.push({ shape: 'humanLimb', x: 0, y: headY + 0.24, z: 0, sx: 0.072, sy: 0.21, sz: 0.072, rx: Math.PI / 2, rgb: [249, 115, 22], metallic: true });
      parts.push({ shape: 'disc', x: 0, y: headY + 0.09, z: 0.16, sx: 0.24, sy: 0.028, sz: 0.14, rgb: [249, 115, 22], metallic: true });
      parts.push({ shape: 'humanLimb', x: 0.27, y: headY + 0.17, z: -0.02, sx: 0.026, sy: 0.19, sz: 0.026, rgb: [203, 213, 225], metallic: true });
    } else if (hg === 'link_cap') {
      // Breath of the Wild / Ocarina Anime Blonde Sideburns + Flowing Draped Hero's Cap!
      parts.push({ shape: 'humanHead', x: 0, y: headY + 0.05, z: -0.03, sx: 0.262, sy: 0.245, sz: 0.258, rgb: [250, 204, 21] });
      parts.push({ shape: 'hairSweep', x: -0.20, y: headY - 0.04, z: 0.03, sx: 0.074, sy: 0.19, sz: 0.10, rz: 0.18, rx: 0.15, rgb: [250, 204, 21] });
      parts.push({ shape: 'hairSweep', x: 0.20, y: headY - 0.04, z: 0.03, sx: 0.074, sy: 0.19, sz: 0.10, rz: -0.18, rx: 0.15, rgb: [250, 204, 21] });
      parts.push({ shape: 'hairSweep', x: 0, y: headY - 0.08, z: -0.18, sx: 0.18, sy: 0.16, sz: 0.11, rgb: [250, 204, 21] });
      // Soft draped fabric green cap flowing naturally behind Link's head!
      parts.push({ shape: 'capDrape', x: 0, y: headY + 0.11, z: -0.03, sx: 0.27, sy: 0.26, sz: 0.30, rx: Math.sin(time * 4) * 0.04, rgb: [22, 163, 74] });
    } else if (hg === 'propeller_cap') {
      parts.push({ shape: 'humanHead', x: 0, y: headY + 0.07, z: -0.03, sx: 0.268, sy: 0.22, sz: 0.262, rgb: [239, 68, 68] });
      parts.push({ shape: 'disc', x: 0, y: headY + 0.09, z: 0.16, sx: 0.23, sy: 0.030, sz: 0.20, rgb: [56, 189, 248] });
      parts.push({ shape: 'sphere', x: 0, y: headY + 0.30, z: 0, sx: 0.046, sy: 0.048, sz: 0.046, rgb: [250, 204, 21], metallic: true });
      parts.push({ shape: 'humanLimb', x: 0, y: headY + 0.35, z: 0, sx: 0.034, sy: 0.32, sz: 0.020, rz: Math.PI / 2, ry: time * 16, rgb: [250, 204, 21], emissive: true });
    } else if (hg === 'crown') {
      parts.push({ shape: 'humanHead', x: 0, y: headY + 0.06, z: -0.04, sx: 0.262, sy: 0.23, sz: 0.258, rgb: style.hair });
      parts.push({ shape: 'disc', x: 0, y: headY + 0.28, z: 0, sx: 0.22, sy: 0.082, sz: 0.22, rgb: [250, 204, 21], metallic: true });
    } else if (hg === 'arcade_cap') {
      parts.push({ shape: 'humanHead', x: 0, y: headY + 0.07, z: -0.03, sx: 0.268, sy: 0.22, sz: 0.262, rgb: style.headAccent || [56, 189, 248] });
      parts.push({ shape: 'disc', x: 0, y: headY + 0.09, z: 0.17, sx: 0.24, sy: 0.030, sz: 0.20, rgb: style.headAccent || [56, 189, 248] });
    } else if (hg === 'shadow_hood') {
      parts.push({ shape: 'capDrape', x: 0, y: headY + 0.05, z: 0.02, sx: 0.295, sy: 0.30, sz: 0.29, rgb: style.torso });
    } else {
      // Bold Anime Layered Spiky / Swept Haircut (One Piece / Brawl Stars style — ZERO cones!)
      parts.push({ shape: 'humanHead', x: 0, y: headY + 0.07, z: -0.04, sx: 0.266, sy: 0.24, sz: 0.264, rgb: style.hair });
      parts.push({ shape: 'hairSweep', x: -0.13, y: headY + 0.19, z: 0.02, sx: 0.13, sy: 0.16, sz: 0.18, rz: 0.32, rgb: style.hair });
      parts.push({ shape: 'hairSweep', x: 0.11, y: headY + 0.20, z: 0.03, sx: 0.14, sy: 0.17, sz: 0.18, rz: -0.28, rgb: style.hair });
      parts.push({ shape: 'hairSweep', x: 0, y: headY + 0.05, z: -0.20, sx: 0.21, sy: 0.20, sz: 0.13, rgb: style.hair });
      parts.push({ shape: 'hairSweep', x: -0.18, y: headY - 0.03, z: -0.07, sx: 0.09, sy: 0.17, sz: 0.12, rz: 0.18, rgb: style.hair });
      parts.push({ shape: 'hairSweep', x: 0.18, y: headY - 0.03, z: -0.07, sx: 0.09, sy: 0.17, sz: 0.12, rz: -0.18, rgb: style.hair });
    }

    // 6. REALISTIC FLOWING CLOTH CAPES, JETPACKS, CLOUDS & BACK GEAR!
    const bg = style.backGear;
    if (bg === 'cape') {
      const sway = Math.sin(time * 4.8) * 0.09 + (isMoving ? 0.22 : 0.08);
      parts.push({ shape: 'clothCape', x: 0, y: 0.92, z: -0.18 - sway * 0.22, sx: 0.34, sy: 0.56, sz: 0.28, rx: sway, rgb: style.backColor || [37, 99, 235], roughness: 0.68 });
      parts.push({ shape: 'sphere', x: -0.19, y: 1.42, z: -0.10, sx: 0.044, sy: 0.044, sz: 0.044, rgb: [250, 204, 21], metallic: true });
      parts.push({ shape: 'sphere', x: 0.19, y: 1.42, z: -0.10, sx: 0.044, sy: 0.044, sz: 0.044, rgb: [250, 204, 21], metallic: true });
    } else if (bg === 'jetpack') {
      parts.push({ shape: 'humanTorso', x: 0, y: 1.20, z: -0.20, sx: 0.17, sy: 0.18, sz: 0.12, rgb: [226, 232, 240], metallic: true });
      parts.push({ shape: 'humanLimb', x: -0.12, y: 1.16, z: -0.26, sx: 0.058, sy: 0.20, sz: 0.058, rgb: [249, 115, 22], metallic: true });
      parts.push({ shape: 'humanLimb', x: 0.12, y: 1.16, z: -0.26, sx: 0.058, sy: 0.20, sz: 0.058, rgb: [249, 115, 22], metallic: true });
      const th = 0.07 + Math.sin(time * 24) * 0.025;
      parts.push({ shape: 'sphere', x: -0.12, y: 0.92, z: -0.26, sx: 0.046, sy: th + 0.05, sz: 0.046, rgb: [56, 189, 248], emissive: true });
      parts.push({ shape: 'sphere', x: 0.12, y: 0.92, z: -0.26, sx: 0.046, sy: th + 0.05, sz: 0.046, rgb: [56, 189, 248], emissive: true });
    } else if (bg === 'hood_pack') {
      // Draped hoodie hood behind Sanan's neck!
      parts.push({ shape: 'capDrape', x: 0, y: 1.38, z: -0.10, sx: 0.18, sy: 0.14, sz: 0.18, rgb: style.backColor || [2, 132, 199], roughness: 0.65 });
    } else if (bg === 'backpack') {
      parts.push({ shape: 'humanTorso', x: 0, y: 1.16, z: -0.21, sx: 0.17, sy: 0.18, sz: 0.14, rgb: style.backColor || [56, 189, 248] });
    } else if (bg === 'twin_katanas') {
      parts.push({ shape: 'swordBlade', x: 0, y: 1.26, z: -0.19, sx: 0.032, sy: 0.56, sz: 0.024, rz: 0.65, rgb: [203, 213, 225], metallic: true });
      parts.push({ shape: 'swordBlade', x: 0, y: 1.26, z: -0.22, sx: 0.032, sy: 0.56, sz: 0.024, rz: -0.65, rgb: [203, 213, 225], metallic: true });
    } else if (bg === 'hip_katanas') {
      parts.push({ shape: 'swordBlade', x: -0.25, y: 0.88, z: -0.08, sx: 0.034, sy: 0.44, sz: 0.026, rx: 1.32, rgb: [226, 232, 240], metallic: true });
      parts.push({ shape: 'swordBlade', x: -0.25, y: 0.78, z: -0.08, sx: 0.034, sy: 0.44, sz: 0.026, rx: 1.38, rgb: [250, 204, 21], metallic: true });
    } else if (bg === 'cloud_scarf' || bg === 'nika_cloud_tail') {
      const col = style.backColor || [248, 250, 252];
      const em = bg === 'cloud_scarf';
      const floatY = Math.sin(time * 4) * 0.06;
      parts.push({ shape: 'sphere', x: -0.34, y: 1.50 + floatY, z: -0.14, sx: 0.135, sy: 0.125, sz: 0.13, rgb: col, emissive: em });
      parts.push({ shape: 'sphere', x: -0.19, y: 1.64 + floatY * 0.5, z: -0.22, sx: 0.13, sy: 0.12, sz: 0.13, rgb: col, emissive: em });
      parts.push({ shape: 'sphere', x: 0, y: 1.70 - floatY, z: -0.26, sx: 0.16, sy: 0.125, sz: 0.14, rgb: col, emissive: em });
      parts.push({ shape: 'sphere', x: 0.19, y: 1.64 + floatY * 0.5, z: -0.22, sx: 0.13, sy: 0.12, sz: 0.13, rgb: col, emissive: em });
      parts.push({ shape: 'sphere', x: 0.34, y: 1.50 + floatY, z: -0.14, sx: 0.135, sy: 0.125, sz: 0.13, rgb: col, emissive: em });
      if (bg === 'nika_cloud_tail') {
        const wag = Math.sin(time * 6) * 0.24;
        parts.push({ shape: 'humanLimb', x: wag * 0.42, y: 0.84, z: -0.30, sx: 0.048, sy: 0.24, sz: 0.048, rx: 1.25, rgb: [22, 18, 30] });
        parts.push({ shape: 'humanLimb', x: wag * 0.98, y: 0.96, z: -0.56, sx: 0.042, sy: 0.24, sz: 0.042, rx: 0.95, rgb: [22, 18, 30] });
        parts.push({ shape: 'sphere', x: wag * 1.38, y: 1.12, z: -0.70, sx: 0.068, sy: 0.068, sz: 0.068, rgb: [239, 68, 68], emissive: true });
      }
    } else if (bg === 'jersey_7') {
      // #7 is painted crisply on both front & back of Ronaldo's torso UV texture!
    }

    // 7. SLEEK FLAT BEVELED METALLIC WEAPONS & CURVED SHIELDS (ZERO CONES!)
    if (style.weapon === 'master_sword' || style.weapon === 'knight_sword' || style.weapon === 'katana') {
      const isMaster = style.weapon === 'master_sword';
      const bladeRgb = isMaster ? [56, 189, 248] : [226, 232, 240];
      const swPitch = pose === 'punch' ? 1.45 : 0.62;
      parts.push({ shape: 'swordBlade', x: armX + 0.07, y: rHandY + 0.25, z: rHandZ + 0.22, sx: 0.045, sy: 0.52, sz: 0.022, rx: swPitch, rgb: bladeRgb, metallic: true, emissive: isMaster });
      parts.push({ shape: 'humanLimb', x: armX + 0.06, y: rHandY + 0.02, z: rHandZ + 0.08, sx: 0.026, sy: 0.16, sz: 0.026, rz: Math.PI / 2, rgb: isMaster ? [99, 102, 241] : [250, 204, 21], metallic: true });
    } else if (style.weapon === 'lightning_sword') {
      const swPitch = pose === 'punch' ? 1.45 : 0.64;
      parts.push({ shape: 'swordBlade', x: armX + 0.08, y: rHandY + 0.27, z: rHandZ + 0.24, sx: 0.062, sy: 0.54, sz: 0.032, rx: swPitch, rgb: [250, 204, 21], emissive: true });
      parts.push({ shape: 'disc', x: armX + 0.07, y: rHandY + 0.02, z: rHandZ + 0.08, sx: 0.10, sy: 0.026, sz: 0.10, rgb: [239, 68, 68], emissive: true });
    } else if (style.weapon === 'dc15_blaster') {
      parts.push({ shape: 'humanLimb', x: armX + 0.04, y: rHandY + 0.04, z: rHandZ + 0.26, sx: 0.042, sy: 0.44, sz: 0.046, rx: Math.PI / 2, rgb: [30, 41, 59], metallic: true });
      parts.push({ shape: 'sphere', x: armX + 0.04, y: rHandY + 0.04, z: rHandZ + 0.68, sx: 0.038, sy: 0.038, sz: 0.038, rgb: [56, 189, 248], emissive: true });
    } else if (style.weapon === 'ipad') {
      parts.push({ shape: 'cube', x: armX + 0.04, y: rHandY + 0.08, z: rHandZ + 0.14, sx: 0.16, sy: 0.21, sz: 0.022, rgb: [56, 189, 248], stroke: '#e2e8f0', emissive: true });
    }

    if (style.shield === 'hylian_shield') {
      parts.push({ shape: 'shield', x: -armX - 0.09, y: lHandY + 0.08, z: lHandZ + 0.04, sx: 0.048, sy: 0.30, sz: 0.22, rgb: [203, 213, 225], metallic: true });
      parts.push({ shape: 'shield', x: -armX - 0.11, y: lHandY + 0.08, z: lHandZ + 0.04, sx: 0.038, sy: 0.25, sz: 0.17, rgb: [37, 99, 235], metallic: true });
      parts.push({ shape: 'disc', x: -armX - 0.135, y: lHandY + 0.12, z: lHandZ + 0.04, sx: 0.065, sy: 0.015, sz: 0.065, rz: Math.PI / 2, rgb: [250, 204, 21], emissive: true });
    } else if (style.shield === 'sun_shield') {
      parts.push({ shape: 'disc', x: -armX - 0.10, y: lHandY + 0.08, z: lHandZ + 0.04, sx: 0.24, sy: 0.045, sz: 0.24, rz: Math.PI / 2, rgb: [250, 204, 21], metallic: true });
      parts.push({ shape: 'sphere', x: -armX - 0.14, y: lHandY + 0.08, z: lHandZ + 0.04, sx: 0.085, sy: 0.085, sz: 0.085, rgb: [239, 68, 68], emissive: true });
    }

    if (style.soccerOrb) {
      parts.push({
        shape: 'sphere',
        x: Math.cos(time * 4.5) * 0.62,
        y: 0.26 + Math.abs(Math.sin(time * 6)) * 0.16,
        z: Math.sin(time * 4.5) * 0.62,
        sx: 0.155, sy: 0.155, sz: 0.155,
        rgb: [249, 115, 22], emissive: true
      });
    }

    drawBoxList3D(ctx, parts, {
      W: o.W,
      H: o.H,
      camX: o.camX,
      camY: o.camY,
      camZ: o.camZ,
      wx,
      wy: wy + bob,
      wz,
      scale: style.scale * (o.extraScale || 1),
      pitch: rigPitch,
      yaw: rigYaw,
      roll: rigRoll,
      pivotY: 1.04,
      rimRgb: o.rimRgb,
      flash: o.flash,
      charId: id,
      heroStyle: style,
      outlineThickness: 0.026
    });
  }

  /**
   * Draw sleek modern rounded-rectangle path (safe across all browsers).
   */
  function drawRoundRectPath(ctx, x, y, w, h, r) {
    const rad = Math.min(r, w / 2, h / 2);
    ctx.beginPath();
    ctx.moveTo(x + rad, y);
    ctx.arcTo(x + w, y, x + w, y + h, rad);
    ctx.arcTo(x + w, y + h, x, y + h, rad);
    ctx.arcTo(x, y + h, x, y, rad);
    ctx.arcTo(x, y, x + w, y, rad);
    ctx.closePath();
  }

  /**
   * Draw the sleek modern sculpted 3D OMEGA OVERLORD Boss (Armored metallic sphere core,
   * dual rotating 3D gyroscope torus rings, smooth floating armored gauntlets & glowing bloom eye!).
   */
  function drawModernBoss3D(ctx, opts) {
    const o = opts || {};
    const time = o.time || 0;
    const phase = o.phase || 1;
    const bossX = o.bossX || 0;
    const bossY = o.bossY || 3.4;
    const bossZ = o.bossZ || BOSS_Z;
    const flash = Boolean(o.flash);
    const locked = Boolean(o.locked);
    const coreRgb = locked ? [71, 85, 105] : (phase === 3 ? [225, 29, 72] : (phase === 2 ? [234, 88, 12] : [139, 92, 246]));
    const armorRgb = locked ? [51, 65, 85] : [30, 41, 66];
    const glowRgb = locked ? [148, 163, 184] : (phase === 3 ? [254, 240, 138] : (phase === 2 ? [253, 186, 116] : [56, 189, 248]));
    const rimRgb = locked ? [100, 116, 139] : (phase === 3 ? [244, 63, 94] : (phase === 2 ? [249, 115, 22] : [56, 189, 248]));

    const bossParts = [];

    // 1. Dual Gyroscopic 3D Energy Torus Rings orbiting the Boss Core!
    bossParts.push({
      shape: 'torus',
      x: 0, y: 0, z: 0,
      sx: 2.55, sy: 2.55, sz: 2.55,
      rx: 0.55 + Math.sin(time * 0.9) * 0.25,
      ry: time * (0.9 + phase * 0.35),
      rz: 0.35,
      rgb: glowRgb,
      metallic: true
    });
    bossParts.push({
      shape: 'torus',
      x: 0, y: 0, z: 0,
      sx: 3.1, sy: 3.1, sz: 3.1,
      rx: -0.65 + Math.cos(time * 0.75) * 0.25,
      ry: -time * (0.65 + phase * 0.28),
      rz: -0.45,
      rgb: armorRgb,
      metallic: true
    });

    // 2. Sculpted Central Armored Metallic Sphere & Equatorial Energy Core!
    bossParts.push({
      shape: 'sphere',
      x: 0, y: 0, z: 0,
      sx: 1.85, sy: 1.95, sz: 1.85,
      rgb: armorRgb,
      metallic: true
    });
    bossParts.push({
      shape: 'disc',
      x: 0, y: 0, z: 0,
      sx: 2.02, sy: 0.24, sz: 2.02,
      rx: Math.sin(time * 1.1) * 0.12,
      rgb: coreRgb,
      emissive: !locked
    });
    // Crown Armor Crest & Floating Radiant Orbs
    bossParts.push({
      shape: 'cone',
      x: 0, y: 2.15, z: 0,
      sx: 0.65, sy: 0.85, sz: 0.65,
      rgb: armorRgb,
      metallic: true
    });
    bossParts.push({
      shape: 'cone',
      x: 0, y: -2.15, z: 0,
      sx: 0.55, sy: 0.8, sz: 0.55,
      rx: Math.PI,
      rgb: armorRgb,
      metallic: true
    });
    for (let k = 0; k < 4; k++) {
      const ang = time * (1.2 + phase * 0.3) + (k * Math.PI) / 2;
      bossParts.push({
        shape: 'sphere',
        x: Math.cos(ang) * 2.95,
        y: 1.55 + Math.sin(ang * 2) * 0.25,
        z: Math.sin(ang) * 1.25,
        sx: 0.30, sy: 0.30, sz: 0.30,
        rgb: glowRgb,
        emissive: !locked
      });
    }

    // 3. Twin Floating Sculpted Metallic Armored Gauntlets (zero blocky cubes!)
    for (let side = -1; side <= 1; side += 2) {
      const gx = side * (3.7 + Math.sin(time * 2.6 + side) * 0.3);
      const gy = -0.45 + Math.cos(time * 2.9 + side) * 0.42;
      const gz = -1.05;
      bossParts.push({
        shape: 'sphere',
        x: gx, y: gy, z: gz,
        sx: 0.92, sy: 0.96, sz: 0.92,
        rgb: armorRgb,
        metallic: true
      });
      bossParts.push({
        shape: 'disc',
        x: gx, y: gy, z: gz - 0.12,
        sx: 1.02, sy: 0.16, sz: 1.02,
        rx: 0.35, rz: side * 0.3,
        rgb: glowRgb,
        emissive: !locked
      });
      bossParts.push({
        shape: 'cone',
        x: gx, y: gy - 0.95, z: gz + 0.15,
        sx: 0.42, sy: 0.55, sz: 0.42,
        rx: Math.PI - 0.25,
        rgb: coreRgb,
        metallic: true
      });
    }

    drawBoxList3D(ctx, bossParts, {
      W: o.W, H: o.H, camX: o.camX, camY: o.camY, camZ: o.camZ,
      wx: bossX, wy: bossY, wz: bossZ,
      scale: o.scale || 1,
      pivotY: 0,
      rimRgb,
      flash,
      outlineThickness: 0.048
    });

    // 4. Multi-Layered Glowing Modern Boss Eye with Real Additive Bloom!
    if (!o.exploding) {
      const eyeProj = project3D(bossX, bossY + 0.05, bossZ - 1.92 * (o.scale || 1), o.W, o.H, o.camX, o.camY, o.camZ);
      if (eyeProj) {
        const er = TG.Util.clamp(eyeProj.scale * 0.54 * (o.scale || 1), 9, 34);
        ctx.save();
        // Soft additive bloom behind eye
        if (!locked) {
          ctx.globalCompositeOperation = 'lighter';
          const eGlow = ctx.createRadialGradient(eyeProj.x, eyeProj.y, er * 0.1, eyeProj.x, eyeProj.y, er * 2.2);
          eGlow.addColorStop(0, phase === 3 ? 'rgba(244, 63, 94, 0.55)' : 'rgba(56, 189, 248, 0.42)');
          eGlow.addColorStop(1, 'rgba(0, 0, 0, 0)');
          ctx.fillStyle = eGlow;
          ctx.beginPath();
          ctx.arc(eyeProj.x, eyeProj.y, er * 2.2, 0, Math.PI * 2);
          ctx.fill();
          ctx.globalCompositeOperation = 'source-over';
        }
        // Sleek sculpted dark lens housing
        const sockGrad = ctx.createLinearGradient(eyeProj.x, eyeProj.y - er, eyeProj.x, eyeProj.y + er);
        sockGrad.addColorStop(0, '#020617');
        sockGrad.addColorStop(1, '#1e293b');
        ctx.fillStyle = sockGrad;
        ctx.beginPath();
        ctx.ellipse(eyeProj.x, eyeProj.y, er * 1.28, er * 0.72, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = locked ? '#94a3b8' : (phase === 3 ? '#fef08a' : '#38bdf8');
        ctx.lineWidth = Math.max(1.6, er * 0.09);
        ctx.stroke();

        // Glowing tracking iris + bright specular lens catchlight!
        const lookX = TG.Util.clamp(((o.playerX || 0) - bossX) * (er * 0.08), -er * 0.42, er * 0.42);
        const irisGrad = ctx.createRadialGradient(eyeProj.x + lookX, eyeProj.y, er * 0.05, eyeProj.x + lookX, eyeProj.y, er * 0.52);
        irisGrad.addColorStop(0, '#ffffff');
        irisGrad.addColorStop(0.35, locked ? '#94a3b8' : (phase === 3 ? '#fde047' : '#f43f5e'));
        irisGrad.addColorStop(1, locked ? '#475569' : '#881337');
        ctx.fillStyle = irisGrad;
        ctx.beginPath();
        ctx.arc(eyeProj.x + lookX, eyeProj.y, er * 0.48, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = 'rgba(255, 255, 255, 0.85)';
        ctx.beginPath();
        ctx.ellipse(eyeProj.x + lookX - er * 0.14, eyeProj.y - er * 0.16, er * 0.16, er * 0.09, -0.4, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }
    }
  }

  /**
   * Reusable Modern 3D Boss Arena live preview renderer for the Main Menu Game 6 card!
   */
  function drawBoss3DPreview(ctx, W, H, charId, time, locked) {
    // Modern deep atmospheric nebula backdrop
    const bg = ctx.createLinearGradient(0, 0, 0, H);
    bg.addColorStop(0, '#040714');
    bg.addColorStop(0.45, '#131636');
    bg.addColorStop(1, '#070b1a');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, W, H);

    // Volumetric cosmic nebula bloom
    const neb = ctx.createRadialGradient(W * 0.5, H * 0.34, 8, W * 0.5, H * 0.34, W * 0.48);
    neb.addColorStop(0, locked ? 'rgba(100, 116, 139, 0.25)' : 'rgba(139, 92, 246, 0.36)');
    neb.addColorStop(0.55, locked ? 'rgba(51, 65, 85, 0.1)' : 'rgba(56, 189, 248, 0.14)');
    neb.addColorStop(1, 'rgba(0, 0, 0, 0)');
    ctx.fillStyle = neb;
    ctx.fillRect(0, 0, W, H);

    const camX = Math.sin(time * 0.9) * 0.7;
    const camY = 3.5;
    const camZ = -4.5;

    // Reflective obsidian floor polygon
    const fl = project3D(-5.4, 0, 1.5, W, H, camX, camY, camZ);
    const fr = project3D(5.4, 0, 1.5, W, H, camX, camY, camZ);
    const bl = project3D(-5.4, 0, 14.5, W, H, camX, camY, camZ);
    const br = project3D(5.4, 0, 14.5, W, H, camX, camY, camZ);
    if (fl && fr && bl && br) {
      const fg = ctx.createLinearGradient(0, bl.y, 0, fl.y);
      fg.addColorStop(0, '#0b1124');
      fg.addColorStop(1, '#18223d');
      ctx.fillStyle = fg;
      ctx.beginPath();
      ctx.moveTo(fl.x, fl.y); ctx.lineTo(fr.x, fr.y); ctx.lineTo(br.x, br.y); ctx.lineTo(bl.x, bl.y);
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = locked ? 'rgba(148, 163, 184, 0.22)' : 'rgba(148, 163, 184, 0.18)';
      ctx.lineWidth = 1;
      for (let gx = -4; gx <= 4; gx += 2) {
        const p0 = project3D(gx, 0, 1.5, W, H, camX, camY, camZ);
        const p1 = project3D(gx, 0, 14.5, W, H, camX, camY, camZ);
        if (p0 && p1) { ctx.beginPath(); ctx.moveTo(p0.x, p0.y); ctx.lineTo(p1.x, p1.y); ctx.stroke(); }
      }
      ctx.strokeStyle = locked ? 'rgba(148, 163, 184, 0.35)' : 'rgba(56, 189, 248, 0.65)';
      ctx.lineWidth = 1.8;
      ctx.beginPath();
      ctx.moveTo(fl.x, fl.y); ctx.lineTo(fr.x, fr.y); ctx.lineTo(br.x, br.y); ctx.lineTo(bl.x, bl.y);
      ctx.closePath();
      ctx.stroke();
    }

    // Modern Sculpted 3D Boss!
    drawModernBoss3D(ctx, {
      W, H, camX, camY, camZ,
      bossX: 0, bossY: 3.1 + Math.sin(time * 3) * 0.28, bossZ: 12.2,
      scale: 0.78, time, phase: 1, locked, playerX: Math.sin(time * 1.6) * 1.4
    });

    // Selected Hero rendered in classic 16-bit pixel art on the 3D arena floor!
    const hx = Math.sin(time * 1.6) * 1.4;
    const hp = project3D(hx, 0, 4.0, W, H, camX, camY, camZ);
    if (hp && TG.Game && TG.Game.Sprites && typeof TG.Game.Sprites.drawHero === 'function') {
      const spScale = TG.Util.clamp(hp.scale * 0.068, 1.5, 3.8);
      ctx.save();
      ctx.fillStyle = 'rgba(2, 6, 23, 0.55)';
      ctx.beginPath();
      ctx.ellipse(hp.x, hp.y, spScale * 7.5, spScale * 2.4, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
      TG.Game.Sprites.drawHero(ctx, charId || 'sir_harrington', hp.x, hp.y, {
        scale: spScale,
        pose: 'run',
        time,
        facing: Math.cos(time * 1.6) >= 0 ? 1 : -1
      });
    }

    if (locked) {
      ctx.fillStyle = 'rgba(4, 7, 20, 0.62)';
      ctx.fillRect(0, 0, W, H);
      ctx.fillStyle = '#fde047';
      ctx.font = '700 13px system-ui, -apple-system, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('LOCKED • BEAT ALL 5 GAMES!', W / 2, H / 2 + 4);
    }
  }

  class Boss3DArena {
    /**
     * @param {Object} opts
     * @param {'easy'|'hard'|'ultra'} opts.difficulty
     * @param {string} opts.characterId
     * @param {boolean} [opts.reducedMotion=false]
     * @param {Function} [opts.onFinish]
     * @param {Function} [opts.rng]
     */
    constructor(opts) {
      assertOneOf(opts.difficulty, ['easy', 'hard', 'ultra'], 'boss3d difficulty');
      this.gameId = 'boss3d';
      this.difficulty = opts.difficulty;
      this.characterId = opts.characterId || 'sir_harrington';
      this.reducedMotion = Boolean(opts.reducedMotion);
      this.onFinish = typeof opts.onFinish === 'function' ? opts.onFinish : null;
      this._rng = opts.rng || Math.random;

      this.maxLevel = MAX_LEVEL;
      this.level = 1;

      // Difficulty scaling: Easy (5 hearts, 9 words), Hard (3 hearts, 12 words), Ultra (1 heart 1-Hit KO, 14 words!)
      this.maxLives = this.difficulty === 'ultra' ? 1 : (this.difficulty === 'hard' ? 3 : 5);
      this.lives = this.maxLives;
      this.wordCountTarget = this.difficulty === 'ultra' ? 14 : (this.difficulty === 'hard' ? 12 : 9);
      this.words = TG.Game.WordBank.generateRunWords(this.wordCountTarget, this.difficulty === 'easy' ? 'easy' : 'hard', this._rng, 'boss3d');
      this.wordIndex = 0;
      this.word = this.words[0];
      this.charIndex = 0;
      this.metrics = new TG.Game.TypingMetrics();

      // Boss HP scales cleanly across total letters in the encounter!
      this.bossMaxHp = this.words.reduce((acc, w) => acc + w.length, 0) + this.words.length * 4;
      this.bossHp = this.bossMaxHp;
      this.bossX = 0;
      this.bossY = 3.4;
      this._bossHitFlash = 0;
      this._bossAttackCooldown = this.difficulty === 'ultra' ? 1.55 : (this.difficulty === 'hard' ? 1.95 : 2.5);
      this._bossPatternCycle = 0;
      this._bossPhase = 1;

      // Player 3D Arena state
      this.playerX = 0;
      this.playerZ = 3.6;
      this.playerFacing = 1;
      this.moveSpeed = 5.8;
      this._dodgeTimer = 0;
      this._dodgeCooldown = 0;
      this._dodgeVx = 0;
      this._dodgeVz = 0;
      this._invulnTimer = 0;
      this._afterimages = [];
      this._attackAnim = 0;
      this._walkCycle = 0;
      this._isMoving = false;
      this._heroYaw = 0;
      this._moveVecOverride = null;

      // 3D Projectiles, Hazards, Particles & Texts
      this._playerBolts = [];
      this._hazards = [];
      this._particles = [];
      this._floatTexts = [];
      this._stars = this._createStars();

      this.time = 0;
      this.combatStarted = false;
      /** @type {'fighting'|'boss_explode'|'player_ko_fall'|'ko'|'victory'} */
      this.phase = 'fighting';
      this._shakeTimer = 0;
      this._transitionTimer = 0;
      this._finishReported = false;
    }

    _createStars() {
      const list = [];
      for (let i = 0; i < 70; i++) {
        list.push({
          x: (this._rng() * 1400) | 0,
          y: (this._rng() * 230) | 0,
          size: i % 5 === 0 ? 3 : 2,
          phase: this._rng() * Math.PI * 2
        });
      }
      return list;
    }

    /**
     * Trigger invincible 3D Dodge Roll / Dash (SPACE)!
     * @param {number} [dirX]
     * @param {number} [dirZ]
     * @returns {boolean}
     */
    triggerDodge(dirX, dirZ) {
      if (this.phase !== 'fighting') return false;
      if (this._dodgeCooldown > 0 || this._dodgeTimer > 0) return false;

      let vx = typeof dirX === 'number' ? dirX : 0;
      let vz = typeof dirZ === 'number' ? dirZ : 0;
      if (vx === 0 && vz === 0 && TG.Core && TG.Core.input && typeof TG.Core.input.getMoveVector === 'function') {
        const mv = TG.Core.input.getMoveVector();
        vx = mv.dx;
        vz = mv.dz;
      }
      if (vx === 0 && vz === 0) {
        // Default crisp side-dash away from center/edge!
        vx = this.playerX > 1.8 ? -1 : (this.playerX < -1.8 ? 1 : (this.playerFacing || 1));
      }
      const len = Math.hypot(vx, vz) || 1;
      this._dodgeVx = (vx / len) * 14.5;
      this._dodgeVz = (vz / len) * 11.5;
      this._dodgeTimer = 0.34;
      this._invulnTimer = Math.max(this._invulnTimer, 0.45);
      this._dodgeCooldown = 0.72;
      this.combatStarted = true;
      TG.Core.audio.playDodgeRoll();
      this._spawnFloatText('3D DODGE!', this.playerX, 2.2, this.playerZ, '#38bdf8');
      return true;
    }

    /**
     * Handle a typed key:
     * - SPACE => 3D Invincible Dodge!
     * - Expected letter => fire 3D attack beam into Omega Overlord 3D!
     * - Non-expected W/A/S/D => smooth WASD step with NO typo penalty!
     * @param {string} ch
     */
    handleChar(ch) {
      if (this.phase !== 'fighting') {
        return { hit: false, ignored: true };
      }

      const lower = String(ch || '').toLowerCase();
      if (lower === ' ') {
        const dodged = this.triggerDodge();
        return { hit: false, dodged };
      }
      if (!/^[a-z]$/.test(lower)) {
        return { hit: false, ignored: true };
      }

      const expected = this.word[this.charIndex];
      if (lower === expected) {
        this.combatStarted = true;
        this.metrics.recordCorrect();
        this.charIndex += 1;
        this._attackAnim = 0.22;
        this._bossHitFlash = 0.14;
        this.bossHp = Math.max(0, this.bossHp - 1);

        const charMeta = TG.Game.Characters.getById(this.characterId);
        const boltColor = charMeta.accentColor || '#38bdf8';
        this._playerBolts.push({
          sx: this.playerX,
          sy: 1.5,
          sz: this.playerZ,
          tx: this.bossX + (this._rng() - 0.5) * 1.4,
          ty: this.bossY + (this._rng() - 0.5) * 1.0,
          tz: BOSS_Z,
          t: 0,
          color: boltColor,
          isSuper: false
        });
        TG.Core.audio.playLaser(this.charIndex);
        TG.Core.audio.playKeyHit(this.charIndex);

        if (this.charIndex >= this.word.length) {
          this.metrics.recordWordComplete();
          this.bossHp = Math.max(0, this.bossHp - 4);
          this._shakeTimer = 0.26;
          this._bossHitFlash = 0.26;
          this._playerBolts.push({
            sx: this.playerX,
            sy: 1.8,
            sz: this.playerZ,
            tx: this.bossX,
            ty: this.bossY,
            tz: BOSS_Z,
            t: 0,
            color: '#fde047',
            isSuper: true
          });
          this._spawn3DBurst(this.bossX, this.bossY, BOSS_Z, '#fde047', 18);
          this._spawnFloatText('SUPER HIT!', this.bossX, this.bossY + 2.1, BOSS_Z, '#fde047');
          TG.Core.audio.playShipExplosion(false);

          // Boss defeated!
          if (this.wordIndex + 1 >= this.words.length || this.bossHp <= 0) {
            this.bossHp = 0;
            this.phase = 'boss_explode';
            this._transitionTimer = 1.65;
            this._shakeTimer = 0.65;
            this._hazards = [];
            this._spawn3DBurst(this.bossX, this.bossY, BOSS_Z, '#fde047', 38);
            this._spawn3DBurst(this.bossX, this.bossY, BOSS_Z, '#ef4444', 28);
            this._spawn3DBurst(this.bossX, this.bossY, BOSS_Z, '#38bdf8', 24);
            this._spawnFloatText('OMEGA OVERLORD DEFEATED!', 0, 5.2, BOSS_Z, '#fde047');
            TG.Core.audio.playShipExplosion(true);
            TG.Core.audio.playVictory();
          } else {
            this.wordIndex += 1;
            this.word = this.words[this.wordIndex];
            this.charIndex = 0;
          }
        }
        return { hit: true };
      }

      // Smart WASD support: pressing W/A/S/D when it's NOT the expected letter moves cleanly without typo penalty!
      if (lower === 'w' || lower === 'a' || lower === 's' || lower === 'd') {
        const nudge = 0.52;
        if (lower === 'a') { this.playerX -= nudge; this.playerFacing = -1; }
        if (lower === 'd') { this.playerX += nudge; this.playerFacing = 1; }
        if (lower === 'w') this.playerZ += nudge;
        if (lower === 's') this.playerZ -= nudge;
        this.playerX = TG.Util.clamp(this.playerX, -ARENA_HALF_X, ARENA_HALF_X);
        this.playerZ = TG.Util.clamp(this.playerZ, PLAYER_MIN_Z, PLAYER_MAX_Z);
        return { hit: false, moved: true };
      }

      this.metrics.recordWrong();
      TG.Core.audio.playStumble();
      return { hit: false };
    }

    _spawn3DBurst(wx, wy, wz, color, count) {
      for (let i = 0; i < count; i++) {
        this._particles.push({
          x: wx,
          y: wy,
          z: wz,
          vx: (this._rng() - 0.5) * 9,
          vy: this._rng() * 7 + 1,
          vz: (this._rng() - 0.5) * 9,
          life: 0.45 + this._rng() * 0.4,
          maxLife: 0.85,
          color,
          size: 0.16 + this._rng() * 0.18
        });
      }
    }

    _spawnFloatText(text, wx, wy, wz, color) {
      this._floatTexts.push({ text, x: wx, y: wy, z: wz, color, life: 0.9, maxLife: 0.9 });
    }

    _damagePlayer(reasonText) {
      if (this.phase !== 'fighting') return;
      if (this._invulnTimer > 0 || this._dodgeTimer > 0) {
        this._spawnFloatText('DODGED!', this.playerX, 2.3, this.playerZ, '#4ade80');
        return;
      }

      this.lives = Math.max(0, this.lives - 1);
      this._invulnTimer = 1.15;
      this._shakeTimer = 0.34;
      this._spawn3DBurst(this.playerX, 1.4, this.playerZ, '#ef4444', 18);
      this._spawnFloatText(reasonText || 'HIT! -1 ♥', this.playerX, 2.5, this.playerZ, '#f87171');
      TG.Core.audio.playShieldHit();

      if (this.lives <= 0) {
        this.phase = 'player_ko_fall';
        this._transitionTimer = 0.9;
        TG.Core.audio.playSpaceKO();
      }
    }

    _spawnBossAttack() {
      const hpRatio = this.bossHp / Math.max(1, this.bossMaxHp);
      this._bossPhase = hpRatio <= 0.33 ? 3 : (hpRatio <= 0.66 ? 2 : 1);
      const speedMult = this.difficulty === 'ultra' ? 1.32 : (this.difficulty === 'hard' ? 1.12 : 0.88);
      const phaseBoost = 1 + (this._bossPhase - 1) * 0.14;
      const pattern = this._bossPatternCycle % 4;
      this._bossPatternCycle += 1;

      if (pattern === 0) {
        // 1. 3D FALLING SKY METEORS (telegraphed crimson target rings on the 3D floor!)
        const count = this.difficulty === 'easy' ? 2 : (this._bossPhase >= 2 ? 4 : 3);
        for (let i = 0; i < count; i++) {
          const tx = i === 0
            ? TG.Util.clamp(this.playerX + (this._rng() - 0.5) * 1.4, -ARENA_HALF_X + 0.8, ARENA_HALF_X - 0.8)
            : (this._rng() * 2 - 1) * (ARENA_HALF_X - 0.8);
          const tz = i === 0
            ? TG.Util.clamp(this.playerZ + (this._rng() - 0.5) * 1.2, PLAYER_MIN_Z + 0.4, PLAYER_MAX_Z - 0.4)
            : PLAYER_MIN_Z + this._rng() * (PLAYER_MAX_Z - PLAYER_MIN_Z);
          this._hazards.push({
            kind: 'meteor',
            x: tx,
            z: tz,
            radius: 1.25,
            timer: 0,
            warnDur: 1.12 / (speedMult * phaseBoost),
            fallDur: 0.34,
            hitDone: false
          });
        }
        this._spawnFloatText('SKY METEORS!', this.bossX, this.bossY + 2.3, BOSS_Z, '#fb923c');
      } else if (pattern === 1) {
        // 2. 3D EXPANDING SHOCKWAVE RING (time SPACE dodge cleanly through the glowing 3D ring!)
        this._hazards.push({
          kind: 'shockwave',
          cx: this.bossX,
          cz: BOSS_Z - 1.2,
          radius: 1.0,
          speed: 7.4 * speedMult * phaseBoost,
          maxRadius: 14.5,
          thickness: 0.85,
          hitPlayer: false
        });
        this._spawnFloatText('SHOCKWAVE! [SPACE]', this.bossX, this.bossY + 2.3, BOSS_Z, '#e879f9');
      } else if (pattern === 2) {
        // 3. 3D SWEEPING LASER BEAM (telegraph charge -> sweeping crimson plasma beam!)
        const startLeft = this._rng() < 0.5;
        this._hazards.push({
          kind: 'laser_sweep',
          x: startLeft ? -ARENA_HALF_X : ARENA_HALF_X,
          dir: startLeft ? 1 : -1,
          speed: 5.6 * speedMult * phaseBoost,
          width: 1.15,
          timer: 0,
          warnDur: 0.85 / speedMult,
          activeDur: 1.85 / speedMult
        });
        this._spawnFloatText('LASER SWEEP!', this.bossX, this.bossY + 2.3, BOSS_Z, '#ef4444');
      } else {
        // 4. 3D PLASMA ORB BARRAGE flying along Z-axis toward the player!
        const count = this.difficulty === 'easy' ? 3 : (this._bossPhase >= 2 ? 5 : 4);
        for (let i = 0; i < count; i++) {
          const spread = count > 1 ? ((i / (count - 1)) * 2 - 1) * 4.4 : 0;
          this._hazards.push({
            kind: 'orb',
            x: spread + (this._rng() - 0.5) * 0.7,
            z: BOSS_Z - 0.8,
            vz: -(7.2 * speedMult * phaseBoost),
            radius: 0.85
          });
        }
        this._spawnFloatText('PLASMA ORBS!', this.bossX, this.bossY + 2.3, BOSS_Z, '#facc15');
      }
      TG.Core.audio.playBossAlert();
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

    update(rawDt) {
      const dt = Math.min(0.05, Math.max(0, rawDt));
      this.time += dt;

      if (this._shakeTimer > 0) this._shakeTimer = Math.max(0, this._shakeTimer - dt);
      if (this._bossHitFlash > 0) this._bossHitFlash = Math.max(0, this._bossHitFlash - dt);
      if (this._attackAnim > 0) this._attackAnim = Math.max(0, this._attackAnim - dt);
      if (this._dodgeCooldown > 0) this._dodgeCooldown = Math.max(0, this._dodgeCooldown - dt);
      if (this._invulnTimer > 0) this._invulnTimer = Math.max(0, this._invulnTimer - dt);

      // Update 3D Particles
      for (let i = this._particles.length - 1; i >= 0; i--) {
        const p = this._particles[i];
        p.life -= dt;
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        p.z += p.vz * dt;
        p.vy -= 12 * dt;
        if (p.y < 0) { p.y = 0; p.vy *= -0.35; }
        if (p.life <= 0) this._particles.splice(i, 1);
      }

      // Update 3D Floating Texts
      for (let i = this._floatTexts.length - 1; i >= 0; i--) {
        const ft = this._floatTexts[i];
        ft.life -= dt;
        ft.y += 1.4 * dt;
        if (ft.life <= 0) this._floatTexts.splice(i, 1);
      }

      // Update Dodge Afterimages
      for (let i = this._afterimages.length - 1; i >= 0; i--) {
        this._afterimages[i].life -= dt;
        if (this._afterimages[i].life <= 0) this._afterimages.splice(i, 1);
      }

      // Update Player 3D Attack Bolts
      for (let i = this._playerBolts.length - 1; i >= 0; i--) {
        const b = this._playerBolts[i];
        b.t += dt / (b.isSuper ? 0.24 : 0.18);
        if (b.t >= 1) {
          this._spawn3DBurst(b.tx, b.ty, b.tz, b.color, b.isSuper ? 12 : 5);
          this._playerBolts.splice(i, 1);
        }
      }

      if (this.phase === 'fighting') {
        if (this.combatStarted) this.metrics.tick(dt);

        // Smooth Boss Hovering Sway in 3D Space
        this.bossX = Math.sin(this.time * (0.75 + this._bossPhase * 0.22)) * 2.4;
        this.bossY = 3.5 + Math.sin(this.time * 2.6) * 0.45;

        // Player Movement (3D Dodge Dash OR Smooth Arrow/WASD Strafe!)
        this._isMoving = false;
        let targetYaw = 0;
        if (this._dodgeTimer > 0) {
          this._dodgeTimer = Math.max(0, this._dodgeTimer - dt);
          this.playerX += this._dodgeVx * dt;
          this.playerZ += this._dodgeVz * dt;
          if (Math.abs(this._dodgeVx) > 0.2) this.playerFacing = this._dodgeVx >= 0 ? 1 : -1;
          targetYaw = this.playerFacing * 0.45;
          this._afterimages.push({ x: this.playerX, z: this.playerZ, life: 0.2, maxLife: 0.2 });
        } else {
          const mv = this._moveVecOverride ||
            (TG.Core && TG.Core.input && typeof TG.Core.input.getMoveVector === 'function'
              ? TG.Core.input.getMoveVector()
              : { dx: 0, dz: 0 });
          if (mv.dx !== 0 || mv.dz !== 0) {
            const len = Math.hypot(mv.dx, mv.dz) || 1;
            this.playerX += (mv.dx / len) * this.moveSpeed * dt;
            this.playerZ += (mv.dz / len) * (this.moveSpeed * 0.85) * dt;
            if (mv.dx !== 0) this.playerFacing = mv.dx > 0 ? 1 : -1;
            this._isMoving = true;
            this._walkCycle += dt * 12;
            targetYaw = (mv.dx / len) * 0.48;
          }
        }
        this._heroYaw += (targetYaw - this._heroYaw) * Math.min(1, dt * 10);
        this.playerX = TG.Util.clamp(this.playerX, -ARENA_HALF_X, ARENA_HALF_X);
        this.playerZ = TG.Util.clamp(this.playerZ, PLAYER_MIN_Z, PLAYER_MAX_Z);

        // Boss Attack Scheduler (begins once combat starts!)
        if (this.combatStarted) {
          this._bossAttackCooldown -= dt;
          if (this._bossAttackCooldown <= 0) {
            this._spawnBossAttack();
            const baseCd = this.difficulty === 'ultra' ? 2.1 : (this.difficulty === 'hard' ? 2.65 : 3.35);
            this._bossAttackCooldown = Math.max(1.45, baseCd - (this._bossPhase - 1) * 0.3);
          }
        }

        // Update & Collide Active 3D Boss Hazards
        for (let i = this._hazards.length - 1; i >= 0; i--) {
          const h = this._hazards[i];
          if (h.kind === 'meteor') {
            h.timer += dt;
            if (!h.hitDone && h.timer >= h.warnDur + h.fallDur) {
              h.hitDone = true;
              this._shakeTimer = Math.max(this._shakeTimer, 0.16);
              this._spawn3DBurst(h.x, 0.3, h.z, '#f97316', 14);
              const dist = Math.hypot(this.playerX - h.x, this.playerZ - h.z);
              if (dist <= h.radius + 0.45) {
                this._damagePlayer('METEOR HIT!');
              }
            }
            if (h.timer >= h.warnDur + h.fallDur + 0.25) {
              this._hazards.splice(i, 1);
            }
          } else if (h.kind === 'shockwave') {
            h.radius += h.speed * dt;
            const dist = Math.hypot(this.playerX - h.cx, this.playerZ - h.cz);
            if (!h.hitPlayer && Math.abs(dist - h.radius) <= h.thickness) {
              h.hitPlayer = true;
              this._damagePlayer('SHOCKWAVE HIT!');
            }
            if (h.radius >= h.maxRadius) {
              this._hazards.splice(i, 1);
            }
          } else if (h.kind === 'laser_sweep') {
            h.timer += dt;
            if (h.timer >= h.warnDur) {
              h.x += h.dir * h.speed * dt;
              if (Math.abs(this.playerX - h.x) <= h.width * 0.72) {
                this._damagePlayer('LASER HIT!');
              }
            }
            if (h.timer >= h.warnDur + h.activeDur || Math.abs(h.x) > ARENA_HALF_X + 1.4) {
              this._hazards.splice(i, 1);
            }
          } else if (h.kind === 'orb') {
            h.z += h.vz * dt;
            const dist = Math.hypot(this.playerX - h.x, this.playerZ - h.z);
            if (dist <= h.radius + 0.42) {
              this._damagePlayer('PLASMA HIT!');
              this._hazards.splice(i, 1);
              continue;
            }
            if (h.z < 0.2) {
              this._hazards.splice(i, 1);
            }
          }
        }
      } else if (this.phase === 'boss_explode') {
        this._transitionTimer -= dt;
        if (Math.random() < 0.35) {
          this._spawn3DBurst(
            this.bossX + (this._rng() - 0.5) * 3.2,
            this.bossY + (this._rng() - 0.5) * 2.2,
            BOSS_Z,
            Math.random() < 0.5 ? '#fde047' : '#ef4444',
            8
          );
        }
        if (this._transitionTimer <= 0) {
          this.phase = 'victory';
          this._reportFinish(true);
        }
      } else if (this.phase === 'player_ko_fall') {
        this._transitionTimer -= dt;
        if (this._transitionTimer <= 0) {
          this.phase = 'ko';
          this._reportFinish(false);
        }
      }
    }

    getHudState() {
      const hpPct = Math.round((this.bossHp / Math.max(1, this.bossMaxHp)) * 100);
      let banner = '3D BOSS ARENA: Type to attack! Arrows/WASD to move! [SPACE] to Dodge!';
      if (this.phase === 'boss_explode' || this.phase === 'victory') {
        banner = 'OMEGA OVERLORD 3D DESTROYED! ULTIMATE VICTORY!';
      } else if (this.phase === 'player_ko_fall' || this.phase === 'ko') {
        banner = 'KNOCKED OUT IN THE 3D ARENA!';
      } else if (this._bossPhase === 3) {
        banner = 'FINAL ENRAGE PHASE! Boss HP ' + hpPct + '% — Move & [SPACE] Dodge!';
      } else if (this._bossPhase === 2) {
        banner = 'BOSS PHASE 2! Faster 3D attacks! Boss HP ' + hpPct + '%!';
      }

      return {
        level: 1,
        maxLevel: MAX_LEVEL,
        word: this.word,
        charIndex: this.charIndex,
        nextChar: this.phase === 'fighting' ? (this.word[this.charIndex] || null) : null,
        phase: this.phase,
        isBoss: true,
        lives: this.lives,
        maxLives: this.maxLives,
        bannerText: banner,
        bannerUrgent: this._bossPhase >= 2 && this.phase === 'fighting',
        wpm: this.metrics.getWpm(),
        accuracy: this.metrics.getAccuracy()
      };
    }

    render(ctx, viewW, viewH) {
      const W = Math.max(320, viewW || 1080);
      const H = Math.max(320, viewH || 520);
      const shakeX = this._shakeTimer > 0 && !this.reducedMotion ? (Math.random() - 0.5) * 14 : 0;
      const shakeY = this._shakeTimer > 0 && !this.reducedMotion ? (Math.random() - 0.5) * 14 : 0;

      const camX = this.playerX * 0.25 + shakeX * 0.025;
      const camY = 3.55 + shakeY * 0.02;
      const camZ = -4.6;

      const phaseColors = this._bossPhase === 3
        ? { tile: 'rgba(244, 63, 94, 0.16)', rim: '#f43f5e', rimRgb: [244, 63, 94], nebA: 'rgba(225, 29, 72, 0.34)', nebB: 'rgba(249, 115, 22, 0.16)' }
        : (this._bossPhase === 2
          ? { tile: 'rgba(249, 115, 22, 0.15)', rim: '#fb923c', rimRgb: [249, 115, 22], nebA: 'rgba(234, 88, 12, 0.30)', nebB: 'rgba(139, 92, 246, 0.18)' }
          : { tile: 'rgba(148, 163, 184, 0.14)', rim: '#38bdf8', rimRgb: [56, 189, 248], nebA: 'rgba(139, 92, 246, 0.32)', nebB: 'rgba(56, 189, 248, 0.18)' });

      ctx.save();
      ctx.translate(Math.round(shakeX), Math.round(shakeY));

      // 1. Modern Atmospheric Cosmic Sky, Volumetric Nebula Clouds & Smooth Bokeh Stars
      const bg = ctx.createLinearGradient(0, 0, 0, H);
      bg.addColorStop(0, '#030612');
      bg.addColorStop(0.38, this._bossPhase === 3 ? '#1f0816' : '#0f1330');
      bg.addColorStop(0.72, '#0a0e24');
      bg.addColorStop(1, '#040610');
      ctx.fillStyle = bg;
      ctx.fillRect(-20, -20, W + 40, H + 40);

      // Soft multi-layered cosmic nebula clouds
      const neb1 = ctx.createRadialGradient(W * 0.25, H * 0.22, 10, W * 0.25, H * 0.22, W * 0.36);
      neb1.addColorStop(0, phaseColors.nebB);
      neb1.addColorStop(1, 'rgba(0, 0, 0, 0)');
      ctx.fillStyle = neb1;
      ctx.fillRect(0, 0, W, H * 0.7);

      const neb2 = ctx.createRadialGradient(W * 0.78, H * 0.28, 12, W * 0.78, H * 0.28, W * 0.34);
      neb2.addColorStop(0, phaseColors.nebA);
      neb2.addColorStop(1, 'rgba(0, 0, 0, 0)');
      ctx.fillStyle = neb2;
      ctx.fillRect(0, 0, W, H * 0.7);

      // Smooth circular stars with subtle twinkle
      for (let i = 0; i < this._stars.length; i++) {
        const st = this._stars[i];
        const alpha = 0.25 + Math.sin(this.time * 2.4 + st.phase) * 0.28 + 0.25;
        ctx.fillStyle = 'rgba(226, 232, 240, ' + alpha.toFixed(2) + ')';
        ctx.beginPath();
        ctx.arc(st.x % W, st.y, st.size * 0.55, 0, Math.PI * 2);
        ctx.fill();
      }

      // Soft atmospheric horizon mist & volumetric Boss Halo
      const horizonMist = ctx.createLinearGradient(0, H * 0.24, 0, H * 0.56);
      horizonMist.addColorStop(0, 'rgba(0, 0, 0, 0)');
      horizonMist.addColorStop(0.55, phaseColors.nebB);
      horizonMist.addColorStop(1, 'rgba(0, 0, 0, 0)');
      ctx.fillStyle = horizonMist;
      ctx.fillRect(0, H * 0.24, W, H * 0.32);

      const bossCenterScreen = project3D(this.bossX, this.bossY, BOSS_Z, W, H, camX, camY, camZ);
      if (bossCenterScreen) {
        ctx.save();
        ctx.globalCompositeOperation = 'lighter';
        const halo = ctx.createRadialGradient(
          bossCenterScreen.x, bossCenterScreen.y, 12,
          bossCenterScreen.x, bossCenterScreen.y, 260
        );
        halo.addColorStop(0, phaseColors.nebA);
        halo.addColorStop(0.45, phaseColors.nebB);
        halo.addColorStop(1, 'rgba(0, 0, 0, 0)');
        ctx.fillStyle = halo;
        ctx.beginPath();
        ctx.arc(bossCenterScreen.x, bossCenterScreen.y, 260, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }

      // 2. Modern Sleek Cylindrical Sci-Fi Colosseum Obelisks with Glowing Energy Rings (No Wireframe Boxes!)
      for (let p = 2; p >= 0; p--) {
        const pz = 5.4 + p * 4.2;
        const py = 2.4 + Math.sin(this.time * 1.4 + p) * 0.22;
        for (let side = -1; side <= 1; side += 2) {
          const obParts = [
            { shape: 'capsule', x: 0, y: 0, z: 0, sx: 0.44, sy: 2.35, sz: 0.44, rgb: [30, 41, 66], metallic: true },
            { shape: 'disc', x: 0, y: 1.15, z: 0, sx: 0.54, sy: 0.09, sz: 0.54, rgb: phaseColors.rimRgb, emissive: true },
            { shape: 'disc', x: 0, y: -1.15, z: 0, sx: 0.54, sy: 0.09, sz: 0.54, rgb: phaseColors.rimRgb, emissive: true },
            { shape: 'sphere', x: 0, y: 2.75 + Math.sin(this.time * 2.5 + p) * 0.14, z: 0, sx: 0.26, sy: 0.26, sz: 0.26, rgb: phaseColors.rimRgb, emissive: true }
          ];
          drawBoxList3D(ctx, obParts, {
            W, H, camX, camY, camZ,
            wx: side * 7.6, wy: py, wz: pz,
            scale: 1, pivotY: 0, rimRgb: phaseColors.rimRgb
          });
        }
      }

      // 3. Modern Reflective Obsidian & Brushed-Metal 3D Floating Arena Deck!
      const fl = project3D(-6.0, 0, 1.5, W, H, camX, camY, camZ);
      const fr = project3D(6.0, 0, 1.5, W, H, camX, camY, camZ);
      const bl = project3D(-6.0, 0, 15.2, W, H, camX, camY, camZ);
      const br = project3D(6.0, 0, 15.2, W, H, camX, camY, camZ);
      const flBot = project3D(-6.0, -0.58, 1.5, W, H, camX, camY, camZ);
      const frBot = project3D(6.0, -0.58, 1.5, W, H, camX, camY, camZ);

      if (fl && fr && bl && br) {
        // Beveled metallic front underside slab
        if (flBot && frBot) {
          const lipGrad = ctx.createLinearGradient(0, fl.y, 0, flBot.y);
          lipGrad.addColorStop(0, '#1e293b');
          lipGrad.addColorStop(1, '#020617');
          ctx.fillStyle = lipGrad;
          ctx.beginPath();
          ctx.moveTo(fl.x, fl.y);
          ctx.lineTo(fr.x, fr.y);
          ctx.lineTo(frBot.x, frBot.y);
          ctx.lineTo(flBot.x, flBot.y);
          ctx.closePath();
          ctx.fill();
        }

        ctx.save();
        ctx.beginPath();
        ctx.moveTo(fl.x, fl.y);
        ctx.lineTo(fr.x, fr.y);
        ctx.lineTo(br.x, br.y);
        ctx.lineTo(bl.x, bl.y);
        ctx.closePath();
        ctx.clip();

        // Glossy obsidian architectural deck surface
        const floorGrad = ctx.createLinearGradient(0, bl.y, 0, fl.y);
        floorGrad.addColorStop(0, '#090f22');
        floorGrad.addColorStop(0.5, '#111a34');
        floorGrad.addColorStop(1, '#1a2544');
        ctx.fillStyle = floorGrad;
        ctx.fillRect(0, bl.y - 4, W, fl.y - bl.y + 12);

        // Real-time Boss Glow Reflection bouncing off the polished floor!
        const reflP = project3D(this.bossX, 0, BOSS_Z - 1.8, W, H, camX, camY, camZ);
        if (reflP) {
          const refl = ctx.createRadialGradient(reflP.x, reflP.y, 12, reflP.x, reflP.y, 260);
          refl.addColorStop(0, phaseColors.nebA);
          refl.addColorStop(0.55, phaseColors.nebB);
          refl.addColorStop(1, 'rgba(0, 0, 0, 0)');
          ctx.fillStyle = refl;
          ctx.fillRect(0, bl.y, W, fl.y - bl.y + 10);
        }

        // Subtle recessed modern glass/metal architectural panel seams (sleek, never loud retro Tron!)
        ctx.strokeStyle = phaseColors.tile;
        ctx.lineWidth = 1.15;
        for (let gx = -6; gx <= 6; gx += 2.0) {
          const p0 = project3D(gx, 0, 1.5, W, H, camX, camY, camZ);
          const p1 = project3D(gx, 0, 15.2, W, H, camX, camY, camZ);
          if (p0 && p1) {
            ctx.beginPath();
            ctx.moveTo(p0.x, p0.y);
            ctx.lineTo(p1.x, p1.y);
            ctx.stroke();
          }
        }
        for (let gz = 2.0; gz <= 15.21; gz += 2.2) {
          const p0 = project3D(-6.0, 0, gz, W, H, camX, camY, camZ);
          const p1 = project3D(6.0, 0, gz, W, H, camX, camY, camZ);
          if (p0 && p1) {
            ctx.beginPath();
            ctx.moveTo(p0.x, p0.y);
            ctx.lineTo(p1.x, p1.y);
            ctx.stroke();
          }
        }
        ctx.restore();

        // Luminous beveled metallic perimeter conduit with soft additive bloom!
        ctx.save();
        ctx.globalCompositeOperation = 'lighter';
        ctx.strokeStyle = phaseColors.nebB;
        ctx.lineWidth = 7;
        ctx.beginPath();
        ctx.moveTo(fl.x, fl.y); ctx.lineTo(fr.x, fr.y); ctx.lineTo(br.x, br.y); ctx.lineTo(bl.x, bl.y);
        ctx.closePath();
        ctx.stroke();
        ctx.globalCompositeOperation = 'source-over';
        ctx.strokeStyle = phaseColors.rim;
        ctx.lineWidth = 2.2;
        ctx.stroke();
        ctx.restore();
      }

      // 4. Modern Holographic Floor Hazard Telegraphs (Soft Additive Bloom Rings & Volumetric Laser)
      for (let i = 0; i < this._hazards.length; i++) {
        const h = this._hazards[i];
        if (h.kind === 'meteor') {
          const prog = TG.Util.clamp(h.timer / h.warnDur, 0, 1);
          this._draw3DFloorRing(ctx, h.x, h.z, h.radius, W, H, camX, camY, camZ, 'rgba(239, 68, 68, 0.22)', 'rgba(248, 113, 113, 0.85)', 2.5);
          this._draw3DFloorRing(ctx, h.x, h.z, h.radius * prog, W, H, camX, camY, camZ, 'rgba(251, 146, 60, 0.24)', '#fde047', 2);
        } else if (h.kind === 'shockwave') {
          ctx.save();
          ctx.globalCompositeOperation = 'lighter';
          this._draw3DFloorRing(ctx, h.cx, h.cz, h.radius, W, H, camX, camY, camZ, null, 'rgba(232, 121, 249, 0.55)', 12);
          this._draw3DFloorRing(ctx, h.cx, h.cz, h.radius, W, H, camX, camY, camZ, null, '#ffffff', 3);
          ctx.restore();
        } else if (h.kind === 'laser_sweep') {
          const pNear = project3D(h.x, 0.05, 1.5, W, H, camX, camY, camZ);
          const pFar = project3D(h.x, 0.05, BOSS_Z, W, H, camX, camY, camZ);
          if (pNear && pFar) {
            ctx.save();
            if (h.timer < h.warnDur) {
              ctx.strokeStyle = 'rgba(250, 204, 21, 0.65)';
              ctx.lineWidth = 3.5;
              ctx.setLineDash([12, 8]);
              ctx.beginPath();
              ctx.moveTo(pNear.x, pNear.y);
              ctx.lineTo(pFar.x, pFar.y);
              ctx.stroke();
            } else {
              // Modern volumetric additive crimson plasma beam!
              ctx.globalCompositeOperation = 'lighter';
              ctx.lineCap = 'round';
              ctx.strokeStyle = 'rgba(239, 68, 68, 0.32)';
              ctx.lineWidth = 44;
              ctx.beginPath();
              ctx.moveTo(pNear.x, pNear.y);
              ctx.lineTo(pFar.x, pFar.y);
              ctx.stroke();
              ctx.strokeStyle = 'rgba(244, 63, 94, 0.85)';
              ctx.lineWidth = 18;
              ctx.stroke();
              ctx.strokeStyle = '#ffffff';
              ctx.lineWidth = 6;
              ctx.stroke();
            }
            ctx.restore();
          }
        }
      }

      // 5. MODERN SCULPTED 3D OMEGA OVERLORD BOSS!
      if (this.phase !== 'victory') {
        const exploding = this.phase === 'boss_explode';
        const flash = this._bossHitFlash > 0 || (exploding && Math.floor(this.time * 24) % 2 === 0);
        drawModernBoss3D(ctx, {
          W, H, camX, camY, camZ,
          bossX: this.bossX,
          bossY: this.bossY,
          bossZ: BOSS_Z,
          scale: 1.0,
          time: this.time,
          phase: this._bossPhase,
          playerX: this.playerX,
          exploding,
          flash
        });
      }

      // 6. Active Smooth 3D Blazing Comet Meteors & Glowing Plasma Orbs!
      for (let i = 0; i < this._hazards.length; i++) {
        const h = this._hazards[i];
        if (h.kind === 'meteor' && h.timer >= h.warnDur && !h.hitDone) {
          const f = TG.Util.clamp((h.timer - h.warnDur) / h.fallDur, 0, 1);
          const my = TG.Util.lerp(13.5, 0.4, f * f);
          const mp = project3D(h.x, my, h.z, W, H, camX, camY, camZ);
          const trailP = project3D(h.x, my + 2.6, h.z, W, H, camX, camY, camZ);
          if (mp && trailP) {
            ctx.save();
            ctx.globalCompositeOperation = 'lighter';
            const tg = ctx.createLinearGradient(mp.x, mp.y, trailP.x, trailP.y);
            tg.addColorStop(0, 'rgba(251, 146, 60, 0.85)');
            tg.addColorStop(1, 'rgba(239, 68, 68, 0)');
            ctx.strokeStyle = tg;
            ctx.lineWidth = Math.max(8, mp.scale * 0.5);
            ctx.lineCap = 'round';
            ctx.beginPath(); ctx.moveTo(mp.x, mp.y); ctx.lineTo(trailP.x, trailP.y); ctx.stroke();
            ctx.restore();
          }
          drawBoxList3D(ctx, [{ shape: 'sphere', x: 0, y: 0, z: 0, sx: 0.68, sy: 0.68, sz: 0.68, rgb: [249, 115, 22], emissive: false }], {
            W, H, camX, camY, camZ, wx: h.x, wy: my, wz: h.z, scale: 1, pivotY: 0, rimRgb: [254, 240, 138]
          });
        } else if (h.kind === 'orb') {
          const op = project3D(h.x, 1.1, h.z, W, H, camX, camY, camZ);
          if (op) {
            ctx.save();
            ctx.globalCompositeOperation = 'lighter';
            const og = ctx.createRadialGradient(op.x, op.y, 2, op.x, op.y, Math.max(16, op.scale * 0.95));
            og.addColorStop(0, 'rgba(254, 240, 138, 0.9)');
            og.addColorStop(0.45, 'rgba(239, 68, 68, 0.55)');
            og.addColorStop(1, 'rgba(239, 68, 68, 0)');
            ctx.fillStyle = og;
            ctx.beginPath(); ctx.arc(op.x, op.y, Math.max(16, op.scale * 0.95), 0, Math.PI * 2); ctx.fill();
            ctx.restore();
          }
          drawBoxList3D(ctx, [{ shape: 'sphere', x: 0, y: 0, z: 0, sx: 0.48, sy: 0.48, sz: 0.48, rgb: [239, 68, 68], metallic: true }], {
            W, H, camX, camY, camZ, wx: h.x, wy: 1.1, wz: h.z, scale: 1, pivotY: 0, rimRgb: [254, 240, 138]
          });
        }
      }

      // 7. Player Typed 3D Energy Attack Bolts with Additive Plasma Bloom!
      for (let i = 0; i < this._playerBolts.length; i++) {
        const b = this._playerBolts[i];
        const t0 = TG.Util.clamp(b.t - 0.28, 0, 1);
        const t1 = TG.Util.clamp(b.t, 0, 1);
        const p0 = project3D(
          TG.Util.lerp(b.sx, b.tx, t0),
          TG.Util.lerp(b.sy, b.ty, t0),
          TG.Util.lerp(b.sz, b.tz, t0),
          W, H, camX, camY, camZ
        );
        const p1 = project3D(
          TG.Util.lerp(b.sx, b.tx, t1),
          TG.Util.lerp(b.sy, b.ty, t1),
          TG.Util.lerp(b.sz, b.tz, t1),
          W, H, camX, camY, camZ
        );
        if (p0 && p1) {
          ctx.save();
          ctx.globalCompositeOperation = 'lighter';
          ctx.lineCap = 'round';
          ctx.strokeStyle = b.color;
          ctx.globalAlpha = 0.35;
          ctx.lineWidth = b.isSuper ? 30 : 18;
          ctx.beginPath();
          ctx.moveTo(p0.x, p0.y);
          ctx.lineTo(p1.x, p1.y);
          ctx.stroke();
          ctx.globalAlpha = 0.92;
          ctx.lineWidth = b.isSuper ? 14 : 8;
          ctx.stroke();
          ctx.strokeStyle = '#ffffff';
          ctx.globalAlpha = 1;
          ctx.lineWidth = b.isSuper ? 5 : 2.8;
          ctx.stroke();
          // Glowing bolt tip flare
          const tipR = b.isSuper ? 22 : 12;
          const tipG = ctx.createRadialGradient(p1.x, p1.y, 1, p1.x, p1.y, tipR);
          tipG.addColorStop(0, '#ffffff');
          tipG.addColorStop(0.45, b.color);
          tipG.addColorStop(1, 'rgba(0, 0, 0, 0)');
          ctx.fillStyle = tipG;
          ctx.beginPath(); ctx.arc(p1.x, p1.y, tipR, 0, Math.PI * 2); ctx.fill();
          ctx.restore();
        }
      }

      // 8. Classic 16-bit Pixel Hero standing & dodging inside the 3D Boss Arena!
      for (let i = 0; i < this._afterimages.length; i++) {
        const af = this._afterimages[i];
        const ap = project3D(af.x, 0, af.z, W, H, camX, camY, camZ);
        if (!ap) continue;
        ctx.save();
        ctx.globalAlpha = (af.life / af.maxLife) * 0.38;
        const afScale = TG.Util.clamp(ap.scale * 0.068, 2.2, 6.0);
        if (TG.Game && TG.Game.Sprites && typeof TG.Game.Sprites.drawHero === 'function') {
          TG.Game.Sprites.drawHero(ctx, this.characterId, ap.x, ap.y - ap.scale * 0.25, {
            scale: afScale,
            pose: 'jump',
            time: this.time,
            facing: this.playerFacing || 1
          });
        }
        ctx.restore();
      }

      const heroProj = project3D(this.playerX, 0, this.playerZ, W, H, camX, camY, camZ);
      if (heroProj) {
        // Soft radial ambient-occlusion contact shadow directly under hero feet
        const shRx = Math.max(18, heroProj.scale * 0.56);
        const shRy = shRx * 0.34;
        ctx.save();
        ctx.translate(heroProj.x, heroProj.y);
        ctx.scale(1, shRy / shRx);
        const shGrad = ctx.createRadialGradient(0, 0, 2, 0, 0, shRx);
        shGrad.addColorStop(0, 'rgba(2, 6, 23, 0.72)');
        shGrad.addColorStop(0.65, 'rgba(2, 6, 23, 0.32)');
        shGrad.addColorStop(1, 'rgba(2, 6, 23, 0)');
        ctx.fillStyle = shGrad;
        ctx.beginPath(); ctx.arc(0, 0, shRx, 0, Math.PI * 2); ctx.fill();
        ctx.restore();

        // Subtle modern holographic floor aura ring (flares cyan during 3D Dodge!)
        this._draw3DFloorRing(
          ctx, this.playerX, this.playerZ,
          this._dodgeTimer > 0 ? 1.05 : 0.72,
          W, H, camX, camY, camZ,
          null,
          this._dodgeTimer > 0 ? '#38bdf8' : 'rgba(250, 204, 21, 0.45)',
          this._dodgeTimer > 0 ? 3.2 : 1.4
        );

        const blink = this._invulnTimer > 0 && this._dodgeTimer <= 0 && Math.floor(this.time * 18) % 2 === 0;
        if (!blink && TG.Game && TG.Game.Sprites && typeof TG.Game.Sprites.drawHero === 'function') {
          let pose = this._isMoving ? 'run' : 'idle';
          if (this.phase === 'player_ko_fall' || this.phase === 'ko') pose = 'ko';
          else if (this.phase === 'victory' || this.phase === 'boss_explode') pose = 'victory';
          else if (this._dodgeTimer > 0) pose = 'jump';
          else if (this._attackAnim > 0) pose = 'punch';

          const dodgeProgress = this._dodgeTimer > 0 ? TG.Util.clamp(1 - this._dodgeTimer / 0.34, 0, 1) : 0;
          const jumpLift = dodgeProgress > 0 ? Math.sin(dodgeProgress * Math.PI) * heroProj.scale * 0.62 : 0;
          const spScale = TG.Util.clamp(heroProj.scale * 0.068, 2.4, 6.2);

          ctx.save();
          if (dodgeProgress > 0) {
            const cx = heroProj.x;
            const cy = heroProj.y - jumpLift - spScale * 9;
            ctx.translate(cx, cy);
            ctx.rotate(dodgeProgress * Math.PI * 2 * (this.playerFacing || 1));
            ctx.translate(-cx, -cy);
          }
          TG.Game.Sprites.drawHero(ctx, this.characterId, heroProj.x, heroProj.y - jumpLift, {
            scale: spScale,
            pose,
            time: this.time,
            facing: this.playerFacing || 1
          });
          ctx.restore();
        }
      }

      // 9. Smooth Glowing Circular Bokeh Sparks & Crisp Floating Callouts
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      for (let i = 0; i < this._particles.length; i++) {
        const pt = this._particles[i];
        const pp = project3D(pt.x, pt.y, pt.z, W, H, camX, camY, camZ);
        if (!pp) continue;
        const rad = Math.max(2.5, pt.size * pp.scale * 0.75);
        ctx.globalAlpha = TG.Util.clamp(pt.life / pt.maxLife, 0, 1);
        ctx.fillStyle = pt.color;
        ctx.beginPath();
        ctx.arc(pp.x, pp.y, rad, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
      ctx.globalAlpha = 1;

      ctx.font = '800 16px system-ui, -apple-system, sans-serif';
      ctx.textAlign = 'center';
      for (let i = 0; i < this._floatTexts.length; i++) {
        const ft = this._floatTexts[i];
        const fp = project3D(ft.x, ft.y, ft.z, W, H, camX, camY, camZ);
        if (!fp) continue;
        ctx.save();
        ctx.globalAlpha = TG.Util.clamp(ft.life / ft.maxLife, 0, 1);
        ctx.shadowColor = ft.color;
        ctx.shadowBlur = 10;
        ctx.fillStyle = ft.color;
        ctx.fillText(ft.text, fp.x, fp.y);
        ctx.restore();
      }

      // 10. Modern Glassmorphic Rounded HUD
      this._drawHud(ctx, W);
      ctx.restore();
    }

    _draw3DFloorRing(ctx, cx, cz, radius, W, H, camX, camY, camZ, fillStyle, strokeStyle, lineWidth) {
      const segs = 28;
      ctx.save();
      ctx.beginPath();
      let started = false;
      for (let i = 0; i <= segs; i++) {
        const a = (i / segs) * Math.PI * 2;
        const p = project3D(cx + Math.cos(a) * radius, 0.03, cz + Math.sin(a) * radius, W, H, camX, camY, camZ);
        if (!p) continue;
        if (!started) { ctx.moveTo(p.x, p.y); started = true; }
        else ctx.lineTo(p.x, p.y);
      }
      ctx.closePath();
      if (fillStyle) {
        ctx.fillStyle = fillStyle;
        ctx.fill();
      }
      if (strokeStyle) {
        ctx.strokeStyle = strokeStyle;
        ctx.lineWidth = lineWidth || 2;
        ctx.stroke();
      }
      ctx.restore();
    }

    _drawHud(ctx, W) {
      // Left: Modern Rounded Glass Card — Hero Hearts & Dodge Pill
      const leftW = Math.min(310, Math.round(W * 0.36));
      ctx.save();
      drawRoundRectPath(ctx, 18, 16, leftW, 56, 12);
      const glassL = ctx.createLinearGradient(18, 16, 18, 72);
      glassL.addColorStop(0, 'rgba(30, 41, 59, 0.78)');
      glassL.addColorStop(1, 'rgba(15, 23, 42, 0.86)');
      ctx.fillStyle = glassL;
      ctx.fill();
      ctx.strokeStyle = 'rgba(148, 163, 184, 0.28)';
      ctx.lineWidth = 1.5;
      ctx.stroke();

      const hearts = '♥'.repeat(Math.max(0, this.lives)) + '♡'.repeat(Math.max(0, this.maxLives - this.lives));
      ctx.fillStyle = '#fb7185';
      ctx.font = '800 15px system-ui, -apple-system, sans-serif';
      ctx.textAlign = 'left';
      ctx.fillText('HP  ' + hearts, 32, 38);

      const dodgeReady = this._dodgeCooldown <= 0 && this._dodgeTimer <= 0;
      ctx.fillStyle = this._dodgeTimer > 0 ? '#fde047' : (dodgeReady ? '#38bdf8' : '#94a3b8');
      ctx.font = '700 11px system-ui, -apple-system, sans-serif';
      ctx.fillText(
        this._dodgeTimer > 0
          ? '3D DODGING • INVINCIBLE'
          : (dodgeReady ? 'SPACE: 3D Dodge Ready  •  Arrows / WASD' : 'Dodge Recharging ' + this._dodgeCooldown.toFixed(1) + 's'),
        32,
        58
      );

      // Right: Modern Rounded Glass Boss Health Bar with Luminous Gradient & Sheen!
      const barW = Math.min(340, Math.round(W * 0.36));
      const barX = W - barW - 18;
      const hpRatio = TG.Util.clamp(this.bossHp / Math.max(1, this.bossMaxHp), 0, 1);
      drawRoundRectPath(ctx, barX, 16, barW, 56, 12);
      const glassR = ctx.createLinearGradient(barX, 16, barX, 72);
      glassR.addColorStop(0, 'rgba(30, 41, 59, 0.78)');
      glassR.addColorStop(1, 'rgba(15, 23, 42, 0.88)');
      ctx.fillStyle = glassR;
      ctx.fill();
      ctx.strokeStyle = this._bossPhase === 3 ? 'rgba(244, 63, 94, 0.75)' : 'rgba(250, 204, 21, 0.55)';
      ctx.lineWidth = 1.5;
      ctx.stroke();

      ctx.fillStyle = '#f8fafc';
      ctx.font = '800 12px system-ui, -apple-system, sans-serif';
      ctx.textAlign = 'left';
      ctx.fillText('OMEGA OVERLORD 3D  •  PHASE ' + this._bossPhase, barX + 14, 36);
      ctx.textAlign = 'right';
      ctx.fillStyle = '#fde047';
      ctx.fillText(Math.round(hpRatio * 100) + '%', barX + barW - 14, 36);

      // Recessed pill track + glossy gradient HP bar
      const trackX = barX + 14;
      const trackW = barW - 28;
      drawRoundRectPath(ctx, trackX, 44, trackW, 15, 7);
      ctx.fillStyle = 'rgba(2, 6, 23, 0.75)';
      ctx.fill();
      const fillW = Math.max(0, Math.round(trackW * hpRatio));
      if (fillW > 2) {
        drawRoundRectPath(ctx, trackX, 44, fillW, 15, 7);
        const hpGrad = ctx.createLinearGradient(trackX, 44, trackX + trackW, 44);
        if (this._bossPhase === 3) {
          hpGrad.addColorStop(0, '#dc2626'); hpGrad.addColorStop(1, '#fb7185');
        } else if (this._bossPhase === 2) {
          hpGrad.addColorStop(0, '#ea580c'); hpGrad.addColorStop(1, '#facc15');
        } else {
          hpGrad.addColorStop(0, '#7c3aed'); hpGrad.addColorStop(0.55, '#c026d3'); hpGrad.addColorStop(1, '#38bdf8');
        }
        ctx.fillStyle = hpGrad;
        ctx.fill();
        // Top glass sheen strip on bar
        drawRoundRectPath(ctx, trackX + 2, 45, Math.max(0, fillW - 4), 5, 3);
        ctx.fillStyle = 'rgba(255, 255, 255, 0.24)';
        ctx.fill();
      }
      ctx.restore();
    }
  }

  Boss3DArena.drawBoss3DPreview = drawBoss3DPreview;
  Boss3DArena.drawHero3D = drawHero3D;
  Boss3DArena.getHero3DStyle = getHero3DStyle;
  TG.Game.Boss3DArena = Boss3DArena;
})(window);
