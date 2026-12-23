/*
 * Reel Deck — 세로형 오픈릴 덱의 동작.
 *   재생 위치(position / duration)가 테이프 양이다: 처음엔 왼쪽(공급) 릴이 가득, 끝에선 오른쪽(감는) 릴이 가득.
 *   일정한 테이프 속도로 감으므로 감긴 양이 적은 릴일수록 빨리 돈다(ω = v / r). 앞으로 감을 때 두 릴은 시계 반대 방향.
 *   릴의 창(구멍) 셋은 마스크로 뚫는다 — 마스크 안의 창만 돌리고 금속 판의 빛 반사는 제자리에 둔다.
 *   REW / FF 는 누르고 있는 동안 seekBy 를 거듭 보내고, 릴을 손으로 돌리면 그만큼 감긴 자리로 seek 한다.
 */
"use strict";

const $ = (id) => document.getElementById(id);
const root = document.documentElement;
const body = document.body;
const deck = $("deck");
const SVGNS = "http://www.w3.org/2000/svg";
const DEG = Math.PI / 180;

function listen(name, fn) {
  Pine.on(name, fn);
  queueMicrotask(() => { if (Pine.last && Pine.last[name]) fn(Pine.last[name]); });
}
function svgEl(tag, attrs, parent) {
  const e = document.createElementNS(SVGNS, tag);
  for (const k in attrs) e.setAttribute(k, attrs[k]);
  if (parent) parent.appendChild(e);
  return e;
}
function store(key, value) {
  try {
    if (value === undefined) return localStorage.getItem(key);
    localStorage.setItem(key, value);
  } catch (e) { /* 저장소를 못 쓰면 기억하지 않는다 */ }
  return null;
}
function setSetting(key, value) {
  Pine.call("myplayer.setSetting", { key, value }).catch((e) => console.warn("setSetting", key, e.message));
}

let playback = null, track = null, position = 0, duration = 0;
let reelSize = 10, tapeSpeed = 7.5;

/* ── 덱 크기 — 1000×1020 좌표를 창에 맞춰 줄인다 ── */
let scale = 1;
function fitDeck() {
  const r = $("deckWrap").getBoundingClientRect();
  scale = Math.max(.2, Math.min(r.width / 1000, r.height / 1020));
  deck.style.transform = `translate(${-500 * scale}px, ${-510 * scale}px) scale(${scale})`;
}
new ResizeObserver(() => requestAnimationFrame(fitDeck)).observe($("deckWrap"));
fitDeck();

/* ── 나사 ── */
for (const [x, y] of [[152, 600], [848, 600], [152, 644], [848, 644], [152, 972], [848, 972], [152, 682], [848, 682]]) {
  const g = svgEl("g", { transform: `translate(${x} ${y}) rotate(${(x * 7 + y * 13) % 180})` }, $("screws"));
  svgEl("circle", { r: 5, class: "screw" }, g);
  svgEl("line", { x1: -3.4, y1: 0, x2: 3.4, y2: 0, class: "screw-slot" }, g);
}

/* ── 손잡이 눈금 ── */
const KNOB_SWEEP = 135;                                     // 가운데에서 좌우 ±도
function knobScale(group, cx, cy, n, numbers) {
  group.textContent = "";
  const ticks = [];
  for (let i = 0; i < n; i++) {
    const a = (-KNOB_SWEEP + (n > 1 ? i / (n - 1) : .5) * 2 * KNOB_SWEEP) * DEG;
    const major = !numbers || i % 1 === 0;
    const r0 = 46, r1 = major ? 52 : 49;
    ticks.push(svgEl("line", { x1: cx + Math.sin(a) * r0, y1: cy - Math.cos(a) * r0, x2: cx + Math.sin(a) * r1, y2: cy - Math.cos(a) * r1, class: "tick" }, group));
    if (numbers) {
      const t = svgEl("text", { x: cx + Math.sin(a) * 60, y: cy - Math.cos(a) * 60 + 2.5, "text-anchor": "middle", class: "num" }, group);
      t.textContent = String(i);
    }
  }
  return ticks;
}
knobScale($("volScale"), 611, 872, 11, true);
let eqTicks = knobScale($("eqScale"), 776, 872, 7, false);

