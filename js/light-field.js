// Chromatone optical engine:
// - mountMovingLightbar(): GPU-accelerated WebGL2 volumetric chromatic rays
//   with organic wandering source, swaying interference shafts, OKLab
//   perceptual fadeout, smooth channel/theme transitions, and 2D fallback.
// - expose(): deterministic CPU optical field used for 2D fallback and
//   offline high-resolution rendering.

export const lenses = [
  {
    name: 'Prism',
    ink: '#c4f39e',
    stops: ['e78c55', 'ffc593', 'b6df94', '39dfcb', '80c9f9', '7b73ff', 'e28ced', 'ffac98', 'eacb8b'],
    shader: { hueOffset: 0.0, tint: 0.06, accentHue: [0.35, 0.94], chroma: 1.0, wave: 0.44, speed: 0.62 }
  },
  {
    name: 'Lagoon',
    ink: '#87e6ef',
    stops: ['5c63cd', '3872ea', '46c7ef', 'a3fff0', '39d79a', '58aaa7', '6c8afa', '5b64ce', 'b080eb'],
    shader: { hueOffset: 0.34, tint: 0.44, accentHue: [-0.88, -0.47], chroma: 0.96, wave: 0.52, speed: 0.56 }
  },
  {
    name: 'Ember',
    ink: '#ffac81',
    stops: ['9136c9', 'd477c1', 'e98886', 'ff865a', 'ffca75', 'f5b77a', 'ed6d5f', 'b44b89', '8e44c5'],
    shader: { hueOffset: -0.18, tint: 0.46, accentHue: [0.86, 0.51], chroma: 0.98, wave: 0.48, speed: 0.58 }
  }
];

function srgbToLinear(v) {
  return v <= 0.04045 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4);
}

function rgbToOklab(r, g, b) {
  const lr = srgbToLinear(r / 255);
  const lg = srgbToLinear(g / 255);
  const lb = srgbToLinear(b / 255);
  const l = Math.cbrt(0.4122214708 * lr + 0.5363325363 * lg + 0.0514459929 * lb);
  const m = Math.cbrt(0.2119034982 * lr + 0.6806995451 * lg + 0.1073969566 * lb);
  const s = Math.cbrt(0.0883024619 * lr + 0.2817188376 * lg + 0.6299787005 * lb);
  return [
    0.2104542553 * l + 0.7936177850 * m - 0.0040720468 * s,
    1.9779984951 * l - 2.4285922050 * m + 0.4505937099 * s,
    0.0259040371 * l + 0.7827717662 * m - 0.8086757660 * s
  ];
}

const DARK_BG_LAB = rgbToOklab(16, 17, 20);      // #101114
const LIGHT_BG_LAB = rgbToOklab(246, 241, 231);  // #f6f1e7

const VERT_SRC = `#version 300 es
precision highp float;
const vec2 POS[3] = vec2[3](vec2(-1.0, -1.0), vec2(3.0, -1.0), vec2(-1.0, 3.0));
void main() {
  gl_Position = vec4(POS[gl_VertexID], 0.0, 1.0);
}
`;

