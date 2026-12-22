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
    festivalName: "OPEN'ER FESTIVAL",
    passType: "1-DAY TICKET",
    headliner: "Tame Impala",
    dayLabel: "CZWARTEK • MAIN STAGE",
    date: "01.07.2027",
    gatesTime: "15:00",
    venue: "Lotnisko Gdynia-Kosakowo",
    city: "Gdynia",
    details: "2 BILETY • WSTĘP CAŁODNIOWY",
    serial: "OPNR-2027-0701-01",
    badgeText: "GDYNIA 2027",
  },
  wishes: {
    heading: "Wesołych Świąt!",
    paragraphs: [
      "W środku zimy przesyłam Ci kawałek najcieplejszego letniego wieczoru nad morzem.",
      "Już nie mogę się doczekać tego dnia na Open'erze — pełnego muzyki i dobrej energii.",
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
  const srcTicket =
    src.ticket && typeof src.ticket === "object" ? src.ticket : {};
  const srcWishes =
    src.wishes && typeof src.wishes === "object" ? src.wishes : {};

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
      festivalName: cleanText(
        srcTicket.festivalName ?? srcTicket.label,
        DEFAULT_CONFIG.ticket.festivalName
      ),
      passType: cleanText(srcTicket.passType, DEFAULT_CONFIG.ticket.passType),
      headliner: cleanText(
        srcTicket.headliner ?? srcTicket.artist,
        DEFAULT_CONFIG.ticket.headliner
      ),
      dayLabel: cleanOptionalText(
        srcTicket.dayLabel ?? srcTicket.tourSubtitle,
        DEFAULT_CONFIG.ticket.dayLabel
      ),
      date: cleanText(srcTicket.date, DEFAULT_CONFIG.ticket.date),
      gatesTime: cleanText(
        srcTicket.gatesTime ?? srcTicket.time,
        DEFAULT_CONFIG.ticket.gatesTime
      ),
      venue: cleanText(srcTicket.venue, DEFAULT_CONFIG.ticket.venue),
      city: cleanText(srcTicket.city, DEFAULT_CONFIG.ticket.city),
      details: cleanText(srcTicket.details, DEFAULT_CONFIG.ticket.details),
      serial: cleanText(srcTicket.serial, DEFAULT_CONFIG.ticket.serial),
      badgeText: cleanText(
        srcTicket.badgeText ?? srcTicket.stampText,
        DEFAULT_CONFIG.ticket.badgeText
      ),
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