/* ── 릴 ── */
const reels = { L: { el: $("reelL"), c: { x: 250, y: 250 } }, R: { el: $("reelR"), c: { x: 750, y: 250 } } };
let R = 245, HUB = .38 * R, PACK_MAX = .93 * R;
function roundedPath(pts, k) {
  // 꼭짓점마다 k 만큼 깎아 둥글린 닫힌 경로
  const n = pts.length, cut = (a, b) => {
    const dx = b[0] - a[0], dy = b[1] - a[1], d = Math.hypot(dx, dy), t = Math.min(k, d / 2) / d;
    return [a[0] + dx * t, a[1] + dy * t];
  };
  let d = "";
  for (let i = 0; i < n; i++) {
    const p = pts[i], prev = pts[(i + n - 1) % n], next = pts[(i + 1) % n];
    const a = cut(p, prev), b = cut(p, next);
    d += `${i ? "L" : "M"}${a[0].toFixed(2)} ${a[1].toFixed(2)} Q${p[0].toFixed(2)} ${p[1].toFixed(2)} ${b[0].toFixed(2)} ${b[1].toFixed(2)} `;
  }
  return d + "Z";
}
function windowPath() {
  const ri = .44 * R, ro = .86 * R, wi = .085 * R, wo = .155 * R, b = .035 * R;
  return roundedPath([[ri, -wi], [ro, -wo], [ro + b, 0], [ro, wo], [ri, wi]], .05 * R);
}
function buildReel(side) {
  const reel = reels[side], g = reel.el, defs = $("dynDefs");
  g.textContent = "";
  const old = document.getElementById("mask" + side);
  if (old) old.remove();
  // 마스크: 흰 원판 − 검은 창 셋(창만 돈다)
  const mask = svgEl("mask", { id: "mask" + side, maskUnits: "userSpaceOnUse", x: -R - 4, y: -R - 4, width: 2 * R + 8, height: 2 * R + 8 }, defs);
  svgEl("circle", { r: R, fill: "#fff" }, mask);
  const mrot = svgEl("g", {}, mask);
  const wp = windowPath();
  for (let i = 0; i < 3; i++) svgEl("path", { d: wp, fill: "#000", transform: `rotate(${i * 120})` }, mrot);
  // 테이프 뭉치(창으로 보인다)
  const pack = svgEl("circle", { r: HUB, fill: "url(#gPack)" }, g);
  const packRings = svgEl("circle", { r: HUB, fill: "url(#gPackRings)" }, g);
  const packEdge = svgEl("circle", { r: HUB, class: "pack-edge" }, g);
  // 금속 원판 — 바탕 · 헤어라인 · 고정된 빛
  const m = `url(#mask${side})`;
  svgEl("circle", { r: R, fill: "url(#gReel)", mask: m }, g);
  svgEl("circle", { r: R, fill: "url(#gReelRings)", mask: m }, g);
  svgEl("circle", { r: R, fill: "url(#gReelLight)", mask: m }, g);
  const rot = svgEl("g", {}, g);
  for (let i = 0; i < 3; i++) svgEl("path", { d: wp, class: "win-edge", transform: `rotate(${i * 120})` }, rot);
  svgEl("circle", { r: R - 1, class: "flange-rim" }, g);
  svgEl("circle", { r: R - 4, class: "flange-rim2" }, g);
  // 허브: 검은 링 · 나사 셋 · 크롬 통 · 가운데 축
  svgEl("circle", { r: .4 * R, fill: "url(#gHubRing)" }, g);
  const hubRot = svgEl("g", {}, g);
  for (let i = 0; i < 3; i++) {
    const a = (i * 120 + 60) * DEG, rr = .345 * R;
    const sg = svgEl("g", { transform: `translate(${(Math.cos(a) * rr).toFixed(2)} ${(Math.sin(a) * rr).toFixed(2)}) rotate(${i * 50 + 20})` }, hubRot);
    svgEl("circle", { r: .016 * R + 1.5, fill: "url(#gScrew)", stroke: "rgba(0,0,0,.5)", "stroke-width": .5 }, sg);
    svgEl("line", { x1: -2.4, y1: 0, x2: 2.4, y2: 0, stroke: "rgba(0,0,0,.6)", "stroke-width": 1 }, sg);
  }
  svgEl("circle", { r: .29 * R, fill: "url(#gHubChrome)" }, g);
  svgEl("circle", { r: .29 * R, fill: "url(#gHubLight)" }, g);
  for (let i = 0; i < 3; i++) {
    svgEl("rect", { x: -3, y: -.11 * R, width: 6, height: .045 * R, rx: 1.5, fill: "#0c0c0d", transform: `rotate(${i * 120})` }, hubRot);
  }
  svgEl("circle", { r: .05 * R, fill: "url(#gScrew)", stroke: "rgba(0,0,0,.6)" }, g);
  Object.assign(reel, { pack, packRings, packEdge, mrot, rot, hubRot });
  if (side === "L") buildTapedArt(reel);
  $("sh" + side).setAttribute("r", R);
}
/* ── 왼쪽 릴 한가운데 스카치테이프로 붙인 앨범아트 ──
   허브를 덮도록 릴 중앙에 큰 사진(한 변 .9R — 모서리 ≈ .64R)을 붙이고, 가운데엔 축이 지나는 구멍을 낸다.
   허브 위에 그려야 하므로 릴의 맨 위에 따로 도는 무리(topRot)를 두고 릴과 같은 각으로 돌린다. */
