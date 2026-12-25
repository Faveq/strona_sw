/**
 * Konfiguracja świątecznego prezentu (2 bilety jednodniowe na Open'er Festival).
 * Wystarczy edytować wartości poniżej — strona zaktualizuje się automatycznie.
 */
window.GIFT_CONFIG = {
  // Imię i podpis na świątecznej kopercie
  recipientName: "Kasiu",
  envelopeNote: "Dla Weroniki",
  postmarkDate: "25.12.2026",
  postmarkLocation: "POCZTA ŚWIĄTECZNA",
  sealMonogram: "★",

  // Dane na dwóch podłużnych biletach jednodniowych Open'er Festival
  ticket: {
    festivalName: "OPEN'ER FESTIVAL",
    passType: "1-DAY TICKET",
    headliner: "THE NEIGHBOURHOOD",
    dayLabel: "PIĄTEK • MAIN STAGE", // zostaw "" jeśli zbędne
    date: "02.07.2027",
    gatesTime: "15:00",
    venue: "Lotnisko Gdynia-Kosakowo",
    city: "Gdynia",
    details: "WSTĘP CAŁODNIOWY",
    serials: ["OPNR-27-0701-01", "OPNR-27-0701-02"],
    badgeText: "GDYNIA 2027",
  },

  // Życzenia świąteczne (pokazują się jako pierwsze po wyjęciu — bez zdradzania prezentu!)
  wishes: {
    heading: "Wesołych Świąt!",
    paragraphs: ["Wesołych świąt, mokrego jajka i takie tam.", "Kliknij"],
    signature: "— Bartek",
  },
};
