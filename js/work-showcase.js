// Interactive 3D Selected Work gallery inspired by apek.me ("Stuff I made"),
// pairing bespoke multi-layered app icons with Vimanga's saved 3D device models
// (MacBook Pro M5, ASUS gaming monitor, 3D handheld iPhone, 3D landscape tablet,
// and dual titanium iPhones).

const MODEL_VIEWER_CDN = 'https://cdn.jsdelivr.net/npm/@google/model-viewer@3.5.0/dist/model-viewer.min.js';

let runtimePromise = null;
function ensureModelViewer() {
  if (window.customElements?.get('model-viewer')) return Promise.resolve();
  if (!runtimePromise) {
    runtimePromise = new Promise((resolve, reject) => {
      const settleLoaded = () => window.customElements.whenDefined('model-viewer').then(resolve);
      const fail = script => {
        script.remove();
        runtimePromise = null;
        reject(new Error('model-viewer runtime failed to load'));
      };
      let script = document.querySelector('script[data-model-viewer-runtime]');
      if (script) {
        // Share the tag another script may have added; recover if it failed.
        script.addEventListener('load', settleLoaded, { once: true });
        script.addEventListener('error', () => fail(script), { once: true });
        return;
      }
      script = document.createElement('script');
      script.type = 'module';
      script.src = MODEL_VIEWER_CDN;
      script.dataset.modelViewerRuntime = 'true';
      script.addEventListener('load', settleLoaded, { once: true });
      script.addEventListener('error', () => fail(script), { once: true });
      document.head.appendChild(script);
    });
  }
  return runtimePromise;
}

const tonedCache = new Map();
function prepareScreenTexture(src, { insetX = 0, insetY = 0, flipY = false, saturation = 1 } = {}) {
  const key = `${src}|${insetX}|${insetY}|${flipY}|${saturation}`;
  if (tonedCache.has(key)) return tonedCache.get(key);

  // Straight-on screens need no pixel work at all - let model-viewer decode the
  // original asset directly instead of adding a canvas re-encode.
  if (!insetX && !insetY && !flipY && saturation === 1) {
    const direct = Promise.resolve(src);
    tonedCache.set(key, direct);
    return direct;
  }

  const task = new Promise((resolve, reject) => {
    const img = new Image();
    img.decoding = 'async';
    img.onload = () => {
      const maxW = 2048;
      const scale = Math.min(1, maxW / img.naturalWidth);
      const canvas = document.createElement('canvas');
      canvas.width = Math.max(1, Math.round(img.naturalWidth * scale));
      canvas.height = Math.max(1, Math.round(img.naturalHeight * scale));
      const ctx = canvas.getContext('2d', { alpha: false });
      if (!ctx) return resolve(src);

      ctx.imageSmoothingEnabled = true;
      ctx.imageSmoothingQuality = 'high';
      ctx.fillStyle = '#0b0d12';
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      // Preserve the screenshot's own contrast and colour; only adjust if a
      // device needs it. Re-encoding edges to PNG keeps small UI text sharp.
      if (saturation !== 1) ctx.filter = `saturate(${saturation})`;
      if (flipY) {
        ctx.translate(0, canvas.height);
        ctx.scale(1, -1);
      }
      const px = canvas.width * insetX;
      const py = canvas.height * insetY;
      ctx.drawImage(img, px, py, canvas.width - px * 2, canvas.height - py * 2);
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.filter = 'none';

      try {
        canvas.toBlob(blob => resolve(blob ? URL.createObjectURL(blob) : src), 'image/png');
      } catch (_) {
        resolve(src);
      }
    };
    img.onerror = reject;
    img.src = src;
  }).catch(() => src);

  tonedCache.set(key, task);
  return task;
}

