/* Christmas Card — 카드 그리기와 Pine 연결 */
(() => {
  "use strict";

  const W = 1280, H = 800, CW = 1248, CH = 768;
  const $ = (id) => document.getElementById(id);
  const NS = $("sky").namespaceURI;
  const stage = $("stage");

  let scale = 1;
  function fit() {
    scale = Math.min(innerWidth / W, innerHeight / H);
    stage.style.transform = `translate(${-W / 2 * scale}px, ${-H / 2 * scale}px) scale(${scale})`;
  }
  addEventListener("resize", fit);
  fit();

  function el(tag, attrs, parent) {
    const n = document.createElementNS(NS, tag);
    for (const k in attrs) n.setAttribute(k, attrs[k]);
    if (parent) parent.appendChild(n);
    return n;
  }
  function rng(seed) {
    return () => {
      seed |= 0; seed = (seed + 0x6D2B79F5) | 0;
      let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }
  const f1 = (v) => v.toFixed(1);

  /* ── 손그림 선 ── */
  function wob(r, x1, y1, x2, y2, amp = 1.6) {
    const len = Math.hypot(x2 - x1, y2 - y1) || 1;
    const a = amp * Math.min(1.4, .5 + len / 260);
    const nx = -(y2 - y1) / len, ny = (x2 - x1) / len;
    const o = () => (r() * 2 - 1) * a, e = () => (r() * 2 - 1) * 1.1;
    return `M${f1(x1 + e())} ${f1(y1 + e())} C${f1(x1 + (x2 - x1) * .33 + nx * o())} ${f1(y1 + (y2 - y1) * .33 + ny * o())} ` +
      `${f1(x1 + (x2 - x1) * .66 + nx * o())} ${f1(y1 + (y2 - y1) * .66 + ny * o())} ${f1(x2 + e())} ${f1(y2 + e())} `;
  }
  function sketchPoly(r, pts, closed, passes = 2, amp) {
    let d = "";
    for (let p = 0; p < passes; p++) {
      const n = closed ? pts.length : pts.length - 1;
      for (let i = 0; i < n; i++) {
        const a = pts[i], b = pts[(i + 1) % pts.length];
        d += wob(r, a[0], a[1], b[0], b[1], amp);
      }
    }
    return d;
  }
  function sketchRect(r, x, y, w, h) {
    let d = "";
    for (let p = 0; p < 2; p++) {
      const o = 3 + r() * 3;
      d += wob(r, x - o, y, x + w + o * .6, y) + wob(r, x + w, y - o * .5, x + w, y + h + o) +
           wob(r, x + w + o * .4, y + h, x - o, y + h) + wob(r, x, y + h + o * .6, x, y - o);
    }
    return d;
  }
  function sketchCircle(r, cx, cy, rad, turns = 1.12) {
    let d = "";
    for (let p = 0; p < 2; p++) {
      const start = r() * Math.PI * 2, steps = 22;
      for (let i = 0; i <= steps * turns; i++) {
        const a = start + (i / steps) * Math.PI * 2, rr = rad * (1 + (r() * 2 - 1) * .045) + p * .8;
        d += `${i ? "L" : "M"}${f1(cx + Math.cos(a) * rr)} ${f1(cy + Math.sin(a) * rr)} `;
      }
    }
    return d;
  }

  /* ── 하늘의 별 · 눈송이 장식(고정) ── */
  function star5(cx, cy, R1, R2, rot = -Math.PI / 2) {
    let d = "";
    for (let i = 0; i < 10; i++) {
      const a = rot + (i * Math.PI) / 5, rr = i % 2 ? R2 : R1;
      d += `${i ? "L" : "M"}${f1(cx + Math.cos(a) * rr)} ${f1(cy + Math.sin(a) * rr)} `;
    }
    return d + "Z";
  }
  function flakePath(cx, cy, R) {
    let d = "";
    for (let i = 0; i < 6; i++) {
      const a = (i * Math.PI) / 3, ex = cx + Math.cos(a) * R, ey = cy + Math.sin(a) * R;
      d += `M${f1(cx)} ${f1(cy)} L${f1(ex)} ${f1(ey)} `;
      for (const t of [.45, .7]) {
        const bx = cx + Math.cos(a) * R * t, by = cy + Math.sin(a) * R * t, l = R * (t === .45 ? .3 : .22);
        for (const s of [-1, 1]) d += `M${f1(bx)} ${f1(by)} L${f1(bx + Math.cos(a + s * .7) * l)} ${f1(by + Math.sin(a + s * .7) * l)} `;
      }
    }
    return d;
  }
  (function sky() {
    const g = $("sky"), r = rng(77);
    const spots = [[600, 60], [640, 300], [450, 270], [1230, 30], [20, 300], [560, 520], [645, 610], [40, 560], [1225, 620], [300, 290]];
    spots.forEach(([x, y], i) => {
      if (i % 3 === 1) el("path", { d: flakePath(x, y, 9 + r() * 8), stroke: "#fff", "stroke-width": 1.4, "stroke-linecap": "round", fill: "none", opacity: .75 }, g);
      else el("path", { d: star5(x, y, 7 + r() * 6, 3.2 + r() * 2, -Math.PI / 2 + r()), fill: "#fff", opacity: .85 }, g);
    });
  })();

  /* ── 트리 · 눈 언덕 ── */
  const PALETTES = {
    sage: { trees: ["#2f5558", "#c8665a", "#f4f6f2", "#2f5558", "#c8665a", "#3d6669"], dots: false, ground: "#fbfcfb", hill: "#e3ecea" },
    evergreen: { trees: ["#24563f", "#f4f6f2", "#2f6e52", "#1f4c37", "#f4f6f2", "#2f6e52"], dots: true, ground: "#fbfcfb", hill: "#dfeae6" },
  };
  const groundY = (x) => 694 + Math.sin(x / 140) * 12 + Math.sin(x / 57 + 1) * 5;
  function treePath(x, base, h, r) {
    const tiers = 3 + (r() < .5 ? 1 : 0), w = h * (.36 + r() * .08);
    let d = "";
    for (let i = 0; i < tiers; i++) {
      const t0 = i / tiers, t1 = (i + 1) / tiers;
      const yTop = base - h + h * t0 * .82, yBot = base - h + h * (t0 * .82 + .34 + t1 * .1);
      const half = w * (.42 + t1 * .58);
      d += `M${f1(x)} ${f1(yTop)} L${f1(x + half)} ${f1(yBot)} Q${f1(x + half * .5)} ${f1(yBot - 5)} ${f1(x)} ${f1(yBot - 2)} Q${f1(x - half * .5)} ${f1(yBot - 5)} ${f1(x - half)} ${f1(yBot)} Z `;
    }
    return { d, trunk: [x - h * .035, base - h * .1, h * .07, h * .14] };
  }
  function drawTrees(name) {
    const P = PALETTES[name] || PALETTES.sage;
    const g = $("trees");
    g.textContent = "";
    const defs = el("defs", {}, g);
    const pat = el("pattern", { id: "dots", width: 7, height: 7, patternUnits: "userSpaceOnUse" }, defs);
    el("circle", { cx: 2, cy: 2, r: .9, fill: "rgba(255,255,255,.35)" }, pat);
    el("circle", { cx: 5.5, cy: 5.5, r: .7, fill: "rgba(0,0,0,.18)" }, pat);
    const r = rng(1225);
    // 뒤 언덕
    let hd = `M0 ${f1(groundY(0) - 18)}`;
    for (let x = 0; x <= CW; x += 24) hd += ` L${x} ${f1(groundY(x + 200) - 18)}`;
    el("path", { d: hd + ` L${CW} ${CH} L0 ${CH} Z`, fill: P.hill }, g);
    // 트리 두 줄
    for (const row of [0, 1]) {
      let x = row ? -10 : 20;
      while (x < CW + 30) {
        const inRight = x > 650 && x < 1215, inNow = x > 60 && x < 650;
        let h = row ? 80 + r() * 70 : 70 + r() * 60;
        if (!inRight && !inNow) h += 60 + r() * 50;
        if (inRight) h = Math.min(h, groundY(x) - 600);
        if (inNow && row) h = Math.min(h, 150);
        const base = groundY(x) + (row ? 14 : -6);
        const color = P.trees[Math.floor(r() * P.trees.length)];
        const tp = treePath(x, base, h, r);
        const grp = el("g", { opacity: row ? 1 : .8 }, g);
        el("rect", { x: f1(tp.trunk[0]), y: f1(tp.trunk[1]), width: f1(tp.trunk[2]), height: f1(tp.trunk[3]), fill: row ? "#3a3030" : "#4a4040" }, grp);
        el("path", { d: tp.d, fill: color }, grp);
        if (P.dots && color !== "#f4f6f2") el("path", { d: tp.d, fill: "url(#dots)" }, grp);
        x += (row ? 44 : 52) + r() * 38;
      }
    }
    // 앞 눈 언덕
    let gd = `M0 ${f1(groundY(0))}`;
    for (let x = 0; x <= CW; x += 16) gd += ` L${x} ${f1(groundY(x))}`;
    el("path", { d: gd + ` L${CW} ${CH} L0 ${CH} Z`, fill: P.ground }, g);
    // 언덕 위 반짝이
    for (let i = 0; i < 40; i++) {
      const x = r() * CW, y = groundY(x) + 6 + r() * 60;
      el("circle", { cx: f1(x), cy: f1(y), r: f1(.8 + r() * 1.4), fill: "#d6e4e2" }, g);
    }
  }

  /* ── 내리는 눈 ── */
  const snow = $("snow"), sctx = snow.getContext("2d");
  const SK = Math.min(2, Math.max(1, (devicePixelRatio || 1)));
  snow.width = CW * SK; snow.height = CH * SK;
  sctx.scale(SK, SK);
  let flakes = [];
  const SNOW_N = { light: 90, normal: 170, heavy: 300 };
  function makeFlake(r, anywhere) {
    const u = r();
    const type = u < .86 ? 0 : u < .94 ? 1 : 2;      // 0 점 · 1 뾰족 별 · 2 눈송이
    const size = type === 0 ? .8 + r() * 2.6 : type === 1 ? 4 + r() * 6 : 5 + r() * 7;
    return { type, size, x: r() * CW, y: anywhere ? r() * CH : -20 - r() * 40,
      vy: 16 + size * (type ? 3 : 9) + r() * 14, sway: 6 + r() * 18, ph: r() * Math.PI * 2, f: .3 + r() * .7,
      rot: r() * Math.PI, vr: (r() - .5) * .8, a: .55 + r() * .45, spikes: 8 + Math.floor(r() * 5) };
  }
  function setSnow(level) {
    const r = Math.random;
    const n = SNOW_N[level] || SNOW_N.normal;
    while (flakes.length < n) flakes.push(makeFlake(r, true));
    flakes.length = n;
  }
  function drawFlake(f) {
    sctx.globalAlpha = f.a;
    if (f.type === 0) {
      sctx.beginPath(); sctx.arc(f.x, f.y, f.size, 0, Math.PI * 2); sctx.fill();
      return;
    }
    sctx.save(); sctx.translate(f.x, f.y); sctx.rotate(f.rot);
    if (f.type === 1) {
      sctx.beginPath();
      for (let i = 0; i < f.spikes * 2; i++) {
        const a = (i * Math.PI) / f.spikes, rr = i % 2 ? f.size * .42 : f.size;
        i ? sctx.lineTo(Math.cos(a) * rr, Math.sin(a) * rr) : sctx.moveTo(Math.cos(a) * rr, Math.sin(a) * rr);
      }
      sctx.closePath(); sctx.fill();
    } else {
      sctx.lineWidth = 1.1; sctx.lineCap = "round"; sctx.beginPath();
      for (let i = 0; i < 6; i++) {
        const a = (i * Math.PI) / 3, c = Math.cos(a), s = Math.sin(a);
        sctx.moveTo(0, 0); sctx.lineTo(c * f.size, s * f.size);
        const bx = c * f.size * .55, by = s * f.size * .55, l = f.size * .3;
        sctx.moveTo(bx, by); sctx.lineTo(bx + Math.cos(a + .7) * l, by + Math.sin(a + .7) * l);
        sctx.moveTo(bx, by); sctx.lineTo(bx + Math.cos(a - .7) * l, by + Math.sin(a - .7) * l);
      }
      sctx.stroke();
    }
    sctx.restore();
  }
  let lastSnow = 0, wind = 0;
  function snowFrame(now) {
    const dt = Math.min(.05, (now - lastSnow) / 1000 || .016); lastSnow = now;
    wind = Math.sin(now / 6000) * 10;
    sctx.clearRect(0, 0, CW, CH);
    sctx.fillStyle = "#fff"; sctx.strokeStyle = "#fff";
    for (const f of flakes) {
      f.ph += dt * f.f;
      f.y += f.vy * dt;
      f.x += (Math.sin(f.ph) * f.sway * .6 + wind) * dt;
      f.rot += f.vr * dt;
      if (f.y > CH + 20) { Object.assign(f, makeFlake(Math.random, false)); }
      if (f.x < -20) f.x += CW + 40; else if (f.x > CW + 20) f.x -= CW + 40;
      drawFlake(f);
    }
    sctx.globalAlpha = 1;
    requestAnimationFrame(snowFrame);
  }

  /* ── 손그림 상자 · 버튼 · 막대 ── */
  (function frames() {
    let seed = 11;
    for (const box of document.querySelectorAll(".hbox")) {
      const svg = box.querySelector(".frame"), w = box.offsetWidth, h = box.offsetHeight, r = rng(seed++ * 97);
      svg.setAttribute("viewBox", `0 0 ${w} ${h}`);
      el("path", { d: `M6 5 L${w - 4} 7 L${w - 6} ${h - 5} L5 ${h - 6} Z`, fill: "rgba(255,255,255,.08)" }, svg);
      el("path", { d: sketchRect(r, 4, 4, w - 8, h - 8), fill: "none", stroke: "#fff", "stroke-width": 2.2, "stroke-linecap": "round", opacity: .92 }, svg);
      if (box.id === "playlist") {
        el("path", { d: star5(w - 30, 30, 10, 4.4, -1.4), fill: "none", stroke: "#fff", "stroke-width": 1.8, "stroke-linejoin": "round" }, svg);
        el("path", { d: wob(r, 26, 54, w - 26, 56, 1.2), fill: "none", stroke: "rgba(255,255,255,.55)", "stroke-width": 1.6, "stroke-linecap": "round" }, svg);
      }
    }
  })();

  const btnR = rng(404);
  const S = { fill: "none", stroke: "#fff", "stroke-width": 2.3, "stroke-linecap": "round", "stroke-linejoin": "round" };
  function drawButton(id, size, iconFn) {
    const svg = $(id).querySelector("svg"), c = size / 2;
    svg.textContent = "";
    el("circle", { cx: c, cy: c, r: c - 3, fill: "rgba(255,255,255,.1)" }, svg);
    el("path", { d: sketchCircle(btnR, c, c, c - 3), ...S }, svg);
    iconFn(svg, c);
  }
  const ICON_FILL = "rgba(255,255,255,.92)";
  function triangle(svg, pts) {
    el("path", { d: `M${pts.map((p) => p.join(" ")).join(" L")} Z`, fill: ICON_FILL }, svg);
    el("path", { d: sketchPoly(btnR, pts, true, 1, .8), ...S, "stroke-width": 1.8 }, svg);
  }
  function bar(svg, x, y1, y2) { el("path", { d: wob(btnR, x, y1, x, y2, .8) + wob(btnR, x + .6, y1 + .5, x + .4, y2 - .5, .6), ...S, "stroke-width": 3 }, svg); }
  drawButton("prevBtn", 44, (s, c) => { bar(s, c - 8, c - 7, c + 7); triangle(s, [[c + 8, c - 8], [c - 4, c], [c + 8, c + 8]]); });
  drawButton("nextBtn", 44, (s, c) => { bar(s, c + 8, c - 7, c + 7); triangle(s, [[c - 8, c - 8], [c + 4, c], [c - 8, c + 8]]); });
  function drawPlay(playing) {
    drawButton("playBtn", 58, (s, c) => {
      if (playing) { bar(s, c - 6, c - 10, c + 10); bar(s, c + 6, c - 10, c + 10); }
      else triangle(s, [[c - 6, c - 11], [c + 11, c], [c - 6, c + 11]]);
    });
  }
  drawPlay(false);

  function slider(svgId, w, hgt) {
    const svg = $(svgId), r = rng(svgId.length * 31), y = hgt / 2;
    const d = wob(r, 4, y, w - 4, y, 1.4) + wob(r, 5, y + .8, w - 5, y - .4, 1.2);
    const clipId = `${svgId}Clip`;
    const cp = el("clipPath", { id: clipId }, svg);
    const rect = el("rect", { x: 0, y: 0, width: 0, height: hgt }, cp);
    el("path", { d, fill: "none", stroke: "rgba(255,255,255,.45)", "stroke-width": 2, "stroke-linecap": "round" }, svg);
    el("path", { d, fill: "none", stroke: "#fff", "stroke-width": 3.6, "stroke-linecap": "round", "clip-path": `url(#${clipId})` }, svg);
    const knob = el("g", {}, svg);
    el("circle", { cx: 0, cy: y, r: 6, fill: "var(--accent)" }, knob);
    el("path", { d: sketchCircle(r, 0, y, 6.5), fill: "none", stroke: "#fff", "stroke-width": 1.6 }, knob);
    return (f) => {
      const x = 4 + Math.min(1, Math.max(0, f)) * (w - 8);
      rect.setAttribute("width", f1(x));
      knob.setAttribute("transform", `translate(${f1(x)} 0)`);
    };
  }
  const setProg = slider("progSvg", 290, 26);
  const setVolUI = slider("volSvg", 104, 24);

  /* ── 레벨미터(손그림 칸) ── */
  const mcv = $("meterCv"), mctx = mcv.getContext("2d");
  const MW = 488, MH = 78, MK = 2;
  mcv.width = MW * MK; mcv.height = MH * MK; mctx.scale(MK, MK);
  const DB_MIN = -30, DB_MAX = 6, SEG = 24, MX0 = 30, MX1 = 478;
  const segW = (MX1 - MX0) / SEG;
  const tOf = (db) => Math.pow(Math.min(1, Math.max(0, (db - DB_MIN) / (DB_MAX - DB_MIN))), 1.25);
  const segDb = [];
  for (let i = 0; i < SEG; i++) segDb.push(DB_MIN + Math.pow((i + .5) / SEG, 1 / 1.25) * (DB_MAX - DB_MIN));
  const mr = rng(2027);
  const cells = [0, 1].map((row) => segDb.map((_, i) => {
    const x = MX0 + i * segW + 1.5, y = row ? 32 : 6, w = segW - 4, h = 18;
    const j = () => (mr() * 2 - 1) * 1.3;
    return [[x + j(), y + j()], [x + w + j(), y + j()], [x + w + j(), y + h + j()], [x + j(), y + h + j()],
            [x + j(), y + j()], [x + w + j(), y + j()], [x + w + j(), y + h + j()], [x + j(), y + h + j()]];
  }));
  const ch = [{ tgt: -99, disp: -99, peak: -99, peakT: 0 }, { tgt: -99, disp: -99, peak: -99, peakT: 0 }];
  const toDb = (v) => (v > 0 ? 20 * Math.log10(v) + 3 : -99);
  function drawMeter() {
    mctx.clearRect(0, 0, MW, MH);
    mctx.font = "700 15px 'Bradley Hand', 'Noteworthy', cursive";
    mctx.fillStyle = "#fff";
    mctx.fillText("L", 8, 21); mctx.fillText("R", 8, 47);
    mctx.font = "700 12px 'Bradley Hand', 'Noteworthy', cursive";
    mctx.textAlign = "center";
    for (const db of [-30, -20, -10, -5, -3, 0, 3, 6]) {
      const x = MX0 + tOf(db) * (MX1 - MX0);
      mctx.fillStyle = db > 0 ? "#ffd2c8" : "rgba(255,255,255,.8)";
      mctx.fillText(db > 0 ? `+${db}` : `${db}`, Math.min(MX1 - 8, Math.max(MX0 + 8, x)), 70);
    }
    mctx.textAlign = "left";
    const accent = getComputedStyle(document.body).getPropertyValue("--accent").trim() || "#c8665a";
    cells.forEach((row, ri) => {
      const c = ch[ri];
      let peakSeg = -1;
      for (let i = 0; i < SEG; i++) if (segDb[i] <= c.peak) peakSeg = i;
      row.forEach((p, i) => {
        const hot = segDb[i] > 0, lit = segDb[i] <= c.disp, pk = i === peakSeg && c.peak > DB_MIN;
        mctx.beginPath();
        mctx.moveTo(p[0][0], p[0][1]); mctx.lineTo(p[1][0], p[1][1]); mctx.lineTo(p[2][0], p[2][1]); mctx.lineTo(p[3][0], p[3][1]); mctx.closePath();
        if (lit || pk) { mctx.fillStyle = hot || pk ? accent : "rgba(255,255,255,.92)"; mctx.fill(); }
        mctx.lineWidth = 1.3;
        mctx.strokeStyle = lit || pk ? "#fff" : "rgba(255,255,255,.5)";
        mctx.stroke();
        mctx.beginPath();
        mctx.moveTo(p[4][0], p[4][1]); mctx.lineTo(p[5][0], p[5][1]); mctx.lineTo(p[6][0], p[6][1]); mctx.lineTo(p[7][0], p[7][1]); mctx.closePath();
        mctx.lineWidth = .7; mctx.stroke();
      });
    });
  }

  /* ════════════════ Pine 연결 ════════════════ */
  const hasPine = !!window.Pine;
  const t = (s, v) => (hasPine && Pine.t ? Pine.t(s, v) : s.replace(/\{(\w+)\}/g, (_, k) => v?.[k] ?? ""));
  const fmt = (s) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, "0")}`;

  function newYear() {
    const now = new Date();
    return now.getMonth() === 0 && now.getDate() <= 15 ? now.getFullYear() : now.getFullYear() + 1;
  }
  $("year").textContent = newYear();

  let palette = "sage";
  function applySettings(v) {
    v = v || {};
    const p = v.palette === "evergreen" ? "evergreen" : "sage";
    if (p !== palette || !$("trees").childNodes.length) { palette = p; document.body.classList.toggle("evergreen", p === "evergreen"); drawTrees(p); }
    setSnow(v.snow);
    drawMeter();
  }
  applySettings({});
  requestAnimationFrame(snowFrame);
  drawMeter();
  if (!hasPine) return;

  let playback = { state: "stopped", volume: .5, muted: false, shuffle: false, repeat: 0 };
  let position = 0, duration = 0, curIndex = -1;

  function renderPlayback() {
    drawPlay(playback.state === "playing");
    $("shufBtn").classList.toggle("on", !!playback.shuffle);
    const rp = playback.repeat | 0;
    $("rptBtn").classList.toggle("on", rp > 0);
    $("rptBtn").textContent = ["repeat", "repeat one", "repeat all", "list once"][rp] || "repeat";
    if (!volDrag) setVolUI(playback.muted ? 0 : playback.volume ?? 0);
  }
  // 곡명은 두 줄까지 — 넘치면 글을 잘라 "…" 를 붙인다. CSS line-clamp 는 셋째 줄을 그려 두고 가리기만 해서,
  // 위로 큰 한 · 중 · 일 글자의 윗부분이 둘째 줄 아래로 비친다
  let titleText = "";
  function fitTitle(text) {
    const box = $("title");
    titleText = text;
    box.textContent = text;
    const cs = getComputedStyle(box), max = parseFloat(cs.lineHeight) * 2 + parseFloat(cs.paddingTop) + 1;
    if (box.scrollHeight <= max) return;
    const chars = Array.from(text);
    let lo = 0, hi = chars.length;
    while (lo < hi) {                       // 두 줄에 들어가는 가장 긴 앞부분
      const mid = (lo + hi + 1) >> 1;
      box.textContent = chars.slice(0, mid).join("").trimEnd() + "…";
      if (box.scrollHeight <= max) lo = mid; else hi = mid - 1;
    }
    box.textContent = chars.slice(0, lo).join("").trimEnd() + "…";
  }
  if (document.fonts) document.fonts.addEventListener("loadingdone", () => fitTitle(titleText));   // 글꼴이 늦게 오면 다시 잰다
  function renderTrack(tr) {
    const has = !!tr && tr.index >= 0 && !!(tr.title || tr.path || tr.artist);
    const title = has ? (tr.title || t("Untitled")) : "Silent Night";
    fitTitle(title);
    $("artist").textContent = has ? [tr.artist, tr.album].filter(Boolean).join(" · ") : "pick a song from the list →";
    $("caption").textContent = has ? title : "Merry Christmas!";
    $("kicker").textContent = has ? "now playing ♪" : "waiting for a song…";
    const whole = has ? `${tr.title || ""} ${tr.artist || ""} ${tr.album || ""}` : "";   // 곡 전체로 언어를 정한다(가수 이름만 한자인 일본 곡)
    for (const id of ["title", "artist", "caption"]) setLang($(id), whole);
    const idx = has ? tr.index : -1;
    if (idx !== curIndex) { curIndex = idx; renderList(); revealCurrent(); }
  }
  function renderTime() {
    $("pos").textContent = fmt(position || 0);
    $("dur").textContent = duration > 0 ? fmt(duration) : "0:00";
    setProg(duration > 0 ? position / duration : 0);
  }
  const art = $("art");
  art.addEventListener("error", () => { art.hidden = true; });
  art.addEventListener("load", () => { art.hidden = false; });
  function renderArtwork(a) { if (a && a.url) art.src = a.url; else { art.hidden = true; art.removeAttribute("src"); } }

  /* 곡 글의 언어 — 한자를 어느 손글씨 글꼴로 그릴지 */
  const TRAD = new Set(window.CARD_TRAD || "");
  const KANA = /[\u3040-\u30ff\u31f0-\u31ff]/, HAN = /[\u3400-\u4dbf\u4e00-\u9fff]/g;
  function langOf(text) {
    if (!text) return "";
    if (KANA.test(text)) return "ja";
    const han = text.match(HAN);
    if (!han) return "";
    if (han.some((c) => TRAD.has(c))) return "tc";
    const ui = Pine.language || "";
    return ui === "ja" ? "ja" : ui === "zh-Hant" ? "tc" : "sc";
  }
  function setLang(node, text) {
    node.classList.remove("lang-ja", "lang-sc", "lang-tc");
    const l = langOf(text);
    if (l) node.classList.add(`lang-${l}`);
  }

  /* 재생목록 */
  const ROW = 31, scroller = $("plScroll"), inner = $("plInner");
  let items = [], userScrollAt = 0, programmatic = false;
  const itemTime = (it) => (typeof it.time === "number" ? (it.time > 0 ? fmt(it.time) : "") : it.time || "");
  function renderList() {
    const n = items.length;
    inner.style.height = `${n * ROW}px`;
    const st = scroller.scrollTop, hgt = scroller.clientHeight || 300;
    const from = Math.max(0, Math.floor(st / ROW) - 3), to = Math.min(n, Math.ceil((st + hgt) / ROW) + 3);
    const frag = document.createDocumentFragment();
    for (let i = from; i < to; i++) {
      const it = items[i], r = document.createElement("div");
      r.className = "row" + (it.index === curIndex ? " current" : "");
      const lang = langOf(`${it.title || ""} ${it.artist || ""}`);
      if (lang) r.classList.add(`lang-${lang}`);
      r.style.top = `${i * ROW}px`;
      r.dataset.index = it.index;
      const mk = (cls, txt) => { const s = document.createElement("span"); s.className = cls; s.textContent = txt; return s; };
      r.append(mk("n", `${i + 1}.`), mk("ti", it.title || t("Untitled")), mk("ar", it.artist ? `— ${it.artist}` : ""), mk("tm", itemTime(it)));
      frag.appendChild(r);
    }
    inner.replaceChildren(frag);
  }
  function revealCurrent(force) {
    if (!force && Date.now() - userScrollAt < 6000) return;
    const pos = items.findIndex((it) => it.index === curIndex);
    if (pos < 0) return;
    programmatic = true;
    scroller.scrollTop = Math.max(0, pos * ROW - (scroller.clientHeight || 300) / 2 + ROW / 2);
    renderList();
    setTimeout(() => { programmatic = false; }, 50);
  }
  scroller.addEventListener("scroll", () => { if (!programmatic) userScrollAt = Date.now(); renderList(); }, { passive: true });
  inner.addEventListener("dblclick", (e) => { const r = e.target.closest(".row"); if (r) Pine.send("playIndex", { index: Number(r.dataset.index) }); });
  inner.addEventListener("contextmenu", (e) => {
    const r = e.target.closest(".row");
    if (!r || !Pine.hasFeature("itemMenu")) return;
    e.preventDefault();
    Pine.call("showItemMenu", { index: Number(r.dataset.index) }).catch(() => {});
  });
  function onItems(d) {
    items = (d && d.items) || Pine.items || [];
    renderList(); renderPlaylists();
    if (!d || d.newList !== false) revealCurrent(true);
  }
  let playlistNames = [], listInfo = null;
  const sel = $("plSel");
  function renderPlaylists() {
    sel.textContent = "";
    const cur = listInfo && listInfo.name;
    const saved = listInfo && listInfo.kind === "playlist" && playlistNames.includes(cur);
    const add = (v, txt, s) => { const o = document.createElement("option"); o.value = v; o.textContent = txt; o.selected = s; sel.appendChild(o); };
    if (!saved) add("", cur || "—", true);
    for (const n of playlistNames) add(n, n, saved && n === cur);
    $("plNameText").textContent = cur || "—";
    setLang($("plNameText"), cur || "");
    const count = listInfo ? (listInfo.count ?? items.length) : items.length;
    $("plCount").textContent = count ? `${count} songs` : "";
  }
  sel.addEventListener("change", () => { if (sel.value) Pine.call("openPlaylist", { name: sel.value }).catch(() => {}); });

  /* 버튼 · 막대 */
  $("playBtn").addEventListener("click", () => Pine.send("togglePlay"));
  $("prevBtn").addEventListener("click", () => Pine.send("prev"));
  $("nextBtn").addEventListener("click", () => Pine.send("next"));
  $("shufBtn").addEventListener("click", () => Pine.send("toggleShuffle"));
  $("rptBtn").addEventListener("click", () => Pine.send("cycleRepeat"));
  $("prog").addEventListener("pointerdown", (e) => {
    if (!(duration > 0)) return;
    const r = $("prog").getBoundingClientRect();
    Pine.send("seek", { position: Math.min(1, Math.max(0, (e.clientX - r.left) / r.width)) * duration });
  });
  const vol = $("vol");
  let volDrag = false, volRaf = 0, volVal = 0;
  function volAt(e) {
    const r = vol.getBoundingClientRect();
    volVal = Math.min(1, Math.max(0, (e.clientX - r.left) / r.width));
    setVolUI(volVal);
    if (!volRaf) volRaf = requestAnimationFrame(() => { volRaf = 0; Pine.send("setVolume", { value: volVal }); });
  }
  vol.addEventListener("pointerdown", (e) => { volDrag = true; vol.setPointerCapture(e.pointerId); volAt(e); });
  vol.addEventListener("pointermove", (e) => { if (volDrag) volAt(e); });
  const volEnd = () => { if (volDrag) { volDrag = false; playback.volume = volVal; } };
  vol.addEventListener("pointerup", volEnd);
  vol.addEventListener("pointercancel", volEnd);
  vol.addEventListener("wheel", (e) => {
    e.preventDefault();
    volVal = Math.min(1, Math.max(0, (playback.volume ?? 0) - e.deltaY / 800));
    playback.volume = volVal; setVolUI(volVal); Pine.send("setVolume", { value: volVal });
  }, { passive: false });

  /* 레벨 */
  let offLevels = null, mraf = 0, lastM = 0;
  function meterFrame(now) {
    const dt = Math.min(.05, (now - lastM) / 1000 || .016); lastM = now;
    let active = !!offLevels;
    for (const c of ch) {
      c.disp = c.tgt >= c.disp ? c.tgt : Math.max(c.tgt, c.disp - 30 * dt);
      if (c.disp >= c.peak) { c.peak = c.disp; c.peakT = now; }
      else if (now - c.peakT > 1400) c.peak = Math.max(-99, c.peak - 16 * dt);
      if (c.disp > -60 || c.peak > -60) active = true;
    }
    drawMeter();
    mraf = active ? requestAnimationFrame(meterFrame) : 0;
  }
  const wake = () => { if (!mraf) { lastM = performance.now(); mraf = requestAnimationFrame(meterFrame); } };
  function levelsFor(state) {
    if (state === "playing" && !offLevels) {
      offLevels = Pine.subscribe("levels", (lv) => { ch[0].tgt = toDb(lv.left); ch[1].tgt = toDb(lv.right); wake(); }, 30);
    } else if (state !== "playing" && offLevels) {
      offLevels(); offLevels = null; ch.forEach((c) => (c.tgt = -99)); wake();
    }
  }

  /* 구매 안내 — App Store 페이지는 앱이 연다(클릭 직후에만) */
  $("storeBtn").addEventListener("click", () => {
    Pine.call("app.openStore").catch((e) => console.warn("openStore:", e.message));
  });

  /* 이벤트 */
  Pine.on("playback", (p) => {
    playback = { ...playback, ...p };
    levelsFor(playback.state);                 // 먼저 — 그리기에서 무슨 일이 나도 구독은 맞춘다
    try { renderPlayback(); } catch (e) { console.warn("renderPlayback:", e.message); }
  });
  Pine.on("track", renderTrack);
  Pine.on("time", (tm) => { position = tm.position || 0; duration = tm.duration || 0; renderTime(); });
  Pine.on("artwork", renderArtwork);
  Pine.on("playlists", (p) => { playlistNames = p.names || []; renderPlaylists(); });
  let itemsTimer = 0;
  async function loadItems() {
    try { const got = await Pine.call("getItems", { offset: 0, limit: 5000 }); if (Array.isArray(got)) onItems({ items: got, newList: true }); } catch (e) {}
  }
  Pine.on("list", (l) => { listInfo = l; renderPlaylists(); clearTimeout(itemsTimer); itemsTimer = setTimeout(loadItems, 700); });
  Pine.on("items", (d) => { clearTimeout(itemsTimer); onItems(d); });
  Pine.on("settings", (s) => applySettings(s.values));

  renderTrack(null); renderTime(); renderPlayback();

  Pine.ready.then(async (hello) => {
    if (!hello) return;
    $("store").hidden = !Pine.hasFeature("openStore");    // 이 명령이 없는 앱에서는 감춘다
    applySettings(Pine.settings);
    renderTrack(Pine.last.track || null);
    if (Pine.last.playback) { playback = { ...playback, ...Pine.last.playback }; renderPlayback(); levelsFor(playback.state); }
    if (Pine.last.time) { position = Pine.last.time.position || 0; duration = Pine.last.time.duration || 0; renderTime(); }
    if (Pine.last.artwork) renderArtwork(Pine.last.artwork);
    if (Pine.items && Pine.items.length) onItems(null);
    try {
      const st = await Pine.call("getState");
      if (st) {
        if (st.playback) { playback = { ...playback, ...st.playback }; renderPlayback(); levelsFor(playback.state); }
        if (st.track) renderTrack(st.track);
        if (st.list) listInfo = st.list;
      }
      const pl = await Pine.call("getPlaylists");
      playlistNames = (pl && pl.names) || [];
      renderPlaylists();
      if (!items.length) await loadItems();
    } catch (e) { console.warn("init:", e.message); }
  });
})();
