import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import vm from "node:vm";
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
    machine.openSeal();
    machine.finishOpening();
    unsubscribe();
    machine.revealTicket();

    assert.equal(seen.length, 2);
    assert.equal(seen[0].state, STATES.OPENING);
    assert.equal(seen[1].state, STATES.PEEK);
  });
});

describe("normalizeGiftConfig", () => {
  it("fills safe defaults for Open'er 1-day ticket when config is missing", () => {
    const cfg = normalizeGiftConfig(undefined);
    assert.ok(cfg.envelopeNote.length > 0);
    assert.equal(cfg.ticket.festivalName, "OPEN'ER FESTIVAL");
    assert.equal(cfg.ticket.passType, "1-DAY TICKET");
    assert.ok(cfg.ticket.headliner.length > 0);
    assert.equal(cfg.ticket.serials.length, 2);
    assert.ok(cfg.wishes.paragraphs.length > 0);
  });

  it("preserves provided Open'er fields and filters blank wish paragraphs", () => {
    const cfg = normalizeGiftConfig({
      recipientName: "Aniu",
      envelopeNote: "Dla Ani",
      ticket: {
        festivalName: "OPEN'ER FESTIVAL",
        passType: "1-DAY TICKET",
        headliner: "Fred again..",
        dayLabel: "   ",
        venue: "Lotnisko Gdynia-Kosakowo",
      },
      wishes: {
        heading: "Wesołych!",
        paragraphs: ["Pierwszy akapit", "   ", "Drugi akapit"],
        signature: "— Bartek",
      },
    });

    assert.equal(cfg.envelopeNote, "Dla Ani");
    assert.equal(cfg.ticket.headliner, "Fred again..");
    assert.equal(cfg.ticket.dayLabel, "");
    assert.equal(cfg.ticket.venue, "Lotnisko Gdynia-Kosakowo");
    assert.deepEqual(cfg.wishes.paragraphs, [
      "Pierwszy akapit",
      "Drugi akapit",
    ]);
  });
});

describe("gift.config.js", () => {
  it("defines a valid window.GIFT_CONFIG object for Open'er", () => {
    const source = readFileSync(
      new URL("../gift.config.js", import.meta.url),
      "utf8"
    );
    const sandbox = { window: {} };
    vm.runInNewContext(source, sandbox);

    assert.ok(sandbox.window.GIFT_CONFIG);
    const cfg = normalizeGiftConfig(sandbox.window.GIFT_CONFIG);
    assert.ok(cfg.envelopeNote.length > 0);
    assert.match(cfg.ticket.festivalName, /OPEN'ER/i);
    assert.ok(cfg.ticket.headliner.length > 0);
    assert.ok(cfg.ticket.date.length > 0);
    assert.ok(cfg.wishes.paragraphs.length >= 1);
  });
});