let tapedArtUrl = null;
function tapeStrip(parent, x, y, angle, len, wid) {
  // 끝이 톱니처럼 뜯긴 테이프 조각
  const g = svgEl("g", { transform: `translate(${x.toFixed(2)} ${y.toFixed(2)}) rotate(${angle})` }, parent);
  const hl = len / 2, hw = wid / 2, n = 5, tooth = wid * .12;
  let d = `M${-hl} ${-hw} L${hl} ${-hw} `;
  for (let i = 1; i <= n; i++) d += `L${hl + (i % 2 ? tooth : 0)} ${(-hw + i * wid / n).toFixed(2)} `;
  d += `L${-hl} ${hw} `;
  for (let i = 1; i <= n; i++) d += `L${-hl - (i % 2 ? tooth : 0)} ${(hw - i * wid / n).toFixed(2)} `;
  svgEl("path", { d: d + "Z", class: "scotch" }, g);
  svgEl("line", { x1: -hl + 2, y1: -hw + 1.6, x2: hl - 2, y2: -hw + 1.6, class: "scotch-hi" }, g);
}
function buildTapedArt(reel) {
  const top = svgEl("g", {}, reel.el);                      // 허브 위 — 릴과 함께 돈다
  const s = .9 * R, h = s / 2, b = Math.max(3, s * .03);
  const g = svgEl("g", { class: "taped-art", visibility: "hidden", transform: "rotate(-4)" }, top);
  svgEl("rect", { x: -h - b + 3, y: -h - b + 5, width: s + 2 * b, height: s + 2 * b, rx: 1.5, class: "photo-shadow" }, g);
  svgEl("rect", { x: -h - b, y: -h - b, width: s + 2 * b, height: s + 2 * b, rx: 1.5, class: "photo-border" }, g);
  const img = svgEl("image", { x: -h, y: -h, width: s, height: s, preserveAspectRatio: "xMidYMid slice" }, g);
  svgEl("rect", { x: -h, y: -h, width: s, height: s, class: "photo-gloss" }, g);
  // 축 구멍 — 사진을 뚫고 나온 스핀들
  svgEl("circle", { r: .075 * R, class: "photo-hole" }, g);
  svgEl("circle", { r: .05 * R, fill: "url(#gScrew)", stroke: "rgba(0,0,0,.6)" }, g);
  for (let i = 0; i < 3; i++) {
    svgEl("rect", { x: -2, y: -.07 * R, width: 4, height: .025 * R, rx: 1, fill: "#2a2a2d", transform: `rotate(${i * 120})` }, g);
  }
  // 네 모서리를 테이프로
  const len = s * .3, wid = s * .085, o = b * .2;
  tapeStrip(g, -h - o, -h - o, -45, len, wid);
  tapeStrip(g, h + o, h + o, -45, len, wid);
  tapeStrip(g, h + o, -h - o, 45, len * .92, wid);
  tapeStrip(g, -h - o, h + o, 45, len * .92, wid);
  reel.topRot = top;
  reel.artG = g;
  reel.artImg = img;
  showTapedArt();
}
function showTapedArt() {
  const reel = reels.L;
  if (!reel.artG) return;
  const show = !!tapedArtUrl && hasTrack();                 // 앨범아트가 있을 때만 붙인다
  if (show) reel.artImg.setAttribute("href", tapedArtUrl);
  reel.artG.setAttribute("visibility", show ? "visible" : "hidden");
}

function buildReels() {
  R = reelSize === 7 ? 168 : 245;
  HUB = .38 * R; PACK_MAX = .93 * R;
  buildReel("L"); buildReel("R");
  drawReels();
}

/* ── 테이프 길 ── */
// 원(c, r)에 점 p 에서 그은 접선의 접점 — side −1 은 왼쪽 것, +1 은 오른쪽 것
function tangent(c, r, p, side) {
  const dx = p.x - c.x, dy = p.y - c.y, d = Math.hypot(dx, dy);
  const base = Math.atan2(dy, dx), a = Math.acos(Math.min(1, r / d));
  const t1 = { x: c.x + r * Math.cos(base + a), y: c.y + r * Math.sin(base + a) };
  const t2 = { x: c.x + r * Math.cos(base - a), y: c.y + r * Math.sin(base - a) };
  return (side < 0 ? t1.x < t2.x : t1.x > t2.x) ? t1 : t2;
}
function drawTape(rL, rR) {
  const a = tangent(reels.L.c, rL, { x: 150, y: 520 }, -1);
  const b = tangent(reels.R.c, rR, { x: 850, y: 520 }, +1);
  $("tapeL").setAttribute("d", `M${a.x.toFixed(1)} ${a.y.toFixed(1)} L150 520 A15 15 0 0 0 165 535 L332 535`);
  $("tapeR").setAttribute("d", `M668 535 L835 535 A15 15 0 0 0 850 520 L${b.x.toFixed(1)} ${b.y.toFixed(1)}`);
}

