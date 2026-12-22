# Christmas Concert Gift Reveal Implementation Plan

> **For Antigravity:** REQUIRED WORKFLOW: Use `.agent/workflows/execute-plan.md` to execute this plan in single-flow mode.

**Goal:** Build a bespoke, mobile-first static Christmas gift reveal website (tuned for iPhone 18 Pro / iOS Safari 120Hz) where scanning a QR code presents a vintage cotton envelope with a plum wax seal that unwraps to reveal a collectible vertical concert ticket and handwritten holiday wishes on the back.

**Architecture:** Zero-dependency static web app (`index.html`, modular CSS files, vanilla ES modules) driven by a single editable `gift.config.js` file. Pure state-machine and config-normalization logic lives in `scripts/state.js` (unit-tested with `node --test`), while `scripts/app.js` and `scripts/snow.js` handle touch/swipe gestures, WebKit-safe 3D transitions, and subtle canvas snowfall.

**Tech Stack:** HTML5, CSS3 (Custom Properties, CSS 3D Transforms, SVG Filters & Masks, `100dvh` + `env(safe-area-inset-*)`), Vanilla JavaScript (ES Modules), Node.js built-in test runner (`node:test`).

---

### Task 1: State Machine & Config Normalization (TDD)

**Files:**
- Create: `tests/state.test.mjs`
- Create: `scripts/state.js`

**Step 1: Write the failing test**

Create `tests/state.test.mjs`:

```javascript
import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  STATES,
  createGiftMachine,
  normalizeGiftConfig,
} from "../scripts/state.js";

describe("createGiftMachine", () => {
  it("starts sealed on front face", () => {
    const machine = createGiftMachine();
    assert.deepEqual(machine.getSnapshot(), {
      state: STATES.SEALED,
      flipped: false,
    });
  });

  it("follows sealed -> opening -> peek -> revealed transitions", () => {
    const machine = createGiftMachine();
    assert.equal(machine.openSeal(), true);
    assert.equal(machine.getSnapshot().state, STATES.OPENING);

    // Duplicate openSeal call while opening is ignored
    assert.equal(machine.openSeal(), false);

    assert.equal(machine.finishOpening(), true);
    assert.equal(machine.getSnapshot().state, STATES.PEEK);

    assert.equal(machine.revealTicket(), true);
    assert.equal(machine.getSnapshot().state, STATES.REVEALED);
  });

  it("allows flipping only when revealed and resets cleanly", () => {
    const machine = createGiftMachine();
    assert.equal(machine.toggleFlip(), false);

    machine.openSeal();
    machine.finishOpening();
    machine.revealTicket();

    assert.equal(machine.toggleFlip(), true);
    assert.equal(machine.getSnapshot().flipped, true);

    assert.equal(machine.toggleFlip(), true);
    assert.equal(machine.getSnapshot().flipped, false);

    machine.toggleFlip();
    machine.reset();
    assert.deepEqual(machine.getSnapshot(), {
      state: STATES.SEALED,
      flipped: false,
    });
  });

  it("notifies subscribers on every valid state change", () => {
    const seen = [];
    const machine = createGiftMachine();
    const unsubscribe = machine.subscribe((snap) => seen.push(snap));

    machine.openSeal();
    machine.openSeal(); // ignored
    machine.finishOpening();
    unsubscribe();
    machine.revealTicket();

    assert.equal(seen.length, 2);
    assert.equal(seen[0].state, STATES.OPENING);
    assert.equal(seen[1].state, STATES.PEEK);
  });
});

describe("normalizeGiftConfig", () => {
  it("fills safe defaults when config is empty or missing", () => {
    const cfg = normalizeGiftConfig(undefined);
    assert.ok(cfg.envelopeNote.length > 0);
    assert.ok(cfg.ticket.artist.length > 0);
    assert.ok(cfg.wishes.paragraphs.length > 0);
  });

  it("preserves provided fields and filters blank wish paragraphs", () => {
    const cfg = normalizeGiftConfig({
      recipientName: "Aniu",
      envelopeNote: "Dla Ani",
      ticket: {
        artist: "Dawid Podsiadło",
        tourSubtitle: "   ",
        venue: "Ergo Arena",
      },
      wishes: {
        heading: "Wesołych!",
        paragraphs: ["Pierwszy akapit", "   ", "Drugi akapit"],
        signature: "— Bartek",
      },
    });

    assert.equal(cfg.envelopeNote, "Dla Ani");
    assert.equal(cfg.ticket.artist, "Dawid Podsiadło");
    assert.equal(cfg.ticket.tourSubtitle, "");
    assert.equal(cfg.ticket.venue, "Ergo Arena");
    assert.deepEqual(cfg.wishes.paragraphs, [
      "Pierwszy akapit",
      "Drugi akapit",
    ]);
  });
});
```

**Step 2: Run test to verify it fails**

Run: `node --test tests/state.test.mjs`  
Expected: FAIL with `ERR_MODULE_NOT_FOUND` for `../scripts/state.js`.

**Step 3: Write minimal implementation**

Create `scripts/state.js`:

```javascript
export const STATES = Object.freeze({
  SEALED: "sealed",
  OPENING: "opening",
  PEEK: "peek",
  REVEALED: "revealed",
});

const DEFAULT_CONFIG = Object.freeze({
  recipientName: "Kasiu",
  envelopeNote: "Dla Kasi",
  postmarkDate: "24.12.2026",
  postmarkLocation: "POCZTA ŚWIĄTECZNA",
  sealMonogram: "★",
  ticket: {
    label: "BILET KONCERTOWY",
    artist: "Artur Rojek",
    tourSubtitle: "Trasa Zimowa • Koncert Specjalny",
    date: "14.03.2027",
    time: "20:00",
    venue: "Stary Maneż",
    city: "Gdańsk",
    details: "2 BILETY • PŁYTA",
    serial: "NO. 2412-2026-01",
    stampText: "ŚWIĄTECZNY PREZENT",
  },
  wishes: {
    heading: "Wesołych Świąt!",
    paragraphs: [
      "Niech ten wieczór będzie tylko nasz — pełen dobrej muzyki i zero pośpiechu.",
      "Już nie mogę się doczekać, aż usłyszymy to razem na żywo.",
    ],
    signature: "— Bartek",
  },
});

function cleanText(value, fallback) {
  if (typeof value !== "string") return fallback;
  const trimmed = value.trim();
  return trimmed.length > 0 ? trimmed : fallback;
}

function cleanOptionalText(value, fallback = "") {
  if (value === undefined || value === null) return fallback;
  if (typeof value !== "string") return fallback;
  return value.trim();
}

export function normalizeGiftConfig(raw) {
  const src = raw && typeof raw === "object" ? raw : {};
  const srcTicket = src.ticket && typeof src.ticket === "object" ? src.ticket : {};
  const srcWishes = src.wishes && typeof src.wishes === "object" ? src.wishes : {};

  const rawParagraphs = Array.isArray(srcWishes.paragraphs)
    ? srcWishes.paragraphs
        .filter((p) => typeof p === "string")
        .map((p) => p.trim())
        .filter(Boolean)
    : [];

  return {
    recipientName: cleanText(src.recipientName, DEFAULT_CONFIG.recipientName),
    envelopeNote: cleanText(src.envelopeNote, DEFAULT_CONFIG.envelopeNote),
    postmarkDate: cleanText(src.postmarkDate, DEFAULT_CONFIG.postmarkDate),
    postmarkLocation: cleanText(
      src.postmarkLocation,
      DEFAULT_CONFIG.postmarkLocation
    ),
    sealMonogram: cleanText(src.sealMonogram, DEFAULT_CONFIG.sealMonogram),
    ticket: {
      label: cleanText(srcTicket.label, DEFAULT_CONFIG.ticket.label),
      artist: cleanText(srcTicket.artist, DEFAULT_CONFIG.ticket.artist),
      tourSubtitle: cleanOptionalText(
        srcTicket.tourSubtitle,
        DEFAULT_CONFIG.ticket.tourSubtitle
      ),
      date: cleanText(srcTicket.date, DEFAULT_CONFIG.ticket.date),
      time: cleanText(srcTicket.time, DEFAULT_CONFIG.ticket.time),
      venue: cleanText(srcTicket.venue, DEFAULT_CONFIG.ticket.venue),
      city: cleanText(srcTicket.city, DEFAULT_CONFIG.ticket.city),
      details: cleanText(srcTicket.details, DEFAULT_CONFIG.ticket.details),
      serial: cleanText(srcTicket.serial, DEFAULT_CONFIG.ticket.serial),
      stampText: cleanText(srcTicket.stampText, DEFAULT_CONFIG.ticket.stampText),
    },
    wishes: {
      heading: cleanText(srcWishes.heading, DEFAULT_CONFIG.wishes.heading),
      paragraphs:
        rawParagraphs.length > 0
          ? rawParagraphs
          : [...DEFAULT_CONFIG.wishes.paragraphs],
      signature: cleanText(srcWishes.signature, DEFAULT_CONFIG.wishes.signature),
    },
  };
}

export function createGiftMachine() {
  let state = STATES.SEALED;
  let flipped = false;
  const listeners = new Set();

  function getSnapshot() {
    return { state, flipped };
  }

  function notify() {
    const snap = getSnapshot();
    for (const listener of listeners) {
      listener(snap);
    }
  }

  return {
    getSnapshot,
    subscribe(listener) {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    openSeal() {
      if (state !== STATES.SEALED) return false;
      state = STATES.OPENING;
      flipped = false;
      notify();
      return true;
    },
    finishOpening() {
      if (state !== STATES.OPENING) return false;
      state = STATES.PEEK;
      notify();
      return true;
    },
    revealTicket() {
      if (state !== STATES.PEEK && state !== STATES.OPENING) return false;
      state = STATES.REVEALED;
      notify();
      return true;
    },
    toggleFlip() {
      if (state !== STATES.REVEALED) return false;
      flipped = !flipped;
      notify();
      return true;
    },
    reset() {
      if (state === STATES.SEALED && !flipped) return false;
      state = STATES.SEALED;
      flipped = false;
      notify();
      return true;
    },
  };
}
```