const FRAG_SRC = `#version 300 es
precision highp float;

uniform vec2 uResolution;
uniform float uPixelRatio;
uniform float uTime;
uniform vec3 uBgLab;
uniform vec2 uAccentHue;
uniform float uDark;
uniform float uIntensity;
uniform float uSpeed;
uniform float uSpread;
uniform float uRayLength;
uniform float uReach;
uniform float uFieldWidth;
uniform float uWave;
uniform float uTint;
uniform float uHueOffset;
uniform float uChroma;
uniform float uRayContrast;
uniform float uReveal;
uniform float uStudio;

out vec4 fragColor;

const float TAU = 6.28318530718;

float revealPhase(float from, float to) {
  float x = clamp((uReveal - from) / max(to - from, 0.0001), 0.0, 1.0);
  float inv = 1.0 - x;
  return 1.0 - inv * inv * inv;
}

float hash(vec2 p) {
  return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453);
}

vec3 linearToSrgb(vec3 c) {
  c = max(c, 0.0);
  return mix(c * 12.92, 1.055 * pow(c, vec3(1.0 / 2.4)) - 0.055, step(0.0031308, c));
}

vec3 oklabToLinear(vec3 lab) {
  vec3 lms = vec3(
    lab.x + 0.3963377774 * lab.y + 0.2158037573 * lab.z,
    lab.x - 0.1055613458 * lab.y - 0.0638541728 * lab.z,
    lab.x - 0.0894841775 * lab.y - 1.2914855480 * lab.z
  );
  lms = lms * lms * lms;
  return vec3(
    4.0767416621 * lms.x - 3.3077115913 * lms.y + 0.2309699292 * lms.z,
    -1.2684380046 * lms.x + 2.6097574011 * lms.y - 0.3413193965 * lms.z,
    -0.0041960863 * lms.x - 0.7034186147 * lms.y + 1.7076147010 * lms.z
  );
}

float rayPattern(float angle, float seedA, float seedB, float speed, float t) {
  return clamp(
    (0.45 + 0.16 * sin(angle * seedA + t * speed)) +
    (0.30 + 0.21 * cos(-angle * seedB + t * speed * 0.92)),
    0.0, 1.0
  );
}

void main() {
  vec2 size = uResolution / max(uPixelRatio, 0.001);
  vec2 coord = vec2(gl_FragCoord.x, uResolution.y - gl_FragCoord.y) / max(uPixelRatio, 0.001);

  float narrow = 1.0 - smoothstep(480.0, 960.0, size.x);
  vec2 fieldRadius = vec2(
    0.5 * size.x * uFieldWidth * (1.0 + 0.48 * narrow) * mix(0.18, 1.0, revealPhase(0.0, 0.72)),
    size.y * uReach * mix(0.12, 1.0, revealPhase(0.08, 1.0))
  );
  float field = length(vec2(coord.x - 0.5 * size.x, coord.y) / max(fieldRadius, vec2(1.0)));
  if (field >= 1.0 && uStudio < 0.5) {
    fragColor = vec4(0.0);
    return;
  }
  field = min(field, 1.0);

  float t = uTime * uSpeed;

  // Source slowly wanders above top-center on two unrelated periods.
  float wander = sin(t * 0.22) * 0.6 + sin(t * 0.13 + 1.7) * 0.4;
  vec2 source = vec2((0.5 + 0.055 * wander) * size.x, -0.18 * size.y);
  vec2 toCoord = coord - source;
  float rayDistance = length(toCoord);
  float angle = atan(toCoord.x, toCoord.y);

  // Traveling distortion wave along each ray gives organic sway.
  float swayAngle = angle + uWave * 0.12 * sin(t * 1.9 + rayDistance * 0.019 + angle * 2.35);

  float spread = uSpread * mix(0.28, 1.0, revealPhase(0.14, 0.74));
  float spreadFactor = pow(max(cos(swayAngle), 0.0), 1.0 / max(spread, 0.001));
  float maxDistance = max(size.x, size.y) * uRayLength;
  float lengthFalloff = clamp((maxDistance - rayDistance) / max(maxDistance, 1.0), 0.0, 1.0);

  // Two counter-drifting shaft harmonics plus a finer caustic shimmer.
  float layerA = rayPattern(swayAngle, 21.4, 12.6, 1.45, t);
  float layerB = rayPattern(swayAngle, 13.8, 10.7, -1.05, t);
  float caustic = 0.5 + 0.5 * sin(swayAngle * 39.0 - t * 0.8 + rayDistance * 0.01);
  float rays = spreadFactor * lengthFalloff * (layerA * 0.50 + layerB * 0.38 + caustic * 0.12);
  rays = max(mix(0.52, rays, uRayContrast), 0.0);

  // Chromatic dispersion across the fan angle with gentle temporal drift.
  float hue = TAU * (angle * 0.56 + uHueOffset + t * 0.022);
  float crest = smoothstep(0.52, 0.90, rays);
  float lightness = mix(0.73, 0.80, uDark) + crest * mix(0.04, 0.08, uDark);
  float chroma = uChroma * mix(0.185, 0.175, uDark) * (1.0 - 0.30 * crest * uDark);
  vec3 lab = vec3(lightness, chroma * cos(hue), chroma * sin(hue));
  lab.yz = mix(lab.yz, uAccentHue * chroma, uTint);

  // Smooth zero-slope rim falloff so there is never a visible band edge.
  float falloff = 1.0 - field * field;
  falloff = falloff * falloff * falloff;

  // Soft source crown right under the top slit.
  float crownX = (coord.x - source.x) / max(size.x * 0.28, 1.0);
  float crownY = coord.y / max(size.y * 0.24, 1.0);
  float crown = 0.18 * exp(-crownX * crownX * 2.2 - crownY * crownY * 3.8) * revealPhase(0.0, 0.6);

  float bloom = revealPhase(0.0, 0.52) * (1.0 + 0.14 * sin(3.14159265 * revealPhase(0.38, 1.0)));
  float energy = max(uIntensity * bloom * (rays * falloff + crown * falloff), 0.0);

  // Film-like soft shoulder in dark mode keeps brightest shafts textured.
  float strength = mix(min(energy, 1.0), 1.0 - exp(-1.38 * energy), uDark);

  // Perceptual OKLab fade into page background: chroma lingers as lightness falls.
  float lightnessMix = mix(strength, pow(strength, 1.65), uDark);
  float chromaMix = mix(strength, pow(strength, 0.76), uDark);
  vec3 mixed = vec3(
    mix(uBgLab.x, lab.x, lightnessMix),
    mix(uBgLab.yz, lab.yz, chromaMix)
  );

  vec3 colour = linearToSrgb(oklabToLinear(mixed));
  colour += (hash(gl_FragCoord.xy + fract(uTime)) - 0.5) / 255.0;

  if (uStudio > 0.5) {
    fragColor = vec4(clamp(colour, 0.0, 1.0), 1.0);
    return;
  }

  float coverage = clamp(strength * 13.0, 0.0, 1.0);
  fragColor = vec4(clamp(colour, 0.0, 1.0) * coverage, coverage);
}
`;

