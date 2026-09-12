export const planetVert = /* glsl */ `
varying vec3 vPos;
varying vec3 vNormal;
varying vec3 vWorld;

void main() {
  vPos = position;
  vNormal = normalize(normalMatrix * normal);
  vec4 world = modelMatrix * vec4(position, 1.0);
  vWorld = world.xyz;
  gl_Position = projectionMatrix * viewMatrix * world;
}
`;

export const planetFrag = /* glsl */ `
uniform vec3 uC1;
uniform vec3 uC2;
uniform vec3 uC3;
uniform vec3 uC4;
uniform vec3 uC5;
uniform float uTime;
uniform float uGaseous;
uniform float uSeed;
uniform float uDestroyed;
uniform float uCiv;
uniform vec3 uLight;
uniform float uIce;
// A world doesn't just belong to you — it remembers how. uScars: taken by force
// (invadido), a few scorched craters instead of the total-loss uDestroyed treatment.
// uAllied: bound by treaty rather than conquest, its city lights read warmer and denser
// — the same uCiv lights below, just what a consolidated alliance actually looks like.
uniform float uScars;
uniform float uAllied;
// Planet type, matching content.ts's TIPOS order: 0 Oceanico, 1 Desertico, 2 Helado,
// 3 Volcanico, 4 Selvatico, 5 Gaseoso, 6 Cristalino. One shared shader (no extra draw
// calls, no extra triangles) branches on this per-material uniform so every pixel of a
// given planet takes the same path — free on GPU, no per-fragment divergence.
uniform float uType;

varying vec3 vPos;
varying vec3 vNormal;
varying vec3 vWorld;

float hash(vec3 p) {
  p = fract(p * 0.3183099 + 0.1 + uSeed);
  p *= 17.0;
  return fract(p.x * p.y * p.z * (p.x + p.y + p.z));
}

float noise(vec3 x) {
  vec3 i = floor(x);
  vec3 f = fract(x);
  f = f * f * (3.0 - 2.0 * f);
  return mix(
    mix(mix(hash(i), hash(i + vec3(1,0,0)), f.x),
        mix(hash(i + vec3(0,1,0)), hash(i + vec3(1,1,0)), f.x), f.y),
    mix(mix(hash(i + vec3(0,0,1)), hash(i + vec3(1,0,1)), f.x),
        mix(hash(i + vec3(0,1,1)), hash(i + vec3(1,1,1)), f.x), f.y),
    f.z
  );
}

float fbm(vec3 p) {
  float v = 0.0;
  float a = 0.5;
  for (int i = 0; i < 5; i++) {
    v += a * noise(p);
    p *= 2.03;
    a *= 0.5;
  }
  return v;
}

bool isType(float t) { return abs(uType - t) < 0.5; }

void main() {
  vec3 n = normalize(vNormal);
  vec3 p = vPos * 2.4;
  bool volcanic = isType(3.0);
  bool desert = isType(1.0);
  bool jungle = isType(4.0);
  bool crystal = isType(6.0);
  bool icy = isType(2.0);
  bool ocean = isType(0.0);

  // --- Selvatico: finer, denser mottling reads as canopy, not terrain -----------------
  float freq = jungle ? 3.4 : 1.0;
  float h = fbm(p * freq + vec3(uSeed * 3.1));

  if (desert) {
    vec3 dp = vec3(p.x * 0.35, p.y, p.z * 0.35);
    float ridge = sin(dp.x * 7.0 + fbm(dp * 1.4) * 3.2) * 0.5 + 0.5;
    h = mix(h, ridge, 0.55);
  }

  float bands = 0.0;
  if (uGaseous > 0.5) {
    vec3 gp = p;
    gp.x += uTime * 0.03;
    bands = sin(vPos.y * 12.0 + fbm(gp + vec3(uTime * 0.04, 0.0, 0.0)) * 4.0);
    float bands2 = sin(vPos.y * 27.0 - uTime * 0.07 + fbm(gp * 1.8 + 5.0) * 3.0);
    bands = mix(bands, bands2, 0.35);
    h = mix(h, bands * 0.5 + 0.5, 0.7);
  }

  // --- Cristalino: posterized bands read as cut facets, not a smooth gradient ---------
  if (crystal) {
    h = floor(h * 7.0) / 7.0;
  }

  vec3 col = uC1;
  if (crystal) {
    col = mix(col, uC2, step(0.28, h));
    col = mix(col, uC3, step(0.42, h));
    col = mix(col, uC4, step(0.58, h));
    col = mix(col, uC5, step(0.8, h));
  } else {
    col = mix(col, uC2, smoothstep(0.28, 0.4, h));
    col = mix(col, uC3, smoothstep(0.42, 0.55, h));
    col = mix(col, uC4, smoothstep(0.58, 0.72, h));
    col = mix(col, uC5, smoothstep(0.8, 0.92, h));
  }

  if (jungle) {
    float leaf = fbm(p * 9.0 + vec3(11.0, uSeed, 0.0));
    col = mix(col, col * 0.75, smoothstep(0.42, 0.62, leaf) * 0.35);
  }

  float poles = abs(vPos.y);
  if (uIce > 0.5) {
    col = mix(col, vec3(0.92, 0.96, 1.0), smoothstep(0.62, 0.88, poles));
  }
  // --- Helado: hairline fissures across the ice sheet, not just polar caps -----------
  if (icy) {
    float fissure = abs(fbm(p * 4.2 + vec3(7.0, 2.0, 9.0)) - 0.5);
    float line = smoothstep(0.035, 0.0, fissure);
    col = mix(col, vec3(0.82, 0.94, 1.0), line * 0.55);
  }

  vec3 lightDir = normalize(uLight - vWorld);
  float ndl = clamp(dot(n, lightDir), 0.0, 1.0);
  float wrap = ndl * 0.88 + 0.07;
  float rim = pow(1.0 - max(dot(n, vec3(0.0, 0.15, 1.0)), 0.0), crystal ? 1.8 : 3.2);

  if (uCiv > 0.5) {
    float cityThreshold = uAllied > 0.5 ? 0.78 : 0.84;
    float cities = step(cityThreshold, noise(vPos * 22.0 + uSeed));
    vec3 cityColor = uAllied > 0.5 ? vec3(1.0, 0.88, 0.55) : vec3(1.0, 0.82, 0.45);
    col += cityColor * cities * (1.0 - ndl) * (uAllied > 0.5 ? 0.95 : 0.7);
    // Oceanico: a living ocean world's night side shows faint bioluminescent currents.
    if (ocean) {
      float bio = smoothstep(0.55, 0.88, noise(vPos * 15.0 + uSeed + 3.0));
      col += vec3(0.18, 0.95, 0.85) * bio * (1.0 - ndl) * 0.55;
    }
  }

  // --- Invadido: a handful of scorched craters, not the total-loss uDestroyed look ----
  if (uScars > 0.5) {
    float scar = smoothstep(0.87, 0.91, fbm(p * 2.0 + vec3(31.0, uSeed, 0.0)));
    float ember = pow(sin(uTime * 1.3 + uSeed * 6.0) * 0.5 + 0.5, 3.0);
    col = mix(col, vec3(0.1, 0.06, 0.05), scar * 0.8);
    col += vec3(1.0, 0.3, 0.05) * scar * ember * 0.35;
  }

  // --- Volcanico: cracks glow with their own light, independent of the sun -----------
  float lavaGlow = 0.0;
  if (volcanic) {
    float crack = abs(fbm(p * 3.1 + vec3(uTime * 0.05, 0.0, 0.0)) - 0.5);
    lavaGlow = smoothstep(0.045, 0.0, crack);
    col = mix(col, vec3(1.0, 0.42, 0.05), lavaGlow * 0.85);
  }

  if (uDestroyed > 0.5) {
    float cracks = step(0.62, fbm(vPos * 8.0));
    col = mix(vec3(0.08, 0.07, 0.07), vec3(0.35, 0.12, 0.05), cracks);
    wrap *= 0.5;
  }

  vec3 lit = col * wrap + col * rim * 0.18;
  if (crystal) {
    // Faceted materials catch light in sharp, colour-shifted glints instead of one soft highlight.
    float facetGlint = pow(ndl, 6.0) * smoothstep(0.5, 0.52, fract(h * 3.0));
    lit += mix(uC3, uC5, fract(h * 5.0)) * facetGlint * 0.6;
  }
  if (volcanic) {
    lit += vec3(1.0, 0.35, 0.03) * lavaGlow * 0.5;
  }
  lit += vec3(1.0, 0.92, 0.7) * pow(ndl, 28.0) * 0.16;
  gl_FragColor = vec4(lit, 1.0);
}
`;

