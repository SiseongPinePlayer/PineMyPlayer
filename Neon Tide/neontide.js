/* Neon Tide — silk ribbons of light that ride the music above a mirror of water.
 *
 * Layers (redrawn every frame):
 *   wave  — ribbons, each made of many thin strands blended with "lighter" (bright where they twist and overlap)
 *   bloom — the wave layer shrunk and blown up again: a cheap soft glow
 *   water — the wave layer mirrored under the horizon in thin strips, each shifted by a ripple
 * Music drives it through the 59-band fine spectrum: bass in the middle of the screen, treble at the edges,
 * plus a bass-onset "beat" that makes the ribbons swell, flash and throw sparks.
 */
(async () => {
  const PALETTES = {
    neon:   { cols: ["#38d4ff", "#4b5bff", "#b63bff", "#ff4fb0"], sky: ["#081046", "#03051c", "#02030d"], spot: "70,100,255",  water: "#040822" },
    aurora: { cols: ["#4dffc3", "#25b6ff", "#7d5cff", "#d36bff"], sky: ["#062838", "#03101c", "#01060c"], spot: "60,220,200",  water: "#02111a" },
    sunset: { cols: ["#ffd36b", "#ff7a59", "#ff3f8e", "#9b4dff"], sky: ["#2a0c3a", "#12051b", "#07020c"], spot: "255,110,130", water: "#120515" },
    ice:    { cols: ["#e8f6ff", "#8fd8ff", "#4f8dff", "#9fa8ff"], sky: ["#0b2045", "#050f28", "#02050f"], spot: "150,200,255", water: "#030b1d" },
  };
  const DENSITY = { low: { strands: 14, step: 10, dprMax: 1 }, medium: { strands: 22, step: 8, dprMax: 1.5 }, high: { strands: 34, step: 6, dprMax: 2 } };

  // y: centre (fraction of height) · a/f/s: two sine layers (amplitude, cycles across, speed) · w: half thickness
  // tw/ts: twist cycles and speed · band: what part of the spectrum swells it · dir: which way the spectrum pushes
  const RIBBONS = [
    { y: 0.47, a1: 0.085, f1: 1.15, s1: 0.33, a2: 0.040, f2: 2.6, s2: -0.52, w: 0.060, tw: 1.7, ts: 0.55,  band: "bass", dir: -1, col: 0, ph: 0.0 },
    { y: 0.44, a1: 0.070, f1: 1.70, s1: -0.27, a2: 0.035, f2: 3.4, s2: 0.66, w: 0.048, tw: 2.3, ts: -0.47, band: "mid",  dir: 1,  col: 1, ph: 2.1 },
    { y: 0.50, a1: 0.060, f1: 2.20, s1: 0.41, a2: 0.030, f2: 4.3, s2: -0.74, w: 0.040, tw: 2.9, ts: 0.72,  band: "high", dir: -1, col: 2, ph: 4.0 },
    { y: 0.46, a1: 0.045, f1: 0.85, s1: -0.17, a2: 0.025, f2: 5.1, s2: 0.95, w: 0.075, tw: 1.3, ts: -0.31, band: "all",  dir: 1,  col: 3, ph: 1.3, faint: true },
  ];
  const HORIZON = 0.72;
  const TAU = Math.PI * 2;

  const scene = document.getElementById("scene");
  const ctx = scene.getContext("2d");
  const mk = () => { const c = document.createElement("canvas"); return [c, c.getContext("2d")]; };
  const [wave, wctx] = mk(), [half, hctx] = mk(), [quarter, qctx] = mk(), [tiny, tctx] = mk();

  let W = 0, H = 0, HZ = 0, dpr = 1;
  let cfg = { palette: "neon", sensitivity: 100, density: "high", reflection: true, lyrics: true, autoHide: true };
  let pal = PALETTES.neon, dens = DENSITY.high;

  function resize() {
    dpr = Math.min(dens.dprMax, window.devicePixelRatio || 1);
    W = Math.max(1, Math.round(innerWidth * dpr));
    H = Math.max(1, Math.round(innerHeight * dpr));
    HZ = Math.round(H * HORIZON);
    scene.width = W; scene.height = H;
    wave.width = W; wave.height = HZ;
    half.width = Math.ceil(W / 2); half.height = Math.ceil(HZ / 2);
    quarter.width = Math.ceil(W / 4); quarter.height = Math.ceil(HZ / 4);
    tiny.width = Math.ceil(W / 12); tiny.height = Math.ceil(HZ / 12);
  }
  addEventListener("resize", resize);

  /* ── audio ── */
  const NB = 59;
  const target = new Float32Array(NB);   // latest spectrum, 0…1 after the dB window
  const S = new Float32Array(NB);        // smoothed, what is drawn
  let bandsIn = 0, playing = false, specOff = null;
  let bass = 0, mid = 0, high = 0, energy = 0, beat = 0, bassAvg = 0.2, lastBeat = 0, rawBass = 0;

  const clamp01 = (v) => (v < 0 ? 0 : v > 1 ? 1 : v);
  function onSpectrum(s) {
    let src, floor;
    if (s.fine && s.fine.bands) { src = s.fine.bands; floor = s.fine.floor || -80; }
    else { src = s.bands; floor = -60; }
    if (!src || !src.length) return;
    bandsIn = src.length;
    const gain = cfg.sensitivity / 100;
    for (let k = 0; k < NB; k++) {
      const p = (k / (NB - 1)) * (src.length - 1), i = Math.floor(p), f = p - i;
      const v = src[i] * (1 - f) + (src[Math.min(i + 1, src.length - 1)] ?? 0) * f;
      const db = floor * (1 - v);
      target[k] = clamp01(((db + 52) / 44) * gain);   // −52 dB … −8 dB → 0 … 1
    }
    let b = 0; for (let k = 0; k < 15; k++) b += target[k];
    rawBass = b / 15;
  }

  function setPlaying(on) {
    playing = on;
    if (on && !specOff) specOff = Pine.subscribe("spectrum", onSpectrum, 60, { detail: "fine" });
    if (!on && specOff) { specOff(); specOff = null; target.fill(0); rawBass = 0; }
  }

  const avg = (a, b) => { let s = 0; for (let k = a; k < b; k++) s += S[k]; return s / (b - a); };
  function updateAudio(dt, now) {
    const up = 1 - Math.exp(-dt * 28), down = 1 - Math.exp(-dt * 6);
    for (let k = 0; k < NB; k++) { const d = target[k] - S[k]; S[k] += d * (d > 0 ? up : down); }
    bass = avg(0, 15); mid = avg(15, 40); high = avg(40, NB);
    energy = bass * 0.45 + mid * 0.35 + high * 0.2;
    bassAvg += (rawBass - bassAvg) * (1 - Math.exp(-dt * 1.6));
    if (playing && rawBass > 0.28 && rawBass > bassAvg * 1.22 + 0.05 && now - lastBeat > 0.24) {
      lastBeat = now; beat = Math.min(1, beat + 0.9 * (0.5 + rawBass));
      sparkBurst(Math.round(10 + 22 * rawBass));
    }
    beat *= Math.exp(-dt * 4.2);
  }
  // spectrum across the screen, mirrored: bass in the middle, treble at both edges
  function specAt(xn) {
    const p = Math.min(1, Math.abs(xn - 0.5) * 2) * (NB - 1) * 0.9, i = Math.floor(p), f = p - i;
    return S[i] * (1 - f) + S[Math.min(i + 1, NB - 1)] * f;
  }

  /* ── sparks ── */
  const sparks = [];
  function sparkBurst(n) {
    for (let i = 0; i < n && sparks.length < 260; i++) {
      const a = Math.random() * TAU, sp = (0.02 + Math.random() * 0.08) * H;
      sparks.push({ x: W * (0.3 + Math.random() * 0.4), y: H * (0.42 + Math.random() * 0.1),
        vx: Math.cos(a) * sp, vy: Math.sin(a) * sp * 0.6 - H * 0.02, life: 1, decay: 0.35 + Math.random() * 0.5,
        r: (0.6 + Math.random() * 1.6) * dpr, c: pal.cols[(Math.random() * 4) | 0] });
    }
  }
  function ambientSparks(dt) {
    if (Math.random() < dt * (1.2 + energy * 6) && sparks.length < 260)
      sparks.push({ x: Math.random() * W, y: HZ * (0.15 + Math.random() * 0.8), vx: (Math.random() - 0.5) * 6 * dpr,
        vy: -(4 + Math.random() * 10) * dpr, life: 1, decay: 0.15 + Math.random() * 0.2,
        r: (0.5 + Math.random()) * dpr, c: pal.cols[(Math.random() * 4) | 0] });
  }
  function drawSparks(dt) {
    wctx.globalCompositeOperation = "lighter";
    for (let i = sparks.length - 1; i >= 0; i--) {
      const p = sparks[i];
      p.x += p.vx * dt; p.y += p.vy * dt; p.vx *= Math.exp(-dt * 1.4); p.vy *= Math.exp(-dt * 1.4); p.vy -= 3 * dpr * dt;
      p.life -= p.decay * dt;
      if (p.life <= 0 || p.y < 0 || p.y > HZ) { sparks.splice(i, 1); continue; }
      wctx.globalAlpha = p.life * 0.9;
      wctx.fillStyle = p.c;
      wctx.beginPath(); wctx.arc(p.x, p.y, p.r * (0.6 + p.life), 0, TAU); wctx.fill();
    }
  }

  /* ── ribbons ── */
  let C = new Float32Array(0), K = new Float32Array(0), D = new Float32Array(0), X = new Float32Array(0);
  function bandOf(r) { return r.band === "bass" ? bass : r.band === "mid" ? mid : r.band === "high" ? high : energy; }

  function drawRibbon(r, t, ri) {
    const n = Math.ceil(W / (dens.step * dpr)) + 2;
    if (X.length !== n) { C = new Float32Array(n); K = new Float32Array(n); D = new Float32Array(n); X = new Float32Array(n); }
    const be = bandOf(r);
    const drive = 0.6 + be * 0.85 + beat * 0.5 + energy * 0.3;
    const thick = 1 + be * 0.9 + beat * 0.6;
    for (let i = 0; i < n; i++) {
      const xn = i / (n - 3) - 0.01;                       // a little past both edges
      const env = 0.35 + 0.65 * Math.sin(Math.PI * clamp01(xn));
      const sp = specAt(xn);
      X[i] = xn * W;
      const swell = Math.sin(xn * TAU * r.f1 + t * r.s1 + r.ph) * r.a1 + Math.sin(xn * TAU * r.f2 + t * r.s2 + r.ph * 1.7) * r.a2;
      C[i] = H * (r.y + swell * drive * env + r.dir * sp * 0.075 * env * Math.sin(xn * TAU * 1.5 + t * 0.6 + r.ph));
      const hw = H * r.w * (0.55 + 0.45 * Math.sin(xn * TAU * 1.3 + t * 0.37 + r.ph)) * thick * env * (0.8 + sp * 0.8);
      const th = xn * TAU * r.tw + t * r.ts + r.ph;
      K[i] = hw * Math.cos(th);
      D[i] = hw * Math.sin(th) * 0.35;
    }
    // colour runs along the ribbon and drifts slowly (period W, so the wrap of `shift` is seamless)
    const shift = (t * 0.03 + r.col * 0.25) % 1, x0 = -shift * W;
    const g = wctx.createLinearGradient(x0, 0, x0 + 2 * W, 0), cols = pal.cols;
    for (let k = 0; k <= 8; k++) g.addColorStop(k / 8, cols[(k + r.col) % 4]);
    wctx.strokeStyle = g;
    wctx.lineWidth = Math.max(0.7, 0.85 * dpr);
    const m = dens.strands, bright = (0.75 + energy * 0.9 + beat * 0.8) * (r.faint ? 0.45 : 1) * (22 / m) ** 0.6;
    for (let s = 0; s < m; s++) {
      const u = (s / (m - 1)) * 2 - 1, bow = 1 - u * u, edge = Math.abs(u);
      wctx.globalAlpha = Math.min(1, (0.04 + 0.2 * edge ** 4) * bright);
      wctx.beginPath();
      wctx.moveTo(X[0], C[0] + K[0] * u + D[0] * bow);
      for (let i = 1; i < n; i++) wctx.lineTo(X[i], C[i] + K[i] * u + D[i] * bow);
      wctx.stroke();
    }
  }

  /* ── frame ── */
  let last = performance.now(), t = Math.random() * 100;
  function frame(nowMs) {
    const dt = Math.min(0.05, (nowMs - last) / 1000); last = nowMs;
    const now = nowMs / 1000;
    updateAudio(dt, now);
    t += dt * (0.55 + energy * 1.3 + beat * 0.9);

    // wave layer
    wctx.globalCompositeOperation = "source-over";
    wctx.globalAlpha = 1;
    wctx.clearRect(0, 0, W, HZ);
    wctx.globalCompositeOperation = "lighter";
    for (let i = RIBBONS.length - 1; i >= 0; i--) drawRibbon(RIBBONS[i], t, i);
    ambientSparks(dt);
    drawSparks(dt);
    wctx.globalAlpha = 1;
    wctx.globalCompositeOperation = "source-over";

    // shrunk copies: glow and soft reflection
    hctx.clearRect(0, 0, half.width, half.height); hctx.drawImage(wave, 0, 0, half.width, half.height);
    qctx.clearRect(0, 0, quarter.width, quarter.height); qctx.drawImage(half, 0, 0, quarter.width, quarter.height);
    tctx.clearRect(0, 0, tiny.width, tiny.height); tctx.drawImage(quarter, 0, 0, tiny.width, tiny.height);

    // sky
    ctx.globalCompositeOperation = "source-over"; ctx.globalAlpha = 1;
    const sky = ctx.createLinearGradient(0, 0, 0, HZ);
    sky.addColorStop(0, pal.sky[2]); sky.addColorStop(0.6, pal.sky[1]); sky.addColorStop(1, pal.sky[0]);
    ctx.fillStyle = sky; ctx.fillRect(0, 0, W, HZ);
    const spotA = 0.14 + high * 0.22 + beat * 0.1;
    for (const sx of [0.16, 0.84]) {
      const rg = ctx.createRadialGradient(W * sx, -H * 0.05, 0, W * sx, -H * 0.05, H * 0.6);
      rg.addColorStop(0, `rgba(${pal.spot},${spotA})`); rg.addColorStop(1, `rgba(${pal.spot},0)`);
      ctx.fillStyle = rg; ctx.fillRect(0, 0, W, HZ);
    }
    const halo = ctx.createRadialGradient(W / 2, H * 0.47, 0, W / 2, H * 0.47, W * 0.55);
    halo.addColorStop(0, `rgba(${pal.spot},${0.05 + energy * 0.12 + beat * 0.1})`); halo.addColorStop(1, `rgba(${pal.spot},0)`);
    ctx.fillStyle = halo; ctx.fillRect(0, 0, W, HZ);

    // ribbons + glow
    ctx.globalCompositeOperation = "lighter";
    ctx.imageSmoothingEnabled = true; ctx.imageSmoothingQuality = "high";
    ctx.globalAlpha = 0.55 + beat * 0.3; ctx.drawImage(tiny, 0, 0, W, HZ);
    ctx.globalAlpha = 0.35; ctx.drawImage(quarter, 0, 0, W, HZ);
    ctx.globalAlpha = 1; ctx.drawImage(wave, 0, 0);

    // water
    ctx.globalCompositeOperation = "source-over"; ctx.globalAlpha = 1;
    const wg = ctx.createLinearGradient(0, HZ, 0, H);
    wg.addColorStop(0, pal.sky[0]); wg.addColorStop(0.12, pal.water); wg.addColorStop(1, "#000005");
    ctx.fillStyle = wg; ctx.fillRect(0, HZ, W, H - HZ);
    if (cfg.reflection) {
      ctx.globalCompositeOperation = "lighter";
      const depth = H - HZ, st = Math.max(2, Math.round(2 * dpr)), rip = 1 + beat * 1.6 + bass * 0.8;
      for (let y = HZ; y < H; y += st) {
        const d = (y - HZ) / depth, yy = (y - HZ) / dpr;
        let sy = HZ - (y - HZ) * 1.7 + Math.sin(yy * 0.09 - t * 2.1) * 5 * dpr * d * rip;
        if (sy < 0) break;
        sy = Math.min(sy, HZ - st);
        const rx = (Math.sin(yy * 0.05 - t * 2.4) * (2 + 16 * d) + Math.sin(yy * 0.17 + t * 3.3) * 4 * d) * dpr * rip;
        const a = 1.0 * (1 - d * 0.85) ** 1.6 * (0.62 + 0.38 * Math.sin(yy * 0.31 + t * 1.6 + Math.sin(yy * 0.07)));
        if (a <= 0.01) continue;
        ctx.globalAlpha = a;
        ctx.drawImage(half, 0, sy / 2, half.width, st / 2, rx, y, W, st);
        ctx.globalAlpha = a * 0.9;
        ctx.drawImage(tiny, 0, sy / 12, tiny.width, Math.max(0.5, st / 12), rx * 1.6, y, W, st);
      }
    }
    // horizon shimmer
    ctx.globalCompositeOperation = "lighter";
    const hl = ctx.createLinearGradient(0, 0, W, 0);
    hl.addColorStop(0, `rgba(${pal.spot},0)`); hl.addColorStop(0.5, `rgba(${pal.spot},${0.18 + energy * 0.4})`); hl.addColorStop(1, `rgba(${pal.spot},0)`);
    ctx.globalAlpha = 1; ctx.fillStyle = hl; ctx.fillRect(0, HZ - dpr, W, 2 * dpr);
    ctx.globalCompositeOperation = "source-over";
    // vignette
    const vg = ctx.createRadialGradient(W / 2, H * 0.5, Math.min(W, H) * 0.35, W / 2, H * 0.5, Math.max(W, H) * 0.75);
    vg.addColorStop(0, "rgba(0,0,8,0)"); vg.addColorStop(1, "rgba(0,0,8,0.55)");
    ctx.fillStyle = vg; ctx.fillRect(0, 0, W, H);

    requestAnimationFrame(frame);
  }

  /* ── settings ── */
  function applySettings(s) {
    cfg = Object.assign(cfg, s || {});
    pal = PALETTES[cfg.palette] || PALETTES.neon;
    const d = DENSITY[cfg.density] || DENSITY.high;
    if (d !== dens) { dens = d; resize(); }
    document.body.classList.toggle("no-lyrics", !cfg.lyrics);
    poke();
  }

  /* ── controls fade away while the music plays ── */
  const dock = document.getElementById("dock");
  let idleTimer = 0;
  function poke() {
    document.body.classList.remove("idle");
    clearTimeout(idleTimer);
    idleTimer = setTimeout(() => {
      if (cfg.autoHide && playing && !dock.matches(":hover")) document.body.classList.add("idle");
    }, 3200);
  }
  addEventListener("mousemove", poke);
  addEventListener("mousedown", poke);
  addEventListener("keydown", (e) => {
    poke();
    if (e.code === "Space" && !(e.target instanceof HTMLInputElement)) { e.preventDefault(); Pine.send("togglePlay"); }
  });
  scene.addEventListener("dblclick", () => Pine.send("togglePlay"));

  resize();
  requestAnimationFrame(frame);

  await Pine.ready;
  applySettings(Pine.settings);
  Pine.on("settings", (s) => applySettings(s));

  /* ── album art: ask for it once at start, then follow the artwork event ── */
  const artImg = document.getElementById("artImg");
  artImg.addEventListener("error", () => { artImg.hidden = true; });
  function showArt(url) {
    if (url) { if (artImg.getAttribute("src") !== url) artImg.src = url; artImg.hidden = false; }
    else { artImg.hidden = true; artImg.removeAttribute("src"); }
  }
  let artSeq = 0;
  async function refreshArt() {
    const my = ++artSeq;
    try { const url = await Pine.call("getArtwork"); if (my === artSeq) showArt(url); }
    catch (e) { console.warn("getArtwork:", e.message); }
  }
  let artEvents = 0;
  Pine.on("artwork", (a) => { artEvents++; artSeq++; showArt(a && a.url); });
  if (Pine.last.artwork && Pine.last.artwork.url) showArt(Pine.last.artwork.url); else refreshArt();

  const titleEl = document.getElementById("title"), artistEl = document.getElementById("artist");
  Pine.on("track", (tr) => {
    const has = tr && tr.index >= 0;
    titleEl.textContent = has ? tr.title || Pine.t("Untitled") : Pine.t("Not playing");
    artistEl.textContent = has ? [tr.artist, tr.album].filter(Boolean).join("  ·  ") : "";
    const seen = artEvents;                                               // no artwork event soon after a song change → ask
    setTimeout(() => { if (artEvents === seen) refreshArt(); }, 1200);
  });
  Pine.on("playback", (p) => { setPlaying(p.state === "playing"); poke(); });
  if (Pine.last.playback) setPlaying(Pine.last.playback.state === "playing");
})();