function findScreenMaterial(model, preferredName) {
  const materials = model?.materials || [];
  if (preferredName) {
    const exact = materials.find(m => (m.name || '').toLowerCase() === preferredName.toLowerCase());
    if (exact) return exact;
  }
  return (
    materials.find(m => /screen|display|monitor|emission|emissive|wallpaper/i.test(m.name || '')) ||
    materials.find(m => m.emissiveTexture?.texture) ||
    null
  );
}

async function applyModelScreen(viewer, config) {
  if (viewer.dataset.screenApplied === 'true') return;
  const material = findScreenMaterial(viewer.model, config.screenMaterial);
  const wrap = viewer.closest('.work-model-wrap');
  if (!config.screen || !material) {
    wrap?.classList.add('is-ready');
    return;
  }

  try {
    const tonedSrc = await prepareScreenTexture(config.screen, {
      insetX: config.insetX ?? 0,
      insetY: config.insetY ?? 0,
      flipY: Boolean(config.flipY),
      saturation: config.saturation ?? 0.86
    });
    const texture = await viewer.createTexture(tonedSrc);
    const pbr = material.pbrMetallicRoughness;

    if (pbr) {
      // The display is self-lit: keep only a trace of ambient/base colour so
      // scene lighting cannot grey out or double-expose the screenshot.
      pbr.setBaseColorFactor([0.04, 0.04, 0.04, 1]);
      pbr.setMetallicFactor(0);
      pbr.setRoughnessFactor(0.9);
      pbr.baseColorTexture?.setTexture(texture);
    }
    material.emissiveTexture?.setTexture(texture);
    const glow = config.glow ?? 1;
    material.setEmissiveFactor?.([glow, glow, glow]);

    // Keep MacBook keycaps crisp and matte instead of smeared glossy highlights.
    if (config.matteKeys) {
      (viewer.model?.materials || []).forEach(other => {
        if (other === material || !/^PaletteMaterial/i.test(other.name || '')) return;
        const otherPbr = other.pbrMetallicRoughness;
        if (!otherPbr) return;
        otherPbr.metallicRoughnessTexture?.setTexture(null);
        otherPbr.setMetallicFactor(0);
        otherPbr.setRoughnessFactor(0.92);
      });
    }

    viewer.dataset.screenApplied = 'true';
    wrap?.classList.add('is-ready');
  } catch (err) {
    console.warn('3D screen texture could not be applied:', err);
    wrap?.classList.add('is-ready');
  }
}