**Step 4: Run test to verify it passes**

Run: `node --test tests/state.test.mjs`  
Expected: PASS (5 tests passing, 0 failing).

**Step 5: Commit**

```bash
git add tests/state.test.mjs scripts/state.js
git commit -m "feat: add gift state machine and config normalization with tests"
```

---

### Task 2: Editable Gift Configuration (`gift.config.js`)

**Files:**
- Create: `gift.config.js`
- Modify: `tests/state.test.mjs`

**Step 1: Write a test validating `gift.config.js`**

Append a test block to `tests/state.test.mjs` that loads `gift.config.js` in a minimal `vm` sandbox (`window = {}`) and asserts `normalizeGiftConfig(sandbox.window.GIFT_CONFIG)` produces non-empty ticket and wishes data:

```javascript
import { readFileSync } from "node:fs";
import vm from "node:vm";

describe("gift.config.js", () => {
  it("defines a valid window.GIFT_CONFIG object", () => {
    const source = readFileSync(new URL("../gift.config.js", import.meta.url), "utf8");
    const sandbox = { window: {} };
    vm.runInNewContext(source, sandbox);

    assert.ok(sandbox.window.GIFT_CONFIG);
    const cfg = normalizeGiftConfig(sandbox.window.GIFT_CONFIG);
    assert.ok(cfg.envelopeNote.length > 0);
    assert.ok(cfg.ticket.artist.length > 0);
    assert.ok(cfg.ticket.date.length > 0);
    assert.ok(cfg.wishes.paragraphs.length >= 1);
  });
});
```

**Step 2: Run test to verify it fails**

Run: `node --test tests/state.test.mjs`  
Expected: FAIL with `ENOENT` for `gift.config.js`.

**Step 3: Create `gift.config.js`**

```javascript
/**
 * Konfiguracja świątecznego prezentu.
 * Wystarczy edytować wartości poniżej — strona zaktualizuje się automatycznie.
 */
window.GIFT_CONFIG = {
  // Imię i podpis na kopercie
  recipientName: "Kasiu",
  envelopeNote: "Dla Kasi",
  postmarkDate: "24.12.2026",
  postmarkLocation: "POCZTA ŚWIĄTECZNA",
  sealMonogram: "★",

  // Dane na awersie biletu koncertowego
  ticket: {
    label: "BILET KONCERTOWY",
    artist: "Artur Rojek",
    tourSubtitle: "Trasa Zimowa • Koncert Specjalny", // zostaw "" jeśli zbędne
    date: "14.03.2027",
    time: "20:00",
    venue: "Stary Maneż",
    city: "Gdańsk",
    details: "2 BILETY • PŁYTA",
    serial: "NO. 2412-2026-01",
    stampText: "ŚWIĄTECZNY PREZENT",
  },

  // Życzenia na odwrocie (rewers biletu)
  wishes: {
    heading: "Wesołych Świąt!",
    paragraphs: [
      "Niech ten wieczór będzie tylko nasz — pełen dobrej muzyki, ciepła i zero pośpiechu.",
      "Już nie mogę się doczekać, aż usłyszymy to razem na żywo.",
    ],
    signature: "— Bartek",
  },
};
```

**Step 4: Run test to verify it passes**

Run: `node --test tests/state.test.mjs`  
Expected: PASS (6 tests passing).

**Step 5: Commit**

```bash
git add gift.config.js tests/state.test.mjs
git commit -m "feat: add editable gift.config.js with schema validation test"
```

---

### Task 3: Design Tokens & Vintage Paper Scene (`styles/tokens.css`, `styles/scene.css`)

**Files:**
- Create: `styles/tokens.css`
- Create: `styles/scene.css`

**Step 1: Create `styles/tokens.css`**

Define the exact vintage linen + cotton paper + deep plum/lavender + brass + muted spruce palette, typography stacks, shadow scales, easing curves, and iOS safe-area tokens:

```css
:root {
  /* Palette: Warm Vintage Paper + Noble Purple Accents */
  --bg-table: #e9e0d2;
  --bg-table-deep: #dcd0be;
  --paper-light: #f7f1e5;
  --paper-base: #f2eadb;
  --paper-shade: #e7dcc8;
  --paper-inner: #e2d5be;

  --plum-deep: #4c2144;
  --plum-main: #5b2c52;
  --plum-mid: #6e3a64;
  --plum-soft: #7d5378;
  --plum-tint: rgba(91, 44, 82, 0.09);

  --brass: #b5935b;
  --brass-soft: rgba(181, 147, 91, 0.45);
  --spruce: #354b3e;
  --spruce-dark: #25362c;

  --ink-primary: #2b2226;
  --ink-secondary: #5c4f55;
  --ink-muted: #7c6f74;

  /* Typography */
  --font-serif: "Cormorant Garamond", Georgia, "Times New Roman", serif;
  --font-script: "Caveat", "Segoe Script", "Bradley Hand", cursive;
  --font-mono: "Courier Prime", "Courier New", monospace;

  /* Motion */
  --ease-paper: cubic-bezier(0.22, 1, 0.36, 1);
  --ease-flap: cubic-bezier(0.32, 0.72, 0, 1);
  --ease-flip: cubic-bezier(0.25, 0.85, 0.3, 1);

  /* Shadows */
  --shadow-envelope:
    0 2px 6px rgba(43, 34, 38, 0.08),
    0 14px 32px rgba(43, 34, 38, 0.14),
    0 28px 54px rgba(43, 34, 38, 0.09);
  --shadow-ticket:
    0 2px 6px rgba(43, 34, 38, 0.09),
    0 18px 36px rgba(43, 34, 38, 0.16),
    0 32px 60px rgba(43, 34, 38, 0.1);
  --shadow-seal:
    0 4px 10px rgba(43, 20, 38, 0.34),
    0 1px 2px rgba(43, 20, 38, 0.25);

  /* iOS Safe Area Insets */
  --safe-top: env(safe-area-inset-top, 0px);
  --safe-bottom: env(safe-area-inset-bottom, 0px);
  --safe-left: env(safe-area-inset-left, 0px);
  --safe-right: env(safe-area-inset-right, 0px);
}
```

**Step 2: Create `styles/scene.css`**

Build the mobile-first `100dvh` stage, warm radial candlelight falloff, subtle inline SVG noise grain, corner spruce illustrations, snow canvas layer, prompt copy, and desktop framing:

