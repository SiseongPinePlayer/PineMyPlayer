/* Neon Tide 3D — nine WebGL 2 scenes driven by the fine spectrum; a random scene, palette and seed per song.
 * Five are pure shaders; three are screensaver scenes with CC0 models from Poly Haven (models.js):
 * a boombox fleet, a rubber-duck parade on a neon sea and a bronze whale voyage; plus a windy pine forest (pine-model.js).
 * Each scene renders into its own mip-mapped texture (+ depth) at an adaptive resolution; a composite pass
 * crossfades the outgoing and incoming scene and adds bloom from the mip levels.
 */
(async () => {
  const SH = window.NT3D_SHADERS;
  const SCENES = [
    { key: "crystal", name: "Liquid Crystal", fs: SH.CRYSTAL },
    { key: "nebula",  name: "Particle Nebula", fs: SH.NEBULA_BG, points: true },
    { key: "tunnel",  name: "Spectrum Tunnel", fs: SH.TUNNEL },
    { key: "terrain", name: "Neon Terrain", fs: SH.TERRAIN },
    { key: "fractal", name: "Fractal", fs: SH.FRACTAL },
    { key: "boombox", name: "Boombox Fleet", fs: SH.BOOMBOX_BG, mesh: { model: "boombox", mode: 0, count: 26 } },
    { key: "ducks",   name: "Duck Parade", fs: SH.DUCK_BG, mesh: { model: "duck", mode: 1, count: 84 }, bgDepth: true },
    { key: "whale",   name: "Whale Voyage", fs: SH.WHALE_BG, mesh: { model: "whale", mode: 2, count: 3 } },
    { key: "pines",   name: "Pine Wind", fs: SH.PINE_BG, mesh: { model: "pine", mode: 3, count: 180 }, snow: true },
  ];
  const PALETTES = {
    neon:   ["#38d4ff", "#7a4bff", "#ff4fb0"],
    aurora: ["#4dffc3", "#25b6ff", "#a35cff"],
    sunset: ["#ffd36b", "#ff5f6d", "#9b4dff"],
    ice:    ["#e8f6ff", "#5fb8ff", "#6f6bff"],
    fire:   ["#ffe28a", "#ff7a2f", "#e0245e"],
    acid:   ["#c6ff4d", "#29e0c0", "#ff4fd8"],
    gold:   ["#fff0c0", "#ffb547", "#ff5e7e"],
  };
  // scale caps are in CSS pixels × this factor; particle counts per quality
  const QUALITY = { low: { cap: 0.6, points: 20000 }, medium: { cap: 0.85, points: 40000 }, high: { cap: 1.25, points: 70000 } };

  const canvas = document.getElementById("scene");
  const gl = canvas.getContext("webgl2", { antialias: false, alpha: false, depth: false, stencil: false, powerPreference: "high-performance" });
  await Pine.ready;
  if (!gl) { document.getElementById("nogl").hidden = false; console.error("WebGL 2 is not available"); return; }
  canvas.addEventListener("webglcontextlost", (e) => e.preventDefault());
  canvas.addEventListener("webglcontextrestored", () => location.reload());

  /* ── GL helpers ── */
  function shader(type, src, label) {
    const s = gl.createShader(type);
    gl.shaderSource(s, src); gl.compileShader(s);
    if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) console.error(`shader ${label}: ${gl.getShaderInfoLog(s)}`);
    return s;
  }
  function program(vs, fs, label, attribs = ["aPos"]) {
    const p = gl.createProgram();
    gl.attachShader(p, shader(gl.VERTEX_SHADER, vs, label + " vs"));
    gl.attachShader(p, shader(gl.FRAGMENT_SHADER, fs, label + " fs"));
    attribs.forEach((a, i) => gl.bindAttribLocation(p, i, a));
    gl.linkProgram(p);
    if (!gl.getProgramParameter(p, gl.LINK_STATUS)) console.error(`program ${label}: ${gl.getProgramInfoLog(p)}`);
    const loc = {};
    const n = gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS);
    for (let i = 0; i < n; i++) { const u = gl.getActiveUniform(p, i); loc[u.name] = gl.getUniformLocation(p, u.name); }
    return { p, loc };
  }

  const quadVAO = gl.createVertexArray();
  gl.bindVertexArray(quadVAO);
  const qb = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, qb);
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
  gl.enableVertexAttribArray(0);
  gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
  const pointVAO = gl.createVertexArray();

  for (const s of SCENES) {
    s.prog = program(SH.QUAD_VS, s.fs, s.key);
    if (s.points) s.pprog = program(SH.NEBULA_VS, SH.NEBULA_FS, "nebula points");
  }
  const comp = program(SH.QUAD_VS, SH.COMPOSITE, "composite");
  const meshProg = program(SH.MESH_VS, SH.MESH_FS, "mesh", ["aPos", "aNor", "aUv"]);
  const snowProg = program(SH.SNOW_VS, SH.SNOW_FS, "snow", []);

  /* ── CC0 models: geometry now, textures as they decode ── */
  const MODELS = {};
  for (const [key, m] of Object.entries({ ...(window.NT3D_MODELS || {}), ...(window.NT3D_PINE || {}) })) {
    const bin = Uint8Array.from(atob(m.bin), (c) => c.charCodeAt(0)).buffer;
    const prims = m.prims.map((pr) => {
      const vao = gl.createVertexArray(); gl.bindVertexArray(vao);
      const attr = (loc, a, n) => {
        if (!a) { gl.disableVertexAttribArray(loc); gl.vertexAttrib2f(loc, 0, 0); return; }   // e.g. no UVs
        const b = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, b);
        gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(bin, a.offset, a.count * n), gl.STATIC_DRAW);
        gl.enableVertexAttribArray(loc); gl.vertexAttribPointer(loc, n, gl.FLOAT, false, 0, 0);
      };
      attr(0, pr.pos, 3); attr(1, pr.nor, 3); attr(2, pr.uv, 2);
      const ib = gl.createBuffer(); gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, ib);
      const big = pr.idx.type === 5125;                // pack_models.py writes uint32 above 65535 vertices
      gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, big ? new Uint32Array(bin, pr.idx.offset, pr.idx.count)
                                                 : new Uint16Array(bin, pr.idx.offset, pr.idx.count), gl.STATIC_DRAW);
      gl.bindVertexArray(null);
      return { vao, count: pr.idx.count, type: big ? gl.UNSIGNED_INT : gl.UNSIGNED_SHORT, tex: pr.tex ?? 0,
               color: pr.color || [1, 1, 1, 1], speaker: /speaker/.test(pr.name) ? 1 : 0 };
    });
    const textures = m.textures.map((url) => {
      const t = gl.createTexture();
      gl.bindTexture(gl.TEXTURE_2D, t);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array([160, 160, 160, 255]));
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
      const img = new Image();
      img.onload = () => {
        gl.bindTexture(gl.TEXTURE_2D, t);
        gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, img);
        gl.generateMipmap(gl.TEXTURE_2D);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
      };
      img.onerror = () => console.error(`texture of ${key} failed to load`);
      img.src = url;
      return t;
    });
    MODELS[key] = { prims, textures, center: m.center, fit: m.fit, clipY: m.clipY };
  }

  /* ── tiny matrix kit (column-major) for the model scenes ── */
  function perspective(fovy, aspect, n, f) {
    const t = 1 / Math.tan(fovy / 2), nf = 1 / (n - f);
    return new Float32Array([t / aspect, 0, 0, 0, 0, t, 0, 0, 0, 0, (f + n) * nf, -1, 0, 0, 2 * f * n * nf, 0]);
  }
  function lookAt(e, c) {
    let zx = e[0] - c[0], zy = e[1] - c[1], zz = e[2] - c[2]; let l = Math.hypot(zx, zy, zz); zx /= l; zy /= l; zz /= l;
    let xx = zz, xy = 0, xz = -zx; l = Math.hypot(xx, xy, xz); xx /= l; xy /= l; xz /= l;
    const yx = zy * xz - zz * xy, yy = zz * xx - zx * xz, yz = zx * xy - zy * xx;
    return new Float32Array([xx, yx, zx, 0, xy, yy, zy, 0, xz, yz, zz, 0,
      -(xx * e[0] + xy * e[1] + xz * e[2]), -(yx * e[0] + yy * e[1] + yz * e[2]), -(zx * e[0] + zy * e[1] + zz * e[2]), 1]);
  }
  function mul(a, b) {
    const o = new Float32Array(16);
    for (let c = 0; c < 4; c++) for (let r = 0; r < 4; r++) { let x = 0; for (let k = 0; k < 4; k++) x += a[k * 4 + r] * b[c * 4 + k]; o[c * 4 + r] = x; }
    return o;
  }
  function invert(a) {
    const o = new Float32Array(16);
    const b00 = a[0] * a[5] - a[1] * a[4], b01 = a[0] * a[6] - a[2] * a[4], b02 = a[0] * a[7] - a[3] * a[4];
    const b03 = a[1] * a[6] - a[2] * a[5], b04 = a[1] * a[7] - a[3] * a[5], b05 = a[2] * a[7] - a[3] * a[6];
    const b06 = a[8] * a[13] - a[9] * a[12], b07 = a[8] * a[14] - a[10] * a[12], b08 = a[8] * a[15] - a[11] * a[12];
    const b09 = a[9] * a[14] - a[10] * a[13], b10 = a[9] * a[15] - a[11] * a[13], b11 = a[10] * a[15] - a[11] * a[14];
    const d = 1 / (b00 * b11 - b01 * b10 + b02 * b09 + b03 * b08 - b04 * b07 + b05 * b06);
    o[0] = (a[5] * b11 - a[6] * b10 + a[7] * b09) * d; o[1] = (a[2] * b10 - a[1] * b11 - a[3] * b09) * d;
    o[2] = (a[13] * b05 - a[14] * b04 + a[15] * b03) * d; o[3] = (a[10] * b04 - a[9] * b05 - a[11] * b03) * d;
    o[4] = (a[6] * b08 - a[4] * b11 - a[7] * b07) * d; o[5] = (a[0] * b11 - a[2] * b08 + a[3] * b07) * d;
    o[6] = (a[14] * b02 - a[12] * b05 - a[15] * b01) * d; o[7] = (a[8] * b05 - a[10] * b02 + a[11] * b01) * d;
    o[8] = (a[4] * b10 - a[5] * b08 + a[7] * b06) * d; o[9] = (a[1] * b08 - a[0] * b10 - a[3] * b06) * d;
    o[10] = (a[12] * b04 - a[13] * b02 + a[15] * b00) * d; o[11] = (a[9] * b02 - a[8] * b04 - a[11] * b00) * d;
    o[12] = (a[5] * b07 - a[4] * b09 - a[6] * b06) * d; o[13] = (a[0] * b09 - a[1] * b07 + a[2] * b06) * d;
    o[14] = (a[13] * b01 - a[12] * b03 - a[14] * b00) * d; o[15] = (a[8] * b03 - a[9] * b01 + a[10] * b00) * d;
    return o;
  }
  // each model scene has its own camera; the background pass uses the same one
  function sceneCamera(mode, t, w, h) {
    let cam, look, fov;
    if (mode === 0) { cam = [Math.sin(t * 0.1) * 0.5, Math.cos(t * 0.13) * 0.3, 2.5]; look = [0, 0, -10]; fov = 0.95; }
    else if (mode === 1) { cam = [Math.sin(t * 0.07) * 1.0, 2.1 + bass * 0.15, 3.6]; look = [0, 0.1, -6]; fov = 0.8; }
    else if (mode === 2) { const a = t * 0.05; cam = [Math.sin(a) * 7.5, 1.2 + Math.sin(t * 0.1) * 0.8, Math.cos(a) * 7.5]; look = [0, 0.3, 0]; fov = 0.75; }
    else { cam = [Math.sin(t * 0.04) * 1.2, 1.45 + Math.sin(t * 0.09) * 0.1, 3.5]; look = [Math.sin(t * 0.03) * 0.8, 1.9, -12]; fov = 0.85; }
    const vp = mul(perspective(fov, w / h, 0.05, 80), lookAt(cam, look));
    return { vp, inv: invert(vp), cam };
  }

  const specTex = gl.createTexture();
  gl.bindTexture(gl.TEXTURE_2D, specTex);
  gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1);
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.R8, 64, 1, 0, gl.RED, gl.UNSIGNED_BYTE, new Uint8Array(64));
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  const specBytes = new Uint8Array(64);

  function makeTarget(w, h) {
    const tex = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, tex);
    gl.texStorage2D(gl.TEXTURE_2D, 1 + Math.floor(Math.log2(Math.max(w, h))), gl.RGBA8, w, h);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    const depth = gl.createRenderbuffer();
    gl.bindRenderbuffer(gl.RENDERBUFFER, depth);
    gl.renderbufferStorage(gl.RENDERBUFFER, gl.DEPTH_COMPONENT24, w, h);
    const fb = gl.createFramebuffer();
    gl.bindFramebuffer(gl.FRAMEBUFFER, fb);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, tex, 0);
    gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.RENDERBUFFER, depth);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    return { tex, depth, fb, w, h };
  }
  function freeTarget(t) { if (t) { gl.deleteTexture(t.tex); gl.deleteRenderbuffer(t.depth); gl.deleteFramebuffer(t.fb); } }

  /* ── size: canvas at device pixels, scenes at an adaptive scale of CSS pixels ── */
  let cfg = { scene: "random", change: "song", palette: "random", sensitivity: 100, quality: "high", lyrics: true, autoHide: true, crt: "off" };
  let quality = QUALITY.high, scale = 1, targets = [null, null], cssW = 0, cssH = 0;
  function rebuildTargets() {
    const w = Math.max(16, Math.round(cssW * scale)), h = Math.max(16, Math.round(cssH * scale));
    if (targets[0] && targets[0].w === w && targets[0].h === h) return;
    freeTarget(targets[0]); freeTarget(targets[1]);
    targets = [makeTarget(w, h), makeTarget(w, h)];
  }
  function resize() {
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    cssW = innerWidth; cssH = innerHeight;
    canvas.width = Math.round(cssW * dpr); canvas.height = Math.round(cssH * dpr);
    scale = Math.min(scale, quality.cap * dpr);
    rebuildTargets();
  }
  addEventListener("resize", resize);

  /* ── audio (same analysis as Neon Tide) ── */
  const NB = 59, target = new Float32Array(NB), S = new Float32Array(NB);
  let playing = false, specOff = null, rawBass = 0;
  let bass = 0, mid = 0, high = 0, energy = 0, beat = 0, bassAvg = 0.2, lastBeat = 0;
  const clamp01 = (v) => (v < 0 ? 0 : v > 1 ? 1 : v);
  function onSpectrum(s) {
    let src, floor;
    if (s.fine && s.fine.bands) { src = s.fine.bands; floor = s.fine.floor || -80; } else { src = s.bands; floor = -60; }
    if (!src || !src.length) return;
    const gain = cfg.sensitivity / 100;
    for (let k = 0; k < NB; k++) {
      const p = (k / (NB - 1)) * (src.length - 1), i = Math.floor(p), f = p - i;
      const v = src[i] * (1 - f) + (src[Math.min(i + 1, src.length - 1)] ?? 0) * f;
      target[k] = clamp01((((floor * (1 - v)) + 52) / 44) * gain);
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
    for (let k = 0; k < NB; k++) { const d = target[k] - S[k]; S[k] += d * (d > 0 ? up : down); specBytes[k] = S[k] * 255; }
    bass = avg(0, 15); mid = avg(15, 40); high = avg(40, NB);
    energy = bass * 0.45 + mid * 0.35 + high * 0.2;
    bassAvg += (rawBass - bassAvg) * (1 - Math.exp(-dt * 1.6));
    if (playing && rawBass > 0.28 && rawBass > bassAvg * 1.22 + 0.05 && now - lastBeat > 0.24) {
      lastBeat = now; beat = Math.min(1, beat + 0.9 * (0.5 + rawBass));
    }
    beat *= Math.exp(-dt * 4.2);
  }

  /* ── scenes ── */
  const hex = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16) / 255);
  const pick = (arr) => arr[Math.floor(Math.random() * arr.length)];
  let cur = null, next = null, fade = 0;            // instances: { scene, seed, cols }
  function instance(avoidKey) {
    let scene;
    const fixed = chosen !== "random" && SCENES.find((s) => s.key === chosen);   // a stored scene that no longer exists → random
    if (fixed) scene = fixed;
    else { const pool = SCENES.filter((s) => s.key !== avoidKey); scene = pick(pool); }
    let names = Object.keys(PALETTES);
    const pname = cfg.palette !== "random" && PALETTES[cfg.palette] ? cfg.palette : pick(names);
    let cols = PALETTES[pname].map(hex);
    if (Math.random() < 0.5) cols = [cols[0], cols[2], cols[1]];
    return { scene, cols, seed: [Math.random(), Math.random(), Math.random(), Math.random()] };
  }
  /* ── scene picker (top right): Random or one scene; remembered in this window ── */
  let chosen = "random";
  try { chosen = localStorage.getItem("nt3d.scene") || "random"; } catch (e) {}
  const pickBox = document.getElementById("scenePick"), sceneBtn = document.getElementById("sceneBtn");
  const sceneMenu = document.getElementById("sceneMenu"), label = document.getElementById("sceneName");
  const modeEl = document.getElementById("sceneMode");
  const DICE = '<svg viewBox="0 0 24 24" width="15" height="15"><path fill="currentColor" d="M5 3h14a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2zm2.5 3a1.5 1.5 0 1 0 0 3 1.5 1.5 0 0 0 0-3zm9 0a1.5 1.5 0 1 0 0 3 1.5 1.5 0 0 0 0-3zM12 10.5a1.5 1.5 0 1 0 0 3 1.5 1.5 0 0 0 0-3zM7.5 15a1.5 1.5 0 1 0 0 3 1.5 1.5 0 0 0 0-3zm9 0a1.5 1.5 0 1 0 0 3 1.5 1.5 0 0 0 0-3z"/></svg>';
  function buildMenu() {
    sceneMenu.textContent = "";
    for (const it of [{ key: "random", name: "Random" }, ...SCENES]) {
      const li = document.createElement("li");
      li.setAttribute("role", "menuitemradio");
      li.setAttribute("aria-checked", String(it.key === chosen));
      li.tabIndex = -1;
      li.dataset.key = it.key;
      li.textContent = Pine.t(it.name);
      if (it.key === "random") li.classList.add("random");
      li.addEventListener("click", () => { choose(it.key); setMenu(false); });
      sceneMenu.appendChild(li);
    }
  }
  function setMenu(open) {
    sceneMenu.hidden = !open;
    sceneBtn.setAttribute("aria-expanded", String(open));
    pickBox.classList.toggle("open", open);
    if (open) { buildMenu(); (sceneMenu.querySelector('[aria-checked="true"]') || sceneMenu.firstChild).focus(); }
  }
  function choose(key) {
    chosen = key;
    try { localStorage.setItem("nt3d.scene", key); } catch (e) {}
    changeScene();
  }
  sceneBtn.addEventListener("click", () => setMenu(sceneMenu.hidden));
  document.addEventListener("mousedown", (e) => { if (!sceneMenu.hidden && !pickBox.contains(e.target)) setMenu(false); });
  sceneMenu.addEventListener("keydown", (e) => {
    const items = [...sceneMenu.children], i = items.indexOf(document.activeElement);
    if (e.key === "ArrowDown") { e.preventDefault(); items[(i + 1) % items.length].focus(); }
    else if (e.key === "ArrowUp") { e.preventDefault(); items[(i - 1 + items.length) % items.length].focus(); }
    else if (e.key === "Enter" || e.key === " ") { e.preventDefault(); e.stopPropagation(); document.activeElement.click(); }
    else if (e.key === "Escape") { setMenu(false); sceneBtn.focus(); }
  });
  let labelTimer = 0;
  function showLabel(name) {
    label.textContent = Pine.t(name);
    modeEl.innerHTML = chosen === "random" ? DICE : "";
    modeEl.hidden = chosen !== "random";
    pickBox.classList.add("show");                     // stays visible a moment even when the controls are hidden
    clearTimeout(labelTimer);
    labelTimer = setTimeout(() => pickBox.classList.remove("show"), 2600);
  }
  let lastChange = performance.now() / 1000;
  function changeScene() {
    if (next) { cur = next; next = null; targets.reverse(); }     // finish a running transition first
    next = instance(cur && cur.scene.key);
    fade = 0;
    lastChange = performance.now() / 1000;
    showLabel(next.scene.name);
  }

  function setCommon(prog, inst, t) {
    const L = prog.loc;
    gl.useProgram(prog.p);
    gl.uniform2f(L.uRes, t.w, t.h);
    gl.uniform1f(L.uTime, mtime + inst.seed[3] * 50);
    gl.uniform1f(L.uBass, bass); gl.uniform1f(L.uMid, mid); gl.uniform1f(L.uHigh, high);
    gl.uniform1f(L.uEnergy, energy); gl.uniform1f(L.uBeat, beat);
    gl.uniform4fv(L.uSeed, inst.seed);
    gl.uniform3fv(L.uC0, inst.cols[0]); gl.uniform3fv(L.uC1, inst.cols[1]); gl.uniform3fv(L.uC2, inst.cols[2]);
    if (L.uSpec) gl.uniform1i(L.uSpec, 0);
    if (L.uPx) gl.uniform1f(L.uPx, t.h * 0.018);
    if (camInfo) {
      if (L.uVP) gl.uniformMatrix4fv(L.uVP, false, camInfo.vp);
      if (L.uInvVP) gl.uniformMatrix4fv(L.uInvVP, false, camInfo.inv);
      if (L.uCam) gl.uniform3fv(L.uCam, camInfo.cam);
    }
  }
  let camInfo = null;
  function render(inst, t) {
    gl.bindFramebuffer(gl.FRAMEBUFFER, t.fb);
    gl.viewport(0, 0, t.w, t.h);
    gl.disable(gl.BLEND);
    const mesh = inst.scene.mesh, model = mesh && MODELS[mesh.model];
    camInfo = mesh ? sceneCamera(mesh.mode, mtime + inst.seed[3] * 50, t.w, t.h) : null;
    if (mesh) {
      gl.clear(gl.DEPTH_BUFFER_BIT);
      gl.enable(gl.DEPTH_TEST); gl.depthFunc(gl.ALWAYS); gl.depthMask(!!inst.scene.bgDepth);
    }
    setCommon(inst.scene.prog, inst, t);
    gl.bindVertexArray(quadVAO);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    if (model) {
      gl.depthFunc(gl.LESS); gl.depthMask(true);
      setCommon(meshProg, inst, t);
      const L = meshProg.loc;
      gl.uniform1i(L.uMode, mesh.mode);
      gl.uniform3fv(L.uCenter, model.center); gl.uniform1f(L.uFit, model.fit); gl.uniform1f(L.uClipY, model.clipY);
      gl.uniform1i(L.uTex, 3);
      for (const pr of model.prims) {
        const tex = pr.tex >= 0 ? model.textures[pr.tex] : null;
        gl.activeTexture(gl.TEXTURE3); gl.bindTexture(gl.TEXTURE_2D, tex); gl.activeTexture(gl.TEXTURE0);
        gl.uniform1i(L.uHasTex, tex ? 1 : 0); gl.uniform4fv(L.uColor, pr.color);
        gl.uniform1f(L.uSpeaker, pr.speaker);
        gl.bindVertexArray(pr.vao);
        gl.drawElementsInstanced(gl.TRIANGLES, pr.count, pr.type, 0, mesh.count);
      }
    }
    if (inst.scene.snow) {                            // snowflakes: hidden behind trees, glowing additively
      gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE); gl.depthMask(false);
      setCommon(snowProg, inst, t);
      gl.bindVertexArray(pointVAO);
      gl.drawArrays(gl.POINTS, 0, Math.round(quality.points / 6));
      gl.disable(gl.BLEND); gl.depthMask(true);
    }
    if (mesh) { gl.disable(gl.DEPTH_TEST); gl.depthMask(true); }
    if (inst.scene.points) {
      gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE);
      setCommon(inst.scene.pprog, inst, t);
      gl.bindVertexArray(pointVAO);
      gl.drawArrays(gl.POINTS, 0, quality.points);
      gl.disable(gl.BLEND);
    }
    gl.bindTexture(gl.TEXTURE_2D, t.tex);
    gl.generateMipmap(gl.TEXTURE_2D);
  }

  /* ── frame ── */
  let last = performance.now(), mtime = Math.random() * 100, ema = 1 / 60, lastAdapt = 0;
  function frame(nowMs) {
    const dt = Math.min(0.1, (nowMs - last) / 1000); last = nowMs;
    const now = nowMs / 1000;
    ema += (dt - ema) * 0.05;
    if (now - lastAdapt > 2) {                       // keep ~60 fps: lower or raise the render scale
      lastAdapt = now;
      const capS = quality.cap * Math.min(2, window.devicePixelRatio || 1);
      let ns = scale;
      if (ema > 1 / 45) ns = Math.max(0.35, scale * 0.85);
      else if (ema < 1 / 57 && scale < capS) ns = Math.min(capS, scale * 1.08);
      if (Math.abs(ns - scale) > 0.01) { scale = ns; rebuildTargets(); }
    }
    updateAudio(Math.min(dt, 0.05), now);
    mtime += Math.min(dt, 0.05) * (0.5 + energy * 1.2 + beat * 0.8);

    const per = cfg.change === "song" ? 0 : Number(cfg.change);
    if (per > 0 && playing && now - lastChange > per) changeScene();

    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, specTex);
    gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, 64, 1, gl.RED, gl.UNSIGNED_BYTE, specBytes);

    render(cur, targets[0]);
    if (next) {
      gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, specTex);
      render(next, targets[1]);
      fade = Math.min(1, fade + dt / 1.8);
    }

    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    gl.viewport(0, 0, canvas.width, canvas.height);
    gl.useProgram(comp.p);
    gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, targets[0].tex);
    gl.activeTexture(gl.TEXTURE2); gl.bindTexture(gl.TEXTURE_2D, (next ? targets[1] : targets[0]).tex);
    gl.uniform1i(comp.loc.uA, 1); gl.uniform1i(comp.loc.uB, 2);
    const f = next ? fade * fade * (3 - 2 * fade) : 0;
    gl.uniform1f(comp.loc.uMix, f);
    gl.uniform1f(comp.loc.uBeat, beat); gl.uniform1f(comp.loc.uTime, now % 100);
    gl.uniform2f(comp.loc.uRes, canvas.width, canvas.height);
    const grille = (inst) => (!inst ? 0 : cfg.crt === "all" ? 1 : 0);
    gl.uniform1f(comp.loc.uGrille, grille(cur) * (1 - f) + grille(next) * f);    // fades with the scene crossfade
    gl.uniform1f(comp.loc.uPitch, 3 * Math.min(2, window.devicePixelRatio || 1));
    gl.bindVertexArray(quadVAO);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    gl.activeTexture(gl.TEXTURE0);

    if (next && fade >= 1) { cur = next; next = null; targets.reverse(); }
    requestAnimationFrame(frame);
  }

  /* ── settings ── */
  function applySettings(s) {
    const prev = { ...cfg };
    cfg = Object.assign(cfg, s || {});
    quality = QUALITY[cfg.quality] || QUALITY.high;
    if (prev.quality !== cfg.quality) { scale = quality.cap * Math.min(2, devicePixelRatio || 1); resize(); }
    document.body.classList.toggle("no-lyrics", !cfg.lyrics);
    if (cur && prev.scene !== cfg.scene) { choose(cfg.scene); return poke(); }
    if (cur && prev.palette !== cfg.palette) changeScene();
    poke();
  }

  /* ── controls fade away while the music plays ── */
  const dock = document.getElementById("dock");
  let idleTimer = 0;
  function poke() {
    document.body.classList.remove("idle");
    clearTimeout(idleTimer);
    idleTimer = setTimeout(() => {
      if (cfg.autoHide && playing && !dock.matches(":hover") && sceneMenu.hidden) document.body.classList.add("idle");
    }, 3200);
  }
  addEventListener("mousemove", poke);
  addEventListener("mousedown", poke);
  addEventListener("keydown", (e) => {
    poke();
    if (e.target instanceof HTMLInputElement) return;
    if (!sceneMenu.hidden) return;
    if (e.code === "Space") { e.preventDefault(); Pine.send("togglePlay"); }
    if (e.key === "n" || e.key === "N") changeScene();
  });
  canvas.addEventListener("dblclick", () => Pine.send("togglePlay"));
  document.getElementById("nextScene").addEventListener("click", () => changeScene());

  cfg = Object.assign(cfg, Pine.settings || {});
  if (cfg.scene !== "random" && !localStorage.getItem("nt3d.scene")) chosen = cfg.scene;
  quality = QUALITY[cfg.quality] || QUALITY.high;
  scale = quality.cap * Math.min(2, window.devicePixelRatio || 1);
  resize();
  cur = instance(null);
  showLabel(cur.scene.name);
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
  let songKey = null;
  Pine.on("track", (tr) => {
    const has = tr && tr.index >= 0;
    titleEl.textContent = has ? tr.title || Pine.t("Untitled") : Pine.t("Not playing");
    artistEl.textContent = has ? [tr.artist, tr.album].filter(Boolean).join("  ·  ") : "";
    const seen = artEvents;                                               // no artwork event soon after a song change → ask
    setTimeout(() => { if (artEvents === seen) refreshArt(); }, 1200);
    const key = has ? `${tr.index}|${tr.subtrack || 0}|${tr.title}|${tr.artist}` : null;
    if (key && songKey !== null && key !== songKey) changeScene();      // new song → new random scene
    if (key) songKey = key;
  });
  Pine.on("playback", (p) => { setPlaying(p.state === "playing"); poke(); });
  if (Pine.last.playback) setPlaying(Pine.last.playback.state === "playing");
  requestAnimationFrame(frame);
})();