/* ── 릴 운동 ── */
let fVis = 0, vel = 0, angL = 0, angR = 0, wind = 0, raf = 0, last = 0;
let scrub = null;                                          // 릴을 손으로 돌리는 중: { pos }
const reduceMotion = matchMedia("(prefers-reduced-motion: reduce)").matches;
const hasTrack = () => !!(track && track.index >= 0);
function curPos() { return scrub ? scrub.pos : position; }
function fraction() { return hasTrack() && duration > 0 ? Math.min(1, Math.max(0, curPos() / duration)) : 0; }
function packRadius(f) { return Math.sqrt(HUB * HUB + f * (PACK_MAX * PACK_MAX - HUB * HUB)); }
function targetVel() {
  if (wind) return wind * 2400;
  return playback && playback.state === "playing" && !scrub ? (tapeSpeed === 15 ? 280 : 140) : 0;
}
function setPack(reel, r) {
  for (const e of [reel.pack, reel.packRings, reel.packEdge]) e.setAttribute("r", r.toFixed(2));
}
function drawReels() {
  const rL = packRadius(1 - fVis), rR = packRadius(fVis);
  setPack(reels.L, rL); setPack(reels.R, rR);
  for (const [reel, ang] of [[reels.L, angL], [reels.R, angR]]) {
    const t = `rotate(${ang.toFixed(2)})`;
    reel.mrot.setAttribute("transform", t);
    reel.rot.setAttribute("transform", t);
    reel.hubRot.setAttribute("transform", t);
    if (reel.topRot) reel.topRot.setAttribute("transform", t);
  }
  drawTape(rL, rR);
}
function frame(now) {
  const dt = Math.min(.05, (now - last) / 1000); last = now;
  const f = fraction(), gap = f - fVis;
  let catchUp = 0;                                           // 자리가 바뀌면 릴이 감기며 따라간다
  if (Math.abs(gap) > .0003) {
    const step = reduceMotion || scrub ? gap : gap * Math.min(1, dt * 3.5);
    fVis += step;
    if (!wind) catchUp = (step / Math.max(dt, 1e-3)) * 3200 * (R / 245);
  } else fVis = f;
  const want = targetVel() + catchUp;
  vel += (want - vel) * Math.min(1, dt * (scrub ? 30 : wind ? 2.5 : 4));
  const rL = packRadius(1 - fVis), rR = packRadius(fVis);
  angL = (angL - vel / rL * dt / DEG) % 360;
  angR = (angR - vel / rR * dt / DEG) % 360;
  drawReels();
  const moving = Math.abs(vel) > 1 || Math.abs(f - fVis) > .0003 || targetVel() !== 0;
  raf = moving ? requestAnimationFrame(frame) : 0;
}
function wake() { if (!raf) { last = performance.now(); raf = requestAnimationFrame(frame); } }

// 릴을 손으로 돌려 감기 — 시계 반대(테이프가 앞으로 가는 쪽)면 앞으로. 한 바퀴 = 20초.
function stagePoint(e) {
  const r = deck.getBoundingClientRect();
  return { x: (e.clientX - r.left) / scale, y: (e.clientY - r.top) / scale };
}
for (const side of ["L", "R"]) {
  const reel = reels[side];
  reel.el.addEventListener("pointerdown", (e) => {
    if (e.button !== 0 || !hasTrack() || !duration) return;
    e.preventDefault();
    reel.el.setPointerCapture(e.pointerId);
    body.classList.add("dragging-reel");
    const angleAt = (ev) => { const p = stagePoint(ev); return Math.atan2(p.y - reel.c.y, p.x - reel.c.x) / DEG; };
    let lastA = angleAt(e);
    scrub = { pos: position };
    const move = (ev) => {
      const a = angleAt(ev);
      let d = a - lastA;
      if (d > 180) d -= 360; else if (d < -180) d += 360;
      lastA = a;
      scrub.pos = Math.min(duration, Math.max(0, scrub.pos - d / 360 * 20));
      showCounter(scrub.pos);
      wake();
    };
    const up = () => {
      reel.el.removeEventListener("pointermove", move);
      reel.el.removeEventListener("pointerup", up);
      reel.el.removeEventListener("pointercancel", up);
      body.classList.remove("dragging-reel");
      const p = scrub.pos;
      scrub = null;
      if (Math.abs(p - position) > .3) { position = p; Pine.send("seek", { position: p }); }
      showTime();
      wake();
    };
    reel.el.addEventListener("pointermove", move);
    reel.el.addEventListener("pointerup", up);
    reel.el.addEventListener("pointercancel", up);
  });
  reel.el.setAttribute("title", Pine.t ? Pine.t("Drag a reel to wind the tape") : "");
}