```css
*,
*::before,
*::after {
  box-sizing: border-box;
  -webkit-tap-highlight-color: transparent;
}

html,
body {
  margin: 0;
  padding: 0;
  width: 100%;
  height: 100%;
  overflow: hidden;
  background-color: var(--bg-table);
  color: var(--ink-primary);
  font-family: var(--font-serif);
  -webkit-font-smoothing: antialiased;
  text-rendering: optimizeLegibility;
}

body {
  position: relative;
  min-height: 100dvh;
  background:
    radial-gradient(
      circle at 50% 34%,
      rgba(255, 250, 240, 0.58) 0%,
      rgba(233, 224, 210, 0.1) 52%,
      rgba(122, 102, 88, 0.22) 100%
    ),
    linear-gradient(170deg, #ede4d7 0%, var(--bg-table) 55%, var(--bg-table-deep) 100%);
}

/* Tactile analog paper grain across the whole backdrop */
.paper-grain {
  position: fixed;
  inset: 0;
  pointer-events: none;
  z-index: 1;
  opacity: 0.28;
  mix-blend-mode: multiply;
  background-image: url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='180' height='180' viewBox='0 0 180 180'%3E%3Cfilter id='n'%3E%3CfeTurbulence type='fractalNoise' baseFrequency='0.82' numOctaves='3' stitchTiles='stitch'/%3E%3C/filter%3E%3Crect width='180' height='180' filter='url(%23n)' opacity='0.55'/%3E%3C/svg%3E");
}

.snow-canvas {
  position: fixed;
  inset: 0;
  width: 100%;
  height: 100%;
  pointer-events: none;
  z-index: 2;
}

/* Botanical spruce branches framing corners */
.corner-botanical {
  position: fixed;
  pointer-events: none;
  z-index: 3;
  opacity: 0.88;
  filter: drop-shadow(0 6px 10px rgba(43, 34, 38, 0.12));
}

.corner-botanical--top-left {
  top: calc(-14px + var(--safe-top) * 0.25);
  left: -18px;
  width: clamp(148px, 42vw, 220px);
}

.corner-botanical--bottom-right {
  bottom: calc(-18px + var(--safe-bottom) * 0.25);
  right: -18px;
  width: clamp(154px, 44vw, 230px);
  transform: rotate(180deg);
}

/* Main mobile-first stage */
.stage {
  position: relative;
  z-index: 4;
  width: 100%;
  max-width: 440px;
  height: 100dvh;
  margin: 0 auto;
  padding:
    calc(18px + var(--safe-top))
    calc(20px + var(--safe-right))
    calc(22px + var(--safe-bottom))
    calc(20px + var(--safe-left));
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: space-between;
}

.stage-header {
  width: 100%;
  text-align: center;
  padding-top: 6px;
  min-height: 28px;
  transition: opacity 420ms var(--ease-paper), transform 420ms var(--ease-paper);
}

.stage-eyebrow {
  margin: 0;
  font-family: var(--font-mono);
  font-size: 0.68rem;
  letter-spacing: 0.22em;
  text-transform: uppercase;
  color: var(--plum-soft);
  opacity: 0.85;
}

.stage[data-state="revealed"] .stage-header {
  opacity: 0;
  transform: translateY(-8px);
  pointer-events: none;
}

.stage-center {
  position: relative;
  width: 100%;
  flex: 1;
  display: flex;
  align-items: center;
  justify-content: center;
}

.stage-footer {
  width: 100%;
  min-height: 68px;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: flex-end;
  gap: 10px;
}

.stage-hint {
  margin: 0;
  font-family: var(--font-mono);
  font-size: 0.74rem;
  letter-spacing: 0.14em;
  text-transform: uppercase;
  color: var(--ink-secondary);
  text-align: center;
  transition: opacity 320ms var(--ease-paper), transform 320ms var(--ease-paper);
}

.stage[data-state="revealed"] .stage-hint {
  display: none;
}

.sr-only {
  position: absolute;
  width: 1px;
  height: 1px;
  padding: 0;
  margin: -1px;
  overflow: hidden;
  clip: rect(0, 0, 0, 0);
  white-space: nowrap;
  border: 0;
}

@media (prefers-reduced-motion: reduce) {
  *,
  *::before,
  *::after {
    animation-duration: 0.01ms !important;
    animation-iteration-count: 1 !important;
    transition-duration: 180ms !important;
  }
}
```

**Step 3: Commit**

```bash
git add styles/tokens.css styles/scene.css
git commit -m "style: add vintage design tokens and mobile-first paper scene"
```

---

### Task 4: Vintage Envelope, Stamp, Postmark & Plum Wax Seal (`styles/envelope.css`)

**Files:**
- Create: `styles/envelope.css`

**Step 1: Create `styles/envelope.css`**

Craft the layered cotton envelope with:
- Realistic inner lining (subtle vintage diagonal/plum pinstripe revealed when flap opens),
- Precision CSS triangular pocket & folds,
- Vintage perforated stamp + tilted circular purple postmark,
- Handwritten address (`Dla Kasi`),
- Tactile plum wax seal button with embossed emblem and subtle shimmer,
- Peeking collectible ticket stub emerging from inside the envelope pocket on `peek`,
- Smooth exit downward on `revealed`.