export const atmosVert = /* glsl */ `
varying vec3 vNormal;
void main() {
  vNormal = normalize(normalMatrix * normal);
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}
`;

export const atmosFrag = /* glsl */ `
uniform vec3 uColor;
varying vec3 vNormal;
void main() {
  float f = pow(1.0 - abs(vNormal.z), 3.2);
  gl_FragColor = vec4(uColor, f * 0.55);
}
`;

export const sunVert = /* glsl */ `
varying vec3 vNormal;
varying vec3 vPos;
void main() {
  vPos = position;
  vNormal = normalize(normalMatrix * normal);
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}
`;

export const sunFrag = /* glsl */ `
uniform vec3 uColor;
uniform float uTime;
varying vec3 vNormal;
varying vec3 vPos;

float hash(vec3 p) {
  p = fract(p * 0.3183099 + 0.1);
  p *= 17.0;
  return fract(p.x * p.y * p.z * (p.x + p.y + p.z));
}
float noise(vec3 x) {
  vec3 i = floor(x);
  vec3 f = fract(x);
  f = f * f * (3.0 - 2.0 * f);
  return mix(
    mix(mix(hash(i), hash(i + vec3(1,0,0)), f.x),
        mix(hash(i + vec3(0,1,0)), hash(i + vec3(1,1,0)), f.x), f.y),
    mix(mix(hash(i + vec3(0,0,1)), hash(i + vec3(1,0,1)), f.x),
        mix(hash(i + vec3(0,1,1)), hash(i + vec3(1,1,1)), f.x), f.y),
    f.z
  );
}

void main() {
  float n = noise(vPos * 3.2 + vec3(uTime * 0.12, 0.0, uTime * 0.08));
  float n2 = noise(vPos * 7.0 - vec3(uTime * 0.2));
  vec3 col = uColor * (0.85 + n * 0.35);
  col = mix(col, vec3(1.0, 0.96, 0.85), n2 * 0.35);
  float rim = pow(1.0 - abs(vNormal.z), 2.4);
  col += uColor * rim * 0.4;
  gl_FragColor = vec4(col, 1.0);
}
`;

