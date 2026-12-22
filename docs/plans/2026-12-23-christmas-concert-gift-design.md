# Świąteczna strona prezentowa (bilety na koncert) — Projekt

**Data:** 2026-12-23  
**Cel:** Wizualna, mobilna strona statyczna otwierana po zeskanowaniu kodu QR, pozwalająca w dotykowy i świąteczny sposób „odpakować” prezent w postaci biletów na koncert.  
**Docelowe urządzenie:** iPhone 18 Pro (iOS Safari / WebKit, ProMotion 120 Hz, Dynamic Island + Home Indicator), z eleganckim kadrowaniem również na desktopie.

---

## 1. Założenia i kierunek wizualny

Strona celowo unika typowej „vibecoded” estetyki (ciemny tryb z neonami, glassmorphism, emoji, generyczne fonty sans-serif). Zamiast tego odtwarza fizyczną, ciepłą papeterię świąteczną w klimacie **vintage pocztówki i ręcznie zapakowanej koperty** z **szlachetnymi akcentami fioletu**.

### Paleta kolorów

| Rola | Nazwa | Wartość |
| :--- | :--- | :--- |
| Tło sceny (blat/len) | Ciepły kremowo-kraftowy | `#E9E0D2` (+ subtelna winieta i tekstura ziarna SVG) |
| Papier koperty i biletu | Bawełna / kość słoniowa | `#F7F1E5` / `#EFE6D5` |
| Główny akcent (lak, detale biletu) | Głęboka śliwka / wino | `#5B2C52` |
| Drugi akcent (stempel, perforacja) | Przydymiona lawenda / tusz | `#7D5378` |
| Wykończenie | Postarzany mosiądz / złoto | `#B5935B` |
| Akcent świąteczny | Zgaszona zieleń igliwia | `#354B3E` |
| Atrament główny | Ciepły antracyt / sepia | `#2B2226` |

### Typografia (Google Fonts z obsługą polskich znaków + eleganckie fallbacki)

* **Nagłówki i nazwa artysty:** `Cormorant Garamond` (fallback: `Georgia, 'Times New Roman', serif`)
* **Pismo odręczne (adres na kopercie, życzenia, podpis):** `Caveat` (fallback: `'Segoe Script', cursive`)
* **Detale biletu (data, godzina, miasto, obiekt, numer seryjny, stempel):** `Courier Prime` (fallback: `'Courier New', monospace`)

### Detale rzemieślnicze

* Subtelna faktura papieru generowana filtrem SVG `feTurbulence` (bez ciężkich bitmap).
* Ręcznie komponowane gałązki świerku (SVG) w narożnikach ekranu.
* Dyskretny, powolny opad kilkunastu półprzezroczystych płatków na lekkim `<canvas>`, niezasłaniający treści.
* Wielowarstwowe, miękkie cienie pod kopertą i biletem dające poczucie fizycznej głębi.

---

## 2. Scenariusz interakcji i maszyna stanów

Całe doświadczenie mieści się na jednym ekranie `100dvh` (z uwzględnieniem `env(safe-area-inset-*)` dla Dynamic Island i paska nawigacji iOS) bez wymuszonego scrollowania.

```text
sealed ──(tap na pieczęć)──▶ opening ──(koniec animacji klapki)──▶ peek ──(swipe w górę lub tap na bilet)──▶ revealed
  ▲                                                                                                            │
  └───────────────────────────────(tap „Zapakuj ponownie”)─────────────────────────────────────────────────────┘
```

1. **`sealed` (Zamknięta koperta):**
   * Wyśrodkowana bawełniana koperta z retro znaczkiem, okrągłym fioletowym stemplem pocztowym i odręcznym adresem (*„Dla [Imię]”*).
   * Na styku klapki: śliwkowa pieczęć lakowa o organicznym obrysie z wytłoczonym symbolem.
   * Dyskretna podpowiedź pod kopertą: *„Dotknij pieczęci, aby otworzyć”*.
2. **`opening` → `peek` (Pęknięcie pieczęci i wysunięcie rogu biletu):**
   * Stuknięcie pieczęci odrywa/rozchyla lak, górna klapka koperty otwiera się płynnie w 3D (`rotateX`), a ze środka wysuwa się górna część pionowego biletu kolekcjonerskiego.
   * Podpowiedź zmienia się na *„Wyciągnij bilet”* — działa zarówno gest przeciągnięcia palcem w górę (pointer events), jak i zwykłe kliknięcie/tapnięcie.