```css
.envelope-wrapper {
  position: relative;
  width: min(88vw, 338px);
  aspect-ratio: 1.42 / 1;
  perspective: 1200px;
  -webkit-perspective: 1200px;
  transition:
    transform 680ms var(--ease-paper),
    opacity 540ms var(--ease-paper);
}

.stage[data-state="peek"] .envelope-wrapper {
  transform: translateY(68px);
}

.stage[data-state="revealed"] .envelope-wrapper {
  transform: translateY(155px) scale(0.92);
  opacity: 0;
  pointer-events: none;
}

.envelope {
  position: relative;
  width: 100%;
  height: 100%;
  border-radius: 5px;
  box-shadow: var(--shadow-envelope);
  background: var(--paper-inner);
  transform-style: preserve-3d;
}

/* Decorative vintage lining inside the envelope */
.envelope-lining {
  position: absolute;
  inset: 0;
  border-radius: 5px;
  overflow: hidden;
  background:
    repeating-linear-gradient(
      -45deg,
      rgba(91, 44, 82, 0.08) 0px,
      rgba(91, 44, 82, 0.08) 2px,
      transparent 2px,
      transparent 10px
    ),
    linear-gradient(180deg, #dfd2bc 0%, #eadfcd 100%);
  z-index: 1;
}

/* Subtle peeking ticket inside the envelope slot */
.envelope-peek-ticket {
  position: absolute;
  left: 50%;
  bottom: 16%;
  width: 82%;
  height: 112%;
  transform: translateX(-50%) translateY(34%) scale(0.92);
  opacity: 0;
  z-index: 2;
  border: 0;
  padding: 14px 16px;
  border-radius: 6px;
  background: linear-gradient(180deg, #faf5eb 0%, var(--paper-light) 100%);
  box-shadow:
    0 6px 20px rgba(43, 34, 38, 0.16),
    inset 0 0 0 1px rgba(181, 147, 91, 0.45);
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: flex-start;
  gap: 6px;
  cursor: pointer;
  touch-action: none;
  pointer-events: none;
  transition:
    transform 660ms var(--ease-paper),
    opacity 420ms var(--ease-paper);
}

.envelope-peek-ticket::before {
  content: "";
  position: absolute;
  inset: 7px;
  border: 1px solid rgba(91, 44, 82, 0.22);
  border-radius: 3px;
  pointer-events: none;
}

.peek-label {
  font-family: var(--font-mono);
  font-size: 0.62rem;
  letter-spacing: 0.2em;
  text-transform: uppercase;
  color: var(--plum-soft);
}

.peek-artist {
  font-family: var(--font-serif);
  font-size: 1.5rem;
  font-weight: 600;
  line-height: 1.05;
  color: var(--ink-primary);
  text-align: center;
}

.peek-pill {
  margin-top: 4px;
  padding: 3px 10px;
  border-radius: 999px;
  border: 1px dashed rgba(91, 44, 82, 0.45);
  font-family: var(--font-mono);
  font-size: 0.58rem;
  letter-spacing: 0.14em;
  text-transform: uppercase;
  color: var(--plum-main);
}

.stage[data-state="peek"] .envelope-peek-ticket {
  opacity: 1;
  pointer-events: auto;
  transform: translateX(-50%) translateY(calc(-44% + var(--drag-y, 0px))) scale(1);
}

.envelope-peek-ticket.is-dragging {
  transition: none;
}

/* Front folded paper pocket covering lower half of the peeking ticket */
.envelope-pocket {
  position: absolute;
  inset: 0;
  border-radius: 5px;
  overflow: hidden;
  z-index: 3;
  pointer-events: none;
}

.envelope-pocket::before,
.envelope-pocket::after {
  content: "";
  position: absolute;
  inset: 0;
}

/* Left & right side flaps */
.envelope-pocket::before {
  background:
    linear-gradient(148deg, var(--paper-base) 0%, var(--paper-shade) 100%);
  clip-path: polygon(0 0, 52% 52%, 0 100%);
}

.envelope-pocket::after {
  background:
    linear-gradient(212deg, var(--paper-light) 0%, var(--paper-shade) 100%);
  clip-path: polygon(100% 0, 48% 52%, 100% 100%);
}

.envelope-bottom-fold {
  position: absolute;
  inset: 0;
  background: linear-gradient(180deg, var(--paper-light) 0%, var(--paper-base) 70%, #e9decb 100%);
  clip-path: polygon(0 100%, 50% 45%, 100% 100%);
  filter: drop-shadow(0 -2px 5px rgba(43, 34, 38, 0.08));
}

/* Handwritten address & vintage postage details on pocket */
.envelope-details {
  position: absolute;
  inset: 0;
  z-index: 4;
  pointer-events: none;
}

.envelope-recipient {
  position: absolute;
  left: 50%;
  bottom: 13%;
  transform: translateX(-50%) rotate(-1.4deg);
  margin: 0;
  font-family: var(--font-script);
  font-size: clamp(1.45rem, 6vw, 1.78rem);
  font-weight: 600;
  color: var(--ink-primary);
  white-space: nowrap;
  max-width: 82%;
  overflow: hidden;
  text-overflow: ellipsis;
}

.envelope-stamp {
  position: absolute;
  top: 12px;
  right: 12px;
  width: 48px;
  height: 58px;
  background: #faf6ee;
  padding: 4px;
  box-shadow: 0 1px 3px rgba(43, 34, 38, 0.15);
  border: 1px dashed rgba(91, 44, 82, 0.35);
  display: flex;
  align-items: center;
  justify-content: center;
  transition: opacity 280ms var(--ease-paper);
}

.envelope-postmark {
  position: absolute;
  top: 14px;
  right: 46px;
  width: 68px;
  height: 68px;
  border-radius: 50%;
  border: 1.5px solid rgba(125, 83, 120, 0.52);
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  text-align: center;
  transform: rotate(-14deg);
  color: rgba(91, 44, 82, 0.62);
  font-family: var(--font-mono);
  line-height: 1.15;
  padding: 6px;
  transition: opacity 280ms var(--ease-paper);
}

.envelope-postmark::before {
  content: "";
  position: absolute;
  inset: 4px;
  border-radius: 50%;
  border: 1px dashed rgba(125, 83, 120, 0.42);
}

.postmark-location {
  font-size: 0.4rem;
  letter-spacing: 0.08em;
  text-transform: uppercase;
}

.postmark-date {
  margin-top: 2px;
  font-size: 0.48rem;
  font-weight: 700;
  letter-spacing: 0.04em;
}

/* Fade top postage graphics slightly once flap opens so peeking ticket stays clean */
.stage[data-state="opening"] .envelope-stamp,
.stage[data-state="opening"] .envelope-postmark,
.stage[data-state="peek"] .envelope-stamp,
.stage[data-state="peek"] .envelope-postmark {
  opacity: 0.2;
}

/* Top triangular flap with WebKit-safe 3D rotation */
.envelope-flap {
  position: absolute;
  top: 0;
  left: 0;
  width: 100%;
  height: 58%;
  z-index: 5;
  transform-origin: top center;
  transform-style: preserve-3d;
  transition: transform 740ms var(--ease-flap);
  pointer-events: none;
}

.envelope-flap-front,
.envelope-flap-back {
  position: absolute;
  inset: 0;
  clip-path: polygon(0 0, 100% 0, 50% 100%);
  -webkit-backface-visibility: hidden;
  backface-visibility: hidden;
}

.envelope-flap-front {
  background: linear-gradient(180deg, #faf4e8 0%, var(--paper-base) 82%, #e4d7c1 100%);
  filter: drop-shadow(0 4px 6px rgba(43, 34, 38, 0.11));
  transform: translateZ(1px);
}

.envelope-flap-back {
  background:
    repeating-linear-gradient(
      -45deg,
      rgba(91, 44, 82, 0.09) 0px,
      rgba(91, 44, 82, 0.09) 2px,
      transparent 2px,
      transparent 10px
    ),
    linear-gradient(180deg, #e7dac4 0%, #ded0b8 100%);
  transform: rotateX(180deg) translateZ(1px);
}

.stage[data-state="opening"] .envelope-flap,
.stage[data-state="peek"] .envelope-flap,
.stage[data-state="revealed"] .envelope-flap {
  transform: rotateX(176deg);
}

/* Drop flap behind ticket once opened so ticket slides out cleanly in front */
.stage[data-state="peek"] .envelope-flap,
.stage[data-state="revealed"] .envelope-flap {
  z-index: 1;
}

/* Tactile plum wax seal button */
.wax-seal {
  position: absolute;
  left: 50%;
  top: 56%;
  width: 66px;
  height: 66px;
  margin: 0;
  padding: 0;
  border: 0;
  background: transparent;
  transform: translate(-50%, -50%);
  z-index: 6;
  cursor: pointer;
  display: grid;
  place-items: center;
  transition:
    transform 420ms var(--ease-paper),
    opacity 360ms var(--ease-paper);
}

.wax-seal:active {
  transform: translate(-50%, -50%) scale(0.94);
}

.wax-seal:focus-visible,
.envelope-peek-ticket:focus-visible {
  outline: 2px solid var(--plum-main);
  outline-offset: 4px;
  border-radius: 50%;
}

.envelope-peek-ticket:focus-visible {
  border-radius: 6px;
}

.wax-seal-svg {
  width: 100%;
  height: 100%;
  filter: drop-shadow(0 5px 9px rgba(45, 19, 39, 0.32));
  animation: sealBreathe 3.8s ease-in-out infinite;
}

.wax-seal-monogram {
  position: absolute;
  font-family: var(--font-serif);
  font-size: 1.35rem;
  color: rgba(247, 237, 226, 0.9);
  text-shadow:
    0 1px 1px rgba(34, 11, 29, 0.6),
    0 -1px 0 rgba(255, 240, 245, 0.25);
  pointer-events: none;
}

@keyframes sealBreathe {
  0%,
  100% {
    transform: scale(1);
  }
  50% {
    transform: scale(1.035);
  }
}

/* Seal lifts & fades cleanly on break */
.stage[data-state="opening"] .wax-seal,
.stage[data-state="peek"] .wax-seal,
.stage[data-state="revealed"] .wax-seal {
  transform: translate(-50%, -78%) scale(0.84) rotate(12deg);
  opacity: 0;
  pointer-events: none;
}
```

**Step 2: Commit**

```bash
git add styles/envelope.css
git commit -m "style: add vintage cotton envelope, postmark, and plum wax seal"
```

---

### Task 5: Vertical Collectible Concert Ticket & 3D Wishes Postcard Back (`styles/ticket.css`)

**Files:**
- Create: `styles/ticket.css`

**Step 1: Create `styles/ticket.css`**

Style the full revealed vertical concert ticket with:
- Side semicircular punch-out notches & perforated dashed tear-line,
- Editorial typography + purple rubber stamp + vintage barcode stub,
- WebKit-safe 3D flip (`rotateY(180deg)`) to the handwritten holiday wishes card on the back,
- Clean specular light sheen responding to `--sheen-x` / `--sheen-y` custom properties,
- Refined action controls (`Odwróć — życzenia` / `Wróć do biletu` and discreet `Zapakuj ponownie`).

