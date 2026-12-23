/* Robo Groove — a cute CC0 robot (RobotExpressive by Tomás Laulhé) dancing on a mirror stage.
 *   · it dances while the music plays; the dance speeds up and slows down with the detected tempo
 *   · big beats now and then trigger a special move (jump, thumbs-up, nod, punch) and a surprised face
 *   · a new song gets a wave; pause/stop → it idles
 *   · three coloured lights orbit it — bass, mids and treble set their strength; its eyes glow with the treble
 *   · a ring of 118 bars around it is the spectrum (bass in front, treble behind); mirror floor, dust, bloom
 * No libraries: the .glb is parsed by hand (robot-data.js) — node animation, skinning and morph targets in WebGL 2.
 */
(async () => {
  /* ── palettes ── */
  const PALETTES = {
    vapor:  ["#ff71ce", "#01cdfe", "#b967ff"],
    neon:   ["#38d4ff", "#7a4bff", "#ff4fb0"],
    aurora: ["#4dffc3", "#25b6ff", "#a35cff"],
    sunset: ["#ffb35c", "#ff4f7b", "#8f5bff"],
    ice:    ["#bfe8ff", "#4fa8ff", "#8f8bff"],
    fire:   ["#ffd166", "#ff6b35", "#e0245e"],
  };
  const QUALITY = { low: 0.6, medium: 0.85, high: 1.25 };   // render scale cap × CSS pixels

  /* ── shaders ── */
  const COMMON = `#version 300 es
precision highp float;
uniform mat4 uVP; uniform vec3 uCam; uniform float uTime, uBass, uMid, uHigh, uEnergy, uBeat, uMirror;
uniform vec3 uC0, uC1, uC2; uniform sampler2D uSpec;
#define TAU 6.2831853
float spec(float x) { return texture(uSpec, vec2((clamp(x, 0., 1.) * 58. + .5) / 64., .5)).r; }
vec3 pal(float t) { t = fract(t);
  return t < 1. / 3. ? mix(uC0, uC1, t * 3.) : t < 2. / 3. ? mix(uC1, uC2, t * 3. - 1.) : mix(uC2, uC0, t * 3. - 2.); }
float hash(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
`;
  const QUAD_VS = `#version 300 es
in vec2 aPos; out vec2 vNdc;
void main() { vNdc = aPos; gl_Position = vec4(aPos, 0.9999, 1.); }`;

  // background: dark room, horizon glow in the palette, a soft overhead beam, stars
  const BG_FS = COMMON + `
uniform mat4 uInvVP; in vec2 vNdc; out vec4 o;
void main() {
  vec4 w = uInvVP * vec4(vNdc, 1., 1.);
  vec3 d = normalize(w.xyz / w.w - uCam);
  float h = d.y;
  vec3 col = mix(vec3(.010, .008, .030), vec3(.002, .002, .010), smoothstep(0., .6, h));
  col += pal(atan(d.z, d.x) / TAU + uTime * .01) * exp(-abs(h) * 9.) * (.10 + uEnergy * .25);
  col += uC1 * pow(max(dot(d, normalize(vec3(0., 1., 0.))), 0.), 6.) * (.04 + uHigh * .08);
  vec2 sp = vec2(atan(d.z, d.x), h) * 60.;
  vec2 g = floor(sp), f = fract(sp) - .5; float s = hash(g);
  col += step(.985, s) * smoothstep(.12, 0., length(f)) * smoothstep(.05, .3, h) * (.5 + .5 * sin(uTime * 3. + s * 50.)) * .8;
  o = vec4(col, 1.);
}`;

  // the robot — glossy toy plastic; rigid parts follow their bones, the hands are skinned, the face has morphs
  const ROBOT_VS = COMMON + `
in vec3 aPos; in vec3 aNor; in vec4 aJoints; in vec4 aWeights; in vec3 aM0; in vec3 aM1; in vec3 aM2;
uniform mat4 uModel; uniform mat4 uJoints[48]; uniform float uSkinned; uniform vec3 uMW;
out vec3 vPos; out vec3 vNor;
void main() {
  vec3 p = aPos + aM0 * uMW.x + aM1 * uMW.y + aM2 * uMW.z;
  mat4 M = uModel;
  if (uSkinned > .5) {
    mat4 sk = aWeights.x * uJoints[int(aJoints.x)] + aWeights.y * uJoints[int(aJoints.y)]
            + aWeights.z * uJoints[int(aJoints.z)] + aWeights.w * uJoints[int(aJoints.w)];
    M = uModel * sk;
  }
  vec4 w = M * vec4(p, 1.);
  vPos = w.xyz; vNor = normalize(mat3(M) * aNor);
  gl_Position = uVP * vec4(w.x, w.y * uMirror, w.z, 1.);
}`;
  const ROBOT_FS = COMMON + `
uniform vec3 uBase; uniform float uRough, uGlow;
uniform vec3 uLP[4]; uniform vec3 uLC[4];
in vec3 vPos; in vec3 vNor; out vec4 o;
void main() {
  vec3 cam = vec3(uCam.x, uCam.y * uMirror, uCam.z);
  vec3 N = normalize(vNor), V = normalize(cam - vPos);
  if (dot(N, V) < 0.) N = -N;
  float a2 = pow(uRough, 4.), NV = max(dot(N, V), 1e-3);
  vec3 col = uBase * mix(uC2 * .03 + .02, uC0 * .05 + .05, N.y * .5 + .5);
  for (int i = 0; i < 4; i++) {
    vec3 L = uLP[i] - vPos; float d = length(L); L /= d;
    float att = 1. / (1. + d * d * 9.);
    float NL = dot(N, L), wrap = max((NL + .2) / 1.2, 0.);
    vec3 H = normalize(L + V);
    float NH = max(dot(N, H), 0.), VH = max(dot(V, H), 0.);
    float D = a2 / (3.14159 * pow(NH * NH * (a2 - 1.) + 1., 2.));
    float F = .04 + .96 * pow(1. - VH, 5.);
    float sp = D * F / (4. * NV + 1e-3) * max(NL, 0.);
    col += uLC[i] * att * (uBase * wrap + sp);
  }
  col += mix(uC0, uC1, .5) * pow(1. - NV, 3.) * (.08 + uEnergy * .3);
  col += pal(.15 + uTime * .03) * uGlow;
  col = col / (1. + col * .6);
  o = vec4(pow(col, vec3(1. / 2.2)) * (uMirror > 0. ? 1. : .55), 1.);
}`;

  // spectrum bars: one cube, instanced around a circle
  const BAR_VS = COMMON + `
in vec3 aPos; in vec3 aNor;
uniform float uCount, uRadius;
out vec3 vCol; out float vTop; out float vS;
void main() {
  float i = float(gl_InstanceID);
  float a = i / uCount * TAU;
  float band = abs(fract(i / uCount + .5) - .5) * 2.;     // 0 at the front (bass) … 1 at the back (treble)
  float s = spec(band);
  float h = .006 + s * .11 * (1. + uBeat * .3);
  vec3 p = aPos; p.y += .5; p *= vec3(.014, h, .014);
  float c = cos(a), sn = sin(a);
  vec3 q = vec3(p.x * c + p.z * sn, p.y, -p.x * sn + p.z * c);  // x along the circle, z outward
  q += vec3(sn, 0., c) * uRadius;
  vCol = pal(band * .9 + uTime * .02) * (.08 + s * .6 + uBeat * .15);
  vTop = aPos.y + .5; vS = s;
  gl_Position = uVP * vec4(q.x, q.y * uMirror, q.z, 1.);
}`;
  const BAR_FS = COMMON + `
in vec3 vCol; in float vTop; in float vS; out vec4 o;
void main() {
  vec3 c = vCol * (.35 + .65 * vTop) + vec3(1.) * pow(vTop, 14.) * vS * .35;
  o = vec4(c * (uMirror > 0. ? 1. : .45), 1.);
}`;

  // floor: dark gloss over the reflection, neon grid, light pools under each lamp, glow under the ring
  const FLOOR_VS = COMMON + `
in vec2 aPos; out vec3 vW;
void main() { vW = vec3(aPos.x * 6., 0., aPos.y * 6.); gl_Position = uVP * vec4(vW, 1.); }`;
  const FLOOR_FS = COMMON + `
uniform vec3 uLP[4]; uniform vec3 uLC[4]; uniform float uRadius;
in vec3 vW; out vec4 o;
void main() {
  float r = length(vW.xz);
  vec2 g = abs(fract(vW.xz * 6.) - .5);
  float fw = fwidth(vW.x * 6.) + fwidth(vW.z * 6.);
  float line = smoothstep(fw * 1.2 + .01, 0., min(g.x, g.y));
  vec3 col = vec3(.004, .004, .012) + pal(r * .2 + uTime * .02) * line * .10 * exp(-r * .7);
  for (int i = 0; i < 4; i++) {
    float d = length(vW.xz - uLP[i].xz);
    col += uLC[i] * exp(-d * d * 18.) * .05 / (1. + uLP[i].y * 3.);
  }
  col += pal(.2 + uTime * .02) * exp(-pow((r - uRadius) * 22., 2.)) * (.05 + uEnergy * .25);
  float alpha = mix(.62, 1., smoothstep(1., 4., r));
  float fade = smoothstep(5.5, 2.5, r);
  o = vec4(col * fade, alpha * fade);
}`;

  // dust drifting up through the light
  const DUST_VS = COMMON + `
uniform float uPx;
out vec3 vCol; out float vA;
float hu(uint x) { x ^= x >> 16; x *= 0x7feb352du; x ^= x >> 15; x *= 0x846ca68bu; x ^= x >> 16; return float(x) / 4294967295.; }
void main() {
  uint id = uint(gl_VertexID);
  float a = hu(id * 3u) * TAU, r = .15 + sqrt(hu(id * 3u + 1u)) * 1.1, h0 = hu(id * 3u + 2u);
  float y = fract(h0 + uTime * (.012 + hu(id + 77u) * .02)) * 1.1;
  a += uTime * .05 + sin(uTime * .3 + h0 * 20.) * .1;
  vec3 p = vec3(cos(a) * r, y, sin(a) * r);
  vec4 cp = uVP * vec4(p, 1.);
  gl_Position = cp;
  float s = spec(h0);
  gl_PointSize = clamp(uPx * (.6 + s * 1.5) / cp.w, 1., 9.);
  vCol = pal(h0 + uTime * .02);
  vA = (.12 + s * .7 + uBeat * .2) * smoothstep(0., .1, y) * smoothstep(1.1, .8, y);
}`;
  const DUST_FS = `#version 300 es
precision highp float;
in vec3 vCol; in float vA; out vec4 o;
void main() { float d = length(gl_PointCoord - .5) * 2.; float k = max(1. - d, 0.); o = vec4(vCol * vA * k * k, 1.); }`;

  const COMP_VS = `#version 300 es
in vec2 aPos; out vec2 vUv;
void main() { vUv = aPos * .5 + .5; gl_Position = vec4(aPos, 0., 1.); }`;
  const COMP_FS = `#version 300 es
precision highp float;
uniform sampler2D uA; uniform float uBeat, uTime;
in vec2 vUv; out vec4 o;
void main() {
  vec2 uv = vUv, c = uv - .5;
  float k = .0018 + uBeat * .006;
  vec3 col = vec3(texture(uA, uv + c * k).r, texture(uA, uv).g, texture(uA, uv - c * k).b);
  vec3 bl = textureLod(uA, uv, 2.).rgb * .2 + textureLod(uA, uv, 3.5).rgb * .35 + textureLod(uA, uv, 5.).rgb * .45;
  col += max(bl - .1, 0.) * (.8 + uBeat * .5);
  col *= 1. - dot(c, c) * .9;
  col += (fract(sin(dot(gl_FragCoord.xy + uTime, vec2(12.9898, 78.233))) * 43758.5453) - .5) / 255.;
  o = vec4(col, 1.);
}`;

  /* ── GL setup ── */
  const canvas = document.getElementById("scene");
  const gl = canvas.getContext("webgl2", { antialias: false, alpha: false, depth: false, stencil: false, powerPreference: "high-performance" });
  await Pine.ready;
  if (!gl) { document.getElementById("nogl").hidden = false; console.error("WebGL 2 is not available"); return; }
  canvas.addEventListener("webglcontextlost", (e) => e.preventDefault());
  canvas.addEventListener("webglcontextrestored", () => location.reload());

  function shader(type, src, label) {
    const s = gl.createShader(type);
    gl.shaderSource(s, src); gl.compileShader(s);
    if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) console.error(`shader ${label}: ${gl.getShaderInfoLog(s)}`);
    return s;
  }
  function program(vs, fs, label, attribs = ["aPos", "aNor", "aUv"]) {
    const p = gl.createProgram();
    gl.attachShader(p, shader(gl.VERTEX_SHADER, vs, label + " vs"));
    gl.attachShader(p, shader(gl.FRAGMENT_SHADER, fs, label + " fs"));
    attribs.forEach((a, i) => gl.bindAttribLocation(p, i, a));
    gl.linkProgram(p);
    if (!gl.getProgramParameter(p, gl.LINK_STATUS)) console.error(`program ${label}: ${gl.getProgramInfoLog(p)}`);
    const loc = {};
    const n = gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS);
    for (let i = 0; i < n; i++) { const u = gl.getActiveUniform(p, i); loc[u.name.replace(/\[0\]$/, "")] = gl.getUniformLocation(p, u.name); }
    return { p, loc };
  }
  const P = {
    bg: program(QUAD_VS, BG_FS, "background"),
    robot: program(ROBOT_VS, ROBOT_FS, "robot", ["aPos", "aNor", "aJoints", "aWeights", "aM0", "aM1", "aM2"]),
    bar: program(BAR_VS, BAR_FS, "bars"),
    floor: program(FLOOR_VS, FLOOR_FS, "floor"),
    dust: program(DUST_VS, DUST_FS, "dust"),
    comp: program(COMP_VS, COMP_FS, "composite"),
  };

  function vao(build) { const v = gl.createVertexArray(); gl.bindVertexArray(v); build(); gl.bindVertexArray(null); return v; }
  function attrib(loc, data, size) {
    const b = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, b); gl.bufferData(gl.ARRAY_BUFFER, data, gl.STATIC_DRAW);
    gl.enableVertexAttribArray(loc); gl.vertexAttribPointer(loc, size, gl.FLOAT, false, 0, 0);
  }
  const quadVAO = vao(() => attrib(0, new Float32Array([-1, -1, 3, -1, -1, 3]), 2));
  const floorVAO = vao(() => attrib(0, new Float32Array([-1, -1, 1, -1, -1, 1, -1, 1, 1, -1, 1, 1]), 2));
  const emptyVAO = gl.createVertexArray();

  // a unit cube with normals for the bars
  const cube = [], cubeN = [];
  const faces = [[0, 1], [0, -1], [1, 1], [1, -1], [2, 1], [2, -1]];
  for (const [ax, sg] of faces) {
    const u = (ax + 1) % 3, v = (ax + 2) % 3;
    const corner = (a, b) => { const p = [0, 0, 0]; p[ax] = 0.5 * sg; p[u] = a; p[v] = b; return p; };
    const q = [corner(-.5, -.5), corner(.5, -.5), corner(.5, .5), corner(-.5, -.5), corner(.5, .5), corner(-.5, .5)];
    for (const p of q) { cube.push(...p); const n = [0, 0, 0]; n[ax] = sg; cubeN.push(...n); }
  }
  const cubeVAO = vao(() => { attrib(0, new Float32Array(cube), 3); attrib(1, new Float32Array(cubeN), 3); });

  const specTex = gl.createTexture();
  gl.bindTexture(gl.TEXTURE_2D, specTex);
  gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1);
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.R8, 64, 1, 0, gl.RED, gl.UNSIGNED_BYTE, new Uint8Array(64));
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
  const specBytes = new Uint8Array(64);

  /* ── render target: colour (mip-mapped for bloom) + depth ── */
  let target = null;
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
  let cfg = { robotColor: "white", moves: true, palette: "random", sensitivity: 100, autoRotate: true, quality: "high", lyrics: true, autoHide: true };
  let scale = 1, cssW = 0, cssH = 0;
  const dprNow = () => Math.min(2, window.devicePixelRatio || 1);
  const capScale = () => (QUALITY[cfg.quality] || QUALITY.high) * dprNow();
  function rebuildTarget() {
    const w = Math.max(16, Math.round(cssW * scale)), h = Math.max(16, Math.round(cssH * scale));
    if (target && target.w === w && target.h === h) return;
    if (target) { gl.deleteTexture(target.tex); gl.deleteRenderbuffer(target.depth); gl.deleteFramebuffer(target.fb); }
    target = makeTarget(w, h);
  }
  function resize() {
    cssW = innerWidth; cssH = innerHeight;
    canvas.width = Math.round(cssW * dprNow()); canvas.height = Math.round(cssH * dprNow());
    scale = Math.min(scale, capScale());
    rebuildTarget();
  }
  addEventListener("resize", resize);

  /* ── audio (same analysis as Neon Tide) ── */
  const NB = 59, aim = new Float32Array(NB), S = new Float32Array(NB);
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
      aim[k] = clamp01((((floor * (1 - v)) + 52) / 44) * gain);
    }
    let b = 0; for (let k = 0; k < 15; k++) b += aim[k];
    rawBass = b / 15;
  }
  function setPlaying(on) {
    playing = on;
    if (on && !specOff) specOff = Pine.subscribe("spectrum", onSpectrum, 60, { detail: "fine" });
    if (!on && specOff) { specOff(); specOff = null; aim.fill(0); rawBass = 0; }
  }
  const avg = (a, b) => { let s = 0; for (let k = a; k < b; k++) s += S[k]; return s / (b - a); };
  function updateAudio(dt, now) {
    const up = 1 - Math.exp(-dt * 28), down = 1 - Math.exp(-dt * 6);
    for (let k = 0; k < NB; k++) { const d = aim[k] - S[k]; S[k] += d * (d > 0 ? up : down); specBytes[k] = S[k] * 255; }
    bass = avg(0, 15); mid = avg(15, 40); high = avg(40, NB);
    energy = bass * 0.45 + mid * 0.35 + high * 0.2;
    bassAvg += (rawBass - bassAvg) * (1 - Math.exp(-dt * 1.6));
    if (playing && rawBass > 0.28 && rawBass > bassAvg * 1.22 + 0.05 && now - lastBeat > 0.24) {
      onBeat(now, rawBass);
      lastBeat = now; beat = Math.min(1, beat + 0.9 * (0.5 + rawBass));
    }
    beat *= Math.exp(-dt * 4.2);
  }

  /* ── colours: glide to a new palette ── */
  const hex = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16) / 255);
  let colsNow = PALETTES.vapor.map(hex), colsFrom = colsNow, colsTo = colsNow, colT = 1, lastPal = "vapor";
  function newPalette(force) {
    let name = cfg.palette;
    if (name === "random" || !PALETTES[name] || force) {
      const names = Object.keys(PALETTES).filter((n) => n !== lastPal);
      name = cfg.palette !== "random" && PALETTES[cfg.palette] && !force ? cfg.palette : names[Math.floor(Math.random() * names.length)];
    }
    lastPal = name;
    let c = PALETTES[name].map(hex);
    if (Math.random() < 0.5) c = [c[1], c[0], c[2]];
    colsFrom = colsNow; colsTo = c; colT = 0;
  }

  /* ── tiny matrix kit (column-major) ── */
  function perspective(fovy, aspect, n, f) {
    const t = 1 / Math.tan(fovy / 2), nf = 1 / (n - f);
    return new Float32Array([t / aspect, 0, 0, 0, 0, t, 0, 0, 0, 0, (f + n) * nf, -1, 0, 0, 2 * f * n * nf, 0]);
  }
  function lookAt(e, c, up) {
    let zx = e[0] - c[0], zy = e[1] - c[1], zz = e[2] - c[2]; let l = Math.hypot(zx, zy, zz); zx /= l; zy /= l; zz /= l;
    let xx = up[1] * zz - up[2] * zy, xy = up[2] * zx - up[0] * zz, xz = up[0] * zy - up[1] * zx; l = Math.hypot(xx, xy, xz); xx /= l; xy /= l; xz /= l;
    const yx = zy * xz - zz * xy, yy = zz * xx - zx * xz, yz = zx * xy - zy * xx;
    return new Float32Array([xx, yx, zx, 0, xy, yy, zy, 0, xz, yz, zz, 0,
      -(xx * e[0] + xy * e[1] + xz * e[2]), -(yx * e[0] + yy * e[1] + yz * e[2]), -(zx * e[0] + zy * e[1] + zz * e[2]), 1]);
  }
  function mul(a, b) {
    const o = new Float32Array(16);
    for (let c = 0; c < 4; c++) for (let r = 0; r < 4; r++) {
      let s = 0; for (let k = 0; k < 4; k++) s += a[k * 4 + r] * b[c * 4 + k]; o[c * 4 + r] = s;
    }
    return o;
  }
  function invert(m) {
    const a = m, o = new Float32Array(16);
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

  /* ── the robot: parse the .glb ── */
  const glb = Uint8Array.from(atob(window.ROBOT_GLB), (c) => c.charCodeAt(0));
  const gdv = new DataView(glb.buffer);
  const jsonLen = gdv.getUint32(12, true);
  const J = JSON.parse(new TextDecoder().decode(glb.subarray(20, 20 + jsonLen)));
  const binStart = 20 + jsonLen + 8, binLen = gdv.getUint32(20 + jsonLen, true);
  const binBuf = glb.buffer.slice(binStart, binStart + binLen);
  const COMPS = { 5126: [Float32Array, 4, gl.FLOAT], 5123: [Uint16Array, 2, gl.UNSIGNED_SHORT], 5121: [Uint8Array, 1, gl.UNSIGNED_BYTE], 5125: [Uint32Array, 4, gl.UNSIGNED_INT] };
  const NC = { SCALAR: 1, VEC2: 2, VEC3: 3, VEC4: 4, MAT4: 16 };
  function acc(i) {
    const a = J.accessors[i], bv = J.bufferViews[a.bufferView];
    const [T, size, glType] = COMPS[a.componentType], n = NC[a.type];
    const off = (bv.byteOffset || 0) + (a.byteOffset || 0);
    const data = new T(binBuf.slice(off, off + a.count * n * size));
    return { data, n, glType, count: a.count, min: a.min, max: a.max };
  }
  function bufAttr(loc, a) {
    const b = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, b); gl.bufferData(gl.ARRAY_BUFFER, a.data, gl.STATIC_DRAW);
    gl.enableVertexAttribArray(loc); gl.vertexAttribPointer(loc, a.n, a.glType, false, 0, 0);
  }

  // what to draw: every primitive of every mesh node
  const ROLE = { Main: "body", Grey: "metal", Black: "face" };
  const draws = [];
  J.nodes.forEach((node, ni) => {
    if (node.mesh === undefined) return;
    for (const prim of J.meshes[node.mesh].primitives) {
      const pos = acc(prim.attributes.POSITION), idx = acc(prim.indices);
      const targets = prim.targets || [];
      const v = vao(() => {
        bufAttr(0, pos); bufAttr(1, acc(prim.attributes.NORMAL));
        if (prim.attributes.JOINTS_0 !== undefined) { bufAttr(2, acc(prim.attributes.JOINTS_0)); bufAttr(3, acc(prim.attributes.WEIGHTS_0)); }
        targets.slice(0, 3).forEach((t, k) => bufAttr(4 + k, acc(t.POSITION)));
        const ib = gl.createBuffer(); gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, ib); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, idx.data, gl.STATIC_DRAW);
      });
      draws.push({ node: ni, skin: node.skin, vao: v, count: idx.count, itype: idx.glType,
                   role: ROLE[J.materials[prim.material].name] || "body", morph: targets.length > 0, min: pos.min, max: pos.max });
    }
  });
  const skins = (J.skins || []).map((s) => ({ joints: s.joints, ibm: acc(s.inverseBindMatrices).data, out: new Float32Array(48 * 16), meshNode: 0 }));
  draws.forEach((d) => { if (d.skin !== undefined) skins[d.skin].meshNode = d.node; });   // bind with the mesh node's transform, as three.js does

  // node hierarchy and animations
  const NN = J.nodes.length;
  const kids = J.nodes.map((n) => n.children || []);
  const roots = J.scenes[J.scene || 0].nodes;
  function restPose() {
    const T = new Float32Array(NN * 3), R = new Float32Array(NN * 4), Sc = new Float32Array(NN * 3), W = new Float32Array(NN * 3);
    J.nodes.forEach((n, i) => {
      T.set(n.translation || [0, 0, 0], i * 3); R.set(n.rotation || [0, 0, 0, 1], i * 4); Sc.set(n.scale || [1, 1, 1], i * 3);
      if (n.weights) W.set(n.weights.slice(0, 3), i * 3);
    });
    return { T, R, S: Sc, W };
  }
  const REST = restPose();
  const ANIMS = {};
  for (const a of J.animations || []) {
    let dur = 0;
    const channels = a.channels.map((c) => {
      const s = a.samplers[c.sampler], times = acc(s.input).data, vals = acc(s.output).data;
      dur = Math.max(dur, times[times.length - 1]);
      return { node: c.target.node, path: c.target.path, times, vals, step: s.interpolation === "STEP" };
    });
    ANIMS[a.name] = { name: a.name, dur, channels };
  }
  function copyPose(src, dst) { dst.T.set(src.T); dst.R.set(src.R); dst.S.set(src.S); dst.W.set(src.W); }
  function samplePose(anim, time, pose) {
    copyPose(REST, pose);
    for (const ch of anim.channels) {
      const t = ch.times, n = t.length;
      let k = 0;
      if (time >= t[n - 1]) k = n - 1;
      else { let lo = 0, hi = n - 1; while (hi - lo > 1) { const m = (lo + hi) >> 1; if (t[m] <= time) lo = m; else hi = m; } k = lo; }
      const k2 = Math.min(k + 1, n - 1);
      const f = ch.step || k2 === k ? 0 : Math.min(1, Math.max(0, (time - t[k]) / (t[k2] - t[k])));
      const v = ch.vals;
      if (ch.path === "rotation") {
        let x0 = v[k * 4], y0 = v[k * 4 + 1], z0 = v[k * 4 + 2], w0 = v[k * 4 + 3];
        let x1 = v[k2 * 4], y1 = v[k2 * 4 + 1], z1 = v[k2 * 4 + 2], w1 = v[k2 * 4 + 3];
        if (x0 * x1 + y0 * y1 + z0 * z1 + w0 * w1 < 0) { x1 = -x1; y1 = -y1; z1 = -z1; w1 = -w1; }
        let x = x0 + (x1 - x0) * f, y = y0 + (y1 - y0) * f, z = z0 + (z1 - z0) * f, w = w0 + (w1 - w0) * f;
        const l = Math.hypot(x, y, z, w) || 1;
        pose.R.set([x / l, y / l, z / l, w / l], ch.node * 4);
      } else if (ch.path === "weights") {
        const m = v.length / n;
        for (let j = 0; j < Math.min(3, m); j++) pose.W[ch.node * 3 + j] = v[k * m + j] + (v[k2 * m + j] - v[k * m + j]) * f;
      } else {
        const arr = ch.path === "translation" ? pose.T : pose.S;
        for (let j = 0; j < 3; j++) arr[ch.node * 3 + j] = v[k * 3 + j] + (v[k2 * 3 + j] - v[k * 3 + j]) * f;
      }
    }
  }
  function blendPose(a, b, k, out) {          // out = a → b by k
    for (let i = 0; i < NN * 3; i++) { out.T[i] = a.T[i] + (b.T[i] - a.T[i]) * k; out.S[i] = a.S[i] + (b.S[i] - a.S[i]) * k; out.W[i] = a.W[i] + (b.W[i] - a.W[i]) * k; }
    for (let i = 0; i < NN; i++) {
      const o = i * 4; let d = 0; for (let j = 0; j < 4; j++) d += a.R[o + j] * b.R[o + j];
      const sg = d < 0 ? -1 : 1; let l = 0;
      for (let j = 0; j < 4; j++) { out.R[o + j] = a.R[o + j] + (b.R[o + j] * sg - a.R[o + j]) * k; l += out.R[o + j] ** 2; }
      l = Math.sqrt(l) || 1; for (let j = 0; j < 4; j++) out.R[o + j] /= l;
    }
  }
  function trs(t, r, s, o) {
    const [x, y, z, w] = r, x2 = x + x, y2 = y + y, z2 = z + z;
    const xx = x * x2, xy = x * y2, xz = x * z2, yy = y * y2, yz = y * z2, zz = z * z2, wx = w * x2, wy = w * y2, wz = w * z2;
    o[0] = (1 - (yy + zz)) * s[0]; o[1] = (xy + wz) * s[0]; o[2] = (xz - wy) * s[0]; o[3] = 0;
    o[4] = (xy - wz) * s[1]; o[5] = (1 - (xx + zz)) * s[1]; o[6] = (yz + wx) * s[1]; o[7] = 0;
    o[8] = (xz + wy) * s[2]; o[9] = (yz - wx) * s[2]; o[10] = (1 - (xx + yy)) * s[2]; o[11] = 0;
    o[12] = t[0]; o[13] = t[1]; o[14] = t[2]; o[15] = 1;
    return o;
  }
  const world = Array.from({ length: NN }, () => new Float32Array(16));
  const local = new Float32Array(16), IDENT = new Float32Array([1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1]);
  function computeWorld(pose) {
    const walk = (i, parent) => {
      trs(pose.T.subarray(i * 3, i * 3 + 3), pose.R.subarray(i * 4, i * 4 + 4), pose.S.subarray(i * 3, i * 3 + 3), local);
      world[i].set(mul(parent, local));
      for (const c of kids[i]) walk(c, world[i]);
    };
    for (const r of roots) walk(r, IDENT);
  }
  // fit the rest pose into a 0.5-tall box standing on the floor, facing the camera
  computeWorld(REST);
  const lo = [Infinity, Infinity, Infinity], hi = [-Infinity, -Infinity, -Infinity];
  for (const d of draws) {
    if (d.skin !== undefined || !d.min) continue;
    const m = world[d.node];
    for (let c = 0; c < 8; c++) {
      const p = [c & 1 ? d.max[0] : d.min[0], c & 2 ? d.max[1] : d.min[1], c & 4 ? d.max[2] : d.min[2]];
      for (let j = 0; j < 3; j++) {
        const v = m[j] * p[0] + m[4 + j] * p[1] + m[8 + j] * p[2] + m[12 + j];
        lo[j] = Math.min(lo[j], v); hi[j] = Math.max(hi[j], v);
      }
    }
  }
  const FIT = 0.5 / (hi[1] - lo[1]);
  const FACING = 0;                                                   // radians around y
  const rootM = mul(
    new Float32Array([Math.cos(FACING) * FIT, 0, -Math.sin(FACING) * FIT, 0, 0, FIT, 0, 0, Math.sin(FACING) * FIT, 0, Math.cos(FACING) * FIT, 0, 0, 0, 0, 1]),
    new Float32Array([1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, -(lo[0] + hi[0]) / 2, -lo[1], -(lo[2] + hi[2]) / 2, 1]));

  /* ── choreography ── */
  const poseA = restPose(), poseB = restPose(), pose = restPose();
  let cur = null, prev = null, fade = 1, danceRate = 1, faceSurprise = 0;
  const beatTimes = [];
  function play(name, once = false) {
    const a = ANIMS[name]; if (!a) return;
    if (!once && cur && cur.anim === a && !cur.once) return;
    prev = cur; fade = prev ? 0 : 1;
    cur = { anim: a, time: once ? 0 : (cur && cur.anim === a ? cur.time : 0), once };
  }
  const baseAnim = () => (playing ? "Dance" : "Idle");
  let lastMove = -100;
  function onBeat(now, strength) {
    const iv = now - lastBeat;
    if (iv > 0.25 && iv < 1.2) { beatTimes.push(iv); if (beatTimes.length > 10) beatTimes.shift(); }
    if (strength > 0.55) faceSurprise = Math.min(1, faceSurprise + 0.6);
    if (cfg.moves && playing && strength > 0.6 && now - lastMove > 14 && Math.random() < 0.3 && !(cur && cur.once)) {
      lastMove = now;
      play(["Jump", "ThumbsUp", "Yes", "Punch", "Jump"][Math.floor(Math.random() * 5)], true);
    }
  }
  function updateRobot(dt) {
    if (!cur) play(baseAnim());
    if (!cur.once && cur.anim.name !== baseAnim()) play(baseAnim());
    // tempo: assume one loop of the dance is 8 beats
    let target = 1;
    if (beatTimes.length >= 4) {
      const s = [...beatTimes].sort((a, b) => a - b), period = s[s.length >> 1];
      target = Math.min(1.45, Math.max(0.7, (ANIMS.Dance.dur / 8) / period));
    }
    danceRate += (target * (0.85 + energy * 0.3) - danceRate) * (1 - Math.exp(-dt * 1.5));
    const rate = cur.anim.name === "Dance" ? danceRate : 1;
    cur.time += dt * rate;
    if (cur.once && cur.time >= cur.anim.dur) { cur.time = cur.anim.dur; play(baseAnim()); }
    else if (!cur.once) cur.time %= cur.anim.dur;
    if (prev) { prev.time = prev.once ? Math.min(prev.time + dt, prev.anim.dur) : (prev.time + dt) % prev.anim.dur; }
    fade = Math.min(1, fade + dt / 0.35);
    samplePose(cur.anim, cur.time, poseB);
    if (prev && fade < 1) { samplePose(prev.anim, prev.time, poseA); blendPose(poseA, poseB, fade * fade * (3 - 2 * fade), pose); }
    else { copyPose(poseB, pose); prev = null; }
    faceSurprise *= Math.exp(-dt * 2.5);
    computeWorld(pose);
    for (const s of skins) {
      const bind = world[s.meshNode];
      s.joints.forEach((j, k) => s.out.set(mul(mul(world[j], s.ibm.subarray(k * 16, k * 16 + 16)), bind), k * 16));
    }
  }
  const COLORS = { white: [0.62, 0.63, 0.68], orange: [0.59, 0.29, 0.038], mint: [0.3, 0.78, 0.62], pink: [0.92, 0.42, 0.62], sky: [0.35, 0.62, 0.95] };

  /* ── camera: slow orbit, drag to look around, scroll to zoom ── */
  let yawDrag = 0, pitchDrag = 0, zoom = 1, dragging = null, orbit = 0;
  canvas.addEventListener("pointerdown", (e) => { dragging = { x: e.clientX, y: e.clientY }; canvas.setPointerCapture(e.pointerId); canvas.classList.add("dragging"); });
  canvas.addEventListener("pointermove", (e) => {
    if (!dragging) return;
    yawDrag -= (e.clientX - dragging.x) * 0.006;
    pitchDrag = Math.max(-0.25, Math.min(0.6, pitchDrag + (e.clientY - dragging.y) * 0.004));
    dragging = { x: e.clientX, y: e.clientY };
  });
  const endDrag = () => { dragging = null; canvas.classList.remove("dragging"); };
  canvas.addEventListener("pointerup", endDrag);
  canvas.addEventListener("pointercancel", endDrag);
  canvas.addEventListener("wheel", (e) => { e.preventDefault(); zoom = Math.max(0.55, Math.min(2.2, zoom * Math.exp(e.deltaY * 0.0015))); }, { passive: false });

  /* ── frame ── */
  const RADIUS = 0.5, BARS = 118, DUST = { low: 500, medium: 900, high: 1500 };
  let last = performance.now(), mtime = 0, ema = 1 / 60, lastAdapt = 0;
  function setCommon(prog, vp, cam, mirror) {
    const L = prog.loc;
    gl.useProgram(prog.p);
    if (L.uVP) gl.uniformMatrix4fv(L.uVP, false, vp);
    if (L.uCam) gl.uniform3fv(L.uCam, cam);
    gl.uniform1f(L.uTime, mtime);
    if (L.uBass) gl.uniform1f(L.uBass, bass);
    if (L.uMid) gl.uniform1f(L.uMid, mid);
    if (L.uHigh) gl.uniform1f(L.uHigh, high);
    if (L.uEnergy) gl.uniform1f(L.uEnergy, energy);
    if (L.uBeat) gl.uniform1f(L.uBeat, beat);
    if (L.uMirror) gl.uniform1f(L.uMirror, mirror);
    if (L.uC0) { gl.uniform3fv(L.uC0, colsNow[0]); gl.uniform3fv(L.uC1, colsNow[1]); gl.uniform3fv(L.uC2, colsNow[2]); }
    if (L.uSpec) gl.uniform1i(L.uSpec, 0);
  }
  function lights() {
    const P3 = [], C3 = [];
    const inten = [0.3 + bass * 1.1 + beat * 0.9, 0.26 + mid * 1.1, 0.22 + high * 1.3];
    for (let i = 0; i < 3; i++) {
      const a = mtime * (0.35 + i * 0.12) + i * 2.094;
      P3.push(Math.cos(a) * 0.36, 0.12 + i * 0.13 + 0.06 * Math.sin(mtime * 0.7 + i), Math.sin(a) * 0.36);
      C3.push(...colsNow[i].map((v) => v * inten[i]));
    }
    P3.push(0.25, 0.9, 0.7); C3.push(0.22, 0.22, 0.26);          // a soft white key light from the front
    return [new Float32Array(P3), new Float32Array(C3)];
  }
  function drawRobot(vp, cam, mirror, LP, LC) {
    setCommon(P.robot, vp, cam, mirror);
    const L = P.robot.loc;
    gl.uniform3fv(L.uLP, LP); gl.uniform3fv(L.uLC, LC);
    const body = COLORS[cfg.robotColor] || COLORS.white;
    for (const d of draws) {
      if (d.skin !== undefined) { gl.uniformMatrix4fv(L.uModel, false, rootM); gl.uniformMatrix4fv(L.uJoints, false, skins[d.skin].out); gl.uniform1f(L.uSkinned, 1); }
      else { gl.uniformMatrix4fv(L.uModel, false, mul(rootM, world[d.node])); gl.uniform1f(L.uSkinned, 0); }
      const w = d.morph ? pose.W.subarray(d.node * 3, d.node * 3 + 3) : [0, 0, 0];
      gl.uniform3f(L.uMW, w[0], Math.min(1, w[1] + faceSurprise), w[2]);
      if (d.role === "body") { gl.uniform3fv(L.uBase, body); gl.uniform1f(L.uRough, 0.32); gl.uniform1f(L.uGlow, 0); }
      else if (d.role === "metal") { gl.uniform3f(L.uBase, 0.16, 0.16, 0.19); gl.uniform1f(L.uRough, 0.45); gl.uniform1f(L.uGlow, 0); }
      else { gl.uniform3f(L.uBase, 0.02, 0.02, 0.03); gl.uniform1f(L.uRough, 0.2); gl.uniform1f(L.uGlow, 0.05 + high * 0.3 + beat * 0.25); }
      gl.bindVertexArray(d.vao);
      gl.drawElements(gl.TRIANGLES, d.count, d.itype, 0);
    }
  }
  function drawBars(vp, cam, mirror) {
    setCommon(P.bar, vp, cam, mirror);
    gl.uniform1f(P.bar.loc.uCount, BARS); gl.uniform1f(P.bar.loc.uRadius, RADIUS);
    gl.bindVertexArray(cubeVAO);
    gl.drawArraysInstanced(gl.TRIANGLES, 0, 36, BARS);
  }

  function frame(nowMs) {
    const rdt = Math.min(0.1, (nowMs - last) / 1000); last = nowMs;
    const dt = Math.min(rdt, 0.05), now = nowMs / 1000;
    ema += (rdt - ema) * 0.05;
    if (now - lastAdapt > 2) {
      lastAdapt = now;
      let ns = scale;
      if (ema > 1 / 45) ns = Math.max(0.35, scale * 0.85);
      else if (ema < 1 / 57 && scale < capScale()) ns = Math.min(capScale(), scale * 1.08);
      if (Math.abs(ns - scale) > 0.01) { scale = ns; rebuildTarget(); }
    }
    updateAudio(dt, now);
    mtime += dt * (0.6 + energy * 1.1 + beat * 0.6);
    if (colT < 1) {
      colT = Math.min(1, colT + dt / 2.5);
      const k = colT * colT * (3 - 2 * colT);
      colsNow = colsFrom.map((c, i) => c.map((v, j) => v + (colsTo[i][j] - v) * k));
    }
    if (cfg.autoRotate && !dragging) orbit += dt * (0.1 + energy * 0.08);

    // camera
    const yaw = orbit + yawDrag + Math.sin(mtime * 0.21) * 0.15;
    const pitch = 0.42 + pitchDrag + Math.sin(mtime * 0.13) * 0.05;
    const dist = (1.6 - bass * 0.06 - beat * 0.04) * zoom;
    const tgt = [Math.sin(now * 37) * beat * 0.003, 0.2 + Math.cos(now * 41) * beat * 0.003, 0];
    const cam = [tgt[0] + Math.cos(pitch) * Math.sin(yaw) * dist, tgt[1] + Math.sin(pitch) * dist, tgt[2] + Math.cos(pitch) * Math.cos(yaw) * dist];
    if (cam[1] < 0.02) cam[1] = 0.02;
    const proj = perspective(0.62, target.w / target.h, 0.02, 30);
    const vp = mul(proj, lookAt(cam, tgt, [0, 1, 0]));
    const [LP, LC] = lights();
    updateRobot(dt);

    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, specTex);
    gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, 64, 1, gl.RED, gl.UNSIGNED_BYTE, specBytes);

    gl.bindFramebuffer(gl.FRAMEBUFFER, target.fb);
    gl.viewport(0, 0, target.w, target.h);
    gl.clearColor(0, 0, 0, 1);
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    gl.disable(gl.CULL_FACE);

    // 1 · background
    gl.disable(gl.DEPTH_TEST); gl.depthMask(false); gl.disable(gl.BLEND);
    setCommon(P.bg, vp, cam, 1);
    gl.uniformMatrix4fv(P.bg.loc.uInvVP, false, invert(vp));
    gl.bindVertexArray(quadVAO); gl.drawArrays(gl.TRIANGLES, 0, 3);

    // 2 · reflection (everything mirrored under the floor)
    gl.enable(gl.DEPTH_TEST); gl.depthMask(true); gl.depthFunc(gl.LEQUAL);
    drawRobot(vp, cam, -1, LP, LC);   // lit in real space, seen from the mirrored camera
    drawBars(vp, cam, -1);

    // 3 · glossy floor over the reflection
    gl.enable(gl.BLEND); gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
    setCommon(P.floor, vp, cam, 1);
    gl.uniform3fv(P.floor.loc.uLP, LP); gl.uniform3fv(P.floor.loc.uLC, LC); gl.uniform1f(P.floor.loc.uRadius, RADIUS);
    gl.bindVertexArray(floorVAO); gl.drawArrays(gl.TRIANGLES, 0, 6);
    gl.disable(gl.BLEND);

    // 4 · the real things
    drawRobot(vp, cam, 1, LP, LC);
    drawBars(vp, cam, 1);

    // 5 · dust
    gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE); gl.depthMask(false);
    setCommon(P.dust, vp, cam, 1);
    gl.uniform1f(P.dust.loc.uPx, target.h * 0.02);
    gl.bindVertexArray(emptyVAO); gl.drawArrays(gl.POINTS, 0, DUST[cfg.quality] || DUST.high);
    gl.disable(gl.BLEND); gl.depthMask(true);

    gl.bindTexture(gl.TEXTURE_2D, target.tex);
    gl.generateMipmap(gl.TEXTURE_2D);

    // 6 · bloom + finish to the screen
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    gl.viewport(0, 0, canvas.width, canvas.height);
    gl.disable(gl.DEPTH_TEST);
    gl.useProgram(P.comp.p);
    gl.uniform1i(P.comp.loc.uA, 0);
    gl.uniform1f(P.comp.loc.uBeat, beat); gl.uniform1f(P.comp.loc.uTime, now % 100);
    gl.bindVertexArray(quadVAO); gl.drawArrays(gl.TRIANGLES, 0, 3);

    requestAnimationFrame(frame);
  }

  /* ── settings ── */
  function applySettings(s) {
    const prev = { ...cfg };
    cfg = Object.assign(cfg, s || {});
    if (prev.quality !== cfg.quality) { scale = capScale(); resize(); }
    if (prev.palette !== cfg.palette) newPalette(false);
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
      if (cfg.autoHide && playing && !dock.matches(":hover") && !dragging) document.body.classList.add("idle");
    }, 3200);
  }
  addEventListener("mousemove", poke);
  addEventListener("mousedown", poke);
  addEventListener("keydown", (e) => {
    poke();
    if (e.target instanceof HTMLInputElement) return;
    if (e.code === "Space") { e.preventDefault(); Pine.send("togglePlay"); }
    if (e.key === "n" || e.key === "N") newPalette(true);
  });
  canvas.addEventListener("dblclick", () => Pine.send("togglePlay"));
  document.getElementById("nextScene").addEventListener("click", () => newPalette(true));

  const hint = document.getElementById("sceneName");
  hint.textContent = Pine.t("Drag to look around · scroll to zoom");
  hint.classList.add("show");
  setTimeout(() => hint.classList.remove("show"), 4000);

  cfg = Object.assign(cfg, Pine.settings || {});
  scale = capScale();
  resize();
  newPalette(false); colsNow = colsTo; colT = 1;
  applySettings(Pine.settings);
  Pine.on("settings", (s) => applySettings(s));

  /* ── album art: ask for it once at start, then follow the artwork event ── */
  const artImg = document.getElementById("artImg");
  artImg.addEventListener("error", () => { artImg.hidden = true; });
  function showArt(url) {
    if (url) { if (artImg.getAttribute("src") !== url) artImg.src = url; artImg.hidden = false; }
    else { artImg.hidden = true; artImg.removeAttribute("src"); }
  }
  let artSeq = 0, artEvents = 0;
  async function refreshArt() {
    const my = ++artSeq;
    try { const url = await Pine.call("getArtwork"); if (my === artSeq) showArt(url); }
    catch (e) { console.warn("getArtwork:", e.message); }
  }
  Pine.on("artwork", (a) => { artEvents++; artSeq++; showArt(a && a.url); });
  if (Pine.last.artwork && Pine.last.artwork.url) showArt(Pine.last.artwork.url); else refreshArt();

  const titleEl = document.getElementById("title"), artistEl = document.getElementById("artist");
  let songKey = null;
  Pine.on("track", (tr) => {
    const has = tr && tr.index >= 0;
    titleEl.textContent = has ? tr.title || Pine.t("Untitled") : Pine.t("Not playing");
    artistEl.textContent = has ? [tr.artist, tr.album].filter(Boolean).join("  ·  ") : "";
    const seen = artEvents;
    setTimeout(() => { if (artEvents === seen) refreshArt(); }, 1200);
    const key = has ? `${tr.index}|${tr.subtrack || 0}|${tr.title}|${tr.artist}` : null;
    if (key && songKey !== null && key !== songKey && cfg.palette === "random") newPalette(true);
    if (key && key !== songKey && playing !== undefined) play("Wave", true);
    if (key) songKey = key;
  });
  Pine.on("playback", (p) => { setPlaying(p.state === "playing"); poke(); });
  if (Pine.last.playback) setPlaying(Pine.last.playback.state === "playing");
  requestAnimationFrame(frame);
})();