function compileShader(gl, type, src) {
  const shader = gl.createShader(type);
  if (!shader) return null;
  gl.shaderSource(shader, src);
  gl.compileShader(shader);
  if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
    gl.deleteShader(shader);
    return null;
  }
  return shader;
}

function createProgram(gl) {
  const vs = compileShader(gl, gl.VERTEX_SHADER, VERT_SRC);
  const fs = compileShader(gl, gl.FRAGMENT_SHADER, FRAG_SRC);
  if (!vs || !fs) return null;
  const prog = gl.createProgram();
  gl.attachShader(prog, vs);
  gl.attachShader(prog, fs);
  gl.linkProgram(prog);
  gl.deleteShader(vs);
  gl.deleteShader(fs);
  if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) {
    gl.deleteProgram(prog);
    return null;
  }
  return prog;
}

export function mountMovingLightbar(canvas, initial = {}) {
  const studio = Boolean(initial.studio);
  const reducedMotionQuery = window.matchMedia('(prefers-reduced-motion: reduce)');

  const target = {
    channel: initial.channel ?? 0,
    spread: initial.spread ?? 100,
    exposure: initial.exposure ?? 100,
    dark: studio ? 1 : (initial.paper ? 0 : 1)
  };

  let gl = null;
  try {
    gl = canvas.getContext('webgl2', {
      alpha: !studio,
      antialias: false,
      depth: false,
      stencil: false,
      premultipliedAlpha: true,
      preserveDrawingBuffer: studio,
      powerPreference: 'low-power'
    });
  } catch (_) {
    gl = null;
  }

  const prog = gl ? createProgram(gl) : null;
  if (!gl || !prog) {
    return mountFallback2D(canvas, target, studio);
  }

  const uniforms = {};
  for (const name of [
    'uResolution', 'uPixelRatio', 'uTime', 'uBgLab', 'uAccentHue', 'uDark',
    'uIntensity', 'uSpeed', 'uSpread', 'uRayLength', 'uReach', 'uFieldWidth',
    'uWave', 'uTint', 'uHueOffset', 'uChroma', 'uRayContrast', 'uReveal', 'uStudio'
  ]) {
    uniforms[name] = gl.getUniformLocation(prog, name);
  }

  const vao = gl.createVertexArray();
  const preset0 = lenses[target.channel].shader;
  const cur = {
    dark: target.dark,
    hueOffset: preset0.hueOffset,
    tint: preset0.tint,
    accentX: preset0.accentHue[0],
    accentY: preset0.accentHue[1],
    chroma: preset0.chroma,
    wave: preset0.wave,
    speed: preset0.speed,
    spread: target.spread,
    exposure: target.exposure
  };

  let rafId = 0;
  let visible = true;
  let simTime = 14.0;
  let reveal = reducedMotionQuery.matches || studio ? 1.0 : 0.0;
  let lastTs = 0;
  let lastDraw = 0;
  let cssW = 0;
  let cssH = 0;
  let cachedDpr = 1;
  let sizeDirty = true;
  let renderScale = studio ? 0.85 : 0.55;
  // The homepage field is a slow wash. 30fps keeps it smooth and halves GPU work.
  const frameGap = studio ? 0 : 32;

  function resize() {
    const rect = canvas.getBoundingClientRect();
    cssW = Math.max(1, Math.round(rect.width));
    cssH = Math.max(1, Math.round(rect.height));
    cachedDpr = Math.min(window.devicePixelRatio || 1, 2) * renderScale;
    const pw = Math.max(1, Math.round(cssW * cachedDpr));
    const ph = Math.max(1, Math.round(cssH * cachedDpr));
    if (canvas.width !== pw || canvas.height !== ph) {
      canvas.width = pw;
      canvas.height = ph;
    }
    sizeDirty = false;
    return cachedDpr;
  }

  function renderAt(glCtx, w, h, dpr, timeValue, revealValue) {
    glCtx.viewport(0, 0, w, h);
    glCtx.useProgram(prog);
    glCtx.bindVertexArray(vao);

    const d = cur.dark;
    const bgL = LIGHT_BG_LAB[0] + (DARK_BG_LAB[0] - LIGHT_BG_LAB[0]) * d;
    const bgA = LIGHT_BG_LAB[1] + (DARK_BG_LAB[1] - LIGHT_BG_LAB[1]) * d;
    const bgB = LIGHT_BG_LAB[2] + (DARK_BG_LAB[2] - LIGHT_BG_LAB[2]) * d;

    const baseIntensity = (1.02 + 0.48 * d) * (cur.exposure / 100);
    const baseSpread = (1.62 + 0.22 * d) * (cur.spread / 100);
    const rayContrast = (0.86 - 0.34 * d);
    const tint = cur.tint + (0.06 * d);
    const chroma = cur.chroma * (0.90 - 0.24 * d);

    glCtx.uniform2f(uniforms.uResolution, w, h);
    glCtx.uniform1f(uniforms.uPixelRatio, dpr);
    glCtx.uniform1f(uniforms.uTime, timeValue);
    glCtx.uniform3f(uniforms.uBgLab, bgL, bgA, bgB);
    glCtx.uniform2f(uniforms.uAccentHue, cur.accentX, cur.accentY);
    glCtx.uniform1f(uniforms.uDark, d);
    glCtx.uniform1f(uniforms.uIntensity, studio ? baseIntensity * 1.15 : baseIntensity);
    glCtx.uniform1f(uniforms.uSpeed, cur.speed);
    glCtx.uniform1f(uniforms.uSpread, baseSpread);
    glCtx.uniform1f(uniforms.uRayLength, studio ? 2.4 : 1.95);
    glCtx.uniform1f(uniforms.uReach, studio ? 1.15 : 0.96);
    glCtx.uniform1f(uniforms.uFieldWidth, studio ? 1.85 : 1.56);
    glCtx.uniform1f(uniforms.uWave, cur.wave);
    glCtx.uniform1f(uniforms.uTint, tint);
    glCtx.uniform1f(uniforms.uHueOffset, cur.hueOffset);
    glCtx.uniform1f(uniforms.uChroma, chroma);
    glCtx.uniform1f(uniforms.uRayContrast, rayContrast);
    glCtx.uniform1f(uniforms.uReveal, revealValue);
    glCtx.uniform1f(uniforms.uStudio, studio ? 1.0 : 0.0);

    glCtx.drawArrays(glCtx.TRIANGLES, 0, 3);
  }

  function step(ts) {
    rafId = 0;
    if (!visible || document.hidden) return;
    if (frameGap && lastDraw && (ts - lastDraw) < frameGap) {
      rafId = requestAnimationFrame(step);
      return;
    }
    lastDraw = ts;
    const dt = lastTs ? Math.min((ts - lastTs) / 1000, 0.05) : 0.016;
    lastTs = ts;

    const reduced = reducedMotionQuery.matches;
    if (!reduced) {
      simTime += dt;
      if (reveal < 1.0) reveal = Math.min(1.0, reveal + dt / 1.45);
    } else {
      reveal = 1.0;
    }

    const preset = lenses[target.channel].shader;
    const k = reduced ? 1.0 : 1.0 - Math.exp(-dt * 6.5);
    cur.dark += (target.dark - cur.dark) * k;
    cur.hueOffset += (preset.hueOffset - cur.hueOffset) * k;
    cur.tint += (preset.tint - cur.tint) * k;
    cur.accentX += (preset.accentHue[0] - cur.accentX) * k;
    cur.accentY += (preset.accentHue[1] - cur.accentY) * k;
    cur.chroma += (preset.chroma - cur.chroma) * k;
    cur.wave += (preset.wave - cur.wave) * k;
    cur.speed += (preset.speed - cur.speed) * k;
    cur.spread += (target.spread - cur.spread) * k;
    cur.exposure += (target.exposure - cur.exposure) * k;

    if (sizeDirty) resize();
    renderAt(gl, canvas.width, canvas.height, cachedDpr, simTime, reveal);

    if (!reduced) {
      rafId = requestAnimationFrame(step);
    }
  }

  function kick() {
    if (!visible || document.hidden) return;
    if (!rafId) {
      lastTs = 0;
      rafId = requestAnimationFrame(step);
    }
  }

  if ('IntersectionObserver' in window) {
    new IntersectionObserver(entries => {
      visible = entries.some(e => e.isIntersecting);
      if (visible) kick();
    }, { rootMargin: '120px' }).observe(canvas);
  }

  document.addEventListener('visibilitychange', () => {
    if (!document.hidden && visible) kick();
  });

  if ('ResizeObserver' in window) {
    new ResizeObserver(() => {
      sizeDirty = true;
      if (reducedMotionQuery.matches) {
        const dpr = resize();
        renderAt(gl, canvas.width, canvas.height, dpr, simTime, 1.0);
      } else {
        kick();
      }
    }).observe(canvas);
  }

  reducedMotionQuery.addEventListener('change', () => kick());
  kick();

  return {
    update(next = {}) {
      if (next.channel !== undefined) target.channel = next.channel;
      if (next.spread !== undefined) target.spread = next.spread;
      if (next.exposure !== undefined) target.exposure = next.exposure;
      if (next.paper !== undefined && !studio) target.dark = next.paper ? 0 : 1;
      kick();
    }
  };
}

