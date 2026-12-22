/**
 * Konfiguracja świątecznego prezentu (2 bilety jednodniowe na Open'er Festival).
 * Wystarczy edytować wartości poniżej — strona zaktualizuje się automatycznie.
 */
window.GIFT_CONFIG = {
  // Imię i podpis na świątecznej kopercie
  recipientName: "Kasiu",
  envelopeNote: "Dla Kasi",
  postmarkDate: "24.12.2026",
  postmarkLocation: "POCZTA ŚWIĄTECZNA",
  sealMonogram: "★",

  // Dane na dwóch podłużnych biletach jednodniowych Open'er Festival
  ticket: {
    festivalName: "OPEN'ER FESTIVAL",
    passType: "1-DAY TICKET",
    headliner: "Tame Impala",
    dayLabel: "CZWARTEK • MAIN STAGE", // zostaw "" jeśli zbędne
    date: "01.07.2027",
    gatesTime: "15:00",
    venue: "Lotnisko Gdynia-Kosakowo",
    city: "Gdynia",
    details: "WSTĘP CAŁODNIOWY",
    serials: ["OPNR-27-0701-01", "OPNR-27-0701-02"],
    badgeText: "GDYNIA 2027",
  },

  // Życzenia świąteczne na kartce przypiętej z tyłu spinaczem
  wishes: {
    heading: "Wesołych Świąt!",
    paragraphs: [
      "W środku zimy przesyłam Ci kawałek najcieplejszego letniego wieczoru nad morzem.",
      "Już nie mogę się doczekać tego dnia na Open'erze — pełnego muzyki, słońca i dobrej energii.",
    ],
    signature: "— Bartek",
  },
};