// Bespoke multi-layered iOS/macOS-inspired app icons (56×56 squircles)
const PROJECTS = [
  {
    key: 'etutor',
    accent: '#34d399',
    subtitle: 'Adaptive phone tutor · Master’s thesis',
    stage: {
      kind: 'handheld',
      handSrc: 'images/etutor-hand-phone-v1.webp',
      screenSrc: 'images/ECATutor_Homescreen.webp',
      alt: '3D hand holding an iPhone running the E-Tutor adaptive mobile interface',
      hint: 'Thesis prototype · on-device tutor'
    }
  },
  {
    key: 'fittrack',
    accent: '#ff6b5e',
    subtitle: 'AI recovery and wellness coach',
    stage: {
      kind: 'glb',
      modelClass: 'work-glb--macbook',
      src: 'laptop-model/source/macbook_pro_14_inch_M5.glb',
      screen: 'images/LandingPage-winhacks.webp?v=20261209',
      matteKeys: true,
      orbit: '0deg 75deg 66%',
      minOrbit: '-30deg 65deg auto',
      maxOrbit: '30deg 90deg auto',
      fov: '21deg',
      exposure: '0.98',
      alt: '3D MacBook Pro displaying the FitTrack wellness dashboard',
      hint: 'Drag to inspect'
    }
  },
  {
    key: 'weatherwise',
    accent: '#60a5fa',
    subtitle: 'NASA-data weather and activity guide',
    stage: {
      kind: 'glb',
      modelClass: 'work-glb--macbook',
      src: 'laptop-model/source/macbook_pro_14_inch_M5.glb',
      screen: 'images/Space_Apps_Screenshot.webp?v=20261211',
      matteKeys: true,
      orbit: '0deg 75deg 66%',
      minOrbit: '-30deg 65deg auto',
      maxOrbit: '30deg 90deg auto',
      fov: '21deg',
      exposure: '0.98',
      alt: '3D MacBook Pro displaying the WeatherWise NASA Earth observation map',
      hint: 'Drag to inspect'
    }
  },
  {
    key: 'dhammapada',
    accent: '#f5b952',
    subtitle: 'Calm, offline daily reading app',
    stage: {
      kind: 'phones',
      primarySrc: 'images/Dhammapada_Homescreen.webp',
      secondarySrc: 'images/Dhammapada_Lockscreen.webp',
      alt: 'Floating 3D iPhones showing the Dhammapada Flutter reading app',
      hint: 'Flutter · iOS & Android'
    }
  },
  {
    key: 'movies',
    accent: '#c084fc',
    subtitle: 'Describe a plot, find the film',
    stage: {
      kind: 'tablet',
      screenSrc: 'images/movie-app.webp',
      alt: 'Floating 3D landscape iPad displaying the AI Movie Search interface',
      hint: 'Describe it · find it'
    }
  },
  {
    key: 'games',
    accent: '#a3e635',
    subtitle: 'Live list of free PC game giveaways',
    stage: {
      kind: 'glb',
      modelClass: 'work-glb--monitor',
      src: 'assets/asus_pc_gaming_monitor.glb',
      screen: 'images/free-games.webp?v=20261211',
      screenMaterial: 'Screen',
      flipY: true,
      insetX: 0,
      insetY: 0,
      orbit: '180deg 94deg 72%',
      minOrbit: '150deg 50deg auto',
      maxOrbit: '210deg 100deg auto',
      fov: '24deg',
      exposure: '1.08',
      alt: '3D ASUS gaming monitor displaying the Free Game Finder interface',
      hint: 'Drag to inspect'
    }
  }
];

