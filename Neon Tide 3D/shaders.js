/* Neon Tide 3D — GLSL ES 3.00 shaders. Every scene gets the same uniforms:
 *   uRes (render size) · uTime (music-paced time) · uBass uMid uHigh uEnergy uBeat (0…1)
 *   uSeed (vec4 random per scene start) · uC0 uC1 uC2 (palette) · uSpec (59 bands in a 64×1 texture)
 */
window.NT3D_SHADERS = (() => {
  const HEAD = `#version 300 es
precision highp float;
uniform vec2 uRes; uniform float uTime, uBass, uMid, uHigh, uEnergy, uBeat;
uniform vec4 uSeed; uniform vec3 uC0, uC1, uC2; uniform sampler2D uSpec;
uniform mat4 uVP, uInvVP; uniform vec3 uCam;
#define PI 3.14159265
#define TAU 6.2831853
float spec(float x) { return texture(uSpec, vec2((clamp(x, 0., 1.) * 58. + .5) / 64., .5)).r; }
mat2 rot(float a) { float c = cos(a), s = sin(a); return mat2(c, -s, s, c); }
float hash(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
float noise(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f);
  return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + 1.), f.x), f.y); }
float fbm(vec2 p) { float v = 0., a = .5; for (int i = 0; i < 5; i++) { v += a * noise(p); p = p * 2.03 + 17.1; a *= .5; } return v; }
vec3 pal(float t) { t = fract(t);
  return t < 1. / 3. ? mix(uC0, uC1, t * 3.) : t < 2. / 3. ? mix(uC1, uC2, t * 3. - 1.) : mix(uC2, uC0, t * 3. - 2.); }
float smin(float a, float b, float k) { float h = clamp(.5 + .5 * (b - a) / k, 0., 1.); return mix(b, a, h) - k * h * (1. - h); }
float stars(vec2 uv, float density) {
  vec2 g = floor(uv * density), f = fract(uv * density) - .5;
  float h = hash(g);
  vec2 o = vec2(hash(g + 1.3), hash(g + 7.1)) - .5;
  return smoothstep(.08, 0., length(f - o * .7)) * step(.9, h) * (.55 + .45 * sin(uTime * 2. + h * 40.));
}
vec3 camRay(vec3 ro, vec3 ta, vec2 uv, float fl) {
  vec3 f = normalize(ta - ro), r = normalize(cross(vec3(0, 1, 0), f)), u = cross(f, r);
  return normalize(uv.x * r + uv.y * u + fl * f);
}
out vec4 o;
`;

  const QUAD_VS = `#version 300 es
in vec2 aPos; out vec2 vUv;
void main() { vUv = aPos * .5 + .5; gl_Position = vec4(aPos, 0., 1.); }`;

  /* 1 · Liquid crystal — a glassy blob that bulges with the spectrum, orbited by droplets */
  const CRYSTAL = HEAD + `
float gGlow;
float map(vec3 p) {
  float t = uTime;
  vec3 q = p; q.xz *= rot(t * .31 + uSeed.x * TAU); q.yz *= rot(t * .23);
  vec3 n = normalize(q + 1e-4);
  float s = spec(abs(n.y) * .9);                       // equator = bass, poles = treble
  float lon = atan(n.z, n.x), k = 3. + floor(uSeed.y * 5.);
  float d = length(q) - (1. + uBass * .22 + uBeat * .1);
  d -= s * .32 * (.55 + .45 * sin(k * lon + t * 1.7));
  d += .06 * (1. + uMid * 2.5) * sin(q.x * (5. + uSeed.z * 4.) + t * 1.1) * sin(q.y * 6. + t * 1.3) * sin(q.z * (5. + uSeed.w * 3.) - t * .9);
  for (int i = 0; i < 4; i++) {
    float fi = float(i);
    vec3 c = vec3(sin(t * .53 + fi * 1.7 + uSeed.x * 9.), .7 * cos(t * .41 + fi * 2.3 + uSeed.z * 5.), sin(t * .47 + fi * 2.9 + uSeed.y * 7.)) * (1.9 + uBass * .5);
    d = smin(d, length(p - c) - (.16 + spec(.15 + fi * .2) * .3), .55);
  }
  return d;
}
vec3 env(vec3 r) {
  vec3 c = mix(uC2 * .06, uC0 * .3, smoothstep(-.2, 1., r.y));
  c += uC1 * smoothstep(.96, 1., sin(atan(r.z, r.x) * 3. + uTime * .2)) * smoothstep(0., .6, r.y) * 1.4;
  c += uC0 * pow(max(dot(r, normalize(vec3(.6, .8, .3))), 0.), 24.) * 2.5;
  c += uC2 * pow(max(dot(r, normalize(vec3(-.7, .2, -.5))), 0.), 10.) * 1.6;
  return c;
}
void main() {
  vec2 uv = (gl_FragCoord.xy - .5 * uRes) / uRes.y;
  float a = uTime * .12 + uSeed.w * TAU;
  vec3 ro = vec3(sin(a), .35 * sin(uTime * .09), cos(a)) * (6.2 - uBass * .4);
  vec3 rd = camRay(ro, vec3(0), uv, 1.9);
  float t = 0., d = 1.; gGlow = 0.;
  for (int i = 0; i < 96; i++) {
    d = map(ro + rd * t);
    gGlow += .006 / (1. + d * d * 60.);
    if (d < .001 * (1. + t) || t > 14.) break;
    t += d * .6;
  }
  vec3 col = env(rd) * .12 + vec3(stars(uv + uSeed.xy, 70.)) * .6;
  if (t < 14.) {
    vec3 p = ro + rd * t; vec2 e = vec2(.002, 0);
    vec3 n = normalize(vec3(map(p + e.xyy) - map(p - e.xyy), map(p + e.yxy) - map(p - e.yxy), map(p + e.yyx) - map(p - e.yyx)));
    float fr = .12 + .88 * pow(1. - max(dot(-rd, n), 0.), 3.);
    vec3 inner = pal(n.y * .3 + uTime * .04 + uSeed.z) * (.08 + uEnergy * .22);
    vec3 irid = pal(fr * .8 + dot(n, vec3(.3, .5, .2)) + uTime * .05);
    col = env(reflect(rd, n)) * fr * .7 + inner * (1. - fr) + irid * fr * .3;
    col += uC1 * pow(max(dot(n, normalize(vec3(.6, .8, .3))), 0.), 40.) * (.6 + uBeat * 1.2);
  }
  col += gGlow * pal(.25 + uTime * .03) * (.25 + uEnergy * .6);
  o = vec4(col, 1.);
}`;

  /* 2 · Particle nebula — background gas (full-screen), then the galaxy as additive points */
  const NEBULA_BG = HEAD + `
void main() {
  vec2 uv = (gl_FragCoord.xy - .5 * uRes) / uRes.y;
  vec2 p = uv * rot(uTime * .02) * 1.6;
  float f = fbm(p + vec2(uTime * .03, -uTime * .02) + uSeed.xy * 10.);
  float g = fbm(p * 2. - f * 1.5 + uSeed.zw * 10.);
  vec3 col = pal(g + .15 + uSeed.x) * pow(g, 2.6) * (.12 + uEnergy * .18);
  col += uC0 * exp(-length(uv) * 3.5) * (.03 + uBass * .08);
  col += vec3(stars(uv + uSeed.yz, 90.)) * .5;
  o = vec4(col, 1.);
}`;
  const NEBULA_VS = `#version 300 es
precision highp float;
uniform vec2 uRes; uniform float uTime, uBass, uBeat, uPx; uniform vec4 uSeed; uniform vec3 uC0, uC1, uC2; uniform sampler2D uSpec;
out vec3 vCol; out float vA;
float spec(float x) { return texture(uSpec, vec2((clamp(x, 0., 1.) * 58. + .5) / 64., .5)).r; }
float hu(uint x) { x ^= x >> 16; x *= 0x7feb352du; x ^= x >> 15; x *= 0x846ca68bu; x ^= x >> 16; return float(x) / 4294967295.; }
mat2 rot(float a) { float c = cos(a), s = sin(a); return mat2(c, -s, s, c); }
vec3 pal(float t) { t = fract(t);
  return t < 1. / 3. ? mix(uC0, uC1, t * 3.) : t < 2. / 3. ? mix(uC1, uC2, t * 3. - 1.) : mix(uC2, uC0, t * 3. - 2.); }
void main() {
  uint id = uint(gl_VertexID), sd = uint(uSeed.x * 65535.);
  float a = hu(id * 4u + sd), b = hu(id * 4u + 1u + sd), c = hu(id * 4u + 2u + sd), e = hu(id * 4u + 3u + sd * 7u);
  float arms = 2. + floor(uSeed.y * 4.);
  float r = .12 + pow(a, .75) * 3.3;
  float band = clamp(r / 3.45, 0., 1.);                 // core = bass, rim = treble
  float s = spec(band);
  float ang = floor(b * arms) / arms * 6.2831853 + r * (1.1 + uSeed.z * 1.3) + uTime * .45 / (.4 + r)
            + (fract(b * arms * 7.) - .5) * (.45 / (.6 + r * .35));
  vec3 p = vec3(cos(ang) * r, (c - .5) * (.18 + .12 * r) * (1. + s * 4.), sin(ang) * r);
  float halo = step(e, .14);
  if (halo > .5) {
    vec3 dir = normalize(vec3(a - .5, b - .5, c - .5) + 1e-3);
    band = hu(id + 9u); s = spec(band);
    p = dir * (1.3 + 3.2 * hu(id + 5u)) * (1. + uBass * .35);
  }
  p *= 1. + s * .28 + uBeat * .35 * (.4 + e);
  p.xz *= rot(uTime * .06 + uSeed.w * 6.2831853);
  p.yz *= rot(1. + .3 * sin(uTime * .05 + uSeed.z * 6.));
  vec3 v = p + vec3(0., 0., 7.6 - uBass * .8);
  float z = max(v.z, .05);
  float aspect = uRes.x / uRes.y;
  gl_Position = vec4(v.x * 1.7 / aspect, v.y * 1.7, 0., z);
  if (v.z < .2) gl_Position = vec4(2., 2., 2., 1.);
  gl_PointSize = clamp(uPx * (.5 + s * 1.2 + uBeat * .4) / z, 1., 18.);
  vCol = pal(band * .85 + e * .25 + uTime * .02 + uSeed.y);
  vA = (.09 + s * .4 + uBeat * .12) * (halo > .5 ? .5 : 1.) * smoothstep(.2, 1.5, z);
}`;
  const NEBULA_FS = `#version 300 es
precision highp float;
in vec3 vCol; in float vA; out vec4 o;
void main() { float d = length(gl_PointCoord - .5) * 2.; float k = max(1. - d, 0.); o = vec4(vCol * vA * k * k, 1.); }`;

  /* 3 · Spectrum tunnel — a polygon tunnel; rings and panels light up with their band */
  const TUNNEL = HEAD + `
void main() {
  vec2 uv = (gl_FragCoord.xy - .5 * uRes) / uRes.y;
  float t = uTime;
  uv += vec2(sin(t * .37), cos(t * .29)) * .07;
  uv *= rot(t * .12 * (uSeed.x > .5 ? 1. : -1.) + uBeat * .06);
  float n = 3. + floor(uSeed.y * 6.);                   // 3…8 sides; 8 = round
  float a = atan(uv.y, uv.x), seg = TAU / n;
  float rr = length(uv);
  float r = mix(rr * cos(seg * .5) / cos(mod(a + seg * .5, seg) - seg * .5), rr, step(7.5, n));
  float band = abs(a) / PI;
  float z = .55 / (r + 1e-3) + t * 2.6;
  float far = smoothstep(.0, .3, r);
  float rz = z * .25, ringId = floor(rz);
  float rs = spec(fract(ringId * .618 + uSeed.z));
  float ring = pow(1. - abs(fract(rz) - .5) * 2., 30.) * (.2 + rs * 1.2);
  float la = abs(fract(a / seg) - .5) * 2.;
  float edges = pow(la, 60.) * (.25 + uHigh * .6) * step(n, 7.5);
  float cells = 18.;
  vec2 cell = vec2(floor(fract(a / TAU + .5) * cells), floor(z * 1.5));
  float cb = spec(abs(fract(cell.x / cells + .5) - .5) * 2.);
  float panel = step(hash(cell + uSeed.xy * 31.), cb * .8) * .22;
  vec2 cf = abs(fract(vec2(fract(a / TAU + .5) * cells, z * 1.5)) - .5);
  panel *= smoothstep(.5, .38, max(cf.x, cf.y));
  vec3 col = pal(band * .5 + ringId * .07 + uSeed.w) * ring
           + uC1 * edges
           + pal(band * .4 + .5 + t * .02) * panel * (.2 + cb * .5);
  col *= far * far * (.6 + .4 * smoothstep(1.6, .4, rr));
  col += uC0 * exp(-r * 12.) * (.12 + uBass * .5 + uBeat * .4);
  col += pal(.3) * .04 * (1. + uEnergy);
  o = vec4(col, 1.);
}`;

  /* 4 · Neon terrain — fly low over a grid landscape whose ridges rise with the spectrum */
  const TERRAIN = HEAD + `
float spX(float x) { return spec(clamp(abs(x) / 9., 0., 1.)); }
float H(vec2 p) {
  float side = smoothstep(.6, 3.6, abs(p.x));
  float h = (noise(p * .32 + uSeed.xy * 50.) * 1.4 + noise(p * .85) * .45) * (.22 + side * 1.1);
  h += spX(p.x) * 1.9 * side * (.55 + .45 * noise(p * .45 + uSeed.zw * 20.));
  return h - .3;
}
void main() {
  vec2 uv = (gl_FragCoord.xy - .5 * uRes) / uRes.y;
  float sp = 3.2 + uSeed.x * 2.;
  vec3 ro = vec3(sin(uTime * .13) * .6, 1.5 + uBass * .2, uTime * sp);
  vec3 ta = ro + vec3(sin(uTime * .1) * .3, -.22, 2.);
  vec3 rd = camRay(ro, ta, uv * rot(sin(uTime * .13) * .06), 1.5);
  // sky
  vec3 sunDir = normalize(vec3(0., .1, 1.));
  float sd = length(rd.xy / rd.z - sunDir.xy / sunDir.z);
  float sunR = .17 + uBass * .04 + uBeat * .03;
  vec3 sky = mix(uC2 * .14, vec3(.004, .004, .02), smoothstep(-.05, .4, rd.y));
  float sun = smoothstep(sunR, sunR - .01, sd);
  float yy = (rd.y / rd.z - sunDir.y / sunDir.z) / sunR;
  sun *= step(.0, yy) + step(.55, fract(yy * 7. + uTime * .5)) * step(yy, 0.);
  sky += mix(uC1, uC0, clamp(yy * .5 + .5, 0., 1.)) * sun * .8;
  sky += uC1 * exp(-sd * 5.) * (.12 + uEnergy * .2);
  sky += vec3(stars(uv + uSeed.xy, 80.)) * smoothstep(.05, .3, rd.y) * .6;
  vec3 col = sky;
  float t = .2; bool hit = false;
  for (int i = 0; i < 120; i++) {
    vec3 p = ro + rd * t;
    float d = p.y - H(p.xz);
    if (d < .002 * t) { hit = true; break; }
    t += max(d * .45, .01);
    if (t > 70.) break;
  }
  if (hit) {
    vec3 p = ro + rd * t; vec2 e = vec2(.03, 0);
    vec3 n = normalize(vec3(H(p.xz - e.xy) - H(p.xz + e.xy), 2. * e.x, H(p.xz - e.yx) - H(p.xz + e.yx)));
    vec2 g = abs(fract(p.xz * .5) - .5);
    float w = .01 + t * .0011;
    float line = smoothstep(w, 0., min(g.x, g.y));
    float s = spX(p.x);
    vec3 base = uC2 * .05 * (.4 + .6 * max(dot(n, normalize(vec3(.2, .6, 1.))), 0.));
    vec3 lc = pal(p.z * .015 + abs(p.x) * .04 + uSeed.w) * (.35 + s * .8 + uBeat * .4);
    col = base + lc * line + uC1 * pow(1. - abs(n.y), 3.) * s * .4;
    col = mix(col, sky * .6 + uC1 * .05, 1. - exp(-t * .04));
  }
  o = vec4(col, 1.);
}`;

  /* 5 · Fractal — a kaleidoscopic folded structure that bends with the bass */
  const FRACTAL = HEAD + `
float gTrap;
float map(vec3 p) {
  float sc = 2.5 + uSeed.w * .5 + uBass * .2;
  vec3 off = vec3(1., .8 + uSeed.x * .5, .9 + uSeed.y * .5);
  float ang = .08 + uSeed.z * .3 + uMid * .12 + sin(uTime * .17) * .06;
  float s = 1., tr = 1e9;
  for (int i = 0; i < 5; i++) {
    p = abs(p);
    if (p.x < p.y) p.xy = p.yx;
    if (p.x < p.z) p.xz = p.zx;
    if (p.y < p.z) p.yz = p.zy;
    p.xz *= rot(ang); p.xy *= rot(ang * .7);
    p = p * sc - off * (sc - 1.);
    s *= sc; tr = min(tr, dot(p, p));
  }
  gTrap = sqrt(tr);
  vec3 q = abs(p) - 1.;
  return (length(max(q, 0.)) + min(max(q.x, max(q.y, q.z)), 0.)) / s;
}
void main() {
  vec2 uv = (gl_FragCoord.xy - .5 * uRes) / uRes.y;
  float a = uTime * .1 + uSeed.x * TAU;
  vec3 ro = vec3(sin(a), .45 * sin(uTime * .07 + uSeed.y * 5.), cos(a)) * (5.6 - uBass * .5);
  vec3 rd = camRay(ro, vec3(0), uv * rot(uTime * .05), 1.8);
  float t = 0., d = 1., glow = 0.; int steps = 0;
  for (int i = 0; i < 100; i++) {
    d = map(ro + rd * t);
    glow += exp(-d * 60.) * .004;
    if (d < .0008 * (1. + t) || t > 14.) break;
    t += d * .9; steps = i;
  }
  vec3 col = uC2 * .03 * (1. - length(uv) * .6);
  vec3 gc = pal(gTrap * .12 + uTime * .03 + uSeed.z);
  if (t < 14.) {
    vec3 p = ro + rd * t; vec2 e = vec2(.0015, 0);
    vec3 n = normalize(vec3(map(p + e.xyy) - map(p - e.xyy), map(p + e.yxy) - map(p - e.yxy), map(p + e.yyx) - map(p - e.yyx)));
    map(p);
    float ao = clamp(1. - float(steps) / 70., 0., 1.);
    float dif = max(dot(n, normalize(vec3(.5, .8, .4))), 0.);
    float sb = spec(fract(gTrap * .2));
    vec3 c = pal(gTrap * .15 + uTime * .03 + uSeed.z);
    col = c * (.05 + dif * .9) * ao + c * sb * .6 * pow(ao, 3.) + vec3(1) * pow(max(dot(reflect(rd, n), normalize(vec3(.5, .8, .4))), 0.), 24.) * .35;
    col += uC1 * pow(1. - max(dot(-rd, n), 0.), 4.) * .5;
    col = mix(col, uC2 * .03, 1. - exp(-t * .15));
  }
  col += gc * glow * (.3 + uEnergy * .6 + uBeat * .5);
  o = vec4(col, 1.);
}`;

  /* final pass: crossfade two scenes, bloom from mip levels, a beat-driven colour split, vignette */
  const COMPOSITE = `#version 300 es
precision highp float;
uniform sampler2D uA, uB; uniform float uMix, uBeat, uTime; uniform vec2 uRes;
uniform float uGrille, uPitch;          // aperture grille strength 0…1, RGB triad width in device px
in vec2 vUv; out vec4 o;
vec3 split(sampler2D s, vec2 uv, vec2 c, float k) {
  return vec3(texture(s, uv + c * k).r, texture(s, uv).g, texture(s, uv - c * k).b);
}
vec3 bloom(sampler2D s, vec2 uv) {
  return textureLod(s, uv, 2.).rgb * .2 + textureLod(s, uv, 3.5).rgb * .35 + textureLod(s, uv, 5.).rgb * .45;
}
void main() {
  vec2 uv = vUv, c = uv - .5;
  float k = .0025 + uBeat * .008;
  vec3 col = mix(split(uA, uv, c, k), split(uB, uv, c, k), uMix);
  vec3 bl = mix(bloom(uA, uv), bloom(uB, uv), uMix);
  col += max(bl - .12, 0.) * (.7 + uBeat * .4);
  col *= 1. - dot(c, c) * .85;
  if (uGrille > 0.) {
    // aperture grille (Trinitron-style): vertical R/G/B phosphor stripes at device resolution …
    float ph = fract(gl_FragCoord.x / uPitch) * 3.;
    vec3 mask = clamp(1.35 - abs(vec3(ph) - vec3(.5, 1.5, 2.5)) * 1.1, .28, 1.);
    mask.r = max(mask.r, clamp(1.35 - abs(ph - 3.5) * 1.1, .28, 1.));   // wrap the red stripe around
    mask.b = max(mask.b, clamp(1.35 - abs(ph + .5) * 1.1, .28, 1.));
    vec3 g = 1. - exp(-col * mask * 2.2);                                  // make up the light the mask takes, rolling off highlights
    g *= .84 + .16 * sin(gl_FragCoord.y * 3.14159 / uPitch * 2.);       // faint scanlines, at device resolution
    // … a dark gap between triads, and the two thin damper wires across the tube at 1/3 and 2/3 height
    float wire = min(abs(gl_FragCoord.y - uRes.y / 3.), abs(gl_FragCoord.y - uRes.y * 2. / 3.));
    g *= .55 + .45 * smoothstep(0., uPitch * .35, wire);
    col = mix(col, g, uGrille);
  }
  col += (fract(sin(dot(gl_FragCoord.xy + uTime, vec2(12.9898, 78.233))) * 43758.5453) - .5) / 255.;
  o = vec4(col, 1.);
}`;


  /* ── model scenes (CC0 models from Poly Haven): a background pass + instanced meshes with depth ── */
  // shared by the duck sea (background) and the ducks (vertex shader): the same waves
  const WAVES = `
float wave(vec2 p, float t, float amp) {
  float h = .16 * sin(p.x * .7 + t * 1.1) + .12 * sin(p.y * .55 - t * 1.6 + p.x * .3) + .05 * sin((p.x + p.y) * 1.9 + t * 2.4);
  float rip = spec(clamp(abs(p.x) / 7., 0., 1.)) * .14 * sin(p.y * 1.6 - t * 3.5);
  return (h + rip) * amp;
}`;
  const rayDir = `
vec3 rayDirection() {
  vec2 ndc = gl_FragCoord.xy / uRes * 2. - 1.;
  vec4 w = uInvVP * vec4(ndc, 1., 1.);
  return normalize(w.xyz / w.w - uCam);
}`;

  // 6 · Boombox fleet — stars streak past as the boomboxes fly at you
  const BOOMBOX_BG = HEAD + rayDir + `
void main() {
  vec3 d = rayDirection();
  vec2 uv = (gl_FragCoord.xy - .5 * uRes) / uRes.y;
  float r = length(uv), a = atan(uv.y, uv.x);
  vec3 col = mix(uC2 * .05, vec3(.0, .0, .012), smoothstep(0., .9, r));
  float speed = .6 + uEnergy * 1.4 + uBeat;
  for (int l = 0; l < 3; l++) {
    float fl = float(l);
    float rays = 140. + fl * 70.;
    float id = floor((a / TAU + .5) * rays);
    float h = hash(vec2(id, fl + uSeed.x * 10.));
    float z = fract(h * 7.3 + uTime * (.15 + .08 * fl) * speed);
    float rr = z * z * 1.6;
    float len = .02 + .12 * z * speed;
    float streak = smoothstep(len, 0., abs(r - rr)) * step(.55, h) * smoothstep(0., .3, z);
    float ang = abs(fract((a / TAU + .5) * rays) - .5);
    streak *= smoothstep(.5, .1, ang);
    col += pal(h + uTime * .02) * streak * (.35 + spec(h) * 1.4);
  }
  col += uC0 * exp(-r * 6.) * (.08 + uBass * .25);
  o = vec4(col, 1.);
}`;

  // 7 · Duck parade — rubber ducks riding a neon sea; the sea writes its depth so ducks sit in the water
  const DUCK_BG = HEAD + rayDir + WAVES + `
void main() {
  vec3 d = rayDirection();
  float amp = .8 + uBass * 1.6 + uBeat * .6;
  // sky
  vec3 sky = mix(uC2 * .16, vec3(.003, .003, .015), smoothstep(-.02, .45, d.y));
  vec3 moonDir = normalize(vec3(.35 * (uSeed.x - .5), .16, -1.));
  float md = acos(clamp(dot(d, moonDir), -1., 1.));
  sky += mix(uC1, uC0, .5) * (smoothstep(.07, .06, md) * 1.1 + exp(-md * 7.) * (.25 + uEnergy * .3));
  sky += vec3(stars(d.xy / max(d.z * -1., .05) * .5 + uSeed.yz, 60.)) * smoothstep(.04, .3, d.y) * .7;
  vec3 col = sky; float depth = 1.;
  if (d.y < 0.05) {
    float t = 0.; bool hit = false; vec3 p;
    for (int i = 0; i < 90; i++) {
      p = uCam + d * t;
      float h = p.y - wave(p.xz, uTime, amp);
      if (h < .002 * t) { hit = true; break; }
      t += max(h * .6, .01);
      if (t > 60.) break;
    }
    if (hit) {
      vec2 e = vec2(.04, 0.);
      vec3 n = normalize(vec3(wave(p.xz - e.xy, uTime, amp) - wave(p.xz + e.xy, uTime, amp), 2. * e.x,
                              wave(p.xz - e.yx, uTime, amp) - wave(p.xz + e.yx, uTime, amp)));
      float fr = .04 + .96 * pow(1. - max(dot(-d, n), 0.), 5.);
      vec3 rd = reflect(d, n);
      float rm = acos(clamp(dot(rd, moonDir), -1., 1.));
      vec3 refl = mix(uC2 * .16, vec3(.003, .003, .015), smoothstep(-.02, .45, rd.y)) + mix(uC1, uC0, .5) * exp(-rm * 12.) * .9;
      vec2 g = abs(fract(p.xz * .5 + vec2(0., uTime * .0)) - .5);
      float w = .012 + t * .0015;
      float line = smoothstep(w, 0., min(g.x, g.y));
      col = vec3(.002, .004, .015) + refl * fr + pal(p.z * .02 + abs(p.x) * .05) * line * (.25 + spec(clamp(abs(p.x) / 7., 0., 1.)) * .9);
      col = mix(col, sky, 1. - exp(-t * .045));
      vec4 c = uVP * vec4(p, 1.);
      depth = clamp(c.z / c.w * .5 + .5, 0., 1.);
    }
  }
  gl_FragDepth = depth;
  o = vec4(col, 1.);
}`;

  // 8 · Whale voyage — a bronze whale glides through a deep nebula under light shafts
  const WHALE_BG = HEAD + rayDir + `
void main() {
  vec3 d = rayDirection();
  vec2 sp = vec2(atan(d.z, d.x), asin(clamp(d.y, -1., 1.)));
  float f = fbm(sp * vec2(1.6, 2.2) + vec2(uTime * .02, 0.) + uSeed.xy * 10.);
  float g = fbm(sp * 3.1 - f * 1.4 + uSeed.zw * 10.);
  vec3 col = mix(vec3(.002, .006, .02), uC2 * .12, smoothstep(-.6, .8, d.y));
  col += pal(g + .2 + uSeed.x) * pow(g, 2.5) * (.25 + uEnergy * .35);
  float shafts = pow(max(sin(sp.x * 9. + sin(sp.x * 3. + uTime * .1) * 2.) * .5 + .5, 0.), 6.) * smoothstep(-.1, .9, d.y);
  col += uC0 * shafts * (.06 + uHigh * .12);
  col += vec3(stars(sp * .6 + uSeed.yz, 70.)) * .6;
  col += uC1 * exp(-length(d - normalize(vec3(.2, .9, -.3))) * 3.) * (.1 + uBass * .2);
  o = vec4(col, 1.);
}`;

  // shared instanced mesh: mode 0 boombox fleet · 1 duck parade · 2 whale voyage
  const MESH_VS = `#version 300 es
precision highp float;
uniform float uTime, uBass, uMid, uHigh, uEnergy, uBeat; uniform vec4 uSeed; uniform sampler2D uSpec;
uniform mat4 uVP; uniform vec3 uCam; uniform int uMode; uniform vec3 uCenter; uniform float uFit, uSpeaker;
in vec3 aPos; in vec3 aNor; in vec2 aUv;
out vec3 vW; out vec3 vN; out vec2 vUv; out float vObjY; out float vS; out float vFog;
#define TAU 6.2831853
float spec(float x) { return texture(uSpec, vec2((clamp(x, 0., 1.) * 58. + .5) / 64., .5)).r; }
float h1(float n) { return fract(sin(n * 12.9898 + uSeed.x * 78.233) * 43758.5453); }
mat3 rx(float a) { float c = cos(a), s = sin(a); return mat3(1, 0, 0, 0, c, s, 0, -s, c); }
mat3 ry(float a) { float c = cos(a), s = sin(a); return mat3(c, 0, -s, 0, 1, 0, s, 0, c); }
mat3 rz(float a) { float c = cos(a), s = sin(a); return mat3(c, s, 0, -s, c, 0, 0, 0, 1); }
mat3 frame(vec3 up, float yaw) {
  vec3 f0 = vec3(sin(yaw), 0., cos(yaw));
  vec3 r = normalize(cross(up, f0)); vec3 f = cross(r, up);
  return mat3(-r, up, f);
}
` + WAVES + `
void main() {
  float id = float(gl_InstanceID);
  vec3 p = (aPos - uCenter) * uFit;           // model fitted into a unit box
  vObjY = aPos.y;
  mat3 R = mat3(1.); vec3 T = vec3(0.); float sc = 1.; vFog = 0.; vec3 windOff = vec3(0.);
  if (uMode == 0) {
    float a = h1(id), b = h1(id + .31), c = h1(id + .77);
    float band = fract(id * .618 + uSeed.y); vS = spec(band);
    float z = -fract(c + uTime * (.05 + a * .03)) * 30.;
    T = vec3((a - .5) * 10., (b - .5) * 5.5, z - .5);
    R = ry(uTime * (.25 + a * .4) + id) * rx(sin(uTime * .3 + id) * .5) * rz(sin(uTime * .21 + id * 2.) * .4);
    sc = 1.1 * (1. + vS * .35 + uBeat * .12);
    p.z += uSpeaker * vS * .05;                 // the speaker cones pump with their band
    vFog = smoothstep(-16., -30., z);
  } else if (uMode == 1) {
    float cols = 7., col = mod(id, cols), row = floor(id / cols);
    float a = h1(id), amp = .8 + uBass * 1.6 + uBeat * .6;
    float x = (col - 3.) * 1.25 + (a - .5) * .5;
    float z = -mod(row * 1.7 + a * .6 - uTime * 1.1, 24.) + 1.5;
    float band = clamp(abs(x) / 7., 0., 1.); vS = spec(band);
    float y = wave(vec2(x, z), uTime, amp);
    float e = .15;
    float dx = (wave(vec2(x + e, z), uTime, amp) - wave(vec2(x - e, z), uTime, amp)) / (2. * e);
    float dz = (wave(vec2(x, z + e), uTime, amp) - wave(vec2(x, z - e), uTime, amp)) / (2. * e);
    vec3 up = normalize(vec3(-dx, 1., -dz));
    float side = h1(id + .5) < .5 ? 1. : -1.;                 // three-quarter view: body and tail show
    R = frame(up, side * (.75 + .6 * h1(id + .9)) + sin(uTime * .7 + id) * .25);
    sc = .55 * (1. + vS * .25 + uBeat * .1);
    float bottom = uCenter.y * uFit * sc;                     // model base sits at y = 0 before centring
    T = vec3(x, y + bottom * .82, z);                         // float: only the bottom ~18 % under water
    vFog = smoothstep(-10., -22., z) + smoothstep(1., 2.6, z);
  } else if (uMode == 2) {
    float k = id;                               // 0 = the big whale, 1–2 = a pod far behind
    vS = spec(.1 + k * .3);
    p.y += sin(p.z * 3.2 - uTime * 2.2) * .035 * (1. + uBass * 1.5);      // the body undulates as it swims
    float ang = uTime * (.12 + k * .03) + k * 2.1;
    float rad = k < .5 ? 2.2 : 7. + k * 2.;
    T = vec3(cos(ang) * rad, sin(uTime * .3 + k) * .35 + (k < .5 ? 0. : 1.5 + k), sin(ang) * rad);
    R = ry(-ang) * rx(sin(uTime * .4 + k) * .12);
    sc = (k < .5 ? 2.6 : 2.) * (1. + uBass * .06);
    vFog = k < .5 ? 0. : .45;
  } else {                                      // 3 · a pine forest bending in the wind
    float cols = 15., col = mod(id, cols), row = floor(id / cols);
    float a = h1(id), b = h1(id + .37);
    float x = (col - 7.) * 1.35 + (a - .5) * .9 + mod(row, 2.) * .6;
    float z = -2.4 - row * 1.9 - b * .9;
    if (row < 2. && abs(x) < 1.4) x += (x < 0. ? -1.6 : 1.6);      // a clearing in front of the camera
    float band = clamp(abs(x) / 10., 0., 1.); vS = spec(band);     // centre = bass, edges = treble
    sc = (1.7 + a * 1.4) * (1. + uBeat * .03);
    float hgt = p.y + .5;                                           // 0 at the root … 1 at the tip
    T = vec3(x, .5 * sc, z);
    R = ry(a * 6.2832) * rz((b - .5) * .06);
    // a gust front rolls across the forest: strength from bass + loudness + beats, needle flutter from the treble
    float gust = .5 + .5 * sin(x * .35 + z * .15 - uTime * 1.6 + uSeed.x * 6.);
    float wind = (.08 + uEnergy * .24 + uBass * .28 + uBeat * .32) * (.35 + .65 * gust);
    wind *= .8 + .2 * sin(uTime * 2.4 + id * 1.3);                 // trees rock back a little between gusts
    float bend = wind * hgt * hgt;
    float flutter = (vS * .6 + uHigh * .4) * .035 * hgt * sin(uTime * 11. + id * 1.7 + p.y * 14.);
    windOff = vec3(bend + flutter, -bend * bend * .5, (bend + flutter) * .3) * sc;
    vFog = smoothstep(-5., -26., z);
  }
  vec3 w = R * (p * sc) + T + windOff;
  vW = w; vN = R * aNor; vUv = aUv;
  gl_Position = uVP * vec4(w, 1.);
}`;
  const MESH_FS = `#version 300 es
precision highp float; precision highp int;
uniform float uTime, uBass, uMid, uHigh, uEnergy, uBeat; uniform vec3 uC0, uC1, uC2, uCam;
uniform sampler2D uTex; uniform int uMode; uniform float uClipY, uSpeaker; uniform int uHasTex; uniform vec4 uColor;
in vec3 vW; in vec3 vN; in vec2 vUv; in float vObjY; in float vS; in float vFog;
out vec4 o;
vec3 pal(float t) { t = fract(t);
  return t < 1. / 3. ? mix(uC0, uC1, t * 3.) : t < 2. / 3. ? mix(uC1, uC2, t * 3. - 1.) : mix(uC2, uC0, t * 3. - 2.); }
void main() {
  if (vObjY < uClipY) discard;                  // the whale statue's pedestal
  vec3 alb = uHasTex == 1 ? pow(texture(uTex, vUv).rgb, vec3(2.2)) : uColor.rgb;
  vec3 N = normalize(vN), V = normalize(uCam - vW);
  if (dot(N, V) < 0.) N = -N;
  float NV = max(dot(N, V), 0.);
  vec3 L1 = normalize(vec3(.4, .8, .5)), L2 = normalize(vec3(-.7, .1, -.3));
  float d1 = max(dot(N, L1), 0.), d2 = max(dot(N, L2), 0.);
  float sp = pow(max(dot(N, normalize(L1 + V)), 0.), uMode == 2 ? 30. : 60.) * (uMode == 2 ? .9 : .5);
  vec3 col = alb * (.05 + mix(vec3(1.), uC0, .35) * d1 * (.9 + uEnergy * .4) + uC1 * d2 * .5)
           + mix(vec3(1.), uC0, .3) * sp * (uMode == 2 ? alb * 2.5 + .1 : vec3(1.))
           + uC2 * pow(1. - NV, 3.) * (.25 + uEnergy * .6 + uBeat * .4);
  col += pal(.1 + uTime * .03) * uSpeaker * vS * 1.2;
  if (uMode == 3) {
    col += vec3(.55, .6, .72) * smoothstep(.55, .9, N.y) * (.22 + .1 * uEnergy);                // snow on the branches
    col += pal(vObjY * .8 + uTime * .02) * vS * vObjY * vObjY * pow(1. - NV, 1.5) * .6;
  }   // needles catch the music
  col = col / (1. + col * .5);
  col = pow(col, vec3(1. / 2.2));
  vec3 fogc = uMode == 1 ? uC2 * .1 : uMode == 3 ? uC2 * .12 + vec3(.01, .015, .03) : vec3(.0, .0, .015);
  o = vec4(mix(col, fogc, clamp(vFog, 0., 1.)), 1.);
}`;

  // 9 · Pine wind — aurora over a dark ridge, wind streaks; the forest itself is mode 3 of MESH_VS
  const PINE_BG = HEAD + rayDir + `
float ridge(float x) { return .03 + .055 * fbm(vec2(x * 1.3 + uSeed.x * 10., 0.)) + .015 * sin(x * 3.); }
void main() {
  vec3 d = rayDirection();
  float az = d.x / max(-d.z, .2);                       // the camera looks along −z: no atan seam
  vec3 hz = uC2 * .12 + vec3(.01, .015, .03);
  vec3 col = mix(hz, vec3(.002, .004, .018), smoothstep(0., .5, d.y));
  col += vec3(stars(vec2(az, d.y * 2.) + uSeed.yz, 55.)) * smoothstep(.06, .3, d.y) * .8;
  for (int i = 0; i < 3; i++) {                         // aurora curtains, each column on its band
    float fi = float(i);
    float xx = az * (1.2 + fi * .4) + sin(az * 2. + uTime * .3 + fi) * .25 + uSeed.y * 5.;
    float y0 = .16 + .06 * sin(xx * 1.7 + uTime * .2 + fi * 2.);
    float h = .1 + spec(fract(xx * .15 + fi * .33)) * .38;
    float v = smoothstep(y0, y0 + .025, d.y) * smoothstep(y0 + h, y0, d.y);
    v *= .45 + .55 * noise(vec2(xx * 9., uTime * .7 + fi * 3.));
    col += pal(fi * .33 + xx * .05) * v * v * (.08 + uEnergy * .2 + uBeat * .12);
  }
  vec3 moonDir = normalize(vec3(.35 - uSeed.z * .7, .32, -1.));
  float md = acos(clamp(dot(d, moonDir), -1., 1.));
  col += mix(vec3(1.), uC0, .3) * (smoothstep(.035, .03, md) * .9 + exp(-md * 9.) * .12);
  if (d.y > 0. && d.y < ridge(az)) col = mix(vec3(.003, .005, .012), hz, .35);      // far hills
  if (d.y < 0.) {                                       // the forest floor
    float t = -uCam.y / d.y; vec3 p = uCam + d * t;
    vec3 g = vec3(.03, .036, .055) + vec3(.03, .035, .05) * noise(p.xz * 1.3) + uC2 * .02;   // snow cover
    col = mix(g, hz, 1. - exp(-t * .055));
  }
  // wind: thin streaks blown sideways, faster when the music is loud
  vec2 s = vec2(az * 5., d.y * 34.);
  float id = floor(s.y), h = hash(vec2(id, 3.1 + uSeed.w));
  float x = fract(s.x * .12 + h * 7. - uTime * (.25 + h * .35) * (1. + uEnergy * 2.5 + uBeat * 2.));
  float streak = smoothstep(0., .015, x) * smoothstep(.14, .02, x) * smoothstep(.2, 0., abs(fract(s.y) - .5)) * step(.8, h);
  col += mix(uC0, vec3(1.), .5) * streak * .22 * (.4 + uEnergy);
  o = vec4(col, 1.);
}`;

  // snowfall for Pine Wind: point sprites in a box in front of the camera, depth-tested against the trees
  const SNOW_VS = `#version 300 es
precision highp float; precision highp int;
uniform float uTime, uEnergy, uBass, uBeat, uPx; uniform vec4 uSeed; uniform mat4 uVP;
out float vA;
float hh(float n) { return fract(sin(n * 12.9898 + uSeed.y * 51.7) * 43758.5453); }
void main() {
  float i = float(gl_VertexID);
  float a = hh(i), b = hh(i + .17), c = hh(i + .41), e = hh(i + .73);
  // uTime runs faster when the music is loud, so the snow blows harder with it
  float x = mod(b * 22. + uTime * (1.4 + a * 1.2), 22.) - 11.;
  float y = 6.5 - mod(c * 6.5 + uTime * (.35 + a * .35), 6.5);
  float z = 3. - e * 24.;
  x += sin(uTime * 1.7 + i) * .18;
  y += sin(uTime * 1.3 + i * 1.7) * .08;
  gl_Position = uVP * vec4(x, y, z, 1.);
  float w = max(gl_Position.w, .05);
  gl_PointSize = clamp(uPx * 2.6 * (.45 + a) * (1. + uBeat * .3) / w, 1., 28.);
  vA = (.35 + .65 * hh(i + .9)) * smoothstep(26., 6., w) * smoothstep(.3, 1.2, w);
}`;
  const SNOW_FS = `#version 300 es
precision highp float;
uniform vec3 uC0; in float vA; out vec4 o;
void main() {
  vec2 q = gl_PointCoord * 2. - 1.;
  float r = dot(q, q);
  if (r > 1.) discard;
  o = vec4(mix(vec3(1.), uC0, .15) * exp(-r * 2.5) * vA * .85, 1.);
}`;

  return { QUAD_VS, COMPOSITE, CRYSTAL, NEBULA_BG, NEBULA_VS, NEBULA_FS, TUNNEL, TERRAIN, FRACTAL,
           BOOMBOX_BG, DUCK_BG, WHALE_BG, PINE_BG, SNOW_VS, SNOW_FS, MESH_VS, MESH_FS };
})();
