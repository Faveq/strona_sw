export function startSnowfall(canvas) {
  const noopApi = {
    burst: () => {},
    stop: () => {},
  };

  if (!canvas) return noopApi;

  const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)");
  if (reducedMotion.matches) {
    return noopApi;
  }

  const ctx = canvas.getContext("2d");
  if (!ctx) return noopApi;

  const FLAKE_COUNT = 44;
  let width = window.innerWidth;
  let height = window.innerHeight;
  let rafId = 0;
  let lastTime = performance.now();

  const flakes = Array.from({ length: FLAKE_COUNT }, () =>
    createFlake(width, height, true)
  );
  const sparkles = [];

  function createFlake(w, h, randomY) {
    const isNear = Math.random() > 0.72;
    return {
      x: Math.random() * w,
      y: randomY ? Math.random() * h : -12,
      radius: isNear ? 2.1 + Math.random() * 1.9 : 1.0 + Math.random() * 1.3,
      speedY: isNear ? 24 + Math.random() * 18 : 12 + Math.random() * 14,
      driftAmp: isNear ? 12 + Math.random() * 16 : 6 + Math.random() * 10,
      driftFreq: 0.45 + Math.random() * 0.55,
      phase: Math.random() * Math.PI * 2,
      alpha: isNear ? 0.5 + Math.random() * 0.35 : 0.25 + Math.random() * 0.32,
      tint:
        Math.random() > 0.82
          ? "rgba(246, 218, 160,"
          : "rgba(255, 252, 246,",
    };
  }

  function burst(originX, originY) {
    const cx = originX ?? width / 2;
    const cy = originY ?? height / 2;
    for (let i = 0; i < 28; i++) {
      const angle = (Math.PI * 2 * i) / 28 + (Math.random() - 0.5) * 0.35;
      const speed = 55 + Math.random() * 135;
      sparkles.push({
        x: cx,
        y: cy,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed - 25,
        radius: 1.4 + Math.random() * 2.2,
        life: 0,
        maxLife: 0.65 + Math.random() * 0.55,
        color:
          i % 3 === 0
            ? "215, 178, 209"
            : i % 2 === 0
              ? "246, 212, 134"
              : "255, 248, 232",
      });
    }
  }

  function resize() {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const prevWidth = width;
    const prevHeight = height;
    width = window.innerWidth;
    height = window.innerHeight;
    canvas.width = Math.floor(width * dpr);
    canvas.height = Math.floor(height * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    if (prevWidth !== width || prevHeight !== height) {
      for (const flake of flakes) {
        flake.x = Math.random() * width;
        flake.y = Math.random() * height;
      }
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

      if (flake.y > height + 14) {
        Object.assign(flake, createFlake(width, height, false));
      }

      ctx.beginPath();
      ctx.arc(swayX, flake.y, flake.radius, 0, Math.PI * 2);
      ctx.fillStyle = `${flake.tint} ${flake.alpha})`;
      ctx.fill();
    }

    // Warm golden sparkle burst on seal break
    for (let i = sparkles.length - 1; i >= 0; i--) {
      const s = sparkles[i];
      s.life += dt;
      if (s.life >= s.maxLife) {
        sparkles.splice(i, 1);
        continue;
      }
      s.vy += 120 * dt;
      s.vx *= 0.98;
      s.x += s.vx * dt;
      s.y += s.vy * dt;

      const progress = s.life / s.maxLife;
      const alpha = (1 - progress) * 0.92;

      ctx.beginPath();
      ctx.arc(s.x, s.y, s.radius * (1 - progress * 0.35), 0, Math.PI * 2);
      ctx.fillStyle = `rgba(${s.color}, ${alpha.toFixed(3)})`;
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

  return {
    burst,
    stop() {
      window.cancelAnimationFrame(rafId);
      window.removeEventListener("resize", resize);
      document.removeEventListener("visibilitychange", onVisibilityChange);
    },
  };
}
