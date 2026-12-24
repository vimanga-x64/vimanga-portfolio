/* --------------------------------------------------------------------------
   Liquid glass chrome — brand capsule, back/nav/Ask pills, theme toggle, Ask
   panel, mobile menu. Used by every page that shares the pill header.
   A real-time "regular glass" lens: each surface gets an inline SVG
   <filter> whose displacement map is generated once per size from a
   rounded-rect bevel (lens) profile, applied through
   `backdrop-filter: url(#lg-lens-*)`. The real page behind each pill is
   refracted by the compositor: no WebGL context, no DOM capture, no render
   loop, no external requests. Maps rebuild only on mount and debounced
   resize. Browsers without SVG-filter backdrop support, reduced-motion
   users and no-JS visitors keep the original CSS glass untouched.
   -------------------------------------------------------------------------- */

const REDUCE = window.matchMedia('(prefers-reduced-motion: reduce)');
const WIDE = window.matchMedia('(min-width: 861px)');

/* Regular glass = zero blur, a biconvex bevel that reaches deep into the
   pill, and a clear face. zRadius is the bevel depth in px, maxOffset the
   pixel cap for the rim refraction, facePull the gentle inward pull across
   the centre. */
const SURFACES = {
  back: { radius: 999, zRadius: 16, refract: 0.95, maxOffset: 10, facePull: 4 },
  brand: { radius: 999, zRadius: 20, refract: 0.85, maxOffset: 12, facePull: 4 },
  nav: { radius: 999, zRadius: 22, refract: 0.95, maxOffset: 15, facePull: 5 },
  cmd: { radius: 999, zRadius: 16, refract: 0.95, maxOffset: 11, facePull: 4 },
  theme: { radius: 999, zRadius: 18, refract: 1.0, maxOffset: 10, facePull: 4 },
  menu: { radius: 18, zRadius: 14, refract: 0.5, maxOffset: 10, facePull: 3 },
  ask: { radius: 18, zRadius: 26, refract: 0.8, maxOffset: 13, facePull: 4 },
};

const XLINK_NS = 'http://www.w3.org/1999/xlink';

/* Only Chromium currently renders SVG filters inside backdrop-filter. Other
   engines keep the original CSS glass untouched rather than losing blur. */
const LENS_OK = !!(
  window.CSS &&
  CSS.supports &&
  CSS.supports('backdrop-filter', 'url(#lg-lens-probe)') &&
  window.chrome
);

const surfaces = new Map();
let disabled = REDUCE.matches || !LENS_OK;
let defsSvg = null;

function smoothstep(a, b, x) {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
}

/* Build a displacement map (R = x offset, G = y offset) for a rounded glass
   panel. Uses the same biconvex bevel profile as the reference shader:
   height = sqrt(d * (2*zR - d)) across the rim, plus a gentle inward pull
   across the face for magnification. */
