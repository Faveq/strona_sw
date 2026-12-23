import { STATES, createGiftMachine, normalizeGiftConfig } from "./state.js";
import { startSnowfall } from "./snow.js";

const FLAP_OPEN_MS = 960;
const SWIPE_THRESHOLD_PX = 40;
const TAP_SLOP_PX = 10;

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

  setFieldText("ticket-festival", config.ticket.festivalName);
  setFieldText("ticket-pass-type", config.ticket.passType);
  setFieldText("ticket-headliner", config.ticket.headliner);
  setFieldText("ticket-day-label", config.ticket.dayLabel);
  setFieldText("ticket-venue", config.ticket.venue);
  setFieldText(
    "ticket-date-time",
    `${config.ticket.date} • ${config.ticket.gatesTime}`
  );
  setFieldText(
    "ticket-peek-meta",
    `${config.ticket.date} • ${config.ticket.city} • 2 bilety`
  );
  setFieldText("ticket-serial-1", config.ticket.serials[0]);
  setFieldText("ticket-serial-2", config.ticket.serials[1]);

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

  if (
    !stage ||
    !waxSeal ||
    !peekTicket ||
    !ticketCard ||
    !btnFlip ||
    !btnReplay
  ) {
    return;
  }

  const snow = startSnowfall(snowCanvas);

  const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)");
  const machine = createGiftMachine();
  let openTimer = null;
  let revealBurstTimer = null;
  let hasCelebratedTickets = false;

  function render({ state, flipped }) {
    stage.dataset.state = state;
    ticketCard.classList.toggle("is-flipped", flipped);
    btnFlip.setAttribute("aria-pressed", String(flipped));
    btnFlip.textContent = flipped
      ? "Wróć do życzeń"
      : "Odwróć — zobacz prezent";

    if (hint) {
      if (state === STATES.SEALED) {
        hint.textContent = "Dotknij pieczęci, aby otworzyć";
      } else if (state === STATES.OPENING) {
        hint.textContent = "Otwieranie koperty...";
      } else if (state === STATES.PEEK) {
        hint.textContent = "Przesuń w górę lub dotknij kartki";
      }
    }

    if (liveRegion) {
      if (state === STATES.PEEK) {
        liveRegion.textContent =
          "Koperta otwarta. Wyciągnij kartkę świąteczną, przesuwając ją w górę lub dotykając.";
      } else if (state === STATES.REVEALED) {
        liveRegion.textContent = flipped
          ? `Niespodzianka! Dwa bilety na ${config.ticket.festivalName}: ${config.ticket.headliner}.`
          : "Otwarto kartkę z życzeniami świątecznymi. Odwróć ją, aby zobaczyć prezent przypięty z tyłu.";
      }
    }

    // Celebratory golden sparkle burst on the very first flip revealing the Open'er tickets!
    if (state === STATES.REVEALED && flipped && !hasCelebratedTickets) {
      hasCelebratedTickets = true;
      clearTimeout(revealBurstTimer);
      revealBurstTimer = window.setTimeout(() => {
        const rect = ticketCard.getBoundingClientRect();
        snow.burst(rect.left + rect.width * 0.5, rect.top + rect.height * 0.42);
      }, 280);
    }
  }

  machine.subscribe(render);
  render(machine.getSnapshot());

  waxSeal.addEventListener("click", () => {
    if (!machine.openSeal()) return;

    const sealRect = waxSeal.getBoundingClientRect();
    snow.burst(
      sealRect.left + sealRect.width / 2,
      sealRect.top + sealRect.height / 2
    );

    const delay = reducedMotion.matches ? 60 : FLAP_OPEN_MS;
    clearTimeout(openTimer);
    openTimer = window.setTimeout(() => {
      machine.finishOpening();
    }, delay);
  });

  // Upward swipe + tap support for pulling the clipped bundle out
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
    const wasTap = Math.abs(dragDeltaY) < TAP_SLOP_PX;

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

  peekTicket.addEventListener("keydown", (event) => {
    if (event.key === "Enter" || event.key === " ") {
      event.preventDefault();
      machine.revealTicket();
    }
  });

  // Flip entire clipped bundle between 2 tickets (front) & wishes card (back)
  btnFlip.addEventListener("click", () => {
    machine.toggleFlip();
  });

  let cardDownX = 0;
  let cardDownY = 0;

  ticketCard.addEventListener("pointerdown", (event) => {
    cardDownX = event.clientX;
    cardDownY = event.clientY;
  });

  ticketCard.addEventListener("pointerup", (event) => {
    if (machine.getSnapshot().state !== STATES.REVEALED) return;
    const moved = Math.hypot(
      event.clientX - cardDownX,
      event.clientY - cardDownY
    );
    if (moved < TAP_SLOP_PX) {
      machine.toggleFlip();
    }
  });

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

  btnReplay.addEventListener("click", () => {
    clearTimeout(openTimer);
    clearTimeout(revealBurstTimer);
    hasCelebratedTickets = false;
    machine.reset();
  });
}

init();
