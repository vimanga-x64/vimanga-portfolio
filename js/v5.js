/*
 * v5 interactions
 * - loader with progress bar, then a staggered hero entrance
 * - sequential tool-slot rotation in the hero
 * - pinned scroll story: four cards land, a purple sheet rises, two lines of copy play through it
 * - project grid that tints the whole section on hover, with full-page screenshot previews
 * - process switcher, menu, cursor, magnetic pills, smooth scrolling, archive booth
 */
(() => {
  'use strict';

  window.__v5 = true;

  const root = document.documentElement;
  const $ = (selector, scope = document) => scope.querySelector(selector);
  const $$ = (selector, scope = document) => [...scope.querySelectorAll(selector)];
  const clamp = (n, min = 0, max = 1) => Math.min(max, Math.max(min, n));
  const lerp = (a, b, t) => a + (b - a) * t;
  const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const finePointer = window.matchMedia('(hover: hover) and (pointer: fine)').matches;

  const ease = {
    out3: (t) => 1 - Math.pow(1 - t, 3),
    out4: (t) => 1 - Math.pow(1 - t, 4),
    inOut3: (t) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2),
    in2: (t) => t * t,
    back: (t) => { const c1 = 1.7, c3 = c1 + 1; return 1 + c3 * Math.pow(t - 1, 3) + c1 * Math.pow(t - 1, 2); },
  };

  let lenis = null;

  /* ------------------------------------------------------------- theme */
  const themeToggle = $('[data-theme-toggle]');
  const themeMeta = $('meta[name="theme-color"]');
  const themeIsProjects = document.body?.classList.contains('projects-page');
  const themeColors = themeIsProjects
    ? { light: '#0a0a0c', dark: '#07070c' }
    : { light: '#ffffff', dark: '#0b0b10' };

  const applyTheme = (theme, persist) => {
    root.dataset.theme = theme;
    root.style.colorScheme = theme;
    if (themeMeta) themeMeta.setAttribute('content', themeColors[theme]);
    if (themeToggle) {
      const dark = theme === 'dark';
      themeToggle.setAttribute('aria-checked', String(dark));
      themeToggle.setAttribute('aria-label', dark ? 'Switch to light theme' : 'Switch to dark theme');
      themeToggle.title = dark ? 'Switch to light theme' : 'Switch to dark theme';
    }
    if (persist) {
      try { localStorage.setItem('vu-theme', theme); } catch (_) {}
    }
  };

  let currentTheme = root.dataset.theme === 'dark' ? 'dark' : 'light';
  applyTheme(currentTheme, false);

  themeToggle?.addEventListener('click', () => {
    currentTheme = currentTheme === 'dark' ? 'light' : 'dark';
    root.classList.add('theme-transition');
    applyTheme(currentTheme, true);
    window.setTimeout(() => root.classList.remove('theme-transition'), 650);
  });

  try {
    const scheme = window.matchMedia('(prefers-color-scheme: dark)');
    scheme.addEventListener?.('change', (event) => {
      let saved = null;
      try { saved = localStorage.getItem('vu-theme'); } catch (_) {}
      if (saved === 'dark' || saved === 'light') return;
      currentTheme = event.matches ? 'dark' : 'light';
      applyTheme(currentTheme, false);
    });
  } catch (_) {}

  /* ------------------------------------------------------- roll text + icon */
  const buildRoll = (el, text) => {
    el.textContent = '';
    el.dataset.rollReady = 'true';

    const sr = document.createElement('span');
    sr.className = 'sr-only';
    sr.textContent = text;

    const chars = document.createElement('span');
    chars.className = 'roll__chars';
    chars.setAttribute('aria-hidden', 'true');

    [...text].forEach((char, index) => {
      const column = document.createElement('span');
      column.className = 'roll__char';
      column.style.setProperty('--char', index);
      const glyph = char === ' ' ? '\u00a0' : char;
      const top = document.createElement('span');
      const bottom = document.createElement('span');
      top.textContent = bottom.textContent = glyph;
      column.append(top, bottom);
      chars.append(column);
    });

    el.style.setProperty('--char-count', [...text].length);
    el.append(sr, chars);
    el.closest('.pill')?.setAttribute('aria-label', text);
  };

  const splitRoll = (el) => {
    if (el.dataset.rollReady) return;
    buildRoll(el, el.textContent.trim());
  };

  window.__v5SetRollText = buildRoll;

  $$('[data-roll]').forEach(splitRoll);

  $$('.pill__icon').forEach((icon) => {
    if (icon.children.length > 1) return;
    const svg = icon.querySelector('svg');
    if (!svg) return;
    const clone = svg.cloneNode(true);
    svg.setAttribute('aria-hidden', 'true');
    clone.setAttribute('aria-hidden', 'true');
    icon.append(clone);
  });

  /* ------------------------------------------------------------------ hero tool rotation */
  const toolStack = $('[data-tool-stack]');
  const toolSlots = $$('[data-tool-slot]', toolStack || document);
  if (toolStack && toolSlots.length === 4 && !reduce) {
    const badge = (label, color) => `data:image/svg+xml,${encodeURIComponent(
      `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64"><rect width="64" height="64" rx="15" fill="${color}"/><text x="32" y="39" text-anchor="middle" fill="white" font-family="Arial,sans-serif" font-size="${label.length > 3 ? 17 : 22}" font-weight="700">${label}</text></svg>`,
    )}`;
    const tools = [
      { name: 'React', icon: 'logos/react_light.svg' },
      { name: 'TypeScript', icon: 'logos/typescript.svg' },
      { name: 'Python', icon: 'logos/python.svg' },
      { name: 'PyTorch', icon: 'logos/pytorch.svg' },
      { name: 'JavaScript', icon: 'older-portfolio/logos/javascript.svg' },
      { name: 'Node.js', icon: 'older-portfolio/logos/nodejs.svg' },
      { name: 'FastAPI', icon: 'logos/fastapi.svg' },
      { name: 'Flask', icon: 'older-portfolio/logos/flask-light.svg' },
      { name: 'OpenAI', icon: 'logos/openai.svg' },
      { name: 'TensorFlow', icon: badge('TF', '#ff6f00') },
      { name: 'Hugging Face', icon: badge('HF', '#e2a800') },
      { name: 'PostgreSQL', icon: 'logos/sql.svg' },
      { name: 'MongoDB', icon: 'logos/mongodb.svg' },
      { name: 'Firebase', icon: 'older-portfolio/logos/firebase.svg' },
      { name: 'Docker', icon: 'logos/docker.svg' },
      { name: 'Google Cloud', icon: 'logos/google-cloud.svg' },
      { name: 'Git', icon: 'logos/git.svg' },
      { name: 'GitHub Pages', icon: 'logos/github_light.svg' },
      { name: 'Vercel', icon: 'logos/vercel.svg' },
      { name: 'Render', icon: 'logos/Render_logo.svg' },
      { name: 'Tailwind CSS', icon: 'logos/tailwindcss.svg' },
      { name: 'Three.js', icon: 'logos/threejs-light.svg' },
      { name: 'Vite', icon: 'older-portfolio/logos/vite.svg' },
      { name: 'Java', icon: 'logos/java.svg' },
      { name: 'C++', icon: badge('C++', '#00599c') },
      { name: 'C#', icon: badge('C#', '#68217a') },
      { name: 'Flutter', icon: badge('FL', '#42a5f5') },
      { name: '.NET', icon: badge('.NET', '#512bd4') },
      { name: 'REST APIs', icon: badge('API', '#6053e5') },
      { name: 'SQL', icon: 'logos/sql.svg' },
    ];
    let slotIndex = 0;
    let toolIndex = 4;
    let paused = false;

    toolStack.addEventListener('pointerenter', () => { paused = true; });
    toolStack.addEventListener('pointerleave', () => { paused = false; });

    window.setInterval(() => {
      if (paused || document.hidden) return;
      const slot = toolSlots[slotIndex];
      const tool = tools[toolIndex];
      slot.classList.add('is-leaving');
      window.setTimeout(() => {
        $('[data-tool-name]', slot).textContent = tool.name;
        $('[data-tool-icon]', slot).src = tool.icon;
        slot.classList.remove('is-leaving');
        slot.classList.add('is-entering');
        window.setTimeout(() => slot.classList.remove('is-entering'), 520);
      }, 300);
      slotIndex = (slotIndex + 1) % toolSlots.length;
      toolIndex = (toolIndex + 1) % tools.length;
    }, 1350);
  }

  /* ------------------------------------------------------------------ split headings into masked words */
  $$('[data-split]').forEach((el) => {
    el.setAttribute('aria-label', el.textContent.replace(/\s+/g, ' ').trim());
    let i = 0;
    const walk = (node) => {
      [...node.childNodes].forEach((child) => {
        if (child.nodeType === 3) {
          const frag = document.createDocumentFragment();
          child.textContent.split(/(\s+)/).forEach((part) => {
            if (!part) return;
            if (/^\s+$/.test(part)) { frag.append(' '); return; }
            const wrap = document.createElement('span');
            wrap.className = 'w';
            wrap.setAttribute('aria-hidden', 'true');
            const inner = document.createElement('span');
            inner.textContent = part;
            inner.style.setProperty('--i', i++);
            wrap.append(inner);
            frag.append(wrap);
          });
          child.replaceWith(frag);
        } else if (child.nodeType === 1 && child.tagName !== 'BR') {
          walk(child);
        }
      });
    };
    walk(el);
  });

  /* ------------------------------------------------------------------ reveal on scroll */
  const startReveals = () => {
    const targets = $$('[data-reveal], [data-split], [data-project-card]');
    if (!('IntersectionObserver' in window)) { targets.forEach((el) => el.classList.add('is-in')); return; }
    const io = new IntersectionObserver((entries) => {
      entries.forEach((entry) => {
        if (!entry.isIntersecting) return;
        entry.target.classList.add('is-in');
        io.unobserve(entry.target);
      });
    }, { threshold: 0.14, rootMargin: '0px 0px -6% 0px' });
    targets.forEach((el) => io.observe(el));
  };

  /* ================================================================== PINNED STORY */
  const story = (() => {
    const section = $('[data-story]');
    if (!section || reduce || !('IntersectionObserver' in window)) return null;
    const cards = $$('[data-story-card]', section);
    const cardsWrap = $('[data-story-cards]', section);
    const cover = $('[data-story-cover]', section);
    const arcTop = $('.story__arc--top', section);
    const arcBottom = $('.story__arc--bottom', section);
    const h2 = $('[data-story-h2]', section);
    const pitch = $('[data-story-pitch]', section);
    const signature = $('[data-story-signature]', section);
    const claude = $('.scard--claude', section);
    if (!cover || !h2 || !pitch || cards.length < 4) return null;

    section.classList.add('is-pinned');

    // heading: characters inside unbreakable words
    const label = h2.textContent.trim();
    h2.setAttribute('aria-label', label);
    h2.textContent = '';
    const chars = [];
    label.split(' ').forEach((word, wi, arr) => {
      const wrap = document.createElement('span');
      wrap.style.cssText = 'display:inline-block;white-space:nowrap';
      wrap.setAttribute('aria-hidden', 'true');
      [...word].forEach((ch) => {
        const s = document.createElement('span');
        s.className = 'story__ch';
        s.textContent = ch;
        wrap.append(s);
        chars.push(s);
      });
      h2.append(wrap);
      if (wi < arr.length - 1) h2.append(' ');
    });

    // paragraphs: word by word
    const words = [];
    $$('p', pitch).forEach((p) => {
      const text = p.textContent.replace(/\s+/g, ' ').trim();
      p.setAttribute('aria-label', text);
      p.textContent = '';
      text.split(' ').forEach((word, wi, arr) => {
        const s = document.createElement('span');
        s.className = 'story__word';
        s.setAttribute('aria-hidden', 'true');
        s.textContent = word;
        p.append(s);
        words.push(s);
        if (wi < arr.length - 1) p.append(' ');
      });
    });

    const kinds = cards.map((c) => ['whatsapp', 'claude', 'docs', 'note'].find((k) => c.classList.contains(`scard--${k}`)) || 'generic');
    let base = [];
    let pile = false;

    const measure = () => {
      pile = window.innerWidth < 768;
      cards.forEach((c) => { c.style.transform = ''; });
      base = cards.map((c) => {
        const cs = getComputedStyle(c);
        return { oy: parseFloat(cs.getPropertyValue('--oy')) || 0, r: parseFloat(cs.getPropertyValue('--r')) || 0 };
      });
      if (!pile && cardsWrap) {
        cardsWrap.style.setProperty('--cs', 1);
        const needW = cards.reduce((sum, c) => sum + c.offsetWidth, 0) + 26 * (cards.length - 1) + 40;
        const needH = Math.max(...cards.map((c) => c.offsetHeight)) + 120;
        const availW = cardsWrap.clientWidth;
        const availH = cardsWrap.clientHeight || window.innerHeight * 0.55;
        cardsWrap.style.setProperty('--cs', Math.min(1, availW / needW, availH / needH).toFixed(3));
      } else if (cardsWrap) {
        cardsWrap.style.setProperty('--cs', 1);
      }
      last = -1;
      lastTail = -1;
    };

    // timing (fractions of the pinned runway)
    const CARD_AT = 0.05;
    const window_ = (p, a, b) => clamp((p - a) / (b - a));
    const stagger = (p, k, n, a, b, s) => {
      const span = b - a;
      const start = a + span * s * (n > 1 ? k / (n - 1) : 0);
      return clamp((p - start) / (span * (1 - s)));
    };

    let claudeState = 0; // 0 idle, 1 thinking/replied
    let claudeTimer = 0;
    const playClaude = () => {
      if (!claude || claudeState) return;
      claudeState = 1;
      claude.classList.add('is-thinking');
      claudeTimer = window.setTimeout(() => {
        claude.classList.remove('is-thinking');
        claude.classList.add('is-replied');
      }, 1300);
    };
    const resetClaude = () => {
      if (!claude || !claudeState) return;
      claudeState = 0;
      window.clearTimeout(claudeTimer);
      claude.classList.remove('is-thinking', 'is-replied');
    };

    let last = -1;
    let lastTail = -1;
    let coverDone = 0;
    const update = () => {
      const rect = section.getBoundingClientRect();
      const vh = window.innerHeight;
      if (rect.bottom < -vh || rect.top > vh * 1.5) return;
      const runway = Math.max(1, section.offsetHeight - vh);
      const rawProgress = -rect.top / runway;
      const p = clamp(rawProgress);
      const tailDistance = Math.max(1, arcBottom?.offsetHeight || vh * 0.16);
      const tail = clamp(((rawProgress - 1) * runway) / tailDistance);
      if (Math.abs(p - last) < 0.0004 && Math.abs(tail - lastTail) < 0.0004) return;
      last = p;
      lastTail = tail;

      const gap = pile ? 0.085 : 0.07;
      const D = pile ? 0.075 : 0.075;
      cards.forEach((card, i) => {
        const at = CARD_AT + gap * i;
        const { oy, r } = base[i] || { oy: 0, r: 0 };
        let o = 0, y = 0, rot = 0, s = 1;
        const kind = kinds[i];
        if (kind === 'whatsapp') {
          const t = window_(p, at, at + D);
          o = clamp(t * 3); s = lerp(0.4, 1, ease.back(t)); y = lerp(10, 0, t);
        } else if (kind === 'claude') {
          const t = window_(p, at, at + D * 0.6);
          o = clamp(t * 2); y = lerp(40, 0, ease.out4(t));
        } else if (kind === 'docs') {
          const t = window_(p, at, at + D);
          o = clamp(t * 2); y = lerp(90, 0, ease.out4(t)); rot = lerp(3, 0, ease.out4(t)); s = lerp(0.96, 1, t);
        } else {
          const t = window_(p, at, at + D * 0.7);
          o = clamp(t * 2.5); s = lerp(1.3, 1, ease.out3(t)); rot = lerp(-8, 0, ease.out3(t));
        }
        if (pile && i < cards.length - 1) {
          const t = window_(p, at + gap, at + gap + D * 0.6);
          o *= 1 - t; y -= 40 * ease.in2(t); s *= lerp(1, 0.92, t);
        }
        card.style.opacity = o.toFixed(3);
        card.style.transform = `translate3d(0, ${(oy + y).toFixed(1)}px, 0) rotate(${(r + rot).toFixed(2)}deg) scale(${s.toFixed(3)})`;
      });

      const claudeAt = CARD_AT + gap * 1 + D * 0.6;
      if (p >= claudeAt) playClaude(); else if (p < claudeAt - 0.01) resetClaude();

      // the sheet rises over the cards
      const lastCardAt = CARD_AT + gap * (cards.length - 1) + D;
      const coverA = lastCardAt + 0.07, coverB = coverA + 0.13;
      const ct = window_(p, coverA, coverB);
      const releaseLift = ease.inOut3(window_(p, 0.93, 1));
      const coverY = 140 * (1 - ease.inOut3(ct)) - 48 * releaseLift;
      cover.style.transform = `translate3d(0, ${coverY.toFixed(2)}%, 0)`;
      if (arcTop) arcTop.style.transform = `scaleY(${(1 - ease.in2(ct)).toFixed(3)})`;
      coverDone = ct;
      section.classList.toggle('is-covered', ct >= 1);

      // "That's where I come in"
      const h2A = coverB - 0.02, h2B = h2A + 0.08, h2OutA = h2B + 0.05, h2OutB = h2OutA + 0.04;
      chars.forEach((ch, k) => {
        const tin = stagger(p, k, chars.length, h2A, h2B, 0.5);
        const tout = stagger(p, k, chars.length, h2OutA, h2OutB, 0.5);
        ch.style.opacity = (ease.out3(tin) * (1 - tout)).toFixed(3);
        ch.style.transform = `translate3d(0, ${((1 - ease.out3(tin)) * 18 - ease.in2(tout) * 18).toFixed(1)}px, 0)`;
      });

      // the pitch
      const pA = h2OutB + 0.01, pB = pA + 0.11, pOutA = Math.max(pB + 0.09, 0.92), pOutB = Math.min(pOutA + 0.04, 0.985);
      words.forEach((wd, k) => {
        const tin = stagger(p, k, words.length, pA, pB, 0.6);
        const tout = stagger(p, k, words.length, pOutA, pOutB, 0.6);
        wd.style.opacity = (ease.out3(tin) * (1 - tout)).toFixed(3);
        wd.style.transform = `translate3d(0, ${((1 - ease.out3(tin)) * 12 - ease.in2(tout) * 12).toFixed(1)}px, 0)`;
      });
      if (signature) {
        const sigIn = ease.out3(window_(p, pB + 0.01, pB + 0.05));
        const sigOut = ease.in2(window_(p, pOutA, pOutB));
        signature.style.opacity = (sigIn * (1 - sigOut)).toFixed(3);
        signature.style.transform = `translate3d(0, ${((1 - sigIn) * 24 + sigOut * 16).toFixed(1)}px, 0)`;
      }

      // Once the pin releases, the visible trailing bubble contracts as it
      // travels upward over the following section.
      if (arcBottom) {
        const contraction = ease.inOut3(tail);
        arcBottom.style.transform = `scaleY(${(1 - contraction).toFixed(3)})`;
      }
    };

    measure();
    window.addEventListener('resize', measure, { passive: true });
    if (document.fonts?.ready) document.fonts.ready.then(measure);

    return { update, section, covered: () => coverDone >= 0.97 };
  })();

  /* ================================================================== PROJECT GRID */
  const work = $('[data-work-section]');
  const projectCards = $$('[data-project-card]');
  projectCards.forEach((card) => card.style.setProperty('--project-color', card.dataset.bgColor));
  if (work && finePointer) {
    projectCards.forEach((card) => {
      card.addEventListener('mouseenter', () => { work.style.backgroundColor = card.dataset.bgColor; });
      card.addEventListener('mouseleave', () => { work.style.backgroundColor = ''; });
    });
  }

  const PREVIEWS = {
    fittrack: {
      name: 'FitTrack', icon: 'Ft', color: '#e03131', link: 'fittrack.html?edition=v5', sub: 'AI wellness assistant · WinHacks finalist', label: 'FitTrack',
      shots: ['images/LandingPage-winhacks.webp', 'images/Fitness_Dashbaord-Winhacks.jpg', 'images/Recovery-Dashboard_WInhacks.png', 'images/DailyAnalysis-Winhacks.png', 'images/AI_guided_recovery_tips_advice.png'],
    },
    weatherwise: {
      name: 'WeatherWise', icon: 'Ww', color: '#2563eb', link: 'weatherwise.html?edition=v5', sub: 'NASA Space Apps 2025 · Earth observation data', label: 'WeatherWise',
      shots: ['images/Space_Apps_Screenshot.webp', 'images/Nasa-Weathewise_Weather_Recommendation.jpg', 'images/Nasa-Weathewise_Weather_Recommendation_with_ActiveLayers.jpg', 'images/Nasa-Weathewise_Activites.jpg'],
    },
    etutor: {
      name: 'E-Tutor', icon: 'Et', color: '#0ca678', link: 'https://github.com/vimanga-x64/ResearchProject-Prototype', sub: 'Master’s thesis · mobile intelligent tutoring', phones: true,
      shots: ['images/etutor-screenshot.png', 'images/e-tutor_darkmode.png', 'images/e-tutor_lockscreen.png'],
    },
    dhammapada: {
      name: 'Dhammapada', icon: 'Dh', color: '#f76707', link: 'https://github.com/vimanga-x64/Dhammapada_App', sub: 'Flutter · daily reading app', phones: true,
      shots: ['images/Dhammapada_Homescreen.png', 'images/Dhammapada_Lockscreen.png'],
    },
    movies: {
      name: 'AI Movie Search', icon: 'Ai', color: '#d6336c', link: 'https://github.com/vimanga-x64/AI-Movie-Search', sub: 'NLP · semantic movie discovery', label: 'AI Movie Search',
      shots: ['images/movie-app.webp'],
    },
    games: {
      name: 'Free Game Scraper', icon: 'Fg', color: '#82c91e', link: 'https://github.com/vimanga-x64/Free-Game-Scraper', sub: 'Python · storefront APIs', label: 'Free Game Finder',
      shots: ['images/free-games.webp'],
    },
  };

  const modal = $('#projectModal');
  if (modal) {
    const body = $('[data-pmodal-body]', modal);
    const icon = $('[data-pmodal-icon]', modal);
    const name = $('[data-pmodal-name]', modal);
    const sub = $('[data-pmodal-sub]', modal);
    const link = $('[data-pmodal-link]', modal);
    const close = $('[data-pmodal-close]', modal);
    let opener = null;
    let closeTimer = 0;

    const fill = (data) => {
      icon.textContent = data.icon;
      icon.style.setProperty('--ic', data.color);
      name.textContent = data.name;
      sub.textContent = data.sub;
      link.href = data.link;
      const external = /^https?:/.test(data.link);
      link.target = external ? '_blank' : '';
      link.rel = external ? 'noopener noreferrer' : '';
      body.textContent = '';
      if (data.phones) {
        const row = document.createElement('div');
        row.className = 'pmodal__phones';
        data.shots.forEach((src, i) => {
          const frame = document.createElement('div');
          frame.className = 'pmodal__phone';
          const img = new Image();
          img.src = src; img.alt = `${data.name} screen ${i + 1}`; img.decoding = 'async';
          frame.append(img);
          row.append(frame);
        });
        body.append(row);
      } else {
        const browser = document.createElement('div');
        browser.className = 'pmodal__browser';
        const bar = document.createElement('div');
        bar.className = 'pmodal__browser-bar';
        bar.innerHTML = '<i></i><i></i><i></i>';
        const url = document.createElement('span');
        url.textContent = data.label;
        bar.append(url);
        browser.append(bar);
        data.shots.forEach((src, i) => {
          const img = new Image();
          img.src = src; img.alt = `${data.name} screen ${i + 1}`; img.decoding = 'async';
          browser.append(img);
        });
        body.append(browser);
      }
      const note = document.createElement('p');
      note.className = 'pmodal__note';
      note.textContent = 'Scroll to see every screen · Esc to close';
      body.append(note);
    };

    const closeModal = () => {
      modal.classList.remove('is-visible');
      window.clearTimeout(closeTimer);
      closeTimer = window.setTimeout(() => { if (modal.open) modal.close(); }, 360);
    };

    document.addEventListener('click', (e) => {
      const btn = e.target.closest?.('[data-preview-open]');
      if (!btn) return;
      const data = PREVIEWS[btn.dataset.previewOpen];
      if (!data) return;
      opener = btn;
      fill(data);
      window.clearTimeout(closeTimer);
      if (typeof modal.showModal === 'function') modal.showModal(); else modal.setAttribute('open', '');
      modal.scrollTop = 0;
      root.classList.add('modal-open');
      lenis?.stop();
      requestAnimationFrame(() => { modal.classList.add('is-visible'); close.focus({ preventScroll: true }); });
    });
    close.addEventListener('click', closeModal);
    modal.addEventListener('click', (e) => { if (e.target === modal) closeModal(); });
    modal.addEventListener('cancel', (e) => { e.preventDefault(); closeModal(); });
    modal.addEventListener('close', () => {
      modal.classList.remove('is-visible');
      root.classList.remove('modal-open');
      lenis?.start();
      opener?.focus({ preventScroll: true });
    });
  }

  /* ================================================================== PROJECT APP-SWITCHER */
  const deck = $('[data-deck]');
  if (deck) {
    const stage = $('[data-deck-stage]', deck);
    const cards = $$('[data-deck-card]', deck);
    const dotsWrap = $('[data-deck-dots]');
    const caption = $('[data-deck-caption]');
    const capIcon = $('[data-deck-icon]');
    const capName = $('[data-deck-name]');
    const capCat = $('[data-deck-cat]');
    const capVisit = $('[data-deck-visit]');
    const capScreens = $('[data-deck-screens]');
    const prevBtn = $('[data-deck-prev]', deck);
    const nextBtn = $('[data-deck-next]', deck);
    const count = cards.length;
    const POS = ['is-l3', 'is-l2', 'is-l1', 'is-center', 'is-r1', 'is-r2', 'is-r3'];
    const posClass = (o) => POS[Math.min(3, Math.max(-3, o)) + 3];
    let active = 0;
    let swapTimer = 0;
    let swiped = false;
    let downX = 0;

    const dots = cards.map((_, i) => {
      const dot = document.createElement('button');
      dot.type = 'button';
      dot.setAttribute('aria-label', `Show ${cards[i].dataset.name}`);
      dot.addEventListener('click', () => show(i));
      dotsWrap.append(dot);
      return dot;
    });

    const paintCaption = () => {
      const card = cards[active];
      const d = card.dataset;
      capIcon.textContent = d.icon;
      capIcon.style.setProperty('--ic', d.color);
      capName.textContent = d.name;
      capCat.textContent = d.cat;
      capVisit.href = card.getAttribute('href');
      const external = /^https?:/.test(capVisit.getAttribute('href') || '');
      capVisit.target = external ? '_blank' : '';
      capVisit.rel = external ? 'noopener noreferrer' : '';
      const roll = $('[data-roll]', capVisit);
      if (roll) window.__v5SetRollText(roll, d.visit);
      capVisit.setAttribute('aria-label', `${d.name} — ${d.visit}`);
      capScreens.dataset.previewOpen = d.key;
    };

    const show = (i) => {
      active = ((i % count) + count) % count;
      cards.forEach((card, idx) => {
        let o = idx - active;
        if (o > count / 2) o -= count;
        if (o < -count / 2) o += count;
        if (count % 2 === 0 && o === count / 2) o = -count / 2;
        card.classList.remove(...POS);
        card.classList.add(posClass(o));
      });
      dots.forEach((dot, idx) => dot.setAttribute('aria-current', idx === active ? 'true' : 'false'));
      caption.classList.add('is-swap');
      window.clearTimeout(swapTimer);
      swapTimer = window.setTimeout(() => {
        paintCaption();
        caption.classList.remove('is-swap');
      }, 180);
    };

    prevBtn?.addEventListener('click', () => show(active - 1));
    nextBtn?.addEventListener('click', () => show(active + 1));
    cards.forEach((card, idx) => {
      card.addEventListener('click', (e) => {
        if (swiped) { e.preventDefault(); swiped = false; return; }
        if (idx === active) return;
        e.preventDefault();
        show(idx);
      });
    });
    deck.addEventListener('keydown', (e) => {
      if (e.key === 'ArrowLeft') { e.preventDefault(); show(active - 1); }
      else if (e.key === 'ArrowRight') { e.preventDefault(); show(active + 1); }
    });
    stage.addEventListener('pointerdown', (e) => { downX = e.clientX; swiped = false; });
    stage.addEventListener('pointerup', (e) => {
      const dx = e.clientX - downX;
      if (Math.abs(dx) > 44) { show(active + (dx < 0 ? 1 : -1)); swiped = true; }
    });

    show(0);
  }

  /* ================================================================== CONTACT + FOOTER SIGN-OFF */
  $$('[data-copy]').forEach((btn) => {
    const hint = $('[data-copy-hint]', btn);
    btn.addEventListener('click', async () => {
      try {
        await navigator.clipboard.writeText(btn.dataset.copy);
        if (hint) hint.textContent = 'Copied to clipboard!';
      } catch (_) {
        window.location.href = `mailto:${btn.dataset.copy}`;
      }
      window.setTimeout(() => { if (hint) hint.textContent = 'Click to copy'; }, 2200);
    });
  });

  const signoff = $('[data-footer-signoff]');
  const signoffMessage = $('[data-footer-message]');
  const pageSurface = $('[data-page-surface]');
  const overscrollArc = $('[data-overscroll-arc]');
  if (signoff && signoffMessage && pageSurface && !reduce) {
    const messages = [
      'You found the edge.',
      'That’s all the pixels.',
      'The rest starts with hello.',
      'No infinite scroll here.',
      'Let’s build what comes next.',
      'Still curious? Good.',
    ];
    const MAX = 220;
    const RESISTANCE = 2.2;
    const SPRING = 210;
    const DAMPING = 2 * Math.sqrt(SPRING) * 0.92;
    let raw = 0;
    let target = 0;
    let display = 0;
    let velocity = 0;
    let springing = false;
    let spent = false;
    let frame = 0;
    let lastFrame = 0;
    let wheelIdle = 0;
    let touchY = null;
    let lastMessage = -1;

    root.style.overscrollBehaviorY = 'none';
    document.body.style.overscrollBehaviorY = 'none';

    const rubber = (x) => (1 - 1 / ((x * RESISTANCE / MAX) + 1)) * MAX;
    const rubberInverse = (y) => (y * MAX) / (RESISTANCE * (MAX - y));
    const atBottom = () => {
      if (lenis && Number.isFinite(lenis.limit) && Number.isFinite(lenis.targetScroll)) {
        return lenis.targetScroll >= lenis.limit - 2;
      }
      return Math.ceil(window.scrollY + window.innerHeight) >= document.documentElement.scrollHeight - 2;
    };
    const pickMessage = () => {
      let next;
      do { next = Math.floor(Math.random() * messages.length); }
      while (next === lastMessage && messages.length > 1);
      lastMessage = next;
      signoffMessage.textContent = messages[next];
    };
    const paint = () => {
      if (display <= 0) {
        pageSurface.style.transform = '';
        pageSurface.style.willChange = '';
        signoff.style.visibility = 'hidden';
        signoff.setAttribute('aria-hidden', 'true');
        signoffMessage.style.opacity = '0';
        signoffMessage.style.transform = 'translateY(36px)';
        if (overscrollArc) overscrollArc.style.transform = 'scaleY(0)';
        return;
      }
      pageSurface.style.willChange = 'transform';
      pageSurface.style.transform = `translate3d(0, ${-display.toFixed(2)}px, 0)`;
      signoff.style.visibility = 'visible';
      signoff.setAttribute('aria-hidden', 'false');
      const progress = clamp(display / MAX);
      signoffMessage.style.opacity = Math.min(1, progress * 4).toFixed(3);
      signoffMessage.style.transform = `translate3d(0, ${((1 - progress) * 18).toFixed(1)}px, 0)`;
      if (overscrollArc) {
        const depth = Math.min(display * 0.35, window.innerWidth * 0.07);
        overscrollArc.style.transform = `scaleY(${(depth / 200).toFixed(4)})`;
      }
    };
    const tickOverscroll = (now) => {
      const dt = Math.min((now - (lastFrame || now)) / 1000, 1 / 30);
      lastFrame = now;
      if (springing) {
        velocity += (-SPRING * target - DAMPING * velocity) * dt;
        target += velocity * dt;
        if (target <= 0.4 && velocity <= 0) {
          raw = target = velocity = 0;
          springing = false;
        }
      }
      const smooth = 1 - Math.pow(0.72, dt * 60);
      display += (target - display) * smooth;
      if (!springing && target === 0 && display < 0.25) display = 0;
      paint();
      if (springing || Math.abs(target - display) > 0.15) frame = requestAnimationFrame(tickOverscroll);
      else { frame = 0; lastFrame = 0; }
    };
    const schedulePaint = () => {
      if (!frame) {
        lastFrame = 0;
        frame = requestAnimationFrame(tickOverscroll);
      }
    };
    const applyPull = (delta) => {
      if (springing) {
        springing = false;
        velocity = 0;
        raw = target > 0 ? rubberInverse(Math.min(target, MAX - 0.5)) : 0;
      }
      if (delta > 0 && (raw <= 0.5 || spent)) {
        spent = false;
        pickMessage();
      }
      if (delta >= 0) {
        raw += delta;
        target = rubber(raw);
      } else {
        target = Math.max(0, target + delta);
        raw = target > 0 ? rubberInverse(Math.min(target, MAX - 0.5)) : 0;
      }
      schedulePaint();
    };
    const releasePull = () => {
      if (target <= 0) return;
      spent = true;
      springing = true;
      schedulePaint();
    };

    window.addEventListener('wheel', (e) => {
      const pullingDown = e.deltaY > 0;
      if (target > 0 || (pullingDown && atBottom())) {
        e.preventDefault();
        e.stopImmediatePropagation();
        applyPull(e.deltaY);
        window.clearTimeout(wheelIdle);
        wheelIdle = window.setTimeout(releasePull, 140);
      }
    }, { passive: false, capture: true });
    window.addEventListener('touchstart', (e) => {
      touchY = e.touches[0]?.clientY ?? null;
    }, { passive: true, capture: true });
    window.addEventListener('touchmove', (e) => {
      if (touchY === null) return;
      const y = e.touches[0]?.clientY ?? touchY;
      const delta = touchY - y;
      if (target > 0 || (delta > 0 && atBottom())) {
        e.preventDefault();
        e.stopImmediatePropagation();
        applyPull(delta * 1.35);
      }
      touchY = y;
    }, { passive: false, capture: true });
    window.addEventListener('touchend', () => {
      touchY = null;
      releasePull();
    }, { capture: true });
  }

  /* ================================================================== HEADER + LOOP */
  const header = $('[data-header]');
  const themed = $$('[data-header-theme]');
  let lastY = window.scrollY;

  const updateHeader = (y) => {
    if (!header) return;
    root.classList.toggle('is-scrolled', y > 120);
    const dy = y - lastY;
    if (Math.abs(dy) > 4) {
      header.classList.toggle('is-hidden', dy > 0 && y > 520 && !root.classList.contains('menu-open'));
    }
    lastY = y;
    const probe = 46;
    let theme = 'light';
    for (const section of themed) {
      const rect = section.getBoundingClientRect();
      if (rect.top <= probe && rect.bottom > probe) {
        theme = section.dataset.headerTheme;
        if (story && section === story.section && story.covered()) theme = 'dark';
        break;
      }
    }
    if (header.dataset.theme !== theme) header.dataset.theme = theme;
    const hero = $('.hero');
    const heroRect = hero?.getBoundingClientRect();
    root.classList.toggle('is-hero', !!heroRect && heroRect.top <= 80 && heroRect.bottom > 80);
  };

  /* Sync the header theme immediately, not only on the first scroll tick. */
  updateHeader(window.scrollY);

  /* custom cursor */
  const cursor = $('[data-cursor-el]');
  const cursorLabel = $('[data-cursor-label]');
  const cur = { x: -200, y: -200, tx: -200, ty: -200, s: 0, ts: 0 };
  if (cursor && finePointer && !reduce) {
    root.classList.add('has-cursor');
    window.addEventListener('pointermove', (e) => { cur.tx = e.clientX; cur.ty = e.clientY; }, { passive: true });
    document.addEventListener('pointerover', (e) => {
      const target = e.target.closest?.('[data-cursor]');
      if (target) { cursorLabel.textContent = target.dataset.cursor; cur.ts = 1; } else cur.ts = 0;
    });
    document.addEventListener('pointerleave', () => { cur.ts = 0; });
  }

  /* magnetic pills */
  if (finePointer && !reduce) {
    $$('[data-magnetic]').forEach((el) => {
      el.addEventListener('pointermove', (e) => {
        const rect = el.getBoundingClientRect();
        el.style.translate = `${((e.clientX - rect.left - rect.width / 2) * 0.2).toFixed(1)}px ${((e.clientY - rect.top - rect.height / 2) * 0.3).toFixed(1)}px`;
      });
      el.addEventListener('pointerleave', () => { el.style.translate = '0 0'; });
    });

    const heroPortrait = $('[data-hero-portrait]');
    const hero = $('.hero');
    hero?.addEventListener('pointermove', (e) => {
      if (!heroPortrait) return;
      const rect = hero.getBoundingClientRect();
      const x = clamp((e.clientX - rect.left) / rect.width, 0, 1) - 0.5;
      const y = clamp((e.clientY - rect.top) / rect.height, 0, 1) - 0.5;
      heroPortrait.style.setProperty('--head-ry', `${(x * 9).toFixed(2)}deg`);
      heroPortrait.style.setProperty('--head-rx', `${(-y * 5).toFixed(2)}deg`);
      heroPortrait.style.setProperty('--head-x', `${(x * 5).toFixed(1)}px`);
      heroPortrait.style.setProperty('--head-y', `${(y * 3).toFixed(1)}px`);
      heroPortrait.style.setProperty('--eye-x', `${(x * 9).toFixed(1)}px`);
      heroPortrait.style.setProperty('--eye-y', `${(y * 6).toFixed(1)}px`);
    }, { passive: true });
    hero?.addEventListener('pointerleave', () => {
      if (!heroPortrait) return;
      ['--head-rx', '--head-ry'].forEach((prop) => heroPortrait.style.setProperty(prop, '0deg'));
      ['--head-x', '--head-y', '--eye-x', '--eye-y'].forEach((prop) => heroPortrait.style.setProperty(prop, '0px'));
    });
  }

  let lastKey = '';
  const tick = (time) => {
    if (lenis) lenis.raf(time);
    const y = window.scrollY;
    const key = `${y}|${window.innerHeight}`;
    if (key !== lastKey) {
      lastKey = key;
      story?.update();
      updateHeader(y);
    }
    if (cursor && root.classList.contains('has-cursor')) {
      cur.x += (cur.tx - cur.x) * 0.2;
      cur.y += (cur.ty - cur.y) * 0.2;
      cur.s += (cur.ts - cur.s) * 0.16;
      cursor.style.setProperty('--cx', `${cur.x.toFixed(1)}px`);
      cursor.style.setProperty('--cy', `${cur.y.toFixed(1)}px`);
      cursor.style.setProperty('--cs', cur.s.toFixed(3));
    }
    requestAnimationFrame(tick);
  };
  requestAnimationFrame(tick);
  story?.update();

  /* ================================================================== SMOOTH SCROLL + ANCHORS */
  const loadLenis = () => {
    if (reduce) return;
    const script = document.createElement('script');
    script.src = 'https://cdn.jsdelivr.net/npm/lenis@1.3.17/dist/lenis.min.js';
    script.async = true;
    script.addEventListener('load', () => {
      if (!window.Lenis || lenis) return;
      lenis = new window.Lenis({ lerp: 0.1, smoothWheel: true });
    });
    document.head.appendChild(script);
  };

  const scrollToTarget = (target) => {
    if (lenis) lenis.scrollTo(target, { duration: 1.5, easing: (t) => 1 - Math.pow(1 - t, 4) });
    else if (target === 0) window.scrollTo({ top: 0, behavior: reduce ? 'auto' : 'smooth' });
    else target.scrollIntoView({ behavior: reduce ? 'auto' : 'smooth', block: 'start' });
  };

  /* menu */
  const menu = $('[data-menu]');
  const menuToggle = $('[data-menu-toggle]');
  const menuScrim = $('[data-menu-scrim]');
  const menuLinks = menu ? $$('a', menu) : [];
  let menuOpen = false;
  const placeMenu = () => {
    if (!menu || !menuToggle) return;
    const button = menuToggle.getBoundingClientRect();
    const radius = getComputedStyle(menuToggle).borderRadius;
    menu.style.top = `${button.top}px`;
    menu.style.right = `${document.documentElement.clientWidth - button.right}px`;
    menu.style.setProperty('--menu-origin-w', `${button.width}px`);
    menu.style.setProperty('--menu-origin-h', `${button.height}px`);
    menu.style.setProperty('--menu-origin-radius', radius);
  };
  const openMenu = () => {
    if (!menu || menuOpen) return;
    placeMenu();
    menu.getBoundingClientRect();
    menuOpen = true;
    root.classList.add('menu-open');
    menu.classList.add('is-open');
    menu.setAttribute('aria-hidden', 'false');
    menuToggle.setAttribute('aria-expanded', 'true');
    menuToggle.setAttribute('aria-label', 'Close menu');
    menuLinks.forEach((a) => a.removeAttribute('tabindex'));
  };
  const closeMenu = () => {
    if (!menu || !menuOpen) return;
    placeMenu();
    menu.getBoundingClientRect();
    menuOpen = false;
    root.classList.remove('menu-open');
    menu.classList.remove('is-open');
    menu.setAttribute('aria-hidden', 'true');
    menuToggle.setAttribute('aria-expanded', 'false');
    menuToggle.setAttribute('aria-label', 'Open menu');
    menuLinks.forEach((a) => a.setAttribute('tabindex', '-1'));
  };
  placeMenu();
  window.addEventListener('resize', placeMenu);
  menuToggle?.addEventListener('click', () => (menuOpen ? closeMenu() : openMenu()));
  menuScrim?.addEventListener('click', closeMenu);
  window.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && menuOpen) { closeMenu(); menuToggle.focus({ preventScroll: true }); }
  });
  menuLinks.filter((a) => !a.getAttribute('href').startsWith('#')).forEach((a) => a.addEventListener('click', closeMenu));

  document.addEventListener('click', (e) => {
    const link = e.target.closest?.('a[href^="#"]');
    if (!link || e.defaultPrevented) return;
    const hash = link.getAttribute('href');
    if (hash.length < 2) return;
    const target = hash === '#top' ? 0 : $(hash);
    if (target === null) return;
    e.preventDefault();
    const wasOpen = menuOpen;
    closeMenu();
    window.setTimeout(() => scrollToTarget(target), wasOpen ? 350 : 0);
    if (history.replaceState) history.replaceState(null, '', hash === '#top' ? location.pathname + location.search : hash);
  });

  /* ================================================================== ARCHIVE BOOTH */
  const archive = $('#archive');
  const archiveTrigger = $('#archiveTrigger');
  const archiveClose = $('[data-archive-close]');
  if (archive && archiveTrigger && archiveClose) {
    let closeTimer = 0;
    const closeArchive = () => {
      window.clearTimeout(closeTimer);
      archive.classList.remove('is-visible');
      closeTimer = window.setTimeout(() => { if (archive.open) archive.close(); else archive.removeAttribute('open'); }, 360);
    };
    archiveTrigger.addEventListener('click', () => {
      window.clearTimeout(closeTimer);
      if (typeof archive.showModal === 'function') archive.showModal(); else archive.setAttribute('open', '');
      archiveTrigger.setAttribute('aria-expanded', 'true');
      root.classList.add('modal-open');
      lenis?.stop();
      requestAnimationFrame(() => { archive.classList.add('is-visible'); archiveClose.focus({ preventScroll: true }); });
    });
    archiveClose.addEventListener('click', closeArchive);
    archive.addEventListener('cancel', (e) => { e.preventDefault(); closeArchive(); });
    archive.addEventListener('close', () => {
      archive.classList.remove('is-visible');
      archiveTrigger.setAttribute('aria-expanded', 'false');
      root.classList.remove('modal-open');
      lenis?.start();
      archiveTrigger.focus({ preventScroll: true });
    });
  }

  /* ================================================================== SMALL THINGS */
  const timeEls = $$('[data-local-time]');
  const formatTime = () => {
    let text;
    try {
      text = new Intl.DateTimeFormat('en-CA', { hour: 'numeric', minute: '2-digit', timeZone: 'America/Toronto' }).format(new Date());
    } catch (_) {
      text = new Date().toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
    }
    timeEls.forEach((el) => { el.textContent = text; });
  };
  formatTime();
  window.setInterval(formatTime, 30000);
  $$('[data-year]').forEach((el) => { el.textContent = new Date().getFullYear(); });

  /* ================================================================== BOOT (Charbel-style Opening Veil + FLIP into Hero) */
  let ready = false;
  const setReady = () => {
    if (ready) return;
    ready = true;
    root.classList.add('is-ready');
    startReveals();
    loadLenis();
  };

  const inOut4 = (t) => (t < 0.5 ? 8 * t * t * t * t : 1 - Math.pow(-2 * t + 2, 4) / 2);
  const opening = $('[data-hero-opening]');
  const openingPos = $('[data-opening-pos]', opening || document);
  const openingScale = $('[data-opening-scale]', opening || document);
  const openingVeil = $('[data-opening-veil]', opening || document);
  const openingCount = $('[data-opening-count]', opening || document);
  const heroTarget = $('[data-hero-target]');

  const completeImmediate = () => {
    root.classList.add('hero-landed');
    setReady();
    opening?.remove();
  };

  if (reduce) {
    completeImmediate();
  } else if (root.classList.contains('pt-arrive')) {
    root.classList.add('hero-landed');
    opening?.remove();
    window.addEventListener('pt:done', setReady, { once: true });
    window.setTimeout(setReady, 4200);
  } else if (opening && openingPos && openingScale && openingVeil && heroTarget && window.scrollY < 120 && !location.hash) {
    opening.classList.add('is-active');
    const initScale = () => (window.innerWidth >= 768 ? 0.33 : 0.66);
    const center0 = () => ({
      x: window.innerWidth / 2,
      y: finePointer ? window.innerHeight / 2 : window.innerHeight * 0.44,
    });
    let { x: curX, y: curY } = center0();
    let { x: ptrX, y: ptrY } = { x: curX, y: curY };
    let tracking = finePointer;

    const onMove = (e) => {
      if (!tracking) return;
      const c = center0();
      ptrX = c.x + (e.clientX - c.x) * 0.18;
      ptrY = c.y + (e.clientY - c.y) * 0.18;
    };
    if (finePointer) window.addEventListener('pointermove', onMove, { passive: true });

    const VEIL_MS = 1050;
    const FLIGHT_MS = 1050;
    const startT = performance.now();
    let phase = 0; // 0 = veil fill, 1 = FLIP flight, 2 = done
    let flightStart = 0;
    let fromX = curX, fromY = curY, fromS = initScale();

    const stepOpening = (now) => {
      if (phase === 2) return;
      if (phase === 0) {
        const elapsed = now - startT;
        const p = clamp(elapsed / VEIL_MS);
        // Two-beat veil wipe like charbeltannous.com (0 -> 0.62 -> pause -> 1.0)
        let v;
        if (p < 0.48) v = ease.out4(p / 0.48) * 0.62;
        else if (p < 0.62) v = 0.62;
        else v = 0.62 + ease.inOut3((p - 0.62) / 0.38) * 0.38;

        openingVeil.style.setProperty('--veil', v.toFixed(4));
        if (openingCount) openingCount.textContent = `${String(Math.round(v * 100)).padStart(2, '0')}%`;

        curX = lerp(curX, ptrX, 0.14);
        curY = lerp(curY, ptrY, 0.14);
        const s0 = initScale();
        openingPos.style.left = '0px';
        openingPos.style.top = '0px';
        openingPos.style.transform = `translate3d(${curX.toFixed(2)}px, ${curY.toFixed(2)}px, 0) translate3d(-50%, -50%, 0)`;
        openingScale.style.transform = `scale(${s0.toFixed(4)})`;

        if (p >= 1) {
          phase = 1;
          tracking = false;
          window.removeEventListener('pointermove', onMove);
          flightStart = now;
          fromX = curX;
          fromY = curY;
          fromS = s0;
          opening.classList.add('is-flying');
          openingVeil.style.setProperty('--veil', '1');
        }
        requestAnimationFrame(stepOpening);
        return;
      }

      // Phase 1: FLIP flight from centered loader position into the hero wordmark
      const fp = clamp((now - flightStart) / FLIGHT_MS);
      const k = inOut4(fp);
      const rect = heroTarget.getBoundingClientRect();
      const baseW = Math.max(1, openingScale.offsetWidth);
      const toX = rect.left + rect.width / 2;
      const toY = rect.top + rect.height / 2;
      const toS = rect.width / baseW;

      const x = lerp(fromX, toX, k);
      const y = lerp(fromY, toY, k);
      const s = lerp(fromS, toS, k);

      openingPos.style.left = '0px';
      openingPos.style.top = '0px';
      openingPos.style.transform = `translate3d(${x.toFixed(2)}px, ${y.toFixed(2)}px, 0) translate3d(-50%, -50%, 0)`;
      openingScale.style.transform = `scale(${s.toFixed(4)})`;

      if (fp >= 0.45 && !ready) {
        opening.classList.add('is-fading');
        setReady();
      }

      if (fp >= 1) {
        phase = 2;
        root.classList.add('hero-landed');
        setReady();
        requestAnimationFrame(() => opening.remove());
        return;
      }
      requestAnimationFrame(stepOpening);
    };

    requestAnimationFrame(stepOpening);
    window.setTimeout(completeImmediate, 5000);
  } else {
    completeImmediate();
  }
})();