```css
.ticket-stage {
  position: absolute;
  inset: 0;
  display: flex;
  align-items: center;
  justify-content: center;
  perspective: 1400px;
  -webkit-perspective: 1400px;
  pointer-events: none;
  opacity: 0;
  transform: translateY(44px) scale(0.92);
  transition:
    opacity 540ms var(--ease-paper),
    transform 680ms var(--ease-paper);
}

.stage[data-state="revealed"] .ticket-stage {
  opacity: 1;
  transform: translateY(0) scale(1);
  pointer-events: auto;
}

.ticket-card {
  position: relative;
  width: min(86vw, 352px);
  height: min(67dvh, 528px);
  min-height: 430px;
  transform-style: preserve-3d;
  -webkit-transform-style: preserve-3d;
  transition: transform 780ms var(--ease-flip);
  cursor: pointer;
}

.ticket-card.is-flipped {
  transform: rotateY(180deg);
}

.ticket-face {
  position: absolute;
  inset: 0;
  border-radius: 10px;
  background:
    radial-gradient(
      circle at var(--sheen-x, 30%) var(--sheen-y, 20%),
      rgba(255, 255, 255, 0.36) 0%,
      rgba(255, 255, 255, 0) 54%
    ),
    linear-gradient(175deg, #fbf6ec 0%, var(--paper-light) 55%, var(--paper-base) 100%);
  box-shadow: var(--shadow-ticket);
  -webkit-backface-visibility: hidden;
  backface-visibility: hidden;
  overflow: hidden;
  display: flex;
  flex-direction: column;
}

/* Explicit Z separation avoids WebKit iOS 3D z-fighting during flip */
.ticket-face--front {
  transform: rotateY(0deg) translateZ(1px);
}

.ticket-face--back {
  transform: rotateY(180deg) translateZ(1px);
  padding: 20px;
}

/* Inner decorative brass/plum border */
.ticket-frame {
  position: relative;
  flex: 1;
  margin: 12px;
  border: 1px solid rgba(91, 44, 82, 0.28);
  border-radius: 5px;
  display: flex;
  flex-direction: column;
  justify-content: space-between;
}

.ticket-frame::before {
  content: "";
  position: absolute;
  inset: 4px;
  border: 1px solid var(--brass-soft);
  border-radius: 3px;
  pointer-events: none;
}

.ticket-main {
  position: relative;
  padding: 20px 18px 16px;
  display: flex;
  flex-direction: column;
  align-items: center;
  text-align: center;
  flex: 1;
}

.ticket-top-meta {
  width: 100%;
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 8px;
  font-family: var(--font-mono);
  font-size: 0.64rem;
  letter-spacing: 0.22em;
  text-transform: uppercase;
  color: var(--plum-main);
}

.ticket-ornament {
  color: var(--brass);
  font-size: 0.72rem;
}

.ticket-artist-block {
  margin: auto 0;
  padding: 12px 0;
}

.ticket-artist {
  margin: 0;
  font-family: var(--font-serif);
  font-size: clamp(2rem, 8.6vw, 2.65rem);
  font-weight: 700;
  line-height: 1.02;
  letter-spacing: -0.01em;
  color: var(--ink-primary);
}

.ticket-subtitle {
  margin: 8px 0 0;
  font-family: var(--font-serif);
  font-style: italic;
  font-size: 1.04rem;
  color: var(--plum-soft);
}

.ticket-subtitle:empty {
  display: none;
}

/* Vintage rubber stamp on ticket */
.ticket-stamp {
  margin-top: 8px;
  display: inline-block;
  padding: 4px 10px;
  border: 1.5px solid rgba(91, 44, 82, 0.62);
  border-radius: 3px;
  font-family: var(--font-mono);
  font-size: 0.56rem;
  font-weight: 700;
  letter-spacing: 0.16em;
  text-transform: uppercase;
  color: rgba(91, 44, 82, 0.78);
  transform: rotate(-3deg);
  background: rgba(91, 44, 82, 0.03);
}

.ticket-grid {
  width: 100%;
  margin-top: 12px;
  padding-top: 12px;
  border-top: 1px solid rgba(91, 44, 82, 0.18);
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 10px 12px;
  text-align: left;
}

.ticket-field {
  display: flex;
  flex-direction: column;
  gap: 2px;
}

.ticket-field--full {
  grid-column: 1 / -1;
}

.ticket-field-label {
  font-family: var(--font-mono);
  font-size: 0.55rem;
  letter-spacing: 0.16em;
  text-transform: uppercase;
  color: var(--ink-muted);
}

.ticket-field-value {
  font-family: var(--font-mono);
  font-size: 0.84rem;
  font-weight: 700;
  color: var(--ink-primary);
  line-height: 1.25;
}

.ticket-field-value--accent {
  color: var(--plum-main);
}

/* Classic perforated tear-line with side cutouts */
.ticket-perforation {
  position: relative;
  height: 18px;
  margin: 0 -13px;
  display: flex;
  align-items: center;
}

.ticket-perforation::before {
  content: "";
  width: 100%;
  border-top: 1.5px dashed rgba(91, 44, 82, 0.36);
}

.ticket-notch {
  position: absolute;
  top: 50%;
  width: 18px;
  height: 18px;
  border-radius: 50%;
  background: var(--bg-table);
  transform: translateY(-50%);
  box-shadow: inset 0 0 4px rgba(43, 34, 38, 0.14);
}

.ticket-notch--left {
  left: -9px;
}

.ticket-notch--right {
  right: -9px;
}

/* Bottom stub with serial and vintage barcode */
.ticket-stub {
  padding: 10px 18px 14px;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
}

.ticket-serial-wrap {
  display: flex;
  flex-direction: column;
  gap: 2px;
}

.ticket-serial-caption {
  font-family: var(--font-mono);
  font-size: 0.52rem;
  letter-spacing: 0.16em;
  text-transform: uppercase;
  color: var(--ink-muted);
}

.ticket-serial {
  font-family: var(--font-mono);
  font-size: 0.72rem;
  font-weight: 700;
  letter-spacing: 0.08em;
  color: var(--plum-main);
}

.ticket-barcode {
  width: 92px;
  height: 28px;
  opacity: 0.78;
}

/* Back face: Handwritten holiday wishes postcard */
.wishes-frame {
  position: relative;
  flex: 1;
  border: 1px solid rgba(91, 44, 82, 0.28);
  border-radius: 5px;
  padding: 24px 20px 20px;
  display: flex;
  flex-direction: column;
  justify-content: space-between;
  overflow: hidden;
}

.wishes-frame::before {
  content: "";
  position: absolute;
  inset: 4px;
  border: 1px solid var(--brass-soft);
  border-radius: 3px;
  pointer-events: none;
}

.wishes-header {
  text-align: center;
}

.wishes-kicker {
  margin: 0 0 6px;
  font-family: var(--font-mono);
  font-size: 0.6rem;
  letter-spacing: 0.22em;
  text-transform: uppercase;
  color: var(--plum-soft);
}

.wishes-heading {
  margin: 0;
  font-family: var(--font-serif);
  font-size: clamp(1.7rem, 7vw, 2.15rem);
  font-weight: 700;
  color: var(--plum-main);
  line-height: 1.1;
}

.wishes-body {
  margin: 18px 0;
  flex: 1;
  overflow-y: auto;
  -webkit-overflow-scrolling: touch;
  display: flex;
  flex-direction: column;
  justify-content: center;
  gap: 14px;
  padding-right: 2px;
}

.wishes-body p {
  margin: 0;
  font-family: var(--font-script);
  font-size: clamp(1.38rem, 5.4vw, 1.6rem);
  line-height: 1.38;
  color: var(--ink-primary);
  text-align: center;
}

.wishes-footer {
  display: flex;
  align-items: flex-end;
  justify-content: space-between;
  padding-top: 10px;
  border-top: 1px dashed rgba(91, 44, 82, 0.22);
}

.wishes-date-note {
  font-family: var(--font-mono);
  font-size: 0.62rem;
  letter-spacing: 0.14em;
  color: var(--ink-muted);
}

.wishes-signature {
  margin: 0;
  font-family: var(--font-script);
  font-size: 1.55rem;
  font-weight: 600;
  color: var(--plum-main);
}

/* Action bar shown only in revealed state */
.revealed-actions {
  display: none;
  flex-direction: column;
  align-items: center;
  gap: 10px;
  width: 100%;
  animation: fadeUp 460ms var(--ease-paper) 180ms both;
}

.stage[data-state="revealed"] .revealed-actions {
  display: flex;
}

.btn-flip {
  appearance: none;
  border: 1px solid rgba(91, 44, 82, 0.35);
  background: var(--plum-main);
  color: #faf5eb;
  font-family: var(--font-mono);
  font-size: 0.74rem;
  letter-spacing: 0.14em;
  text-transform: uppercase;
  padding: 12px 22px;
  border-radius: 999px;
  box-shadow: 0 6px 16px rgba(76, 33, 68, 0.22);
  cursor: pointer;
  transition:
    transform 180ms var(--ease-paper),
    background-color 220ms ease;
}

.btn-flip:active {
  transform: scale(0.97);
  background: var(--plum-deep);
}

.btn-replay {
  appearance: none;
  border: 0;
  background: transparent;
  color: var(--ink-secondary);
  font-family: var(--font-mono);
  font-size: 0.66rem;
  letter-spacing: 0.16em;
  text-transform: uppercase;
  padding: 6px 12px;
  cursor: pointer;
  text-decoration: underline;
  text-underline-offset: 4px;
  text-decoration-color: rgba(91, 44, 82, 0.35);
}

.btn-flip:focus-visible,
.btn-replay:focus-visible {
  outline: 2px solid var(--plum-main);
  outline-offset: 3px;
}

@keyframes fadeUp {
  from {
    opacity: 0;
    transform: translateY(10px);
  }
  to {
    opacity: 1;
    transform: translateY(0);
  }
}
```

**Step 2: Commit**

```bash
git add styles/ticket.css
git commit -m "style: add vertical vintage concert ticket and 3D wishes postcard"
```

---

### Task 6: Lightweight Snowfall Canvas (`scripts/snow.js`)

**Files:**
- Create: `scripts/snow.js`

