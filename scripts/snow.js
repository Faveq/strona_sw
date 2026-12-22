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

  const flakes = Array.from({ length: FLAKE_COUNT }, () =>
    createFlake(1, 1, true)
  );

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
      tint:
        Math.random() > 0.72
          ? "rgba(125, 83, 120,"
          : "rgba(255, 250, 242,",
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
      const swayX =
        flake.x + Math.sin(t * flake.driftFreq + flake.phase) * flake.driftAmp;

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