3. **`revealed` (Pionowy bilet kolekcjonerski + rewers z życzeniami):**
   * Koperta miękko opada i wygasza się w tle, a na środek wchodzi **pionowy, dwustronny bilet**:
     * **Awers (bilet koncertowy):** nagłówek kolekcjonerski, nazwa artysty, opcjonalna trasa/podtytuł, data, godzina, obiekt, miasto, szczegóły miejsc/liczby biletów, fioletowy stempel prezentowy, ząbkowana linia perforacji z wycięciami półkolistymi po bokach oraz dolny odcinek kuponu z numerem seryjnym i ozdobnym kodem kreskowym.
     * **Rewers (życzenia):** stuknięcie przycisku *„Odwróć — życzenia”* (lub samego biletu) płynnie obraca kartę w 3D (`rotateY(180deg)`), odsłaniając świąteczną kartkę z życzeniami i odręcznym podpisem.
   * Na dole dyskretny przycisk *„Zapakuj ponownie”* resetujący doświadczenie do stanu `sealed`.

### Optymalizacja pod iOS Safari (120 Hz) i dostępność

* Wszystkie kluczowe animacje działają na właściwościach kompozytowanych przez GPU (`transform`, `opacity`).
* Dla animacji 3D w WebKicie jawne `-webkit-backface-visibility: hidden`, `backface-visibility: hidden`, `transform-style: preserve-3d` oraz minimalna separacja `translateZ(1px)` między awersem a rewersem (eliminacja z-fightingu).
* Wsparcie `prefers-reduced-motion: reduce` (zastąpienie obrotów 3D łagodnymi przejściami `opacity`).
* Dostępność z klawiatury i czytników ekranu (przyciski `<button>`, poprawne `aria-label` i `aria-live` dla zmian stanów).

---

## 3. Architektura i plik konfiguracyjny

Projekt jest w 100% statyczny (HTML + CSS + czysty ES/JS, zero bundlera i zależności produkcyjnych), gotowy do bezpośredniego hostingu na GitHub Pages, Netlify lub Vercel.

```text
/
├── index.html          # Semantyczna struktura sceny, metadane iOS (viewport-fit=cover, theme-color)
├── gift.config.js      # Jedyny plik do personalizacji wszystkich treści prezentu
├── styles/
│   ├── tokens.css      # Zmienne CSS: paleta, fonty, cienie, odstępy, safe-area
│   ├── scene.css       # Tło papierowe, gałązki SVG, canvas śniegu, układ mobilny i kadr desktop
│   ├── envelope.css    # Geometria koperty, klapka 3D, znaczek, stempel, pieczęć lakowa
│   └── ticket.css      # Pionowy bilet z perforacją, rewers z życzeniami, obrót 3D
├── scripts/
│   ├── state.js        # Czysta maszyna stanów i bezpieczne parsowanie konfiguracji (testowalne w Node)
│   ├── snow.js         # Lekki, responsywny opad płatków na <canvas>
│   └── app.js          # Renderowanie treści z configu, obsługa gestów swipe/tap i animacji
└── tests/
    └── state.test.mjs  # Testy jednostkowe (node:test) maszyny stanów i fallbacków konfiguracji
```

### Schemat `gift.config.js`

```js
window.GIFT_CONFIG = {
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
    stampText: "ŚWIĄTECZNY PREZENT"
  },
  wishes: {
    heading: "Wesołych Świąt!",
    paragraphs: [
      "Niech ten wieczór będzie tylko nasz — pełen dobrej muzyki i zero pośpiechu.",
      "Już nie mogę się doczekać, aż usłyszymy to razem na żywo."
    ],
    signature: "— Bartek"
  }
};
```

### Obsługa przypadków brzegowych

* **Długie nazwy / życzenia:** płynne skalowanie typografii przez `clamp()` oraz dyskretny scroll wewnętrzny wyłącznie na treści życzeń, jeśli akapitów będzie dużo (kształt biletu pozostaje nienaruszony).
* **Brakujące lub puste pola w configu:** bezpieczne wartości domyślne oraz ukrywanie opcjonalnych linii (np. brak `tourSubtitle` nie tworzy pustej przestrzeni).
* **Brak zewnętrznych fontów (offline / słaby zasięg):** pełny zestaw eleganckich fontów fallbackowych i brak blokowania renderowania (`display=swap`).
* **Otwarcie na desktopie:** wyśrodkowany pionowy kadr mobilny na spójnym, pełnoekranowym tle z gałązkami i płatkami.

### Strategia weryfikacji

1. Testy jednostkowe (`node --test tests/state.test.mjs`) sprawdzające przejścia maszyny stanów, obsługę resetu oraz normalizację/fallbacki konfiguracji.
2. Weryfikacja w przeglądarce (lokalny serwer statyczny) w proporcjach iPhone Pro (`402×874` / `393×852`) oraz desktop (`1440×900`): zrzuty/inspekcja wszystkich 4 widoków (`sealed`, `peek`, `revealed` awers, `revealed` rewers), test gestu swipe + kliknięcia, brak poziomych overflowów i błędów w konsoli.