**Step 1: Create `scripts/snow.js`**

Implement a gentle, DPR-aware snowfall animation with delta-time clamping (for smooth 120Hz ProMotion displays), pausing when hidden or under `prefers-reduced-motion`:

```javascript
export function startSnowfall(canvas) {
  if (!canvas) return () => {};

  const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)");
  if (reducedMotion.matches) {
    return () => {};
  }

  const ctx = canvas.getContext("2d");
  if (!ctx) return () => {};

  const FLAKE_COUNT = 24;
  let width = 0;
  let height = 0;
  let rafId = 0;
  let lastTime = performance.now();

  const flakes = Array.from({ length: FLAKE_COUNT }, () => createFlake(1, 1, true));

  function createFlake(w, h, randomY) {
    return {
      x: Math.random() * w,
      y: randomY ? Math.random() * h : -10,
      radius: 1.2 + Math.random() * 2.1,
      speedY: 12 + Math.random() * 18,
      driftAmp: 8 + Math.random() * 14,
      driftFreq: 0.4 + Math.random() * 0.6,
      phase: Math.random() * Math.PI * 2,
      alpha: 0.25 + Math.random() * 0.4,
      tint: Math.random() > 0.72 ? "rgba(125, 83, 120," : "rgba(255, 250, 242,",
    };
  }

  function resize() {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    width = window.innerWidth;
    height = window.innerHeight;
    canvas.width = Math.floor(width * dpr);
    canvas.height = Math.floor(height * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    for (const flake of flakes) {
      if (flake.x > width || flake.x === 0) flake.x = Math.random() * width;
      if (flake.y > height || flake.y === 0) flake.y = Math.random() * height;
    }
  }

  function frame(now) {
    const dt = Math.min((now - lastTime) / 1000, 0.05);
    lastTime = now;

    ctx.clearRect(0, 0, width, height);

    const t = now / 1000;
    for (const flake of flakes) {
      flake.y += flake.speedY * dt;
      const swayX = flake.x + Math.sin(t * flake.driftFreq + flake.phase) * flake.driftAmp;

      if (flake.y > height + 12) {
        Object.assign(flake, createFlake(width, height, false));
      }

      ctx.beginPath();
      ctx.arc(swayX, flake.y, flake.radius, 0, Math.PI * 2);
      ctx.fillStyle = `${flake.tint} ${flake.alpha})`;
      ctx.fill();
    }

    rafId = window.requestAnimationFrame(frame);
  }

  function onVisibilityChange() {
    if (document.hidden) {
      window.cancelAnimationFrame(rafId);
      rafId = 0;
    } else if (!rafId) {
      lastTime = performance.now();
      rafId = window.requestAnimationFrame(frame);
    }
  }

  resize();
  window.addEventListener("resize", resize, { passive: true });
  document.addEventListener("visibilitychange", onVisibilityChange);
  rafId = window.requestAnimationFrame(frame);

  return () => {
    window.cancelAnimationFrame(rafId);
    window.removeEventListener("resize", resize);
    document.removeEventListener("visibilitychange", onVisibilityChange);
  };
}
```

**Step 2: Commit**

```bash
git add scripts/snow.js
git commit -m "feat: add lightweight delta-time snowfall canvas"
```

---

### Task 7: Semantic HTML & Interactive App Controller (`index.html`, `scripts/app.js`)

**Files:**
- Create: `index.html`
- Create: `scripts/app.js`

**Step 1: Create `index.html`**

Include iOS viewport (`viewport-fit=cover`), `theme-color`, Google Fonts (`Cormorant Garamond`, `Caveat`, `Courier Prime` with `latin-ext`), hand-crafted inline SVG spruce branches with muted plum berries, SVG vintage wax seal, SVG stamp, SVG barcode, envelope markup, and vertical two-sided ticket markup:

