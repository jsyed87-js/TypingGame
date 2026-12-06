# Typing Game — Engineering & Quality Operating Framework

This document defines the architecture, quality gates, and web-app best practices we follow throughout development.

**Core Constraint:** The finished game is a **100% standalone, zero-dependency, offline-first 2D web app** built with plain HTML5, CSS3, and JavaScript. Players can double-click `index.html` locally (`file://`) or play from any static web host with zero installation.

---

## 1. Replicating Build/Dev Tool Guarantees Without Build Tools

Even without Node/npm/bundlers in the game, we enforce the same engineering safeguards using lightweight zero-install practices and dev-only helpers:

| Build-Tool Capability | Our Zero-Build Approach |
| --- | --- |
| **Type-Checking & Early Bug Catching** | 1. Strict `'use strict';` in every file.<br>2. Complete JSDoc `@typedef`, `@param`, and `@returns` contracts on all modules and state objects.<br>3. Lightweight runtime contract assertions (`js/core/contracts.js`) active in tests and dev mode to immediately catch invalid types, `NaN`, missing fields, and illegal state transitions. |
| **Dependency & Module Management** | 1. Clean namespace architecture (`window.TypingGame`) using isolated IIFE modules (works identically on `file://` and HTTP without CORS/ES-module errors).<br>2. Single documented script-load manifest checked automatically by `dev/verify.ps1` so `index.html` and `tests/test-runner.html` stay synchronized with zero circular dependencies.<br>3. Automated **Offline Audit** guaranteeing zero external HTTP/HTTPS/CDN references anywhere in the app. |
| **Live Auto-Reload (Dev Only)** | Optional Windows PowerShell dev server (`dev/dev-server.ps1` using built-in .NET `HttpListener`) that serves the app locally and auto-reloads on file edits. Completely excluded from gameplay—opening `index.html` directly still works offline. |
| **Automated Testing** | 1. Standalone zero-dependency browser test suite (`tests/test-runner.html`) testing core logic, metrics, progression, profiles, storage recovery, and edge cases.<br>2. Automated real-browser End-to-End & visual verification (live keyboard input, console error checks, viewport checks, screenshot review). |

---

## 2. Project Structure

```text
TypingGame/
├── index.html                  # Standalone entry point (double-click to play offline)
├── css/
│   ├── tokens.css              # Colors, typography, spacing, theme variables
│   └── styles.css              # Layout, HUD, menus, modals, responsive rules (1366x768+)
├── js/
│   ├── core/
│   │   ├── namespace.js        # Global TypingGame namespace & module registry
│   │   ├── contracts.js        # Runtime type/shape/invariant assertions
│   │   ├── event-bus.js        # Decoupled pub/sub event system
│   │   ├── storage.js          # Versioned multi-profile localStorage + JSON export/import
│   │   ├── audio.js            # Procedural Web Audio API SFX/music + mute/volume
│   │   └── input.js            # Low-latency US QWERTY keyboard controller
│   ├── game/
│   │   ├── typing-metrics.js   # Pure WPM, accuracy, streak, per-key stats logic
│   │   ├── word-bank.js        # Offline curated/age-appropriate word & prompt lists
│   │   ├── engine.js           # Fixed-timestep game loop, state machine, physics/rules
│   │   ├── progression.js      # Levels, difficulty curves, achievements, unlocks
│   │   └── renderer.js         # HiDPI 2D Canvas renderer, procedural art & particles
│   ├── ui/
│   │   ├── screens.js          # Screen router (Title, Profiles, Play, Pause, Results, Stats)
│   │   └── hud.js              # Live HUD, feedback indicators, modals, accessibility controls
│   └── main.js                 # Bootstrap & lifecycle wiring
├── tests/
│   ├── test-runner.html        # Standalone in-browser unit & integration test runner
│   ├── test-harness.js         # Minimal zero-dependency assertion & reporting library
│   └── *.test.js               # Per-module unit & regression tests
├── dev/                        # Dev-only utilities (not required to play or host the game)
│   ├── verify.ps1              # Static checks: offline audit, script order, broken links
│   └── dev-server.ps1          # Optional local HTTP server with live auto-reload
└── docs/
    └── ENGINEERING_FRAMEWORK.md
```

---

## 3. Iterative Build → Verify → Fix Workflow

Every milestone or feature goes through a mandatory 5-step verification loop before moving on:

1. **Design & Contracts:** Define state shapes, JSDoc interfaces, edge cases, and acceptance criteria before coding.
2. **Modular Implementation:** Keep pure game logic strictly separated from Canvas rendering and DOM UI so core mechanics are 100% testable.
3. **Static & Offline Audit (`dev/verify.ps1`):**
   - Verify zero external URLs (`http://`, `https://`, CDN fonts/scripts).
   - Verify every `<script>` and `<link>` reference exists and matches the dependency order.
   - Verify no accidental debug flags or broken paths.
4. **Automated Unit & Regression Suite (`tests/test-runner.html`):**
   - Run all automated tests in a real browser.
   - Every new mechanic gets dedicated tests; every discovered bug gets a regression test before fixing.
5. **Real-Browser Playtest & Visual QA:**
   - Verify zero browser console errors, zero uncaught promise rejections, and zero failed resource loads.
   - Test real US QWERTY typing input (correct keys, typos, Backspace, Shift/uppercase, Space, rapid typing, pause/resume, tab-switch auto-pause).
   - Verify multi-profile creation, switching, persistence across full page reloads, and corrupted-storage recovery.
   - Verify visual layout and playability at both standard desktop and `1366×768` laptop/Chromebook viewports.
   - Verify direct `file://` compatibility.
   - If any issue is found, **fix it and re-run steps 3–5** until all checks pass cleanly.

---

## 4. Core Web App & 2D Game Best Practices

### Typing & Gameplay Feel
- **Zero-latency input:** Capture keystrokes cleanly on `keydown`; suppress default browser scrolling/back-navigation (`Space`, `Backspace`, `Tab`) *only* during active gameplay (never break typing inside profile name inputs).
- **Keyboard-first UX:** Kids can start, pause (`Esc`), and restart rounds without taking their hands off the keyboard.
- **Stable game loop:** Use `requestAnimationFrame` with clamped delta-time (`dt <= 0.05s`) so switching browser tabs never causes physics/enemy teleportation. Automatically pause on window `blur` or `visibilitychange`.
- **Smooth 2D rendering:** Crisp HiDPI (`window.devicePixelRatio`) Canvas scaling, object pooling for particles/effects to prevent frame drops on Chromebooks.

### Offline Reliability & Data Integrity
- **Zero external dependencies:** All visuals, animations, audio, and fonts work completely offline. Monospace font stack chosen for high legibility of confusing characters (`I`, `l`, `1`, `O`, `0`).
- **Versioned multi-profile storage:** `localStorage` data includes a `schemaVersion` for clean future upgrades, isolated per player profile, with `try/catch` protection against storage quota/privacy-mode errors and corrupted data.
- **Portable backups:** Built-in JSON Export/Import for profiles so progress, logs, and achievements can be backed up or moved between machines.

### Security, Accessibility & Polish
- **Safe DOM updates:** Always use `textContent` and programmatic DOM creation for user-supplied strings (such as profile names)—never unsafe `innerHTML` interpolation.
- **Audio etiquette:** Web Audio API unlocks cleanly on the first user gesture, with persistent Mute and SFX/Music volume settings.
- **Comfort & clarity:** High-contrast visuals, clear visual + audio feedback for hits/typos/streaks, reduced-motion / screen-shake toggle, and clean responsive fit down to `1366×768` with no unintended scrollbars.