/* ── VU 미터 — 앱의 levels 그대로 바늘 자리(1 = +3 VU), 스프링 탄도 ── */
let hasAudio = false, levelsOff = null, vuFrame = 0;
const vuTarget = { l: 0, r: 0 }, vuPos = { l: 0, r: 0 }, vuVel = { l: 0, r: 0 };
const VU_SWEEP = 36, VU_OVER = 1.04;
const vuPosOf = (vu) => Math.pow(10, (vu - 3) / 20);
const VU_FLOOR = vuPosOf(-20);
function vuAngle(pos) {
  const t = (Math.min(VU_OVER, Math.max(VU_FLOOR, pos)) - VU_FLOOR) / (VU_OVER - VU_FLOOR);
  return (t * 2 - 1) * VU_SWEEP;
}
const PIVOT = { x: 60, y: 96 }, R_SCALE = 70;
function polar(pos, r) {
  const a = vuAngle(pos) * DEG;
  return { x: PIVOT.x + Math.sin(a) * r, y: PIVOT.y - Math.cos(a) * r };
}
function buildVuMeter(box) {
  const ch = box.dataset.ch;
  const svg = svgEl("svg", { viewBox: "0 0 120 62", preserveAspectRatio: "none", "aria-hidden": "true" }, box);
  const defs = svgEl("defs", {}, svg);
  const glow = svgEl("radialGradient", { id: `vuFace${ch}`, cx: "50%", cy: "100%", r: "95%" }, defs);
  svgEl("stop", { offset: "0", "stop-color": "#ffe3a8" }, glow);
  svgEl("stop", { offset: ".55", "stop-color": "#f7c36f" }, glow);
  svgEl("stop", { offset: "1", "stop-color": "#e09a45" }, glow);
  svgEl("rect", { x: 0, y: 0, width: 120, height: 62, fill: `url(#vuFace${ch})`, class: "face" }, svg);
  const ink = "#2b2117", red = "#c0281a";
  const arc = (from, to, r, color, w) => {
    const a = polar(from, r), b = polar(to, r);
    svgEl("path", { d: `M${a.x} ${a.y} A${r} ${r} 0 0 1 ${b.x} ${b.y}`, fill: "none", stroke: color, "stroke-width": w }, svg);
  };
  arc(VU_FLOOR, vuPosOf(0), R_SCALE, ink, .9);
  arc(vuPosOf(0), 1, R_SCALE, red, 3);
  for (const t of [-20, -10, -7, -5, -3, -2, -1, 0, 1, 2, 3]) {
    const p = vuPosOf(t), isRed = t > 0;
    const a = polar(p, R_SCALE), b = polar(p, R_SCALE + (t % 5 === 0 || t >= -3 ? 6 : 4));
    svgEl("line", { x1: a.x, y1: a.y, x2: b.x, y2: b.y, stroke: isRed ? red : ink, "stroke-width": .9 }, svg);
    if ([-20, -10, -7, -5, -3, 0, 3].includes(t)) {
      const c = polar(p, R_SCALE + 11);
      const txt = svgEl("text", { x: c.x, y: c.y + 2, "text-anchor": "middle", "font-size": 5.4, "font-weight": 700,
                                  "font-family": "Helvetica Neue, sans-serif", fill: isRed || t === 0 ? red : ink }, svg);
      txt.textContent = t > 0 ? `+${t}` : String(t);
    }
  }
  // 아래 눈금(%)
  for (const [pct, pos] of [[0, VU_FLOOR], [50, vuPosOf(-6)], [100, vuPosOf(0)]]) {
    const a = polar(pos, R_SCALE - 5), b = polar(pos, R_SCALE - 2);
    svgEl("line", { x1: a.x, y1: a.y, x2: b.x, y2: b.y, stroke: ink, "stroke-width": .6 }, svg);
    const c = polar(pos, R_SCALE - 10);
    const txt = svgEl("text", { x: c.x, y: c.y + 1.5, "text-anchor": "middle", "font-size": 3.8, fill: "#6b5432" }, svg);
    txt.textContent = String(pct);
  }
  const vu = svgEl("text", { x: 60, y: 50, "text-anchor": "middle", "font-size": 10, "font-weight": 800,
                             "font-family": "Helvetica Neue, sans-serif", "letter-spacing": 1, fill: ink }, svg);
  vu.textContent = "VU";
  const chTxt = svgEl("text", { x: 6, y: 58, "font-size": 5.5, "font-weight": 800, fill: "#7a5a2a" }, svg);
  chTxt.textContent = ch === "L" ? "LEFT" : "RIGHT";
  const needle = svgEl("g", {}, svg);
  svgEl("line", { x1: PIVOT.x, y1: PIVOT.y, x2: PIVOT.x, y2: PIVOT.y - R_SCALE - 4, stroke: "#141008", "stroke-width": .9, "stroke-linecap": "round" }, needle);
  svgEl("path", { d: "M44 62 A16 10 0 0 1 76 62 Z", fill: "#1d1813" }, svg);
  return needle;
}
const vuNeedle = { l: buildVuMeter($("vuL")), r: buildVuMeter($("vuR")) };
function drawVu() {
  for (const ch of ["l", "r"]) vuNeedle[ch].setAttribute("transform", `rotate(${vuAngle(vuPos[ch]).toFixed(2)} ${PIVOT.x} ${PIVOT.y})`);
}
function animateVu() {
  if (vuFrame) return;
  let lastV = performance.now();
  const K = 190, C = 2 * .7 * Math.sqrt(K);
  const step = (now) => {
    const dt = Math.min(.05, (now - lastV) / 1000); lastV = now;
    let moving = false;
    for (const ch of ["l", "r"]) {
      vuVel[ch] += (K * (vuTarget[ch] - vuPos[ch]) - C * vuVel[ch]) * dt;
      vuPos[ch] += vuVel[ch] * dt;
      if (vuPos[ch] < 0) { vuPos[ch] = 0; if (vuVel[ch] < 0) vuVel[ch] = 0; }
      if (vuPos[ch] > VU_OVER) { vuPos[ch] = VU_OVER; if (vuVel[ch] > 0) vuVel[ch] = 0; }
      if (Math.abs(vuTarget[ch] - vuPos[ch]) > .002 || Math.abs(vuVel[ch]) > .01) moving = true;
    }
    drawVu();
    vuFrame = moving || levelsOff ? requestAnimationFrame(step) : 0;
  };
  vuFrame = requestAnimationFrame(step);
}
const meter = (v) => { v = Number(v) || 0; return v <= 0 ? 0 : Math.min(VU_OVER, v); };
function syncLevels() {
  const want = hasAudio && playback && playback.state === "playing";
  if (want && !levelsOff) {
    levelsOff = Pine.subscribe("levels", (lv) => { vuTarget.l = meter(lv.left); vuTarget.r = meter(lv.right); animateVu(); }, 30);
  } else if (!want && levelsOff) {
    levelsOff(); levelsOff = null;
    vuTarget.l = vuTarget.r = 0;
    animateVu();
  }
}
drawVu();

