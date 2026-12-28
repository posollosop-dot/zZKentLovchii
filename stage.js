/* ЛОВЧИЙ — концертная сцена на Canvas:
   движущиеся прожекторы (лучи), дым слоями, пыль в лучах, вспышки,
   пульс «бита», реакция на курсор. Лёгкая: лимит частиц, DPR≤1.5,
   пауза на скрытой вкладке, статичная подложка при reduced-motion. */
(function () {
  'use strict';
  const canvas = document.getElementById('stage-canvas');
  const flashEl = document.getElementById('stage-flash');
  if (!canvas || !canvas.getContext) return;
  const ctx = canvas.getContext('2d');
  const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const isMobile = () => Math.min(window.innerWidth, window.innerHeight) < 760 || window.innerWidth < 820;

  let W = 0, H = 0, DPR = 1;
  let mouse = { x: 0.5, y: 0.4 };
  let running = true, raf = null, lastT = 0, fpsEma = 60;
  let beams = [], smoke = [], dust = [];
  let flash = 0, beatPulse = 0, nextFlash = 4000 + Math.random() * 5000;
  const BEAT_MS = 468; // ~128 BPM визуальный пульс

  // спрайт дыма — мягкое радиальное облако (предрендер)
  function smokeSprite() {
    const c = document.createElement('canvas'); c.width = c.height = 256;
    const g = c.getContext('2d');
    for (let i = 0; i < 26; i++) {
      const x = 128 + (Math.random() - 0.5) * 130;
      const y = 128 + (Math.random() - 0.5) * 90;
      const r = 28 + Math.random() * 62;
      const gr = g.createRadialGradient(x, y, 0, x, y, r);
      gr.addColorStop(0, 'rgba(255,255,255,0.16)');
      gr.addColorStop(1, 'rgba(255,255,255,0)');
      g.fillStyle = gr; g.beginPath(); g.arc(x, y, r, 0, 7); g.fill();
    }
    return c;
  }
  const SMOKE_IMG = smokeSprite();

  function makeBeams() {
    const n = isMobile() ? 3 : 5;
    beams = [];
    for (let i = 0; i < n; i++) {
      beams.push({
        fx: (i + 0.5) / n,                 // точка крепления сверху
        speed: 0.14 + Math.random() * 0.22,
        phase: Math.random() * Math.PI * 2,
        amp: 0.16 + Math.random() * 0.14,   // амплитуда качания
        red: i % 2 === 0,                   // чередуем красный/белый
        width: 0.045 + Math.random() * 0.035,
        flicker: Math.random() * 100,
      });
    }
  }
  function makeSmoke() {
    const n = isMobile() ? 4 : 8;
    smoke = [];
    for (let i = 0; i < n; i++) smoke.push(spawnSmoke(true));
  }
  function spawnSmoke(anywhere) {
    const layer = Math.random();
    return {
      x: anywhere ? Math.random() : (Math.random() < 0.5 ? -0.15 : 1.15),
      y: 0.35 + layer * 0.6,
      s: (0.35 + Math.random() * 0.55) * (layer < 0.33 ? 1.5 : 1),
      vx: (Math.random() - 0.5) * 0.012 + 0.004,
      vy: (Math.random() - 0.5) * 0.004,
      a: 0.10 + Math.random() * 0.16,
      rot: Math.random() * Math.PI * 2,
      vr: (Math.random() - 0.5) * 0.0006,
    };
  }
  function makeDust() {
    const n = isMobile() ? 60 : 160;
    dust = [];
    for (let i = 0; i < n; i++) dust.push({
      x: Math.random(), y: Math.random(),
      r: 0.6 + Math.random() * 1.7,
      vx: (Math.random() - 0.5) * 0.008, vy: 0.002 + Math.random() * 0.01,
      tw: Math.random() * Math.PI * 2,
    });
  }

  function resize() {
    DPR = Math.min(window.devicePixelRatio || 1, 1.5);
    W = window.innerWidth; H = window.innerHeight;
    canvas.width = Math.round(W * DPR); canvas.height = Math.round(H * DPR);
    ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
    makeBeams(); makeSmoke(); makeDust();
    if (reduced) drawFrame(0);
  }

  // статичная сценическая подложка (reduced-motion / до первого кадра)
  function baseGradient(pulse) {
    const g = ctx.createLinearGradient(0, 0, 0, H);
    g.addColorStop(0, '#0a0b0e'); g.addColorStop(0.55, '#070708'); g.addColorStop(1, '#050506');
    ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
    const glow = ctx.createRadialGradient(W * 0.5, H * 0.34, 0, W * 0.5, H * 0.34, Math.max(W, H) * 0.62);
    const a = 0.16 + pulse * 0.10;
    glow.addColorStop(0, 'rgba(255,46,31,' + a.toFixed(3) + ')');
    glow.addColorStop(0.5, 'rgba(120,16,12,' + (a * 0.45).toFixed(3) + ')');
    glow.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = glow; ctx.fillRect(0, 0, W, H);
  }

  function drawBeam(b, t) {
    const mx = (mouse.x - 0.5) * 0.10;
    const sway = Math.sin(t * 0.001 * b.speed + b.phase) * b.amp + mx;
    const sx = b.fx * W;
    const tx = sx + sway * W * 1.4;
    const ty = H * 1.02;
    const half = b.width * W * (0.85 + 0.15 * Math.sin(t * 0.0013 + b.flicker));
    const flick = 0.75 + 0.25 * Math.sin(t * 0.004 + b.flicker * 3) * Math.sin(t * 0.0011 + b.flicker);
    const alpha = (b.red ? 0.16 : 0.10) * flick * (0.8 + beatPulse * 0.5);
    const grad = ctx.createLinearGradient(sx, 0, tx, ty);
    const col = b.red ? '255,64,40' : '235,240,255';
    grad.addColorStop(0, 'rgba(' + col + ',' + (alpha * 1.9).toFixed(3) + ')');
    grad.addColorStop(0.55, 'rgba(' + col + ',' + alpha.toFixed(3) + ')');
    grad.addColorStop(1, 'rgba(' + col + ',0)');
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.moveTo(sx - 3, -10); ctx.lineTo(sx + 3, -10);
    ctx.lineTo(tx + half, ty); ctx.lineTo(tx - half, ty);
    ctx.closePath(); ctx.fill();
    // пятно света на «полу»
    const pool = ctx.createRadialGradient(tx, H * 0.94, 0, tx, H * 0.94, half * 2.6);
    pool.addColorStop(0, 'rgba(' + col + ',' + (alpha * 1.1).toFixed(3) + ')');
    pool.addColorStop(1, 'rgba(' + col + ',0)');
    ctx.fillStyle = pool;
    ctx.beginPath(); ctx.ellipse(tx, H * 0.94, half * 2.6, half * 0.7, 0, 0, 7); ctx.fill();
    // источник света
    const src = ctx.createRadialGradient(sx, 6, 0, sx, 6, 26);
    src.addColorStop(0, 'rgba(255,255,255,' + (0.55 * flick).toFixed(3) + ')');
    src.addColorStop(1, 'rgba(' + col + ',0)');
    ctx.fillStyle = src; ctx.beginPath(); ctx.arc(sx, 6, 26, 0, 7); ctx.fill();
    return { tx: tx / W, sx: sx / W, half: half / W };
  }

  function drawFrame(t) {
    baseGradient(beatPulse);
    // дальний дым
    ctx.save();
    for (const s of smoke) {
      const size = s.s * Math.max(W, H) * 0.75;
      ctx.globalAlpha = s.a;
      ctx.translate(s.x * W, s.y * H); ctx.rotate(s.rot);
      ctx.drawImage(SMOKE_IMG, -size / 2, -size / 2, size, size * 0.62);
      ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
    }
    ctx.restore();
    ctx.globalAlpha = 1;
    // лучи
    const beamData = beams.map(b => drawBeam(b, t));
    // пыль: ярче внутри лучей
    for (const d of dust) {
      let boost = 0.25;
      for (const bd of beamData) {
        const spread = bd.half + Math.abs(d.y) * 0.22;
        if (Math.abs(d.x - (bd.sx + (bd.tx - bd.sx) * d.y)) < spread) { boost = 1; break; }
      }
      const tw = 0.55 + 0.45 * Math.sin(t * 0.002 + d.tw);
      ctx.fillStyle = 'rgba(255,244,230,' + (0.5 * boost * tw).toFixed(3) + ')';
      ctx.beginPath(); ctx.arc(d.x * W, d.y * H, d.r, 0, 7); ctx.fill();
    }
    // вспышка
    if (flash > 0.01) { flashEl.style.opacity = Math.min(0.16, flash * 0.5).toFixed(3); }
    else flashEl.style.opacity = '0';
  }

  function step(t) {
    if (!running) { raf = null; return; }
    const dt = lastT ? t - lastT : 16;
    lastT = t;
    if (dt > 0) fpsEma = fpsEma * 0.92 + (1000 / dt) * 0.08;
    // бит-пульс
    const beatPhase = (t % BEAT_MS) / BEAT_MS;
    beatPulse = Math.pow(1 - beatPhase, 2.2);
    // случайные вспышки
    if (t > nextFlash) {
      flash = 1; nextFlash = t + 3500 + Math.random() * 6000;
    }
    flash *= 0.88;
    // дым
    const f = dt / 16.7;
    smoke = smoke.map(s => {
      s.x += s.vx * f; s.y += s.vy * f; s.rot += s.vr * f;
      if (s.x > 1.25 || s.x < -0.25) return spawnSmoke(false);
      return s;
    });
    // пыль
    for (const d of dust) {
      d.x += d.vx * f * 0.016 * 60 * 0.016; d.y += d.vy * f * 0.016 * 60 * 0.016;
      if (d.y > 1.02) { d.y = -0.02; d.x = Math.random(); }
      if (d.x > 1.02) d.x = -0.02; if (d.x < -0.02) d.x = 1.02;
    }
    drawFrame(t);
    raf = requestAnimationFrame(step);
  }

  function start() {
    if (reduced || raf) return;
    lastT = 0; running = true;
    raf = requestAnimationFrame(step);
  }
  function stop() { running = false; if (raf) cancelAnimationFrame(raf); raf = null; }

  window.addEventListener('resize', () => { resize(); if (!reduced) drawFrame(performance.now()); });
  window.addEventListener('mousemove', e => {
    mouse.x = e.clientX / Math.max(1, window.innerWidth);
    mouse.y = e.clientY / Math.max(1, window.innerHeight);
  }, { passive: true });
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) stop(); else start();
  });

  resize();
  if (reduced) { drawFrame(0); }
  else start();

  // API: импульс света извне (открытие модалок и т.п.)
  window.LovStage = {
    flash: strength => { flash = Math.max(flash, strength || 0.7); },
    isReduced: reduced,
  };
})();
