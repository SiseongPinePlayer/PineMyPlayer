/* Music Server — 전면 디스플레이 · L/R 애널라이저 · 업커밍 */
(() => {
const $ = (id) => document.getElementById(id);
const T = (s, a) => (Pine.t ? Pine.t(s, a) : s);
function listen(name, fn) {
  Pine.on(name, fn);
  queueMicrotask(() => { if (Pine.last && Pine.last[name]) fn(Pine.last[name]); });
}
function el(tag, cls, text) {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (text !== undefined) e.textContent = text;
  return e;
}
const fmt = (s) => {
  if (!(s > 0)) return "0:00";
  s = Math.floor(s);
  const h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60), x = String(s % 60).padStart(2, "0");
  return h ? `${h}:${String(m).padStart(2, "0")}:${x}` : `${m}:${x}`;
};
function colourFor(text) {
  let h = 0;
  for (const c of String(text || "")) h = (h * 31 + c.codePointAt(0)) >>> 0;
  return `hsl(${h % 360} 28% 30%)`;
}

let track = null, playback = null, items = [], queue = null;
let position = 0, duration = 0;

/* ── 전면 디스플레이 ── */
listen("track", (t) => {
  track = t;
  const on = t && t.index >= 0;
  $("dTitle").textContent = on ? (t.title || T("Untitled")) : T("Not playing");
  $("dArtist").textContent = on ? t.artist || "" : "";
  $("dAlbum").textContent = on ? t.album || "" : "";
  $("dFormat").textContent = on && t.format ? t.format.toUpperCase() : "";
  renderUpNext();
});
listen("playback", (p) => {
  playback = p;
  const st = p.state === "playing" ? "PLAY" : p.state === "paused" ? "PAUSE" : "STOP";
  $("dState").textContent = st;
  document.body.classList.toggle("playing", p.state === "playing");
  const mode = [p.shuffle ? "SHUFFLE" : "", ["", "REPEAT 1", "REPEAT ALL", "ONCE"][p.repeat] || ""].filter(Boolean).join(" · ");
  $("dMode").textContent = mode;
  setStreams(p.state === "playing");
  renderUpNext();
});
listen("artwork", (a) => {
  const img = $("art");
  if (a && a.url) { img.hidden = false; img.src = a.url; } else { img.hidden = true; img.removeAttribute("src"); }
});
$("art").addEventListener("error", () => { $("art").hidden = true; });
function showOutput(o) {
  if (!o || !o.sampleRate) { $("dRate").textContent = ""; return; }
  const k = o.sampleRate / 1000;
  $("dRate").textContent = `${Number.isInteger(k) ? k : k.toFixed(1)} kHz` + (o.bits ? ` / ${o.bits} bit` : "");
}
listen("output", showOutput);

function drawTime() {
  const f = duration > 0 ? Math.min(1, position / duration) : 0;
  $("barFill").style.width = `${f * 100}%`;
  $("barKnob").style.left = `${f * 100}%`;
  $("tPos").textContent = fmt(position);
  $("tDur").textContent = fmt(duration);
}
listen("time", (t) => { position = t.position; duration = t.duration; drawTime(); });
$("bar").addEventListener("click", (e) => {
  if (!(duration > 0)) return;
  const r = $("bar").getBoundingClientRect();
  const f = Math.min(1, Math.max(0, (e.clientX - r.left) / r.width));
  Pine.send("seek", { position: f * duration });
});

/* ── 업커밍 ── */
const UPNEXT_MAX = 50;
let upFrame = 0;
function renderUpNext() { if (!upFrame) upFrame = requestAnimationFrame(() => { upFrame = 0; drawUpNext(); }); }
function upNextRows() {
  if (queue && Array.isArray(queue.upNext)) {
    const source = queue.attached ? items : (queue.items || []);
    const rows = [];
    for (const i of queue.upNext) {
      const it = source[i];
      if (it) rows.push({ it, reserved: !rows.length && i === queue.reserved });
      if (rows.length >= UPNEXT_MAX) break;
    }
    return { rows, clickable: !!queue.attached };
  }
  const cur = track ? track.index : -1;
  return { rows: items.slice(cur + 1, cur + 1 + UPNEXT_MAX).map((it) => ({ it, reserved: false })), clickable: true };
}
function drawUpNext() {
  // 지금 셔플인지는 playback 이 바로 알린다(queue 의 shuffle 은 큐가 바뀔 때만 새로 온다).
  const shuffled = playback ? !!playback.shuffle : !!(queue && queue.shuffle);
  $("nextMode").hidden = !shuffled;
  const list = $("upNext");
  list.textContent = "";
  const { rows, clickable } = upNextRows();
  rows.forEach(({ it, reserved }, n) => {
    const li = el("li", reserved ? "reserved" : "");
    li.appendChild(el("span", "no", reserved ? "▶" : String(n + 1)));
    const th = el("span", "th", (it.album || it.title || "♪").trim().charAt(0));
    th.style.background = colourFor(it.album || it.title);
    if (it.art) {
      const img = new Image();
      img.alt = ""; img.decoding = "async"; img.loading = "lazy";
      img.onerror = () => img.remove();
      img.src = `${it.art}?size=160`;
      th.appendChild(img);
    }
    li.appendChild(th);
    const tx = el("div", "tx");
    tx.appendChild(el("div", "t1", it.title || T("Untitled")));
    tx.appendChild(el("div", "t2", [it.artist, it.album].filter(Boolean).join(" — ")));
    li.appendChild(tx);
    li.appendChild(el("span", "tm", it.time ? fmt(it.time) : ""));
    if (clickable) {
      li.classList.add("click");
      li.addEventListener("dblclick", () => Pine.send("playIndex", { index: it.index }));
      li.addEventListener("contextmenu", (e) => {
        if (!Pine.hasFeature || !Pine.hasFeature("itemMenu")) return;
        e.preventDefault();
        Pine.call("showItemMenu", { index: it.index }).catch(() => {});
      });
    }
    list.appendChild(li);
  });
  if (!rows.length) list.appendChild(el("li", "empty", T("Nothing up next")));
}
listen("items", (d) => { items = (d && d.items) || Pine.items || []; renderUpNext(); });
listen("queue", (q) => { queue = q; renderUpNext(); });

/* ── L / R 애널라이저 ── */
const N = 59;
const FREQ_LABELS = [[31, "31"], [63, "63"], [125, "125"], [250, "250"], [500, "500"], [1000, "1k"], [2000, "2k"], [4000, "4k"], [8000, "8k"], [16000, "16k"]];
const DB_LINES = [0, -20, -40, -60];
let FLOOR = -80, freqs = null;
const chans = ["L", "R"].map((k) => ({
  key: k, cv: $(`cv${k}`), db: $(`db${k}`),
  target: new Float32Array(N), cur: new Float32Array(N), peak: new Float32Array(N), hold: new Float32Array(N),
  w: 0, h: 0, ctx: null,
}));
let style = "led", peaksOn = true;

function readSettings(v) {
  if (!v) return;
  if (v.analyzer) style = v.analyzer;
  if (v.peaks !== undefined && v.peaks !== null) peaksOn = !!v.peaks;
  wake();
}
listen("settings", (s) => readSettings(s && s.values));

function resize() {
  const dpr = window.devicePixelRatio || 1;
  for (const c of chans) {
    const r = c.cv.getBoundingClientRect();
    c.w = r.width; c.h = r.height;
    c.cv.width = Math.max(1, Math.round(r.width * dpr));
    c.cv.height = Math.max(1, Math.round(r.height * dpr));
    c.ctx = c.cv.getContext("2d");
    c.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }
  for (const c of chans) draw(c);
}
new ResizeObserver(resize).observe($("analyzer"));

const css = (name) => getComputedStyle(document.documentElement).getPropertyValue(name).trim();
const PAD_L = 30, PAD_B = 14, PAD_T = 4, PAD_R = 4;
// x 자리: 대역은 로그 간격이므로 0…N-1 을 고르게. 라벨 주파수 → 같은 로그 축.
const fx = (f) => {
  const lo = freqs ? freqs[0] : 25, hi = freqs ? freqs[N - 1] : 20000;
  return Math.log(f / lo) / Math.log(hi / lo);
};

function draw(c) {
  const g = c.ctx; if (!g) return;
  const W = c.w, H = c.h;
  const pw = W - PAD_L - PAD_R, ph = H - PAD_T - PAD_B;
  g.clearRect(0, 0, W, H);
  if (pw <= 10 || ph <= 10) return;
  const accent = css("--pine-accent") || "#f5a524";
  const grid = css("--an-grid"), label = css("--an-label");

  // 눈금
  g.font = "9px -apple-system, sans-serif";
  g.fillStyle = label; g.strokeStyle = grid; g.lineWidth = 1;
  g.textAlign = "right"; g.textBaseline = "middle";
  for (const d of DB_LINES) {
    const y = Math.round(PAD_T + ph * (d / FLOOR)) + 0.5;
    g.beginPath(); g.moveTo(PAD_L, y); g.lineTo(W - PAD_R, y); g.stroke();
    g.fillText(String(d), PAD_L - 5, y);
  }
  g.textAlign = "center"; g.textBaseline = "top";
  for (const [f, t] of FREQ_LABELS) {
    const x = PAD_L + pw * fx(f);
    if (x < PAD_L || x > W - PAD_R) continue;
    g.fillText(t, x, H - PAD_B + 3);
  }

  const bw = pw / N, gap = Math.max(1, Math.min(3, bw * 0.28));
  const grad = g.createLinearGradient(0, PAD_T + ph, 0, PAD_T);
  grad.addColorStop(0, "#c9ccd3");
  grad.addColorStop(0.62, "#eef0f4");
  grad.addColorStop(0.74, accent);
  grad.addColorStop(0.9, accent);
  grad.addColorStop(0.97, "#e5484d");
  const base = PAD_T + ph;

  if (style === "curve") {
    const pts = [];
    for (let i = 0; i < N; i++) pts.push([PAD_L + bw * (i + 0.5), base - ph * c.cur[i]]);
    g.beginPath(); g.moveTo(pts[0][0], base); g.lineTo(pts[0][0], pts[0][1]);
    for (let i = 0; i < N - 1; i++) {
      const p0 = pts[Math.max(0, i - 1)], p1 = pts[i], p2 = pts[i + 1], p3 = pts[Math.min(N - 1, i + 2)];
      g.bezierCurveTo(p1[0] + (p2[0] - p0[0]) / 6, p1[1] + (p2[1] - p0[1]) / 6,
                      p2[0] - (p3[0] - p1[0]) / 6, p2[1] - (p3[1] - p1[1]) / 6, p2[0], p2[1]);
    }
    const lastX = pts[N - 1][0];
    g.save();
    g.lineTo(lastX, base); g.closePath();
    g.globalAlpha = 0.22; g.fillStyle = grad; g.fill();
    g.restore();
    g.beginPath(); g.moveTo(pts[0][0], pts[0][1]);
    for (let i = 0; i < N - 1; i++) {
      const p0 = pts[Math.max(0, i - 1)], p1 = pts[i], p2 = pts[i + 1], p3 = pts[Math.min(N - 1, i + 2)];
      g.bezierCurveTo(p1[0] + (p2[0] - p0[0]) / 6, p1[1] + (p2[1] - p0[1]) / 6,
                      p2[0] - (p3[0] - p1[0]) / 6, p2[1] - (p3[1] - p1[1]) / 6, p2[0], p2[1]);
    }
    g.strokeStyle = grad; g.lineWidth = 1.6; g.stroke();
  } else {
    g.fillStyle = grad;
    const SEG = 3, SGAP = 1.2;
    for (let i = 0; i < N; i++) {
      const v = c.cur[i]; if (v <= 0.002) continue;
      const x = PAD_L + bw * i + gap / 2, w = bw - gap, h = ph * v;
      if (style === "led") {
        const segs = Math.floor(h / (SEG + SGAP));
        for (let s = 0; s < segs; s++) g.fillRect(x, base - (s + 1) * (SEG + SGAP) + SGAP, w, SEG);
      } else {
        g.fillRect(x, base - h, w, h);
      }
    }
  }
  if (peaksOn) {
    g.fillStyle = accent;
    for (let i = 0; i < N; i++) {
      const p = c.peak[i]; if (p <= 0.01) continue;
      g.fillRect(PAD_L + bw * i + gap / 2, Math.round(base - ph * p) - 1, bw - gap, 2);
    }
  }
}

let raf = 0, last = 0, streaming = false;
function frame(now) {
  const dt = Math.min(0.05, (now - last) / 1000); last = now;
  const fall = Math.pow(0.85, dt * 30);
  let busy = streaming;
  for (const c of chans) {
    let mx = 0;
    for (let i = 0; i < N; i++) {
      const v = Math.max(c.target[i], c.cur[i] * fall);
      c.cur[i] = v < 0.002 ? 0 : v;
      if (c.cur[i] >= c.peak[i]) { c.peak[i] = c.cur[i]; c.hold[i] = 0.7; }
      else if (c.hold[i] > 0) c.hold[i] -= dt;
      else c.peak[i] = Math.max(0, c.peak[i] - dt * 0.6);
      if (c.cur[i] > 0 || c.peak[i] > 0) busy = true;
      if (c.target[i] > mx) mx = c.target[i];
    }
    c.db.textContent = mx > 0.001 ? `${(FLOOR * (1 - mx)).toFixed(1)} dB` : "-∞ dB";
    draw(c);
  }
  raf = busy ? requestAnimationFrame(frame) : 0;
}
function wake() { if (!raf) { last = performance.now(); raf = requestAnimationFrame(frame); } }

let offSpec = null;
function setStreams(on) {
  if (on && !offSpec) {
    streaming = true;
    offSpec = Pine.subscribe("spectrum", (s) => {
      const f = s.fine;
      if (!f) return;
      if (f.floor) FLOOR = f.floor;
      if (!freqs && f.freqs) freqs = f.freqs;
      for (let i = 0; i < N; i++) { chans[0].target[i] = f.left[i] || 0; chans[1].target[i] = f.right[i] || 0; }
      wake();
    }, 30, { detail: "fine" });
  } else if (!on && offSpec) {
    offSpec(); offSpec = null; streaming = false;
    for (const c of chans) c.target.fill(0);
    wake();
  }
}

Pine.ready.then(() => {
  readSettings(Pine.settings);
  Pine.call("getOutput").then(showOutput).catch(() => {});
  Pine.call("getQueue").then((q) => { queue = q; renderUpNext(); }).catch(() => {});
  resize();
});
matchMedia("(prefers-color-scheme: dark)").addEventListener("change", () => { for (const c of chans) draw(c); });
})();
