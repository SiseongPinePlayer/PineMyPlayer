/* Spin Room — 턴테이블 · 앨범 색 · LP 사이드 · 시간대 빛 · 방문자 */
(() => {
const $ = (id) => document.getElementById(id);
const root = document.documentElement;
const T = (s, a) => (Pine.t ? Pine.t(s, a) : s.replace(/\{(\w+)\}/g, (_, k) => (a && a[k] !== undefined ? a[k] : "")));
function listen(name, fn) {
  Pine.on(name, fn);
  queueMicrotask(() => { if (Pine.last && Pine.last[name]) fn(Pine.last[name]); });
}
const fmt = (s) => {
  if (!(s > 0)) return "0:00";
  s = Math.floor(s);
  const h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60), x = String(s % 60).padStart(2, "0");
  return h ? `${h}:${String(m).padStart(2, "0")}:${x}` : `${m}:${x}`;
};
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
function hash(s) { let h = 2166136261; for (const c of String(s || "")) { h ^= c.codePointAt(0); h = Math.imul(h, 16777619); } return h >>> 0; }
const settings = () => Pine.settings || {};

let track = null, playback = null, items = [], position = 0, duration = 0;
const playing = () => !!playback && playback.state === "playing";

/* ── 무대 크기 ── */
function fit() {
  // 창을 채우되(cover) 가로로 길거나 세로로 긴 창에서 턴테이블이 지나치게 커지지 않게 상한을 둔다
  const cover = Math.max(innerWidth / 1200, innerHeight / 750);
  const contain = Math.min(innerWidth / 1200, innerHeight / 750);
  const s = Math.min(cover, contain * 1.02);   // 무대(1200×750)가 창 안에 거의 다 들어오게
  $("stage").style.transform = `scale(${s})`;
}
addEventListener("resize", fit);
fit();

/* ── 색 — 앨범마다 방 하나 ── */
const SCENES = [
  { bg: "#ecd9d6", deck: "#2f5f45", record: "cream",   a: "#e8603c", b: "#2f5f45", lamp: "#f0643c" },
  { bg: "#d3e3ea", deck: "#1f5a5a", record: "#6fb5b4", a: "#ef6b55", b: "#1f5a5a", lamp: "#ef6b55" },
  { bg: "#e3dcef", deck: "#4a3d72", record: "#a996d6", a: "#f2b134", b: "#4a3d72", lamp: "#f2b134" },
  { bg: "#d9dde8", deck: "#1f2b4d", record: "black",   a: "#d4a656", b: "#1f2b4d", lamp: "#e9b65a" },
  { bg: "#f3dfcb", deck: "#a34a3a", record: "cream",   a: "#2e5d70", b: "#f3dfcb", lamp: "#ffd27a" },
  { bg: "#f1ecdc", deck: "#3f7a6a", record: "#f0aaa8", a: "#ef8f6c", b: "#3f7a6a", lamp: "#ef8f6c" },
  { bg: "#efe5c8", deck: "#6b4b2a", record: "black",   a: "#e7b54a", b: "#6b4b2a", lamp: "#e7b54a" },
  { bg: "#e2e6d5", deck: "#47553a", record: "#e6b45a", a: "#d9573f", b: "#47553a", lamp: "#e8603c" },
];
function hexToRgb(h) { const n = parseInt(h.slice(1), 16); return [n >> 16 & 255, n >> 8 & 255, n & 255]; }
function rgbToHsl(r, g, b) {
  r /= 255; g /= 255; b /= 255;
  const mx = Math.max(r, g, b), mn = Math.min(r, g, b), l = (mx + mn) / 2;
  if (mx === mn) return [0, 0, l];
  const d = mx - mn, s = l > .5 ? d / (2 - mx - mn) : d / (mx + mn);
  const h = mx === r ? (g - b) / d + (g < b ? 6 : 0) : mx === g ? (b - r) / d + 2 : (r - g) / d + 4;
  return [h * 60, s, l];
}
const hsl = (h, s, l, a) => `hsl(${((h % 360) + 360) % 360} ${Math.round(s * 100)}% ${Math.round(l * 100)}%${a !== undefined ? ` / ${a}` : ""})`;
const darker = (c, f) => `color-mix(in srgb, ${c} ${Math.round((1 - f) * 100)}%, #000)`;

let sampled = null;          // 그림에서 읽은 색 [r,g,b] — 다른 출처라 못 읽으면 null
let albumKey = "";

function recordFor(style, sceneRecord, hue) {
  if (style === "cream" || (style === "auto" && sceneRecord === "cream")) return { c: "#f1ebe3", edge: "#d6cdc2", groove: "rgba(0,0,0,.05)", gap: "rgba(255,255,255,.7)" };
  if (style === "black" || (style === "auto" && sceneRecord === "black")) return { c: "#0d0d0f", edge: "#050506", groove: "rgba(255,255,255,.035)", gap: "rgba(255,255,255,.16)", vinyl: true };
  const c = style === "colored" && sampled === null && sceneRecord.startsWith("#") ? sceneRecord
    : style === "colored" || sampled ? hsl(hue, .5, .62) : sceneRecord;
  return { c: `color-mix(in srgb, ${c} 88%, transparent)`, edge: darker(c, .25), groove: "rgba(0,0,0,.06)", gap: "rgba(255,255,255,.5)" };
}

function applyColors() {
  const s = settings();
  const set = (k, v) => root.style.setProperty(k, v);
  if (s.colorMode === "custom") {
    set("--bg", s.bgColor || "#ecd9d6");
    set("--deck", s.deckColor || "#2f5f45");
    set("--deck-side", darker(s.deckColor || "#2f5f45", .3));
    const rc = s.recordColor || "#efe9e4";
    set("--record", rc); set("--record-edge", darker(rc, .18));
    set("--arm", s.armColor || "#f4f1ea");
    set("--ink", s.textColor || "#2c4a3a");
    set("--label-a", s.armColor || "#f4f1ea"); set("--label-b", s.deckColor || "#2f5f45");
    set("--lamp", "#f0643c");
    document.body.classList.remove("vinyl");
    return;
  }
  const h = hash(albumKey);
  const sc = SCENES[h % SCENES.length];
  let deck = sc.deck, bg = sc.bg, la = sc.a, lb = sc.b, lamp = sc.lamp, hue = rgbToHsl(...hexToRgb(sc.deck))[0];
  if (sampled) {
    const [hh, ss] = rgbToHsl(...sampled);
    hue = hh;
    const sat = clamp(ss, .28, .55);
    deck = hsl(hh, sat, .3);
    bg = hsl(hh + (h % 2 ? 165 : 28), clamp(ss * .6, .18, .35), .89);
    la = hsl(hh + 180, .7, .6); lb = deck; lamp = hsl(hh + 180, .8, .6);
  }
  const rec = recordFor(s.recordStyle || "auto", sc.record, hue);
  set("--bg", bg);
  set("--deck", deck);
  set("--deck-side", darker(deck, .3));
  set("--record", rec.c); set("--record-edge", rec.edge);
  set("--groove", rec.groove); set("--gapline", rec.gap);
  set("--arm", "#f4f1ea");
  document.body.classList.toggle("vinyl", !!rec.vinyl);
  set("--ink", `color-mix(in srgb, ${deck} 82%, #000)`);
  set("--label-a", la); set("--label-b", lb);
  set("--lamp", lamp);
}

const sampler = $("sampler").getContext("2d", { willReadFrequently: true });
/* 그림 분석 — 지문(9×8 차이 해시, 64비트)과 대표색.
   getArtwork 의 data: URL 은 같은 출처라 픽셀을 읽을 수 있다(pine:// 주소는 다른 출처라 못 읽는다). */
function analyzeArt(src) {
  return new Promise((resolve) => {
    if (!src) { resolve({ fp: "none", color: null }); return; }
    const img = new Image();
    img.onload = () => {
      try {
        sampler.clearRect(0, 0, 16, 16);
        sampler.drawImage(img, 0, 0, 9, 8);
        const g = sampler.getImageData(0, 0, 9, 8).data;
        let fp = "";
        for (let y = 0; y < 8; y++) for (let x = 0; x < 8; x++) {
          const i = (y * 9 + x) * 4, j = i + 4;
          const l1 = g[i] * .3 + g[i + 1] * .59 + g[i + 2] * .11, l2 = g[j] * .3 + g[j + 1] * .59 + g[j + 2] * .11;
          fp += l1 > l2 ? "1" : "0";
        }
        sampler.clearRect(0, 0, 16, 16);
        sampler.drawImage(img, 0, 0, 16, 16);
        const d = sampler.getImageData(0, 0, 16, 16).data;
        let r = 0, gg = 0, b = 0, w = 0, sum = 0;
        for (let i = 0; i < d.length; i += 4) {
          const mx = Math.max(d[i], d[i + 1], d[i + 2]), mn = Math.min(d[i], d[i + 1], d[i + 2]);
          const wt = 0.1 + (mx - mn) / 255;
          r += d[i] * wt; gg += d[i + 1] * wt; b += d[i + 2] * wt; w += wt;
          sum += d[i] + d[i + 1] + d[i + 2];
        }
        // 해시가 같은 단색 그림끼리도 구별되게 평균 밝기를 덧붙인다
        resolve({ fp: `${fp}:${Math.round(sum / (d.length / 4) / 24)}`, color: [r / w, gg / w, b / w] });
      } catch (e) { resolve({ fp: src, color: null }); }   // 읽을 수 없으면 주소로 비교
    };
    img.onerror = () => resolve({ fp: "none", color: null });
    img.src = src;
  });
}
// 같은 그림인가 — 다시 인코딩된 같은 그림도 같다고 본다(해시 차이 6비트 이하, 밝기 같음)
function sameArt(a, b) {
  if (a === b) return true;
  if (!a || !b || a === "none" || b === "none" || !a.includes(":") || !b.includes(":")) return false;
  const [ha, la] = a.split(":"), [hb, lb] = b.split(":");
  if (Math.abs(la - lb) > 1 || ha.length !== hb.length) return false;
  let diff = 0;
  for (let i = 0; i < ha.length; i++) if (ha[i] !== hb[i]) diff++;
  return diff <= 6;
}

/* ── LP 사이드 — 같은 앨범의 곡을 한 면에 6곡까지 ── */
function sideInfo() {
  const cur = track && track.index >= 0 ? items[track.index] : null;
  if (!cur) return null;
  const group = cur.album ? items.filter((it) => it.album === cur.album) : [cur];
  const k = Math.max(0, group.indexOf(cur));
  const n = group.length;
  const sides = Math.max(1, Math.ceil(n / 6));
  const per = Math.ceil(n / sides);
  const side = Math.floor(k / per);
  const songs = group.slice(side * per, side * per + per);
  const pos = k - side * per;
  return { cur, side, sides, songs, pos, letter: String.fromCharCode(65 + side) };
}
let side = null, sideKey = "";

const R_OUT = 318, R_IN = 132, PIV = { x: 400, y: -300 }, LH = 466, PIV_Z = 74;
const BASE = Math.atan2(-PIV.y, -PIV.x) * 180 / Math.PI;      // 받침 → 레코드 가운데
const D = Math.hypot(PIV.x, PIV.y);
const radiusScale = () => 1;            // 레코드는 늘 같은 크기(12인치 LP)
function angleFor(r) {
  const c = clamp((LH * LH + D * D - r * r) / (2 * LH * D), -1, 1);
  return BASE - Math.acos(c) * 180 / Math.PI;
}
const tiltFor = (z) => Math.asin((PIV_Z - z) / 470) * 180 / Math.PI;

function drawGaps() {
  const box = $("gaps");
  box.textContent = "";
  if (!side) return;
  const times = side.songs.map((it) => it.time || 0);
  const total = times.reduce((a, b) => a + b, 0);
  let acc = 0;
  for (let i = 0; i < side.songs.length - 1; i++) {
    acc += total > 0 ? times[i] / total : 1 / side.songs.length;
    const r = R_OUT - (R_OUT - R_IN) * acc;
    const g = document.createElement("i");
    g.style.width = g.style.height = `${r * 2}px`;
    box.appendChild(g);
  }
}

function updateSide() {
  const next = sideInfo();
  const key = next ? `${next.cur.album}\u0000${next.side}` : "";
  const prevAlbum = side ? side.cur.album : null;
  side = next;
  if (key !== sideKey) {
    const albumChanged = !next || prevAlbum !== next.cur.album;
    const hadRecord = sideKey !== "";
    sideKey = key;
    if (hadRecord && next && albumChanged) swapRecord();   // 같은 앨범이면 레코드는 그대로(톤암만 옮긴다)
    whenHidden(drawGaps);
  }
  $("sideLetter").textContent = side ? side.letter : "A";
  $("lampA").classList.toggle("on", !!side && side.side % 2 === 0 && playing());
  $("lampB").classList.toggle("on", !!side && side.side % 2 === 1 && playing());
  $("npSide").textContent = side
    ? T("Side {s} · {n}/{m}", { s: side.letter, n: side.pos + 1, m: side.songs.length }) : "";
}
let swapping = false, swapHidden = false, swapAnim = null;
const midQueue = [];
// 레코드가 보이는 동안엔 바로, 교체 중(옛 레코드가 나가는 중)이면 화면 밖에 나간 순간에 한다
function whenHidden(fn) { if (swapHidden) midQueue.push(fn); else fn(); }
// 교체: ① 옛 레코드를 무대 밖으로 밀어낸다 → ② 밖에 있는 동안(보이지 않을 때) 새 커버 · 색을 건다 →
// ③ 반대쪽 무대 밖에서 새 레코드를 들여온다. 두 애니메이션으로 나눠서 무대를 가로질러 순간 이동하는
// 장면(깜빡임)이 없고, 커버를 바꾸는 순간이 '나간 뒤'와 정확히 맞는다.
// 투명도는 쓰지 않는다 — opacity 가 걸리면 레코드 묶음이 평면으로 눌려 플래터 아래로 깔린다.
let swapGen = 0;
async function swapRecord() {
  const w = $("discWrap");
  // 옛 레코드가 아직 나가는 중이면 그대로 둔다 — 쌓인 새 곡 정보는 나간 뒤 한꺼번에 걸린다
  if (swapHidden && swapping) return;
  const gen = ++swapGen;
  // 새 레코드가 들어오던 중이면 지금 자리에서부터 다시 내보낸다(제자리로 튀지 않게)
  const from = getComputedStyle(w).translate;
  const start = from && from !== "none" ? from : "0 0";
  w.getAnimations().forEach((x) => x.cancel());
  swapping = true; swapHidden = true; updateArm();
  const OUT = "-260px 1500px", IN = "260px -1500px";
  try {
    const out = w.animate([{ translate: start }, { translate: OUT }],
      { duration: 650, easing: "cubic-bezier(.55, 0, .8, .3)", fill: "forwards" });
    swapAnim = out;
    await out.finished;
    if (gen !== swapGen) return;
    swapHidden = false;
    midQueue.splice(0).forEach((f) => f());
    // 새 커버가 그려질 틈을 한 프레임 준 뒤 들여온다(그동안 레코드는 무대 밖에 머문다)
    await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
    if (gen !== swapGen) return;
    const inn = w.animate([{ translate: IN }, { translate: "0 0" }],
      { duration: 750, easing: "cubic-bezier(.2, .7, .3, 1)", fill: "backwards" });
    out.cancel();
    swapAnim = inn;
    await inn.finished;
    if (gen !== swapGen) return;
  } catch (e) {
    if (gen !== swapGen) return;     // 다음 교체가 이어받았다
  }
  if (swapHidden) { swapHidden = false; midQueue.splice(0).forEach((f) => f()); }
  swapAnim = null; swapping = false; updateArm();
}

/* ── 톤암 ── */
let lastAngle = null;
/* 곡마다 바늘이 놓이는 골 — 새 앨범이면 바깥 첫 골에서, 같은 앨범의 다음 곡이면 지금 자리에서
   조금(랜덤하게) 안쪽으로 옮겨 시작하고, 곡이 흐르는 동안 그 곡 몫의 폭만큼 안쪽으로 나아간다 */
let armTrackKey = "", armAlbum = null, startR = R_OUT, spanR = 30, lastR = null;
function placeNeedle() {
  const on = track && track.index >= 0;
  const key = on ? `${track.index}\u0000${track.title}\u0000${track.artist}` : "";
  if (!on || key === armTrackKey) return;
  armTrackKey = key;
  const album = `${track.artist}\u0000${track.album || ""}`;
  const same = !!track.album && album === armAlbum && lastR !== null;
  armAlbum = album;
  const n = track.album ? items.filter((it) => it.album === track.album).length : 1;
  spanR = (R_OUT - R_IN) / clamp(n || 8, 4, 14);
  if (!same) startR = R_OUT - Math.random() * 8;
  else {
    startR = lastR - (3 + Math.random() * 9);                  // 조금만 안쪽으로, 매번 다르게
    if (startR - spanR < R_IN) startR = R_OUT - Math.random() * 10;   // 안쪽 끝이면 다시 바깥 골로
  }
  lastR = startR;
}
function needleRadius() {
  const f = duration > 0 ? clamp(position / duration, 0, 1) : 0;
  return clamp(startR - spanR * f, R_IN, R_OUT);
}

function updateArm() {
  const has = track && track.index >= 0 && playback && playback.state !== "stopped";
  let angle, tilt, lifted = false;
  if (!has) { angle = 89; tilt = tiltFor(16); }
  else {
    const rs = radiusScale();
    const r = needleRadius() * rs;
    lastR = lastR === null ? r : Math.min(lastR, r);       // 이 곡에서 바늘이 가장 안쪽까지 간 자리
    angle = angleFor(r);
    lifted = !playing() || swapping;
    tilt = tiltFor(lifted ? 56 : 29);   // 레코드 윗면 ≈ Z 27(플래터 위)
  }
  const big = lastAngle === null || Math.abs(angle - lastAngle) > 1.5;
  root.style.setProperty("--arm-time", big ? "1.1s" : ".45s");
  root.style.setProperty("--arm-ease", big ? "cubic-bezier(.45,0,.2,1)" : "linear");
  root.style.setProperty("--arm-angle", `${angle.toFixed(3)}deg`);
  root.style.setProperty("--arm-tilt", `${tilt.toFixed(3)}deg`);
  document.body.classList.toggle("lifted", lifted || !has);
  lastAngle = angle;
}

// 톤암 그림자 — 톤암 SVG 를 복제해 검은 실루엣으로
(() => {
  const c = $("armSvg").cloneNode(true);
  c.removeAttribute("id");
  c.querySelectorAll("[id]").forEach((n) => n.removeAttribute("id"));
  c.querySelector("defs") && c.querySelector("defs").remove();
  c.querySelectorAll("*").forEach((n) => { if (n.getAttribute("fill") && n.getAttribute("fill") !== "none") n.setAttribute("fill", "#000"); if (n.getAttribute("stroke")) n.setAttribute("stroke", "#000"); });
  $("armShadow").appendChild(c);
})();

/* ── 지금 곡 ── */
const DOTS = 30;
for (let i = 0; i < DOTS; i++) $("dots").appendChild(document.createElement("i"));
function drawTime() {
  const f = duration > 0 ? clamp(position / duration, 0, 1) : 0;
  const lit = Math.round(f * DOTS);
  [...$("dots").children].forEach((d, i) => d.classList.toggle("on", i < lit));
  $("npClock").textContent = `${fmt(position)} / ${fmt(duration)}`;
}
$("dots").addEventListener("click", (e) => {
  if (!(duration > 0)) return;
  const r = $("dots").getBoundingClientRect();
  Pine.send("seek", { position: clamp((e.clientX - r.left) / r.width, 0, 1) * duration });
});

function showTrack() {
  const on = track && track.index >= 0;
  $("npTitle").textContent = on ? (track.title || T("Untitled")) : T("Put a record on.");
  $("npArtist").textContent = on ? track.artist || "" : "";
  $("npAlbum").textContent = on ? track.album || "" : "";
  $("npHead").style.visibility = on ? "" : "hidden";
  const title = on ? (track.album || track.title || "") : "", artist = on ? track.artist || "" : "";
  const key = on ? `${track.artist}\u0000${track.album || track.title}` : "";
  whenHidden(() => {
    $("labelTitle").textContent = title;
    $("labelArtist").textContent = artist;
    if (key !== albumKey) { albumKey = key; applyColors(); }
  });
}
listen("track", (t) => {
  track = t;
  if (t.index >= 0) position = 0;      // 새 곡 — 이전 곡의 위치로 바늘을 계산하지 않게
  updateSide(); placeNeedle(); showTrack(); updateArm(); countPlayed();
});
listen("time", (t) => {
  // 위치가 크게 줄었다 = 곡이 바뀌는 중(곡 정보가 아직 안 왔을 수 있다) — 바늘은 곡 정보를 받은 뒤 옮긴다
  const jumpedBack = t.position < position - 1.5;
  position = t.position; duration = t.duration; drawTime();
  if (!jumpedBack) updateArm();
});
listen("items", (d) => { items = (d && d.items) || Pine.items || []; updateSide(); updateArm(); });
// 그림은 곡 정보보다 먼저 올 수 있다 — 잠깐 기다려 교체가 시작됐는지 본 뒤, 교체 중이면 옛 레코드가 나간 다음에 바꾼다
/* 앨범아트 — 그림이 실제로 바뀌면(앨범 이름이 같아도) 레코드를 교체한다.
   그림은 곡 정보보다 먼저 올 수 있어 잠깐 기다린 뒤 비교하고, 교체 중이면 옛 레코드가 나간 다음에 건다 */
let latestArt = null, artTimer = 0, artSeq = 0, labelFp = null;
function applyArt(src, info) {
  const img = $("labelImg");
  if (src) { img.hidden = false; img.src = src; } else { img.hidden = true; img.removeAttribute("src"); }
  labelFp = info.fp;
  sampled = info.color;
  applyColors();
}
async function checkArt() {
  const seq = ++artSeq;
  let src = null;
  if (latestArt) {
    try { src = await Pine.call("getArtwork"); } catch (e) { src = null; }
    if (!src) src = latestArt;                      // data: URL 을 못 받으면 주소로(색은 이름으로 정한다)
  }
  const info = await analyzeArt(src);
  if (seq !== artSeq) return;                       // 그새 다른 그림이 왔다
  const apply = () => applyArt(src, info);
  if (swapHidden) { midQueue.push(apply); return; }        // 이미 교체 중 — 나간 뒤에 건다
  const hasRecord = labelFp !== null && track && track.index >= 0;
  if (hasRecord && !sameArt(info.fp, labelFp)) {
    swapRecord();                                   // 같은 앨범 이름이어도 그림이 다르면 다른 레코드
    startR = R_OUT - Math.random() * 8; lastR = startR;     // 새 레코드는 바깥 골부터
    whenHidden(apply);
  } else apply();
}
listen("artwork", (a) => {
  latestArt = (a && a.url) || null;
  clearTimeout(artTimer);
  artTimer = setTimeout(checkArt, 250);
});
$("labelImg").addEventListener("error", () => { $("labelImg").hidden = true; });
listen("playback", (p) => {
  const was = playback ? playback.state : "stopped";
  playback = p;
  document.body.classList.toggle("playing", playing());
  $("playPath").setAttribute("d", playing() ? "M6 4h4v16H6zM14 4h4v16h-4z" : "M7 4v16l13-8z");
  $("startKnob").style.setProperty("--k", playing() ? "45deg" : "-45deg");
  setVolume(p.volume, p.muted);
  updateSide(); updateArm(); countPlayed();
  visitorsState(was, p.state);
  setLevels(playing());
});

/* 오늘 들은 곡 수 — 이 창에서 센다(브라우저 저장소, 날짜가 바뀌면 0) */
let lastCounted = "";
function today() { const d = new Date(); return `${d.getFullYear()}-${d.getMonth() + 1}-${d.getDate()}`; }
function readPlayed() {
  try { const o = JSON.parse(localStorage.getItem("spinroom.played") || "{}"); return o.d === today() ? o.n || 0 : 0; } catch (e) { return 0; }
}
function countPlayed() {
  const key = track && track.index >= 0 ? `${track.index}\u0000${track.title}\u0000${track.artist}` : "";
  let n = readPlayed();
  if (key && playing() && key !== lastCounted) {
    lastCounted = key; n += 1;
    try { localStorage.setItem("spinroom.played", JSON.stringify({ d: today(), n })); } catch (e) {}
  }
  $("npPlayed").textContent = n > 0 ? T("Played Today {n}", { n }) : "";
}

/* ── 단추 · 노브 ── */
$("bPrev").onclick = () => Pine.send("prev");
$("bNext").onclick = () => Pine.send("next");
$("bPlay").onclick = () => Pine.send("togglePlay");
$("discWrap").addEventListener("click", () => Pine.send("togglePlay"));
$("startKnob").addEventListener("click", () => Pine.send("togglePlay"));

const lamps = $("volLamps");
for (let i = 0; i < 9; i++) {
  const a = (-135 + i * (270 / 8) - 90) * Math.PI / 180;
  const l = document.createElement("i");
  l.style.left = `${Math.cos(a) * 54}px`; l.style.top = `${Math.sin(a) * 54}px`;
  lamps.appendChild(l);
}
let volume = 1, volSent = 0;
function setVolume(v, muted) {
  if (typeof v !== "number") return;
  volume = v;
  const shown = muted ? 0 : v;
  $("volKnob").style.setProperty("--k", `${-135 + 270 * shown}deg`);
  [...lamps.children].forEach((l, i) => l.classList.toggle("on", shown > 0.001 && i <= Math.round(shown * 8)));
}
function sendVolume(v) {
  v = clamp(v, 0, 1);
  setVolume(v, false);
  const now = performance.now();
  if (now - volSent > 40) { volSent = now; Pine.send("setVolume", { value: v }); }
  clearTimeout(sendVolume.t);
  sendVolume.t = setTimeout(() => Pine.send("setVolume", { value: v }), 60);
}
(() => {
  const k = $("volKnob");
  let y0 = 0, v0 = 0;
  k.addEventListener("pointerdown", (e) => { y0 = e.clientY; v0 = volume; k.setPointerCapture(e.pointerId); e.preventDefault(); });
  k.addEventListener("pointermove", (e) => { if (k.hasPointerCapture(e.pointerId)) sendVolume(v0 + (y0 - e.clientY) / 160); });
  k.addEventListener("wheel", (e) => { e.preventDefault(); sendVolume(volume - e.deltaY / 600); }, { passive: false });
})();

/* 음반 상자 */
function setCrate(open) {
  $("crate").hidden = !open;
  $("bCrate").classList.toggle("on", open);
  $("bCrate").setAttribute("aria-pressed", String(open));
  try { localStorage.setItem("spinroom.crate", open ? "1" : "0"); } catch (e) {}
}
$("bCrate").onclick = () => setCrate($("crate").hidden);
$("crateClose").onclick = () => setCrate(false);
document.addEventListener("keydown", (e) => { if (e.key === "Escape" && !$("crate").hidden) setCrate(false); });
document.addEventListener("mousedown", (e) => {
  if (!$("crate").hidden && !$("crate").contains(e.target) && !$("bCrate").contains(e.target)) setCrate(false);
});

/* ── 시간대 빛 ── */
const LIGHT = {
  morning: { tint: "rgba(255, 232, 196, .22)", a: .7, skew: -32, x: [8, 22, 36] },
  noon:    { tint: "rgba(255, 255, 255, 0)",   a: .55, skew: -8, x: [42, 54, 66] },
  sunset:  { tint: "rgba(255, 146, 104, .26)", a: .75, skew: 30, x: [58, 72, 86] },
  night:   { tint: "rgba(34, 44, 96, .42)",    a: .18, skew: 12, x: [62, 74, 86] },
};
for (let i = 0; i < 3; i++) $("light").appendChild(document.createElement("i"));
function timeOfDay() {
  const s = settings().timeOfDay || "auto";
  if (s !== "auto") return s;
  if (matchMedia("(prefers-color-scheme: dark)").matches) return "night";
  const h = new Date().getHours();
  return h >= 5 && h < 10 ? "morning" : h >= 10 && h < 16 ? "noon" : h >= 16 && h < 19 ? "sunset" : "night";
}
function applyLight() {
  const L = LIGHT[timeOfDay()] || LIGHT.noon;
  root.style.setProperty("--tint", L.tint);
  root.style.setProperty("--light-a", L.a);
  root.style.setProperty("--light-skew", `${L.skew}deg`);
  [...$("light").children].forEach((p, i) => { p.style.left = `${L.x[i]}%`; p.style.width = `${[7, 5, 6][i]}%`; });
}
setInterval(applyLight, 60000);
matchMedia("(prefers-color-scheme: dark)").addEventListener("change", applyLight);

/* ── 방문자 — 들을수록 하나씩 모여(설정 "방문자 수"까지), 저마다 다른 음역 · 춤으로 움직인다.
   멈추면 손 흔들고 떠나고, 일시정지면 존다 ── */
// 설 자리: 왼쪽 바닥 · 오른쪽 · 앞쪽 띠에 흩어 놓는다(겹치지 않게, 한 번만 만든다)
const SPOTS = (() => {
  const zones = [[20, 300, 330, 730, 26], [1030, 90, 1185, 735, 12], [330, 670, 1030, 742, 14], [300, 300, 420, 670, 6]];
  const out = [];
  let seed = 7;
  const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  for (const [x0, y0, x1, y1, n] of zones) {
    let tries = 0, made = 0;
    while (made < n && tries++ < 400) {
      const p = [Math.round(x0 + rnd() * (x1 - x0)), Math.round(y0 + rnd() * (y1 - y0))];
      if (out.every((q) => Math.hypot(q[0] - p[0], (q[1] - p[1]) * 1.6) > 38)) { out.push(p); made++; }
    }
  }
  return out;
})();
const visitors = [];
let listenSecs = 0;

/* 레코드 자리(무대 좌표의 타원) — 사람은 여기 서지 않는다.
   레코드는 판 안에서 돌린(rotateZ) 원을 눕힌(rotateX) 것이라 화면에선 가로로 긴 타원이 되고,
   그 바깥 상자가 곧 타원의 상자다. 교체 때 움직이지 않는 플래터(지름 640)로 재고 레코드(680)만큼 키운다 */
function recordZone() {
  const st = $("stage").getBoundingClientRect();
  const scale = st.width / 1200 || 1;
  const r = $("platter").getBoundingClientRect();
  const k = 680 / 640;
  return {
    cx: ((r.left + r.right) / 2 - st.left) / scale, cy: ((r.top + r.bottom) / 2 - st.top) / scale,
    rx: (r.width / 2) * k / scale + 18, ry: (r.height / 2) * k / scale + 26,   // 발 둘레 · 머리 높이만큼 여유
  };
}
function onRecord(spot, z) {
  const dx = (spot[0] - z.cx) / z.rx, dy = (spot[1] - 17 - z.cy) / z.ry;   // 몸 가운데(발에서 17px 위)로 잰다
  return dx * dx + dy * dy < 1;
}
function freeSpots() {
  const z = recordZone();
  return SPOTS.filter((s) => !visitors.some((v) => v.spot === s) && !onRecord(s, z));
}
// 창 크기 · 레코드 위치가 바뀌어 레코드 위에 서게 된 사람은 빈자리로 옮긴다
function relocateVisitors() {
  const z = recordZone();
  for (const v of visitors) {
    if (!onRecord(v.spot, z)) continue;
    const free = freeSpots();
    if (!free.length) { v.el.classList.add("leave"); setTimeout(() => v.el.remove(), 700); visitors.splice(visitors.indexOf(v), 1); continue; }
    v.spot = free[Math.floor(Math.random() * free.length)];
    v.el.style.left = `${v.spot[0]}px`; v.el.style.top = `${v.spot[1]}px`;
    v.el.style.zIndex = String(v.spot[1]);
    v.el.style.setProperty("--size", (0.82 + (v.spot[1] / 750) * 0.36).toFixed(3));
  }
}
let relocateTimer = 0;
function relocateSoon() { clearTimeout(relocateTimer); relocateTimer = setTimeout(relocateVisitors, 1100); }   // 턴테이블 이동(1s)이 끝난 뒤
addEventListener("resize", relocateSoon);
const pick = (a, h) => a[Math.abs(h) % a.length];
const maxVisitors = () => clamp(Number(settings().maxVisitors ?? 18), 0, SPOTS.length);
function figure(seed) {
  const skin = pick(["#f2c9a5", "#e0ac84", "#b97c55", "#8a5a3c"], seed);
  const hair = pick(["#3b2a20", "#1f1d1c", "#c9863c", "#7a4a2a", "#e6d6b8", "#a0a0a8", "#d0573f"], seed >> 3);
  const top = pick(["#e8603c", "#f2b134", "#3f7a6a", "#5b6fd6", "#e88bb0", "#ffffff", "#2e5d70", "#9b6ad6", "#58b368"], seed >> 6);
  const pants = pick(["#2b3550", "#3d3d3d", "#6b4b2a", "#47553a", "#5b6fd6", "#c9b48a"], seed >> 9);
  const phones = (seed >> 12) % 3 === 0, cap = (seed >> 14) % 4 === 0, longHair = (seed >> 16) % 3 === 0;
  const r = (x, y, w, h, c) => `<rect x="${x}" y="${y}" width="${w}" height="${h}" fill="${c}"/>`;
  return `<svg viewBox="0 0 8 14"><g class="body">${[
    `<g class="head">${r(2, 0, 4, 2, hair)}${r(2, 2, 4, 3, skin)}${r(2, 2, 1, 1, hair)}${r(3, 3, 1, 1, "#222")}${r(5, 3, 1, 1, "#222")}`,
    longHair ? r(1, 1, 1, 4, hair) + r(6, 1, 1, 4, hair) : "",
    cap ? r(1, 0, 6, 1, top) + r(5, 1, 3, 1, top) : "",
    phones ? r(1, 1, 1, 3, "#222") + r(6, 1, 1, 3, "#222") + r(1, 0, 6, 1, "#222") : "", "</g>",
    r(1, 5, 6, 5, top),
    `<g class="arm-l">${r(0, 5, 1, 4, top)}${r(0, 9, 1, 1, skin)}</g>`,
    `<g class="arm-r">${r(7, 5, 1, 4, top)}${r(7, 9, 1, 1, skin)}</g>`,
    `<g class="leg-l">${r(2, 10, 2, 3, pants)}${r(1, 13, 3, 1, "#222")}</g>`,
    `<g class="leg-r">${r(4, 10, 2, 3, pants)}${r(4, 13, 3, 1, "#222")}</g>`,
  ].join("")}</g></svg><span class="zz">z</span>`;
}
// 춤 — 각자 음역(저음 · 중음 · 고음)의 박자를 따라 다른 동작
const MOVES = ["hop", "sway", "arms", "bob", "step", "twist", "clap", "jump"];
const BANDS = { low: [0, 5], mid: [7, 14], high: [15, 22] };
function addVisitor() {
  if (settings().visitors === false || visitors.length >= maxVisitors()) return;
  const free = freeSpots();
  if (!free.length) return;
  const spot = free[Math.floor(Math.random() * free.length)];
  const seed = Math.floor(Math.random() * 1e9);
  const el = document.createElement("div");
  el.className = "visitor arrive";
  const depth = 0.82 + (spot[1] / 750) * 0.36;           // 앞(아래)일수록 조금 크게
  el.style.left = `${spot[0]}px`; el.style.top = `${spot[1]}px`;
  el.style.zIndex = String(spot[1]);
  el.style.setProperty("--size", depth.toFixed(3));
  el.innerHTML = figure(seed);
  $("visitors").appendChild(el);
  requestAnimationFrame(() => requestAnimationFrame(() => el.classList.remove("arrive")));
  const band = pick(Object.keys(BANDS), seed >> 4);
  visitors.push({
    el, spot, seed, band, move: pick(MOVES, seed >> 7), alt: pick(MOVES, seed >> 10),
    svg: el.querySelector("svg"), body: el.querySelector(".body"), head: el.querySelector(".head"),
    armL: el.querySelector(".arm-l"), armR: el.querySelector(".arm-r"), legL: el.querySelector(".leg-l"), legR: el.querySelector(".leg-r"),
    env: 0, avg: 0, kick: 0, side: 1, beats: 0, phase: Math.random() * Math.PI * 2, gain: 0.7 + Math.random() * 0.6,
  });
}
function visitorsLeave() {
  visitors.splice(0).forEach((v, i) => {
    setTimeout(() => {
      v.el.classList.remove("sleep");
      resetPose(v);
      v.el.classList.add("waving");
      setTimeout(() => { v.el.classList.add("leave"); setTimeout(() => v.el.remove(), 700); }, 1300);
    }, i * 120);
  });
}
function visitorsState(was, now) {
  for (const v of visitors) { v.el.classList.toggle("sleep", now === "paused"); if (now !== "playing") resetPose(v); }
  if (now === "stopped" && was !== "stopped") { visitorsLeave(); listenSecs = 0; }
}
setInterval(() => {
  if (settings().visitors === false) { if (visitors.length) visitorsLeave(); return; }
  while (visitors.length > maxVisitors()) {
    const v = visitors.pop(); v.el.classList.add("leave"); setTimeout(() => v.el.remove(), 700);
  }
  if (!playing()) return;
  listenSecs += 1;
  // 처음엔 빨리 모이고(4초부터 6초마다), 열 명이 넘으면 15초마다
  const every = visitors.length < 10 ? 6 : 15;
  if (listenSecs >= 4 && (listenSecs - 4) % every === 0) addVisitor();
}, 1000);

// 소리 — 24 대역 스펙트럼(audio 권한, 재생 중에만 받는다)
let offSpectrum = null, bands = null, danceRaf = 0, lastDance = 0;
function setLevels(on) {
  if (on && !offSpectrum) {
    offSpectrum = Pine.subscribe("spectrum", (sp) => { bands = sp.bands; }, 30);
    if (!danceRaf) { lastDance = performance.now(); danceRaf = requestAnimationFrame(dance); }
  } else if (!on && offSpectrum) { offSpectrum(); offSpectrum = null; bands = null; }
}
function bandEnergy(name) {
  if (!bands) return 0;
  const [a, b] = BANDS[name];
  let m = 0;
  for (let i = a; i <= b && i < bands.length; i++) m = Math.max(m, bands[i]);
  return m;
}
function resetPose(v) {
  v.svg.style.transform = "";
  for (const k of ["body", "head", "armL", "armR", "legL", "legR"]) v[k].removeAttribute("transform");
}
function dance(now) {
  const dt = Math.min(0.05, (now - lastDance) / 1000); lastDance = now;
  const t = now / 1000;
  const E = { low: bandEnergy("low"), mid: bandEnergy("mid"), high: bandEnergy("high") };
  for (const v of visitors) {
    if (v.el.classList.contains("waving")) continue;
    const e = E[v.band];
    // 빠르게 오르고 천천히 내리는 포락선 + 평균보다 튀면 박자(kick)
    v.env = e > v.env ? e : v.env * Math.pow(0.08, dt);
    v.avg += (e - v.avg) * Math.min(1, dt * 1.8);
    v.cool = Math.max(0, (v.cool || 0) - dt);
    if (e - v.avg > 0.07 && e > 0.25 && v.cool === 0) { v.kick = 1; v.cool = 0.18; v.side = -v.side; v.beats++; }
    v.kick *= Math.pow(0.004, dt);
    const k = v.kick * v.gain, en = clamp((v.env - 0.2) * 1.6, 0, 1) * v.gain;
    const move = v.beats % 16 < 12 ? v.move : v.alt;       // 가끔 다른 동작으로 바꾼다
    let tx = 0, ty = 0, rot = 0, sy = 1, sx = 1, aL = 0, aR = 0, lL = 0, lR = 0, hd = 0;
    const sw = Math.sin(t * 3.2 + v.phase);
    switch (move) {
      case "hop":   ty = -k * 6; aL = aR = k * 30; break;
      case "jump":  ty = -k * 10; aL = aR = k * 150; break;
      case "sway":  rot = sw * en * 12; aL = -sw * en * 30; aR = sw * en * 30; break;
      case "arms":  aL = aR = 60 + k * 110 * v.side; ty = -k * 2; break;
      case "bob":   sy = 1 - k * 0.12; hd = k * 1.2; aL = aR = k * 20; break;
      case "step":  tx = v.side * k * 4 + sw * en * 2; lL = v.side > 0 ? k * 25 : 0; lR = v.side < 0 ? -k * 25 : 0; break;
      case "twist": sx = v.side; rot = v.side * k * 8; aL = aR = 40 * en; break;
      case "clap":  aL = 70 + k * 40; aR = 70 + k * 40; ty = -k * 2; hd = k; break;
    }
    if (!(en > 0.02 || k > 0.02)) { tx = ty = rot = hd = 0; aL = aR = lL = lR = 0; sy = sx = 1; }
    v.svg.style.transform = `translate(${tx.toFixed(2)}px, ${ty.toFixed(2)}px) rotate(${rot.toFixed(2)}deg) scale(${sx}, ${sy.toFixed(3)})`;
    v.head.setAttribute("transform", `translate(0 ${hd.toFixed(2)})`);
    v.armL.setAttribute("transform", `rotate(${aL.toFixed(1)} 0.5 5.5)`);
    v.armR.setAttribute("transform", `rotate(${(-aR).toFixed(1)} 7.5 5.5)`);
    v.legL.setAttribute("transform", `rotate(${lL.toFixed(1)} 3 10)`);
    v.legR.setAttribute("transform", `rotate(${lR.toFixed(1)} 5 10)`);
  }
  danceRaf = offSpectrum ? requestAnimationFrame(dance) : 0;
}

/* ── 설정 ── */
const PLACE = { left: 540, center: 640, right: 740 };
function applySettings() {
  const s = settings();
  root.style.setProperty("--world-x", `${PLACE[s.placement] || PLACE.center}px`);
  applyColors();
  applyLight();
  if (s.visitors === false && visitors.length) visitorsLeave();
  relocateSoon();
}
Pine.on("settings", applySettings);

Pine.ready.then(() => {
  applySettings();
  showTrack(); countPlayed(); updateArm();
  try { if (localStorage.getItem("spinroom.crate") === "1") setCrate(true); } catch (e) {}
});
applyLight();
updateArm();

/* 필름 그레인 — 작은 잡음 그림을 한 번 만들어 깐다 */
(() => {
  const c = document.createElement("canvas"); c.width = c.height = 180;
  const g = c.getContext("2d"), im = g.createImageData(180, 180);
  for (let i = 0; i < im.data.length; i += 4) {
    const v = 110 + Math.random() * 145;
    im.data[i] = im.data[i + 1] = im.data[i + 2] = v; im.data[i + 3] = 255;
  }
  g.putImageData(im, 0, 0);
  root.style.setProperty("--grain", `url(${c.toDataURL()})`);
})();
})();