function buildMap(w, h, radius, cfg) {
  const down = Math.min(1, 256 / Math.max(w, h));
  const mw = Math.max(8, Math.round(w * down));
  const mh = Math.max(8, Math.round(h * down));
  const zR = Math.min(cfg.zRadius, Math.min(w, h) * 0.5);
  const cap = Math.max(2, cfg.maxOffset);
  const refract = cfg.refract;
  const facePull = cfg.facePull ?? 4;
  const refrPow = 1 - 1 / 1.5;
  const hx = w / 2;
  const hy = h / 2;
  const r = Math.min(radius, hx, hy);

  const sdf = (x, y) => {
    const qx = Math.abs(x) - hx + r;
    const qy = Math.abs(y) - hy + r;
    return Math.min(Math.max(qx, qy), 0) + Math.hypot(Math.max(qx, 0), Math.max(qy, 0)) - r;
  };
  const bevel = (dist) => {
    if (dist <= 0) return 0;
    if (dist >= zR) return zR;
    return Math.sqrt(dist * (2 * zR - dist));
  };

  const canvas = document.createElement('canvas');
  canvas.width = mw;
  canvas.height = mh;
  const ctx = canvas.getContext('2d');
  if (!ctx) return '';
  const img = ctx.createImageData(mw, mh);
  const data = img.data;
  const e = 1;

  for (let y = 0; y < mh; y++) {
    const py = (y + 0.5) / down - hy;
    for (let x = 0; x < mw; x++) {
      const px = (x + 0.5) / down - hx;
      const i = (y * mw + x) * 4;
      let nx = 0.5;
      let ny = 0.5;
      const s = sdf(px, py);
      if (s < 0) {
        const inside = -s;
        const hC = bevel(inside);
        const hR = bevel(-sdf(px + e, py));
        const hL = bevel(-sdf(px - e, py));
        const hD = bevel(-sdf(px, py + e));
        const hU = bevel(-sdf(px, py - e));
        const gx = (hR - hL) / (2 * e);
        const gy = (hD - hU) / (2 * e);
        const thickNorm = (hC * 2) / Math.max(zR * 2, 1);
        const depth = smoothstep(0, zR, inside);

        let ox = gx * refrPow * (2 + thickNorm * 0.5) * refract * 30;
        let oy = gy * refrPow * (2 + thickNorm * 0.5) * refract * 30;
        ox += (-px / hx) * refract * facePull * depth;
        oy += (-py / hy) * refract * facePull * depth;

        const mag = Math.hypot(ox, oy);
        if (mag > 1e-4) {
          const k = (Math.tanh(mag / cap) * cap) / mag;
          ox *= k;
          oy *= k;
        }
        nx = Math.min(1, Math.max(0, 0.5 + ox / (2 * cap)));
        ny = Math.min(1, Math.max(0, 0.5 + oy / (2 * cap)));
      }
      data[i] = Math.round(nx * 255);
      data[i + 1] = Math.round(ny * 255);
      data[i + 2] = 128;
      data[i + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);
  return canvas.toDataURL('image/png');
}

function ensureFilter(surface) {
  if (!defsSvg) {
    defsSvg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    defsSvg.setAttribute('class', 'lg-defs');
    defsSvg.setAttribute('width', '0');
    defsSvg.setAttribute('height', '0');
    defsSvg.setAttribute('aria-hidden', 'true');
    defsSvg.setAttribute('focusable', 'false');
    defsSvg.style.cssText = 'position:absolute;width:0;height:0;overflow:hidden;pointer-events:none;';
    defsSvg.appendChild(document.createElementNS('http://www.w3.org/2000/svg', 'defs'));
    document.body.appendChild(defsSvg);
  }
  if (surface.feImage) return;

  const filter = document.createElementNS('http://www.w3.org/2000/svg', 'filter');
  filter.setAttribute('id', `lg-lens-${surface.key}`);
  filter.setAttribute('x', '0');
  filter.setAttribute('y', '0');
  filter.setAttribute('width', '100%');
  filter.setAttribute('height', '100%');
  filter.setAttribute('color-interpolation-filters', 'sRGB');

  const feImage = document.createElementNS('http://www.w3.org/2000/svg', 'feImage');
  feImage.setAttribute('x', '0');
  feImage.setAttribute('y', '0');
  feImage.setAttribute('width', '100%');
  feImage.setAttribute('height', '100%');
  feImage.setAttribute('preserveAspectRatio', 'none');
  feImage.setAttribute('result', 'map');

  const disp = document.createElementNS('http://www.w3.org/2000/svg', 'feDisplacementMap');
  disp.setAttribute('in', 'SourceGraphic');
  disp.setAttribute('in2', 'map');
  disp.setAttribute('xChannelSelector', 'R');
  disp.setAttribute('yChannelSelector', 'G');

  filter.appendChild(feImage);
  filter.appendChild(disp);
  defsSvg.firstChild.appendChild(filter);

  surface.filter = filter;
  surface.feImage = feImage;
  surface.disp = disp;
}

function isVisible(el) {
  return !!el && el.isConnected && el.offsetWidth > 1 && el.offsetHeight > 1;
}

function render(surface) {
  if (disabled || !surface || !surface.mounted) return;
  const el = surface.el;
  if (!isVisible(el)) return;

  const w = el.offsetWidth;
  const h = el.offsetHeight;
  if (surface.w === w && surface.h === h && surface.ready) return;

  const cfg = SURFACES[surface.key];
  const cs = getComputedStyle(el);
  const cssRadius = parseFloat(cs.borderTopLeftRadius) || cfg.radius;
  const radius = Math.min(cssRadius, Math.min(w, h) / 2);
  const data = buildMap(w, h, radius, cfg);
  if (!data) return;

  ensureFilter(surface);
  surface.feImage.setAttribute('href', data);
  surface.feImage.setAttributeNS(XLINK_NS, 'xlink:href', data);
  surface.disp.setAttribute('scale', String(cfg.maxOffset * 2));
  surface.w = w;
  surface.h = h;

  if (surface.ready) return;
  const token = ++surface.token;
  requestAnimationFrame(() => {
    requestAnimationFrame(() => {
      if (surface.token !== token || !surface.mounted || disabled) return;
      surface.ready = true;
      surface.root.classList.add('is-ready');
    });
  });
}

function schedule(surface) {
  if (!surface || disabled || surface.raf) return;
  surface.raf = requestAnimationFrame(() => {
    surface.raf = 0;
    if (disabled) return;
    if (surface.mounted) render(surface);
    else mount(surface);
  });
}

function mount(surface) {
  if (!surface || disabled || surface.mounted) return;
  if (!isVisible(surface.el)) return;
  surface.mounted = true;
  render(surface);
}

function unmount(surface) {
  if (!surface) return;
  surface.mounted = false;
  surface.ready = false;
  surface.token = (surface.token || 0) + 1;
  if (surface.raf) {
    cancelAnimationFrame(surface.raf);
    surface.raf = 0;
  }
  surface.root.classList.remove('is-ready');
}

function makeSurface(key, el, rootClass) {
  if (!el || !el.parentElement || el.parentElement.classList.contains('lg-root')) return null;

  const root = document.createElement('div');
  root.className = `lg-root ${rootClass}`;
  root.dataset.lgSurface = key;

  el.parentNode.insertBefore(root, el);
  root.appendChild(el);
  el.classList.add('lg-glass');

  const surface = {
    key,
    el,
    root,
    filter: null,
    feImage: null,
    disp: null,
    w: 0,
    h: 0,
    mounted: false,
    ready: false,
    raf: 0,
    token: 0,
    observer: null,
    resizeTimer: 0,
  };
  surfaces.set(key, surface);

  if (typeof ResizeObserver === 'function') {
    surface.observer = new ResizeObserver(() => {
      if (!surface.mounted) return;
      // Debounce resize bursts (breakpoint drags, mobile URL bar) and avoid
      // rebuilding the map for sub-pixel jitter.
      window.clearTimeout(surface.resizeTimer);
      surface.resizeTimer = window.setTimeout(() => schedule(surface), 120);
    });
    surface.observer.observe(el);
  }

  return surface;
}

/* --------------------------------------------------------------- Build */
const brand = makeSurface('brand', document.querySelector('.brand'), 'lg-root--brand');
const back = makeSurface('back', document.querySelector('.topbar__back'), 'lg-root--back');
const nav = makeSurface('nav', document.querySelector('.topnav'), 'lg-root--nav');
const cmd = makeSurface('cmd', document.querySelector('.cmd-btn'), 'lg-root--cmd');
const theme = makeSurface('theme', document.querySelector('.theme-btn, .case-theme'), 'lg-root--theme');
const menuPanel = document.querySelector('[data-menu-panel]');
const menu = makeSurface('menu', menuPanel, 'lg-root--menu');
const askChat = document.querySelector('#askModal');
const ask = makeSurface('ask', askChat?.querySelector('.ai-chat__body'), 'lg-root--ask');

/* `lg-on` lets the stylesheet float the desktop topbar chrome directly over
   the page so the pills refract real content instead of the bar's own blurred
   layer. Phones keep the original bar and CSS glass for space and contrast. */
function setEnabled() {
  document.documentElement.classList.toggle('lg-on', !disabled && WIDE.matches);
}
setEnabled();

/* ---------------------------------------------------------------- Nav */
function scheduleNav() {
  if (!nav || disabled || !WIDE.matches) return;
  const run = () => {
    if (disabled || !WIDE.matches) return;
    mount(nav);
  };
  const start = () => {
    if ('requestIdleCallback' in window) window.requestIdleCallback(run, { timeout: 1500 });
    else window.setTimeout(run, 80);
  };
  if (document.readyState === 'complete') start();
  else window.addEventListener('load', start, { once: true });
}

/* --------------------------------------------------------------- Menu */
function syncMenu() {
  if (!menu || !menuPanel) return;
  if (disabled || WIDE.matches || menuPanel.hidden) {
    unmount(menu);
    return;
  }
  schedule(menu);
}

if (menuPanel && menu) {
  new MutationObserver(syncMenu).observe(menuPanel, {
    attributes: true,
    attributeFilter: ['hidden'],
  });
  if (!menuPanel.hidden) syncMenu();
}

/* ---------------------------------------------------------------- Ask */
function syncAsk() {
  if (!ask || !askChat) return;
  const open = !askChat.hidden && askChat.classList.contains('is-open');
  if (disabled || !open) {
    unmount(ask);
    return;
  }
  schedule(ask);
}

if (askChat && ask) {
  new MutationObserver(syncAsk).observe(askChat, {
    attributes: true,
    attributeFilter: ['hidden', 'class'],
  });
  syncAsk();
}

/* --------------------------------------------------------- Header pills */
function syncPills() {
  if (disabled || !WIDE.matches) {
    unmount(brand);
    unmount(back);
    unmount(cmd);
    unmount(theme);
    return;
  }
  schedule(brand);
  schedule(back);
  schedule(cmd);
  schedule(theme);
}

/* --------------------------------------------------- Breakpoint changes */
WIDE.addEventListener('change', () => {
  setEnabled();
  if (disabled) return;
  if (WIDE.matches) {
    scheduleNav();
    unmount(menu);
  } else {
    unmount(nav);
    syncMenu();
  }
  syncPills();
});

/* -------------------------------------------------------- Reduced motion */
REDUCE.addEventListener('change', () => {
  disabled = REDUCE.matches || !LENS_OK;
  setEnabled();
  if (disabled) {
    surfaces.forEach(unmount);
    return;
  }
  scheduleNav();
  syncPills();
  syncMenu();
  syncAsk();
});

/* ------------------------------------------------------------ Start up */
if (!disabled) {
  scheduleNav();
  syncPills();
  syncMenu();
  syncAsk();
}