function buildStageVisual(stageCfg) {
  if (stageCfg.kind === 'handheld') {
    const wrap = document.createElement('div');
    wrap.className = 'work-handheld';
    wrap.innerHTML = `
      <img class="work-handheld__hand" src="${stageCfg.handSrc}" alt="" decoding="async" loading="eager">
      <div class="work-iphone work-handheld__phone">
        <div class="work-iphone__screen">
          <img src="${stageCfg.screenSrc}" alt="${stageCfg.alt}" decoding="async" loading="eager">
          <span class="work-iphone__island" aria-hidden="true"><i></i></span>
        </div>
        <span class="work-iphone__btn work-iphone__btn--action" aria-hidden="true"></span>
        <span class="work-iphone__btn work-iphone__btn--vol" aria-hidden="true"></span>
        <span class="work-iphone__btn work-iphone__btn--pwr" aria-hidden="true"></span>
      </div>`;
    return { node: wrap, viewer: null };
  }

  if (stageCfg.kind === 'phones') {
    const wrap = document.createElement('div');
    wrap.className = 'work-phones';
    wrap.innerHTML = `
      <div class="work-iphone work-phones__rear" aria-hidden="true">
        <div class="work-iphone__screen">
          <img src="${stageCfg.secondarySrc}" alt="" decoding="async" loading="lazy">
          <span class="work-iphone__island"><i></i></span>
        </div>
      </div>
      <div class="work-iphone work-phones__front">
        <div class="work-iphone__screen">
          <img src="${stageCfg.primarySrc}" alt="${stageCfg.alt}" decoding="async" loading="lazy">
          <span class="work-iphone__island" aria-hidden="true"><i></i></span>
        </div>
        <span class="work-iphone__btn work-iphone__btn--action" aria-hidden="true"></span>
        <span class="work-iphone__btn work-iphone__btn--vol" aria-hidden="true"></span>
        <span class="work-iphone__btn work-iphone__btn--pwr" aria-hidden="true"></span>
      </div>`;
    return { node: wrap, viewer: null };
  }

  if (stageCfg.kind === 'tablet') {
    const wrap = document.createElement('div');
    wrap.className = 'work-tablet-stage';
    wrap.innerHTML = `
      <div class="work-tablet">
        <span class="work-tablet__camera" aria-hidden="true"></span>
        <div class="work-tablet__screen">
          <img src="${stageCfg.screenSrc}" alt="${stageCfg.alt}" decoding="async" loading="lazy">
        </div>
        <span class="work-tablet__btn work-tablet__btn--top" aria-hidden="true"></span>
        <span class="work-tablet__btn work-tablet__btn--side" aria-hidden="true"></span>
      </div>`;
    return { node: wrap, viewer: null };
  }

  const wrap = document.createElement('div');
  wrap.className = `work-model-wrap ${stageCfg.modelClass || ''}`;

  const viewer = document.createElement('model-viewer');
  viewer.className = 'work-glb';
  viewer.setAttribute('alt', stageCfg.alt);
  // model-viewer's default loading="auto" waits for the element to near the
  // viewport. Load eagerly so the device is ready before the gallery is seen.
  viewer.setAttribute('loading', 'eager');
  viewer.setAttribute('camera-orbit', stageCfg.orbit);
  if (stageCfg.minOrbit) viewer.setAttribute('min-camera-orbit', stageCfg.minOrbit);
  if (stageCfg.maxOrbit) viewer.setAttribute('max-camera-orbit', stageCfg.maxOrbit);
  viewer.setAttribute('camera-target', 'auto auto auto');
  viewer.setAttribute('field-of-view', stageCfg.fov);
  viewer.setAttribute('environment-image', 'neutral');
  viewer.setAttribute('tone-mapping', 'neutral');
  viewer.setAttribute('exposure', stageCfg.exposure);
  viewer.setAttribute('shadow-intensity', '0.85');
  viewer.setAttribute('shadow-softness', '1');
  viewer.setAttribute('camera-controls', '');
  viewer.setAttribute('disable-zoom', '');
  viewer.setAttribute('disable-pan', '');
  viewer.setAttribute('interaction-prompt', 'none');
  viewer.setAttribute('interpolation-decay', '160');
  viewer.dataset.glbSrc = stageCfg.src;
  viewer.dataset.defaultOrbit = stageCfg.orbit;

  const progress = document.createElement('span');
  progress.setAttribute('slot', 'progress-bar');
  progress.className = 'work-glb-progress';
  progress.setAttribute('aria-hidden', 'true');
  viewer.appendChild(progress);

  wrap.append(viewer);
  return { node: wrap, viewer, stageCfg };
}