/* ── 리얼 타임 카운터 ── */
const digits = [...document.querySelectorAll("#counter .dg i")];
for (const d of digits) d.innerHTML = "0123456789".split("").map((n) => `<span>${n}</span>`).join("");
function showCounter(sec) {
  sec = Math.max(0, Math.floor(sec || 0));
  const m = Math.min(99, Math.floor(sec / 60)), s = sec % 60;
  [Math.floor(m / 10), m % 10, Math.floor(s / 10), s % 10].forEach((v, i) => digits[i].style.setProperty("--d", v));
}
$("resetBtn").addEventListener("click", () => { if (hasTrack()) Pine.send("seek", { position: 0 }); });

/* ── 앨범아트(오른쪽 판) ── */
let artUrl = null;
function showArt(url) {
  artUrl = url;
  const img = $("sleeveArt");
  if (!url) { img.hidden = true; tapedArtUrl = null; showTapedArt(); return; }
  const probe = new Image();
  probe.onload = () => { if (artUrl === url) { img.src = url; img.hidden = false; tapedArtUrl = url; showTapedArt(); } };
  probe.onerror = () => { if (artUrl === url) { img.hidden = true; tapedArtUrl = null; showTapedArt(); } };
  probe.src = url;
}
listen("artwork", (a) => showArt(a && a.url));

/* ── 지금 곡 ── */
listen("track", (t) => {
  const changed = !track || track.index !== t.index || track.title !== t.title;
  track = t;
  const on = t.index >= 0;
  const title = on ? t.title || Pine.t("Untitled") : "";
  $("lTitle").textContent = on ? title : Pine.t("No tape loaded");
  $("lArtist").textContent = on ? t.artist || t.album || "" : "";
  $("tTitle").textContent = on ? title : Pine.t("Not playing");
  $("tTitle").title = title;
  $("tArtist").textContent = on ? t.artist || "" : "";
  $("tAlbum").textContent = on ? t.album || "" : "";
  $("tFormat").textContent = on ? (t.format || "").toUpperCase() : "";
  if (changed) { position = 0; showTime(); }
  showTapedArt();
  wake();
});

/* ── 시간 · 위치 ── */
const seek = $("seek");
let seekDragging = false;
function showTime() {
  const f = hasTrack() && duration > 0 ? Math.min(1, position / duration) : 0;
  if (!seekDragging) seek.style.setProperty("--v", f);
  if (!scrub) showCounter(position);
  $("tPos").textContent = Pine.formatTime(position);
  $("tRem").textContent = duration > 0 ? "-" + Pine.formatTime(Math.max(0, duration - position)) : "";
}
function onTime(t) {
  position = t.position || 0;
  duration = t.duration || 0;
  showTime();
  wake();
}
listen("time", onTime);
Pine.subscribe("time", onTime, 8);

function drag(target, onMove, onEnd) {
  const frac = (e) => {
    const r = target.getBoundingClientRect();
    return Math.min(1, Math.max(0, (e.clientX - r.left) / r.width));
  };
  target.addEventListener("pointerdown", (e) => {
    if (e.button !== 0) return;
    target.setPointerCapture(e.pointerId);
    target.classList.add("drag");
    onMove(frac(e));
    const move = (ev) => onMove(frac(ev));
    const up = (ev) => {
      target.classList.remove("drag");
      target.removeEventListener("pointermove", move);
      target.removeEventListener("pointerup", up);
      target.removeEventListener("pointercancel", up);
      onEnd(frac(ev));
    };
    target.addEventListener("pointermove", move);
    target.addEventListener("pointerup", up);
    target.addEventListener("pointercancel", up);
  });
}
drag(seek, (f) => {
  if (!duration) return;
  seekDragging = true;
  seek.style.setProperty("--v", f);
  $("tPos").textContent = Pine.formatTime(f * duration);
}, (f) => {
  if (!seekDragging) return;
  seekDragging = false;
  position = f * duration;
  Pine.send("seek", { position });
  showTime();
  wake();
});

/* ── 재생 상태 ── */
const isPlaying = () => !!(playback && playback.state === "playing");
function updatePower() { body.classList.toggle("powered", isPlaying() || !!wind); }
listen("playback", (p) => {
  playback = p;
  body.classList.toggle("playing", p.state === "playing");
  updatePower();
  $("kPlay").classList.toggle("lit", p.state === "playing");
  $("kPause").classList.toggle("lit", p.state === "paused");
  $("powerSw").classList.toggle("on", p.state !== "stopped");
  $("shuffleSw").classList.toggle("on", !!p.shuffle);
  $("shufMode").textContent = p.shuffle ? "ON" : "OFF";
  $("repeatSw").classList.toggle("on", p.repeat > 0);
  $("repeatMode").textContent = ["OFF", "ONE", "ALL", "ONCE"][p.repeat] || "OFF";
  $("repeatSw").title = Pine.t(["Repeat: off", "Repeat: one", "Repeat: all", "Repeat: list once"][p.repeat] || "Repeat");
  $("muteBtn").classList.toggle("on", !!p.muted);
  if (!volDragging) setVolKnob(p.volume || 0);
  $("volPlate").textContent = p.muted ? "MUTE" : (vol * 10).toFixed(1);
  syncLevels();
  wake();
});