function mountFallback2D(canvas, target, studio) {
  const ctx = canvas.getContext('2d', { alpha: false });
  let frameId = 0;
  function paint() {
    frameId = 0;
    if (!ctx || !canvas.clientWidth) return;
    const w = studio ? Math.min(1100, canvas.clientWidth) : Math.min(720, canvas.clientWidth);
    const h = studio ? Math.round(w * 9 / 16) : Math.min(300, Math.round(w * canvas.clientHeight / canvas.clientWidth));
    if (!h) return;
    canvas.width = w;
    canvas.height = h;
    const frame = ctx.createImageData(w, h);
    expose(frame.data, w, h, {
      channel: target.channel,
      spread: target.spread,
      exposure: target.exposure,
      paper: !studio && target.dark < 0.5,
      ceiling: !studio
    });
    ctx.putImageData(frame, 0, 0);
  }
  function invalidate() {
    if (!frameId) frameId = requestAnimationFrame(paint);
  }
  if ('ResizeObserver' in window) new ResizeObserver(invalidate).observe(canvas);
  else window.addEventListener('resize', invalidate);
  invalidate();
  return {
    update(next = {}) {
      if (next.channel !== undefined) target.channel = next.channel;
      if (next.spread !== undefined) target.spread = next.spread;
      if (next.exposure !== undefined) target.exposure = next.exposure;
      if (next.paper !== undefined && !studio) target.dark = next.paper ? 0 : 1;
      invalidate();
    }
  };
}

