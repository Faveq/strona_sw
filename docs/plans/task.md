| Task | Title | Status | Verification |
| :--- | :--- | :--- | :--- |
| 1 | Spoiler-free wishes copy in `gift.config.js` & `scripts/state.js` | done | `node --test tests/state.test.mjs` (7/7 pass) |
| 2 | Spoiler-free envelope peek (cream Christmas card + paperclip + colorful mystery edges only) | done | Verified visually (`02-peek.png`) |
| 3 | Flip default revealed order: Christmas wishes card FIRST (`Odwróć — zobacz prezent`) → 3D flip to Open'er tickets | done | Verified visually (`03-revealed-front.png` & `04-revealed-back.png`) |
| 4 | Celebratory sparkle burst + Ticket #2 fan-out triggered on first flip to tickets | done | Verified 0 console errors, 0 horizontal overflow, clean replay reset |