/* ── 키 ── */
$("kPlay").addEventListener("click", () => { if (!isPlaying()) Pine.send("togglePlay"); });
$("kPause").addEventListener("click", () => { if (playback && playback.state !== "stopped") Pine.send("togglePlay"); });
$("kStop").addEventListener("click", () => Pine.send("stop"));
$("kPrev").addEventListener("click", () => Pine.send("prev"));
$("kNext").addEventListener("click", () => Pine.send("next"));

let windTimer = 0;
function startWind(dir, key) {
  if (!hasTrack() || wind) return;
  wind = dir;
  key.classList.add("down", "lit");
  updatePower();
  const step = () => Pine.send("seekBy", { seconds: dir * 5 });
  step();
  windTimer = setInterval(step, 140);
  wake();
}
function stopWind(key) {
  if (!wind) return;
  wind = 0;
  clearInterval(windTimer);
  key.classList.remove("down", "lit");
  updatePower();
  wake();
}
for (const [id, dir] of [["kRew", -1], ["kFf", 1]]) {
  const key = $(id);
  key.addEventListener("pointerdown", (e) => { if (e.button === 0) { key.setPointerCapture(e.pointerId); startWind(dir, key); } });
  for (const ev of ["pointerup", "pointercancel", "lostpointercapture"]) key.addEventListener(ev, () => stopWind(key));
}

/* ── 스위치 ── */
$("powerSw").addEventListener("click", () => {
  if (!playback || playback.state === "stopped") Pine.send("togglePlay"); else Pine.send("stop");
});
$("repeatSw").addEventListener("click", () => Pine.send("cycleRepeat"));
$("shuffleSw").addEventListener("click", () => Pine.send("toggleShuffle"));
$("muteBtn").addEventListener("click", () => Pine.send("toggleMute"));
$("reelSw").addEventListener("click", () => setSetting("reelSize", reelSize === 10 ? "7" : "10"));
$("speedSw").addEventListener("click", () => setSetting("speed", tapeSpeed === 15 ? "7.5" : "15"));
$("eqWinBtn").addEventListener("click", () => Pine.send("app.openEqualizer"));

/* ── 손잡이 공통: 위아래로 끌기 · 휠 · 방향키 ── */
function knobInput(el, { onDrag, onStep, onClick }) {
  el.addEventListener("pointerdown", (e) => {
    if (e.button !== 0) return;
    el.setPointerCapture(e.pointerId);
    const y0 = e.clientY;
    let moved = false;
    const move = (ev) => {
      const dy = (y0 - ev.clientY) / scale;
      if (Math.abs(dy) > 3) moved = true;
      if (moved) onDrag(dy, false);
    };
    const up = () => {
      el.removeEventListener("pointermove", move);
      el.removeEventListener("pointerup", up);
      el.removeEventListener("pointercancel", up);
      if (moved) onDrag(0, true); else if (onClick) onClick();
    };
    onDrag(null, false);
    el.addEventListener("pointermove", move);
    el.addEventListener("pointerup", up);
    el.addEventListener("pointercancel", up);
  });
  el.addEventListener("wheel", (e) => { e.preventDefault(); onStep(e.deltaY < 0 ? 1 : -1, e); }, { passive: false });
  el.addEventListener("keydown", (e) => {
    if (e.key === "ArrowUp" || e.key === "ArrowRight") { e.preventDefault(); onStep(1, e); }
    if (e.key === "ArrowDown" || e.key === "ArrowLeft") { e.preventDefault(); onStep(-1, e); }
  });
}

/* 볼륨 */
let vol = 0, volDragging = false, volStart = 0, pendingVol = null;
function setVolKnob(v) {
  vol = Math.min(1, Math.max(0, v));
  $("volKnob").querySelector(".cap").style.setProperty("--rot", `${-KNOB_SWEEP + vol * 2 * KNOB_SWEEP}deg`);
  $("volKnob").setAttribute("aria-valuenow", Math.round(vol * 100));
  $("volPlate").textContent = (vol * 10).toFixed(1);
}
function flushVolume() { if (pendingVol !== null) { Pine.send("setVolume", { value: pendingVol }); pendingVol = null; } }
function changeVolume(v) {
  setVolKnob(v);
  if (pendingVol === null) requestAnimationFrame(flushVolume);
  pendingVol = vol;
}
knobInput($("volKnob"), {
  onDrag: (dy, end) => {
    if (dy === null) { volStart = vol; volDragging = true; return; }
    if (end) { volDragging = false; return; }
    changeVolume(volStart + dy / 180);
  },
  onStep: (s, e) => changeVolume(vol + s * (e.type === "wheel" ? .02 : .05)),
});
window.addEventListener("pointerup", () => { volDragging = false; });