export function expose(pixels, width, height, { channel = 0, spread = 100, exposure = 100, paper = false, ceiling = false } = {}) {
  const stops = lenses[channel].stops.map(hex => [0, 2, 4].map(i => parseInt(hex.slice(i, i + 2), 16)));
  const bg = paper ? [246, 241, 231] : [16, 17, 20];
  const divisions = 2048, lut = new Float32Array(divisions * 4);
  for (let k = 0; k < divisions; k++) {
    const t = k / (divisions - 1), f = t * (stops.length - 1);
    const i = Math.min(stops.length - 2, Math.floor(f)), a = f - i;
    for (let c = 0; c < 3; c++) lut[k * 4 + c] = stops[i][c] * (1 - a) + stops[i + 1][c] * a;
    const ripple = t + .012 * Math.sin(t * 27 + channel);
    lut[k * 4 + 3] = .57 + .27 * Math.cos(ripple * 48 + channel) + .13 * Math.sin(ripple * 107) + .035 * Math.cos(ripple * 325);
  }
  const opening = 100 / spread, power = exposure / 100;
  for (let y = 0, p = 0; y < height; y++) {
    const v = y / height, z = ceiling ? v + .07 : v - .11;
    const depth = Math.max(.002, z), bend = .035 * Math.sin(depth * 5 + channel) * depth;
    const fade = ceiling ? Math.pow(1 - v, 1.9) : Math.exp(-1.85 * Math.abs(z));
    for (let x = 0; x < width; x++, p += 4) {
      const u = x / width - .5;
      const theta = Math.atan2((u + bend) * opening, depth * .42 + .022);
      const t = Math.max(0, Math.min(1, .5 + theta / Math.PI));
      const k = Math.round(t * (divisions - 1)) * 4;
      const side = Math.max(0, 1 - u * u * 3.85);
      const cone = z >= 0 ? 1 : .22 * Math.exp(z * 17);
      const strength = Math.min(.95, (lut[k + 3] * .92 + .06) * side * fade * cone * power);
      const core = Math.exp(-u * u * 125 - Math.abs(z) * 32) * power;
      const grain = (((Math.imul(x + 1, 374761393) ^ Math.imul(y + 1, 668265263)) >>> 24) / 255 - .5) * 2.4 * fade;
      for (let c = 0; c < 3; c++) {
        const tint = paper ? lut[k + c] * .84 : lut[k + c];
        pixels[p + c] = bg[c] + (tint - bg[c]) * strength * (paper ? .84 : 1) + core * (paper ? 9 : 70) + grain;
      }
      pixels[p + 3] = 255;
    }
  }
}
