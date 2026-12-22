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
