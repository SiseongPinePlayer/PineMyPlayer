/* Marble Muse — a CC0 marble bust (Poly Haven, Rico Cilliers) on a mirror stage.
 *   · three coloured lights orbit the bust — bass, mids and treble set their strength; beats flash them
 *   · a ring of 118 bars around it is the spectrum (bass in front, treble behind, mirrored left/right)
 *   · the bust breathes with the spectrum (base = bass … head = treble) and glitches on beats
 *   · floor = planar reflection under a dark glossy grid; floating dust; bloom from mip levels
 * No libraries: the glTF buffer is read by hand (see bust-data.js) and drawn with WebGL 2.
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

  // the bust — albedo + normal map + roughness, 4 point lights, wrap diffuse for a soft stone look
  const BUST_VS = COMMON + `
in vec3 aPos; in vec3 aNor; in vec2 aUv;
uniform vec3 uOffset;
out vec3 vPos; out vec3 vNor; out vec2 vUv;
void main() {
  vec3 p = aPos + uOffset, n = aNor;
  float band = clamp(p.y / .5, 0., 1.);
  p += n * spec(band) * .005;
  float slice = step(.82, fract(p.y * 9. + floor(uTime * 12.) * .37));
  p.x += slice * sin(p.y * 70. + uTime * 30.) * .012 * uBeat * uBeat;
  vPos = p; vNor = n; vUv = aUv;
  gl_Position = uVP * vec4(p.x, p.y * uMirror, p.z, 1.);
}`;
  const BUST_FS = COMMON + `
uniform sampler2D uAlb, uNorm, uRough;
uniform vec3 uLP[4]; uniform vec3 uLC[4];
in vec3 vPos; in vec3 vNor; in vec2 vUv; out vec4 o;
mat3 cotangent(vec3 N, vec3 p, vec2 uv) {
  vec3 dp1 = dFdx(p), dp2 = dFdy(p); vec2 duv1 = dFdx(uv), duv2 = dFdy(uv);
  vec3 dp2perp = cross(dp2, N), dp1perp = cross(N, dp1);
  vec3 T = dp2perp * duv1.x + dp1perp * duv2.x, B = dp2perp * duv1.y + dp1perp * duv2.y;
  float im = inversesqrt(max(max(dot(T, T), dot(B, B)), 1e-12));
  return mat3(T * im, B * im, N);
}
void main() {
  vec3 cam = vec3(uCam.x, uCam.y * uMirror, uCam.z);      // in the mirror pass, light it as the mirrored camera sees it
  vec3 N = normalize(vNor);
  bool front = gl_FrontFacing == (uMirror > 0.);
  if (!front) N = -N;
  vec3 tn = texture(uNorm, vUv).xyz * 2. - 1.; tn.y = -tn.y;
  N = normalize(cotangent(N, vPos, vUv) * tn);
  vec3 alb = pow(texture(uAlb, vUv).rgb, vec3(2.2));
  float rough = clamp(texture(uRough, vUv).r * .9 + .08, .08, 1.);
  float a2 = pow(rough, 4.);
  vec3 V = normalize(cam - vPos);
  float NV = max(dot(N, V), 1e-3);
  vec3 col = alb * mix(uC2 * .02 + .004, uC0 * .03 + .01, N.y * .5 + .5);
  for (int i = 0; i < 4; i++) {
    vec3 L = uLP[i] - vPos; float d = length(L); L /= d;
    float att = 1. / (1. + d * d * 9.);
    float NL = dot(N, L), wrap = max((NL + .35) / 1.35, 0.);
    vec3 H = normalize(L + V);
    float NH = max(dot(N, H), 0.), VH = max(dot(V, H), 0.);
    float D = a2 / (3.14159 * pow(NH * NH * (a2 - 1.) + 1., 2.));
    float F = .04 + .96 * pow(1. - VH, 5.);
    float sp = D * F * max(NL, 0.) / (4. * NV * max(NL, .05) + 1e-3) * max(NL, 0.);
    col += uLC[i] * att * (alb * wrap + sp);
  }
  col += mix(uC0, uC1, .5) * pow(1. - NV, 4.) * (.06 + uEnergy * .25);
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
  float h = .008 + s * .16 * (1. + uBeat * .3);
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
    bust: program(BUST_VS, BUST_FS, "bust"),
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

  // the bust, straight from the glTF buffer
  const MB = window.MARBLE_BUST, info = MB.info;
  const bin = Uint8Array.from(atob(MB.bin), (c) => c.charCodeAt(0)).buffer;
  const fview = (a, n) => new Float32Array(bin, a.offset, a.count * n);
  const indexCount = info.indices.count;
  const bustVAO = vao(() => {
    attrib(0, fview(info.position, 3), 3);
    attrib(1, fview(info.normal, 3), 3);
    attrib(2, fview(info.uv, 2), 2);
    const ib = gl.createBuffer(); gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, ib);
    gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, new Uint16Array(bin, info.indices.offset, indexCount), gl.STATIC_DRAW);
  });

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

  function texture(url) {
    const t = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, t);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array([200, 200, 200, 255]));
    return new Promise((res) => {
      const img = new Image();
      img.onload = () => {
        gl.bindTexture(gl.TEXTURE_2D, t);
        gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, img);
        gl.generateMipmap(gl.TEXTURE_2D);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
        const ext = gl.getExtension("EXT_texture_filter_anisotropic");
        if (ext) gl.texParameterf(gl.TEXTURE_2D, ext.TEXTURE_MAX_ANISOTROPY_EXT, 8);
        res(t);
      };
      img.onerror = () => { console.error("texture failed to load"); res(t); };
      img.src = url;
    });
  }
  const [texAlb, texNorm, texRough] = await Promise.all([texture(MB.albedo), texture(MB.normal), texture(MB.rough)]);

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
  let cfg = { palette: "random", sensitivity: 100, autoRotate: true, quality: "high", lyrics: true, autoHide: true };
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
  const offset = info.translation;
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
  function drawBust(vp, cam, mirror, LP, LC) {
    setCommon(P.bust, vp, cam, mirror);
    const L = P.bust.loc;
    gl.uniform3fv(L.uOffset, offset);
    gl.uniform3fv(L.uLP, LP); gl.uniform3fv(L.uLC, LC);
    gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, texAlb); gl.uniform1i(L.uAlb, 1);
    gl.activeTexture(gl.TEXTURE2); gl.bindTexture(gl.TEXTURE_2D, texNorm); gl.uniform1i(L.uNorm, 2);
    gl.activeTexture(gl.TEXTURE3); gl.bindTexture(gl.TEXTURE_2D, texRough); gl.uniform1i(L.uRough, 3);
    gl.activeTexture(gl.TEXTURE0);
    gl.bindVertexArray(bustVAO);
    gl.drawElements(gl.TRIANGLES, indexCount, gl.UNSIGNED_SHORT, 0);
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
    const pitch = 0.3 + pitchDrag + Math.sin(mtime * 0.13) * 0.05;
    const dist = (1.6 - bass * 0.06 - beat * 0.04) * zoom;
    const tgt = [Math.sin(now * 37) * beat * 0.003, 0.15 + Math.cos(now * 41) * beat * 0.003, 0];
    const cam = [tgt[0] + Math.cos(pitch) * Math.sin(yaw) * dist, tgt[1] + Math.sin(pitch) * dist, tgt[2] + Math.cos(pitch) * Math.cos(yaw) * dist];
    if (cam[1] < 0.02) cam[1] = 0.02;
    const proj = perspective(0.62, target.w / target.h, 0.02, 30);
    const vp = mul(proj, lookAt(cam, tgt, [0, 1, 0]));
    const [LP, LC] = lights();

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
    drawBust(vp, cam, -1, LP, LC);   // lit in real space, seen from the mirrored camera
    drawBars(vp, cam, -1);

    // 3 · glossy floor over the reflection
    gl.enable(gl.BLEND); gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
    setCommon(P.floor, vp, cam, 1);
    gl.uniform3fv(P.floor.loc.uLP, LP); gl.uniform3fv(P.floor.loc.uLC, LC); gl.uniform1f(P.floor.loc.uRadius, RADIUS);
    gl.bindVertexArray(floorVAO); gl.drawArrays(gl.TRIANGLES, 0, 6);
    gl.disable(gl.BLEND);

    // 4 · the real things
    drawBust(vp, cam, 1, LP, LC);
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
    if (key) songKey = key;
  });
  Pine.on("playback", (p) => { setPlaying(p.state === "playing"); poke(); });
  if (Pine.last.playback) setPlaying(Pine.last.playback.state === "playing");
  requestAnimationFrame(frame);
})();