export const nebulaVert = /* glsl */ `
varying vec3 vDir;
void main() {
  vDir = position;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}
`;

export const nebulaFrag = /* glsl */ `
varying vec3 vDir;
uniform float uTime;

float hash(vec3 p) {
  p = fract(p * 0.3183099 + 0.1);
  p *= 17.0;
  return fract(p.x * p.y * p.z * (p.x + p.y + p.z));
}
float noise(vec3 x) {
  vec3 i = floor(x);
  vec3 f = fract(x);
  f = f * f * (3.0 - 2.0 * f);
  return mix(
    mix(mix(hash(i), hash(i + vec3(1,0,0)), f.x),
        mix(hash(i + vec3(0,1,0)), hash(i + vec3(1,1,0)), f.x), f.y),
    mix(mix(hash(i + vec3(0,0,1)), hash(i + vec3(1,0,1)), f.x),
        mix(hash(i + vec3(0,1,1)), hash(i + vec3(1,1,1)), f.x), f.y),
    f.z
  );
}
float fbm(vec3 p) {
  float v = 0.0;
  float a = 0.5;
  for (int i = 0; i < 4; i++) {
    v += a * noise(p);
    p *= 2.07;
    a *= 0.5;
  }
  return v;
}

void main() {
  vec3 d = normalize(vDir);
  float n = fbm(d * 2.4 + vec3(uTime * 0.008, 0.0, 0.0));
  vec3 dark = vec3(0.03, 0.035, 0.055);
  vec3 gold = vec3(0.22, 0.17, 0.08);
  vec3 teal = vec3(0.06, 0.12, 0.14);
  vec3 col = mix(dark, teal, smoothstep(0.35, 0.62, n));
  col = mix(col, gold, smoothstep(0.7, 0.9, n) * 0.45);
  float glow = pow(max(d.y * 0.5 + 0.5, 0.0), 3.0) * 0.12;
  gl_FragColor = vec4(col + glow, 1.0);
}
`;