/* 이퀄라이저 프리셋 — 칸마다 멈추는 손잡이 */
let eq = null, eqIdx = 0, eqStart = 0, eqWheelT = 0;
function eqPresets() { return (eq && eq.presets) || []; }
function showEq(idx) {
  const list = eqPresets(), n = list.length;
  eqIdx = idx;
  const f = n > 1 ? idx / (n - 1) : .5;
  $("eqKnob").querySelector(".cap").style.setProperty("--rot", `${-KNOB_SWEEP + f * 2 * KNOB_SWEEP}deg`);
  eqTicks.forEach((t, i) => t.classList.toggle("on", i === idx));
  $("eqPlate").textContent = n ? (list[idx] || "—") : "--";
  $("eqPlate").title = $("eqPlate").textContent;
}
function applyEq(e) {
  eq = e;
  const list = eqPresets();
  body.classList.toggle("has-eq", list.length > 0);
  if (eqTicks.length !== Math.max(1, list.length)) eqTicks = knobScale($("eqScale"), 776, 872, Math.max(1, list.length), false);
  const i = Math.max(0, list.indexOf(e.current));
  showEq(i);
  if (e.mode && e.mode !== "equalizer") $("eqPlate").textContent = e.mode === "bitPerfect" ? "BIT PERFECT" : "HQ FILTER";
}
function pickEq(i) {
  const list = eqPresets();
  if (!list.length) return;
  i = (i + list.length) % list.length;
  showEq(i);
  Pine.call("setEQPreset", { name: list[i] }).catch((err) => console.warn("setEQPreset", err.message));
}
knobInput($("eqKnob"), {
  onDrag: (dy, end) => {
    if (dy === null) { eqStart = eqIdx; return; }
    if (end) { pickEq(eqIdx); return; }
    const n = eqPresets().length;
    if (n) showEq(Math.min(n - 1, Math.max(0, eqStart + Math.round(dy / 22))));
  },
  onStep: (s, e) => {
    if (e.type === "wheel") { const t = performance.now(); if (t - eqWheelT < 160) return; eqWheelT = t; }
    const n = eqPresets().length;
    if (n) pickEq(Math.min(n - 1, Math.max(0, eqIdx + s)));
  },
  onClick: () => pickEq(eqIdx + 1),
});
Pine.on("eq", applyEq);

/* ── 설정 ── */
function applySettings() {
  const s = Pine.settings || {};
  root.dataset.mode = ["dark", "light", "auto"].includes(s.appearance) ? s.appearance : "auto";
  const color = ["gold", "silver", "black"].includes(s.reelColor) ? s.reelColor : "gold";
  deck.classList.remove("gold", "silver", "black");
  deck.classList.add(color);
  const size = s.reelSize === "7" ? 7 : 10;
  tapeSpeed = s.speed === "15" ? 15 : 7.5;
  $("reelSw").classList.toggle("on", size === 10);
  $("reelMode").textContent = size === 10 ? "10½" : "7";
  $("speedSw").classList.toggle("on", tapeSpeed === 15);
  $("speedMode").textContent = tapeSpeed === 15 ? "15" : "7½";
  if (size !== reelSize || !reels.L.pack) { reelSize = size; buildReels(); }
  wake();
}
Pine.on("settings", applySettings);

/* ── 탭 ── */
function showTab(name) {
  if (!["tracks", "library"].includes(name)) name = "tracks";
  for (const b of document.querySelectorAll("#tabs button")) b.classList.toggle("on", b.dataset.tab === name);
  for (const p of document.querySelectorAll(".pane")) p.hidden = p.id !== "pane-" + name;
  store("reeldeck.tab", name);
}
for (const b of document.querySelectorAll("#tabs button")) b.addEventListener("click", () => showTab(b.dataset.tab));
listen("list", (l) => body.classList.toggle("list-not-playlist", !!l.kind && l.kind !== "playlist"));

/* ── 키보드 ── */
document.addEventListener("keydown", (e) => {
  if (e.target.closest("input, textarea, button, [role=slider], pine-tracklist")) return;
  if (e.key === " ") { e.preventDefault(); Pine.send("togglePlay"); }
  else if (e.metaKey && e.key === "ArrowRight") Pine.send("next");
  else if (e.metaKey && e.key === "ArrowLeft") Pine.send("prev");
  else if (e.key === "ArrowRight") Pine.send("seekBy", { seconds: 10 });
  else if (e.key === "ArrowLeft") Pine.send("seekBy", { seconds: -10 });
});

/* ── 시작 ── */
reelSize = 10;
buildReels();
showCounter(0);
showTab(store("reeldeck.tab"));
Pine.ready.then((hello) => {
  applySettings();
  fitDeck();
  for (const side of ["L", "R"]) reels[side].el.setAttribute("title", Pine.t("Drag a reel to wind the tape"));
  if (!hello) return;
  hasAudio = (hello.permissions || []).includes("audio");
  syncLevels();
  if (hasAudio) Pine.call("getEQ").then(applyEq).catch((e) => console.warn("getEQ", e.message));
  wake();
});