export function installWorkShowcase(grid) {
  const section = grid.closest('#work');
  if (!section) return;

  const entries = [];
  for (const cfg of PROJECTS) {
    const triggerBtn = grid.querySelector(`[data-preview-open="${cfg.key}"]`);
    const article = triggerBtn?.closest('article');
    if (!article) continue;

    const titleEl = article.querySelector('.pcard__titles h3');
    const title = titleEl?.textContent.trim() || cfg.key;
    const desc = article.querySelector('.pcard__desc')?.textContent.trim() || cfg.subtitle;
    const tags = [...article.querySelectorAll('.pcard__tags span')].map(s => s.textContent.trim());
    const linkEl = article.querySelector('.pcard__link');
    const href = linkEl?.getAttribute('href') || '#';
    const linkLabel = linkEl?.textContent.trim() || 'Explore ↗';
    const isExternal = linkEl?.getAttribute('target') === '_blank';

    entries.push({ cfg, title, desc, tags, href, linkLabel, isExternal, previewBtn: triggerBtn, article });
  }
  if (!entries.length) {
    document.documentElement.classList.remove('work-showcase-pending');
    return;
  }

  const gallery = document.createElement('div');
  gallery.className = 'work-gallery';

  const side = document.createElement('div');
  side.className = 'work-side';

  const list = document.createElement('ul');
  list.className = 'work-list';
  list.setAttribute('role', 'tablist');
  list.setAttribute('aria-label', 'Selected projects');

  const stage = document.createElement('div');
  stage.className = 'work-stage';

  const viewport = document.createElement('div');
  viewport.className = 'work-stage-viewport';
  stage.appendChild(viewport);

  const finePointer = window.matchMedia('(hover: hover) and (pointer: fine)');
  const smallScreen = window.matchMedia('(max-width: 860px)');
  const net = navigator.connection;
  const leanMode = () => smallScreen.matches || Boolean(net && (net.saveData || /(^|-)2g$/.test(net.effectiveType || '')));
  let activeIndex = 0;
  let sectionVisible = true;
  // Keep the 3D runtime and models off the critical path until the visitor
  // shows interest in a 3D project.
  let booted = false;
  let nextWarmTimer = 0;
  let nextWarmIdle = 0;

  const syncPlayback = () => {
    items.forEach((item, i) => {
      if (!item.viewer) return;
      if (sectionVisible && !document.hidden && i === activeIndex) item.viewer.resume?.();
      else item.viewer.pause?.();
    });
  };

  const hydrateViewer = async item => {
    if (!item || !item.viewer || item.hydrated) return;
    item.hydrated = true;
    try {
      await ensureModelViewer();
    } catch (_) {
      // Network hiccup or blocked CDN: a later hover or selection retries.
      item.hydrated = false;
      return;
    }
    try {
      item.viewer.minimumRenderScale = 1;
    } catch (_) {}
    const src = item.viewer.dataset.glbSrc;
    if (src && !item.viewer.getAttribute('src')) {
      item.viewer.setAttribute('src', src);
      item.viewer.addEventListener('load', () => {
        applyModelScreen(item.viewer, item.stageCfg);
        syncPlayback();
      }, { once: true });
      if (item.viewer.loaded && item.viewer.model) {
        applyModelScreen(item.viewer, item.stageCfg);
      }
    }
    syncPlayback();
  };

  // Warm the next 3D tab only after a real selection, while idle and online,
  // so switching feels instant without loading every model on page arrival.
  const warmNext = () => {
    window.clearTimeout(nextWarmTimer);
    if ('cancelIdleCallback' in window && nextWarmIdle) window.cancelIdleCallback(nextWarmIdle);
    nextWarmIdle = 0;
    if (!booted || leanMode() || !sectionVisible) return;
    const next = items[(activeIndex + 1) % items.length];
    if (!next?.viewer || next.hydrated) return;
    nextWarmTimer = window.setTimeout(() => {
      if (!sectionVisible || document.hidden || leanMode()) return;
      const run = () => { if (sectionVisible && !document.hidden) hydrateViewer(next); };
      if ('requestIdleCallback' in window) nextWarmIdle = requestIdleCallback(run, { timeout: 1400 });
      else run();
    }, 650);
  };
  const cancelWarm = () => {
    window.clearTimeout(nextWarmTimer);
    if ('cancelIdleCallback' in window && nextWarmIdle) window.cancelIdleCallback(nextWarmIdle);
    nextWarmIdle = 0;
  };

  const items = entries.map((entry, index) => {
    const li = document.createElement('li');
    const row = document.createElement('button');
    row.type = 'button';
    row.className = 'work-row';
    row.id = `work-tab-${entry.cfg.key}`;
    row.style.setProperty('--row-accent', entry.cfg.accent);
    row.setAttribute('role', 'tab');
    row.setAttribute('aria-controls', `work-panel-${entry.cfg.key}`);
    row.setAttribute('aria-selected', 'false');
    row.innerHTML = `
      <span class="work-row__text">
        <strong class="work-row__name"></strong>
        <span class="work-row__desc"></span>
      </span>
      <span class="work-row__dest" aria-hidden="true">${entry.isExternal ? '<svg viewBox="0 0 24 24" fill="currentColor"><path d="M12 2A10 10 0 0 0 8.84 21.5c.5.09.68-.22.68-.48v-1.7c-2.78.6-3.37-1.34-3.37-1.34-.45-1.15-1.11-1.46-1.11-1.46-.91-.62.07-.61.07-.61 1 .07 1.53 1.03 1.53 1.03.89 1.53 2.34 1.09 2.91.83.09-.65.35-1.09.63-1.34-2.22-.25-4.56-1.11-4.56-4.95 0-1.09.39-1.98 1.03-2.68-.1-.25-.45-1.27.1-2.65 0 0 .84-.27 2.75 1.02A9.56 9.56 0 0 1 12 6.84c.85 0 1.71.11 2.51.34 1.91-1.29 2.75-1.02 2.75-1.02.55 1.38.2 2.4.1 2.65.64.7 1.03 1.59 1.03 2.68 0 3.85-2.34 4.7-4.57 4.95.36.31.68.92.68 1.85v2.75c0 .27.18.58.69.48A10 10 0 0 0 12 2Z"/></svg>' : 'Case study'}</span>
      <span class="work-row__arrow" aria-hidden="true">↗</span>`;
    row.querySelector('.work-row__name').textContent = entry.title;
    row.querySelector('.work-row__desc').textContent = entry.cfg.subtitle;
    li.appendChild(row);
    list.appendChild(li);

    const layer = document.createElement('div');
    layer.className = 'work-layer';
    layer.id = `work-panel-${entry.cfg.key}`;
    layer.style.setProperty('--row-accent', entry.cfg.accent);
    layer.setAttribute('role', 'tabpanel');
    layer.setAttribute('aria-labelledby', row.id);
    layer.setAttribute('aria-hidden', 'true');

    const visualWrap = document.createElement('div');
    visualWrap.className = 'work-layer__visual';
    const built = buildStageVisual(entry.cfg.stage);
    visualWrap.appendChild(built.node);

    const meta = document.createElement('div');
    meta.className = 'work-layer__meta';

    const copy = document.createElement('div');
    copy.className = 'work-layer__copy';
    const hint = document.createElement('span');
    hint.className = 'work-layer__hint';
    hint.textContent = entry.cfg.stage.hint;
    const descP = document.createElement('p');
    descP.className = 'work-layer__desc';
    descP.textContent = entry.desc;
    const tagRow = document.createElement('div');
    tagRow.className = 'work-layer__tags';
    entry.tags.forEach(t => {
      const span = document.createElement('span');
      span.textContent = t;
      tagRow.appendChild(span);
    });
    copy.append(hint, descP, tagRow);

    const actions = document.createElement('div');
    actions.className = 'work-layer__actions';

    // Reparent the original Screenshots button so portfolio-v6.js modal listener stays bound
    const screensBtn = entry.previewBtn;
    screensBtn.className = 'work-pill';
    screensBtn.textContent = 'Screenshots ⤢';

    const primaryLink = document.createElement('a');
    primaryLink.className = 'work-cta';
    primaryLink.href = entry.href;
    primaryLink.textContent = entry.linkLabel;
    if (entry.isExternal) {
      primaryLink.target = '_blank';
      primaryLink.rel = 'noopener noreferrer';
    }
    actions.append(screensBtn, primaryLink);
    meta.append(copy, actions);

    layer.append(visualWrap, meta);
    viewport.appendChild(layer);

    const item = { entry, row, layer, viewer: built.viewer, stageCfg: built.stageCfg, hydrated: false };

    row.addEventListener('pointerenter', () => {
      if (finePointer.matches) {
        // Hover is an early signal: start the model before the row is selected.
        hydrateViewer(item);
        select(index);
      }
    });
    row.addEventListener('focus', () => hydrateViewer(item));
    row.addEventListener('click', () => {
      if (activeIndex === index && finePointer.matches) {
        if (entry.isExternal) window.open(entry.href, '_blank', 'noopener,noreferrer');
        else if (window.ptNavigate) window.ptNavigate(entry.href);
        else window.location.href = entry.href;
      } else {
        select(index);
      }
    });

    return item;
  });

  const allLink = document.createElement('a');
  allLink.className = 'work-all-link';
  allLink.href = 'https://github.com/vimanga-x64';
  allLink.target = '_blank';
  allLink.rel = 'noopener noreferrer';
  allLink.innerHTML = 'All projects on GitHub <span aria-hidden="true">→</span>';

  side.append(list, allLink);
  gallery.append(side, stage);

  function select(index, focus = false) {
    activeIndex = index;
    items.forEach((item, i) => {
      const active = i === index;
      item.row.classList.toggle('is-active', active);
      item.row.setAttribute('aria-selected', String(active));
      item.row.tabIndex = active ? 0 : -1;
      item.layer.classList.toggle('is-shown', active);
      item.layer.setAttribute('aria-hidden', String(!active));
      if (active && item.viewer?.dataset.defaultOrbit) {
        // Keep laptops and monitors facing the user cleanly each time they come into view
        item.viewer.cameraOrbit = item.viewer.dataset.defaultOrbit;
      }
      if (active && focus) item.row.focus();
    });
    if (booted) {
      hydrateViewer(items[index]);
      warmNext();
    }
    syncPlayback();
  }

  list.addEventListener('keydown', e => {
    const i = items.findIndex(it => it.row === e.target);
    const next = { ArrowDown: i + 1, ArrowRight: i + 1, ArrowUp: i - 1, ArrowLeft: i - 1, Home: 0, End: items.length - 1 }[e.key];
    if (i < 0 || next === undefined) return;
    e.preventDefault();
    select((next + items.length) % items.length, true);
  });

  // Hide the raw fallback grid & duplicate footer (preserving them for no-JS)
  grid.hidden = true;
  grid.after(gallery);
  const foot = section.querySelector('.work__more, .section__foot');
  if (foot) foot.hidden = true;

  select(0);
  booted = true;
  document.documentElement.classList.remove('work-showcase-pending');

  // Start loading the 3D devices as soon as the page opens, so the gallery
  // shows the real laptop and monitor from the first moment it scrolls into
  // view. Phones and data-saver connections keep waiting for a tap or hover.
  const bootStage = () => {
    if (leanMode()) return;
    hydrateViewer(items[activeIndex]);
    hydrateViewer(items[(activeIndex + 1) % items.length]);
    const rest = items.filter((item, i) => (
      item.viewer && i !== activeIndex && i !== (activeIndex + 1) % items.length && !item.hydrated
    ));
    const warmOne = () => {
      const next = rest.shift();
      if (!next) return;
      hydrateViewer(next);
      if (rest.length) {
        if ('requestIdleCallback' in window) requestIdleCallback(warmOne, { timeout: 1500 });
        else window.setTimeout(warmOne, 300);
      }
    };
    if (rest.length) {
      if ('requestIdleCallback' in window) requestIdleCallback(warmOne, { timeout: 1500 });
      else window.setTimeout(warmOne, 300);
    }
  };

  document.addEventListener('visibilitychange', () => {
    if (document.hidden) cancelWarm();
    syncPlayback();
  });

  // This observer pauses playback when the gallery leaves the screen and
  // resumes it on return.
  if ('IntersectionObserver' in window) {
    new IntersectionObserver(obs => {
      sectionVisible = obs.some(e => e.isIntersecting);
      syncPlayback();
    }, { rootMargin: '160px 0px', threshold: 0.05 }).observe(section);
  }

  bootStage();
}