```html
<!doctype html>
<html lang="pl">
  <head>
    <meta charset="UTF-8" />
    <meta
      name="viewport"
      content="width=device-width, initial-scale=1.0, viewport-fit=cover"
    />
    <meta name="theme-color" content="#E9E0D2" />
    <meta name="apple-mobile-web-app-capable" content="yes" />
    <meta name="apple-mobile-web-app-status-bar-style" content="default" />
    <title>Świąteczna niespodzianka</title>

    <link rel="preconnect" href="https://fonts.googleapis.com" />
    <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin />
    <link
      href="https://fonts.googleapis.com/css2?family=Caveat:wght@500;600;700&family=Cormorant+Garamond:ital,wght@0,500;0,600;0,700;1,500&family=Courier+Prime:wght@400;700&display=swap"
      rel="stylesheet"
    />

    <link rel="stylesheet" href="./styles/tokens.css" />
    <link rel="stylesheet" href="./styles/scene.css" />
    <link rel="stylesheet" href="./styles/envelope.css" />
    <link rel="stylesheet" href="./styles/ticket.css" />
  </head>
  <body>
    <div class="paper-grain" aria-hidden="true"></div>
    <canvas class="snow-canvas" id="snow-canvas" aria-hidden="true"></canvas>

    <!-- Vintage botanical spruce sprigs (top-left and mirrored bottom-right) -->
    <svg
      class="corner-botanical corner-botanical--top-left"
      viewBox="0 0 220 180"
      fill="none"
      aria-hidden="true"
    >
      <path
        d="M8 12 C56 38, 108 66, 178 92"
        stroke="#25362C"
        stroke-width="3"
        stroke-linecap="round"
      />
      <path
        d="M20 8 C48 56, 70 96, 98 148"
        stroke="#25362C"
        stroke-width="2.4"
        stroke-linecap="round"
      />
      <g stroke="#354B3E" stroke-width="2.2" stroke-linecap="round">
        <path d="M36 26 L56 10 M52 35 L76 18 M70 46 L96 27 M90 56 L116 38 M112 66 L138 50 M134 76 L158 62 M154 84 L176 74" />
        <path d="M40 30 L28 54 M58 40 L48 64 M78 51 L68 74 M98 61 L88 84 M120 71 L110 92 M142 80 L132 100" />
        <path d="M34 32 L14 44 M46 54 L22 66 M58 76 L34 90 M70 98 L48 112 M82 118 L62 134" />
        <path d="M42 46 L68 42 M54 68 L80 64 M66 90 L94 88 M78 112 L106 112" />
      </g>
      <!-- Subtle muted plum winter berries -->
      <circle cx="88" cy="48" r="5" fill="#5B2C52" />
      <circle cx="96" cy="57" r="4.2" fill="#7D5378" />
      <circle cx="81" cy="58" r="3.8" fill="#4C2144" />
      <circle cx="56" cy="84" r="4.5" fill="#5B2C52" />
      <circle cx="64" cy="92" r="3.6" fill="#7D5378" />
    </svg>

    <svg
      class="corner-botanical corner-botanical--bottom-right"
      viewBox="0 0 220 180"
      fill="none"
      aria-hidden="true"
    >
      <path
        d="M8 12 C56 38, 108 66, 178 92"
        stroke="#25362C"
        stroke-width="3"
        stroke-linecap="round"
      />
      <path
        d="M20 8 C48 56, 70 96, 98 148"
        stroke="#25362C"
        stroke-width="2.4"
        stroke-linecap="round"
      />
      <g stroke="#354B3E" stroke-width="2.2" stroke-linecap="round">
        <path d="M36 26 L56 10 M52 35 L76 18 M70 46 L96 27 M90 56 L116 38 M112 66 L138 50 M134 76 L158 62 M154 84 L176 74" />
        <path d="M40 30 L28 54 M58 40 L48 64 M78 51 L68 74 M98 61 L88 84 M120 71 L110 92 M142 80 L132 100" />
        <path d="M34 32 L14 44 M46 54 L22 66 M58 76 L34 90 M70 98 L48 112 M82 118 L62 134" />
        <path d="M42 46 L68 42 M54 68 L80 64 M66 90 L94 88 M78 112 L106 112" />
      </g>
      <circle cx="88" cy="48" r="5" fill="#5B2C52" />
      <circle cx="96" cy="57" r="4.2" fill="#7D5378" />
      <circle cx="81" cy="58" r="3.8" fill="#4C2144" />
    </svg>

    <main class="stage" id="stage" data-state="sealed">
      <header class="stage-header">
        <p class="stage-eyebrow" id="stage-eyebrow">Przesyłka świąteczna</p>
      </header>

      <section class="stage-center" aria-label="Świąteczny prezent">
        <!-- Envelope (sealed -> opening -> peek) -->
        <div class="envelope-wrapper" id="envelope-wrapper">
          <div class="envelope">
            <div class="envelope-lining" aria-hidden="true"></div>

            <!-- Peeking top of the concert ticket -->
            <button
              type="button"
              class="envelope-peek-ticket"
              id="peek-ticket"
              aria-label="Wyciągnij bilet z koperty"
            >
              <span class="peek-label" data-field="ticket-label"></span>
              <span class="peek-artist" data-field="ticket-artist"></span>
              <span class="peek-pill">Wyciągnij ↑</span>
            </button>

            <div class="envelope-pocket" aria-hidden="true">
              <div class="envelope-bottom-fold"></div>
            </div>

            <div class="envelope-details" aria-hidden="true">
              <div class="envelope-stamp">
                <svg viewBox="0 0 36 44" width="34" height="42" fill="none">
                  <rect
                    x="1.5"
                    y="1.5"
                    width="33"
                    height="41"
                    stroke="#5B2C52"
                    stroke-width="1"
                    opacity="0.55"
                  />
                  <path
                    d="M18 9 L21 17 L29 17.5 L22.5 22.5 L24.5 30.5 L18 26 L11.5 30.5 L13.5 22.5 L7 17.5 L15 17 Z"
                    fill="#7D5378"
                    opacity="0.72"
                  />
                  <text
                    x="18"
                    y="39"
                    text-anchor="middle"
                    font-family="Courier New, monospace"
                    font-size="5"
                    fill="#5B2C52"
                    letter-spacing="1"
                  >
                    24.12
                  </text>
                </svg>
              </div>

              <div class="envelope-postmark">
                <span class="postmark-location" data-field="postmark-location"></span>
                <span class="postmark-date" data-field="postmark-date"></span>
              </div>

              <p class="envelope-recipient" data-field="envelope-note"></p>
            </div>

            <div class="envelope-flap" aria-hidden="true">
              <div class="envelope-flap-front"></div>
              <div class="envelope-flap-back"></div>
            </div>

            <button
              type="button"
              class="wax-seal"
              id="wax-seal"
              aria-label="Przełam pieczęć lakową, aby otworzyć kopertę"
            >
              <svg class="wax-seal-svg" viewBox="0 0 100 100" aria-hidden="true">
                <defs>
                  <radialGradient id="waxGrad" cx="35%" cy="30%" r="70%">
                    <stop offset="0%" stop-color="#854577" />
                    <stop offset="52%" stop-color="#5B2C52" />
                    <stop offset="100%" stop-color="#3E1837" />
                  </radialGradient>
                </defs>
                <path
                  d="M50 4 C64 3, 79 9, 88 21 C96 32, 97 49, 93 63 C89 77, 77 90, 62 94 C47 98, 29 94, 17 83 C7 72, 4 55, 7 39 C10 23, 21 10, 36 6 C41 4.5, 45 4, 50 4 Z"
                  fill="url(#waxGrad)"
                />
                <circle
                  cx="50"
                  cy="50"
                  r="33"
                  fill="none"
                  stroke="rgba(247, 232, 224, 0.28)"
                  stroke-width="2"
                />
                <circle
                  cx="50"
                  cy="50"
                  r="29"
                  fill="none"
                  stroke="rgba(35, 10, 29, 0.35)"
                  stroke-width="1.5"
                />
              </svg>
              <span class="wax-seal-monogram" data-field="seal-monogram"></span>
            </button>
          </div>
        </div>

        <!-- Full revealed vertical ticket + 3D wishes postcard back -->
        <div class="ticket-stage" id="ticket-stage">
          <div
            class="ticket-card"
            id="ticket-card"
            role="region"
            aria-label="Bilet koncertowy i życzenia świąteczne"
          >
            <!-- FRONT: Vintage Concert Ticket -->
            <article class="ticket-face ticket-face--front" aria-label="Awers biletu">
              <div class="ticket-frame">
                <div class="ticket-main">
                  <div class="ticket-top-meta">
                    <span class="ticket-ornament" aria-hidden="true">✦</span>
                    <span data-field="ticket-label"></span>
                    <span class="ticket-ornament" aria-hidden="true">✦</span>
                  </div>

                  <div class="ticket-artist-block">
                    <h1 class="ticket-artist" data-field="ticket-artist"></h1>
                    <p class="ticket-subtitle" data-field="ticket-subtitle"></p>
                    <span class="ticket-stamp" data-field="ticket-stamp"></span>
                  </div>

                  <div class="ticket-grid">
                    <div class="ticket-field">
                      <span class="ticket-field-label">Data</span>
                      <span class="ticket-field-value" data-field="ticket-date"></span>
                    </div>
                    <div class="ticket-field">
                      <span class="ticket-field-label">Godzina</span>
                      <span class="ticket-field-value" data-field="ticket-time"></span>
                    </div>
                    <div class="ticket-field ticket-field--full">
                      <span class="ticket-field-label">Miejsce</span>
                      <span class="ticket-field-value" data-field="ticket-location"></span>
                    </div>
                    <div class="ticket-field ticket-field--full">
                      <span class="ticket-field-label">Wstęp</span>
                      <span
                        class="ticket-field-value ticket-field-value--accent"
                        data-field="ticket-details"
                      ></span>
                    </div>
                  </div>
                </div>

                <div class="ticket-perforation" aria-hidden="true">
                  <span class="ticket-notch ticket-notch--left"></span>
                  <span class="ticket-notch ticket-notch--right"></span>
                </div>

                <div class="ticket-stub">
                  <div class="ticket-serial-wrap">
                    <span class="ticket-serial-caption">Odcinek pamiątkowy</span>
                    <span class="ticket-serial" data-field="ticket-serial"></span>
                  </div>
                  <svg
                    class="ticket-barcode"
                    viewBox="0 0 92 28"
                    fill="#2B2226"
                    aria-hidden="true"
                  >
                    <rect x="0" y="0" width="2" height="28" />
                    <rect x="4" y="0" width="1" height="28" />
                    <rect x="7" y="0" width="3" height="28" />
                    <rect x="13" y="0" width="1.5" height="28" />
                    <rect x="17" y="0" width="2.5" height="28" />
                    <rect x="22" y="0" width="1" height="28" />
                    <rect x="26" y="0" width="3.5" height="28" />
                    <rect x="32" y="0" width="1.5" height="28" />
                    <rect x="36" y="0" width="1" height="28" />
                    <rect x="40" y="0" width="3" height="28" />
                    <rect x="46" y="0" width="2" height="28" />
                    <rect x="51" y="0" width="1" height="28" />
                    <rect x="54" y="0" width="2.5" height="28" />
                    <rect x="59" y="0" width="1.5" height="28" />
                    <rect x="64" y="0" width="3" height="28" />
                    <rect x="70" y="0" width="1" height="28" />
                    <rect x="74" y="0" width="2" height="28" />
                    <rect x="79" y="0" width="3.5" height="28" />
                    <rect x="85" y="0" width="1.5" height="28" />
                    <rect x="89" y="0" width="3" height="28" />
                  </svg>
                </div>
              </div>
            </article>

            <!-- BACK: Handwritten Holiday Wishes -->
            <article class="ticket-face ticket-face--back" aria-label="Rewers z życzeniami">
              <div class="wishes-frame">
                <div class="wishes-header">
                  <p class="wishes-kicker">✦ Kilka słów od serca ✦</p>
                  <h2 class="wishes-heading" data-field="wishes-heading"></h2>
                </div>

                <div class="wishes-body" id="wishes-body"></div>

                <div class="wishes-footer">
                  <span class="wishes-date-note" data-field="postmark-date"></span>
                  <p class="wishes-signature" data-field="wishes-signature"></p>
                </div>
              </div>
            </article>
          </div>
        </div>
      </section>

      <footer class="stage-footer">
        <p class="stage-hint" id="stage-hint">Dotknij pieczęci, aby otworzyć</p>

        <div class="revealed-actions">
          <button
            type="button"
            class="btn-flip"
            id="btn-flip"
            aria-pressed="false"
          >
            Odwróć — życzenia
          </button>
          <button type="button" class="btn-replay" id="btn-replay">
            Zapakuj ponownie
          </button>
        </div>
      </footer>

      <div class="sr-only" id="live-region" aria-live="polite"></div>
    </main>

    <script src="./gift.config.js"></script>
    <script type="module" src="./scripts/app.js"></script>
  </body>
</html>
```

**Step 2: Create `scripts/app.js`**

Wire up safe DOM hydration (`textContent`), state transitions, flap timer, upward swipe + tap on the peeking ticket, subtle pointer-driven paper sheen, 3D card flip, and replay reset:

```javascript
import { STATES, createGiftMachine, normalizeGiftConfig } from "./state.js";
import { startSnowfall } from "./snow.js";

const FLAP_OPEN_MS = 680;
const SWIPE_THRESHOLD_PX = 42;

function setFieldText(fieldName, text) {
  const nodes = document.querySelectorAll(`[data-field="${fieldName}"]`);
  for (const node of nodes) {
    node.textContent = text;
  }
}

function hydrateContent(config) {
  document.title = `Świąteczna niespodzianka — ${config.envelopeNote}`;

  setFieldText("envelope-note", config.envelopeNote);
  setFieldText("postmark-date", config.postmarkDate);
  setFieldText("postmark-location", config.postmarkLocation);
  setFieldText("seal-monogram", config.sealMonogram);

  setFieldText("ticket-label", config.ticket.label);
  setFieldText("ticket-artist", config.ticket.artist);
  setFieldText("ticket-subtitle", config.ticket.tourSubtitle);
  setFieldText("ticket-stamp", config.ticket.stampText);
  setFieldText("ticket-date", config.ticket.date);
  setFieldText("ticket-time", config.ticket.time);
  setFieldText(
    "ticket-location",
    `${config.ticket.venue}, ${config.ticket.city}`
  );
  setFieldText("ticket-details", config.ticket.details);
  setFieldText("ticket-serial", config.ticket.serial);

  setFieldText("wishes-heading", config.wishes.heading);
  setFieldText("wishes-signature", config.wishes.signature);

  const wishesBody = document.getElementById("wishes-body");
  if (wishesBody) {
    wishesBody.replaceChildren(
      ...config.wishes.paragraphs.map((text) => {
        const p = document.createElement("p");
        p.textContent = text;
        return p;
      })
    );
  }
}

function init() {
  const config = normalizeGiftConfig(window.GIFT_CONFIG);
  hydrateContent(config);

  const stage = document.getElementById("stage");
  const hint = document.getElementById("stage-hint");
  const liveRegion = document.getElementById("live-region");
  const waxSeal = document.getElementById("wax-seal");
  const peekTicket = document.getElementById("peek-ticket");
  const ticketCard = document.getElementById("ticket-card");
  const btnFlip = document.getElementById("btn-flip");
  const btnReplay = document.getElementById("btn-replay");
  const snowCanvas = document.getElementById("snow-canvas");

  if (!stage || !waxSeal || !peekTicket || !ticketCard || !btnFlip || !btnReplay) {
    return;
  }

  startSnowfall(snowCanvas);

  const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)");
  const machine = createGiftMachine();
  let openTimer = null;

  function render({ state, flipped }) {
    stage.dataset.state = state;
    ticketCard.classList.toggle("is-flipped", flipped);
    btnFlip.setAttribute("aria-pressed", String(flipped));
    btnFlip.textContent = flipped ? "Wróć do biletu" : "Odwróć — życzenia";

    if (hint) {
      if (state === STATES.SEALED) {
        hint.textContent = "Dotknij pieczęci, aby otworzyć";
      } else if (state === STATES.OPENING) {
        hint.textContent = "Otwieranie koperty...";
      } else if (state === STATES.PEEK) {
        hint.textContent = "Przesuń w górę lub dotknij biletu";
      }
    }

    if (liveRegion) {
      if (state === STATES.PEEK) {
        liveRegion.textContent =
          "Koperta otwarta. Dotknij biletu lub przesuń go w górę, aby go wyjąć.";
      } else if (state === STATES.REVEALED) {
        liveRegion.textContent = flipped
          ? "Wyświetlono rewers biletu z życzeniami świątecznymi."
          : `Odsłonięto bilet na koncert: ${config.ticket.artist}.`;
      }
    }
  }

  machine.subscribe(render);
  render(machine.getSnapshot());

  waxSeal.addEventListener("click", () => {
    if (!machine.openSeal()) return;
    if (navigator.vibrate) navigator.vibrate(15);

    const delay = reducedMotion.matches ? 60 : FLAP_OPEN_MS;
    clearTimeout(openTimer);
    openTimer = window.setTimeout(() => {
      machine.finishOpening();
    }, delay);
  });

  // Upward swipe + simple tap support for pulling the ticket out
  let dragStartY = null;
  let dragDeltaY = 0;

  peekTicket.addEventListener("pointerdown", (event) => {
    if (machine.getSnapshot().state !== STATES.PEEK) return;
    dragStartY = event.clientY;
    dragDeltaY = 0;
    peekTicket.classList.add("is-dragging");
    peekTicket.setPointerCapture?.(event.pointerId);
  });

  peekTicket.addEventListener("pointermove", (event) => {
    if (dragStartY === null) return;
    dragDeltaY = Math.min(0, Math.max(-130, event.clientY - dragStartY));
    peekTicket.style.setProperty("--drag-y", `${dragDeltaY}px`);
  });

  function endPeekDrag(shouldRevealOnTap) {
    if (dragStartY === null) return;
    const pulledEnough = dragDeltaY <= -SWIPE_THRESHOLD_PX;
    const wasTap = Math.abs(dragDeltaY) < 10;

    dragStartY = null;
    dragDeltaY = 0;
    peekTicket.classList.remove("is-dragging");
    peekTicket.style.removeProperty("--drag-y");

    if (pulledEnough || (shouldRevealOnTap && wasTap)) {
      machine.revealTicket();
    }
  }

  peekTicket.addEventListener("pointerup", () => endPeekDrag(true));
  peekTicket.addEventListener("pointercancel", () => endPeekDrag(false));

  // Keyboard accessibility fallback (Enter/Space on button)
  peekTicket.addEventListener("keydown", (event) => {
    if (event.key === "Enter" || event.key === " ") {
      event.preventDefault();
      machine.revealTicket();
    }
  });

  // Flip between front ticket & back wishes
  btnFlip.addEventListener("click", () => {
    machine.toggleFlip();
  });

  ticketCard.addEventListener("click", () => {
    if (machine.getSnapshot().state === STATES.REVEALED) {
      machine.toggleFlip();
    }
  });

  // Subtle specular paper sheen on touch/pointer move
  ticketCard.addEventListener(
    "pointermove",
    (event) => {
      if (reducedMotion.matches) return;
      const rect = ticketCard.getBoundingClientRect();
      const x = ((event.clientX - rect.left) / rect.width) * 100;
      const y = ((event.clientY - rect.top) / rect.height) * 100;
      ticketCard.style.setProperty("--sheen-x", `${x.toFixed(1)}%`);
      ticketCard.style.setProperty("--sheen-y", `${y.toFixed(1)}%`);
    },
    { passive: true }
  );

  // Replay unwrapping
  btnReplay.addEventListener("click", () => {
    clearTimeout(openTimer);
    machine.reset();
  });
}

init();
```

**Step 3: Commit**

```bash
git add index.html scripts/app.js
git commit -m "feat: assemble holiday envelope and concert ticket reveal app"
```

---

### Task 8: End-to-End Verification (Unit Tests + Local Static Server Check)

**Files:**
- Verify: `tests/state.test.mjs`, `index.html`, `gift.config.js`, `styles/*`, `scripts/*`

**Step 1: Run all unit tests**

Run: `node --test tests/state.test.mjs`  
Expected: PASS (all 6 tests passing, exit code 0).

**Step 2: Verify static serving & HTTP asset integrity**

Start local server briefly and check every referenced asset returns HTTP 200:

```bash
python3 -m http.server 4173 &
SERVER_PID=$!
sleep 1
for path in "/" "/gift.config.js" "/styles/tokens.css" "/styles/scene.css" "/styles/envelope.css" "/styles/ticket.css" "/scripts/state.js" "/scripts/snow.js" "/scripts/app.js"; do
  code=$(curl -s -o /dev/null -w "%{http_code}" "http://127.0.0.1:4173${path}")
  echo "${path} -> ${code}"
  test "$code" -eq 200
done
kill $SERVER_PID
```

Expected: Every path returns `200`.

**Step 3: Visual & Mobile Viewport Inspection**

Inspect at iPhone 18 Pro portrait viewport (`402×874`) and desktop (`1440×900`):
- Verify `sealed` state: envelope centered, spruce sprigs framed nicely, wax seal clearly clickable, zero horizontal scroll (`document.documentElement.scrollWidth <= window.innerWidth`).
- Verify `opening` -> `peek` state: flap opens cleanly, top of ticket peeks out cleanly above pocket, upward swipe AND tap both transition to `revealed`.
- Verify `revealed` state (front & back): vertical ticket fits cleanly within `100dvh`, perforation & notches align cleanly with background color, flip to wishes postcard has zero flicker/mirroring issues, and `Zapakuj ponownie` resets cleanly to `sealed`.
- Verify zero console errors.
