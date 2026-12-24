/* ==========================================================================
   Vimanga Umange — Portfolio v6 Interactions
   Fast, zero-dependency, accessible interactions:
   - Dark/light theme toggle (persisted)
   - Cursor-reactive structural reveal grid (matthewjohnson.design nod)
   - Prose <-> code word-morph headline toggle (apek.me nod)
   - Live Hybrid POMDP Thesis Policy & Latency Explorer
   - Full-screen project screenshot gallery modal
   - Ask Vimanga instant Q&A sheet (Cmd+K / Ctrl+K, cyze.dev nod)
   - Windsor local clock, copy email, active section indicator & reveal
   ========================================================================== */

(() => {
  'use strict';

  const root = document.documentElement;
  const $ = (sel, scope = document) => scope.querySelector(sel);
  const $$ = (sel, scope = document) => [...scope.querySelectorAll(sel)];
  const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  /* ------------------------------------------------------- Intro curtain */
  // Every load: the monarchs cross the name, the curtain lifts, and the page
  // rises into place. Only reduced-motion visitors go straight to the page.
  const introEl = $('[data-intro]');
  const introPage = $('[data-page-surface]');
  // Phones skip the cinematic curtain: it delays the hero and the film is heavy.
  const smallViewport = window.matchMedia('(max-width: 760px)').matches;
  if (introEl && root.classList.contains('intro-pending') && !reducedMotion && !smallViewport) {
    const introVideo = $('[data-intro-butterflies]', introEl);
    const net = navigator.connection;
    // Save limited data: the name and loader still carry the intro.
    const leanNet = !!net && (net.saveData === true || /(^|-)2g$/.test(net.effectiveType || ''));
    let introLoaded = false;
    let introExiting = false;

    // The intro always opens at the top, even after a mid-page reload.
    if ('scrollRestoration' in history) history.scrollRestoration = 'manual';
    const pinTop = () => {
      const previous = root.style.scrollBehavior;
      root.style.scrollBehavior = 'auto';
      window.scrollTo(0, 0);
      root.style.scrollBehavior = previous;
    };
    pinTop();

    if (introPage) introPage.setAttribute('inert', '');

    const playIntroFilm = () => {
      if (!introVideo) return;
      const src = introVideo.dataset.src;
      if (src && !introVideo.currentSrc) {
        introVideo.src = src;
        introVideo.load();
      }
      introVideo.playbackRate = 0.9;
      const attempt = introVideo.play();
      if (attempt && typeof attempt.catch === 'function') attempt.catch(() => {});
    };

    const finishIntro = () => {
      if (introExiting) return;
      introExiting = true;
      root.classList.add('intro-leaving');
      window.setTimeout(() => { if (introVideo) introVideo.pause(); }, 520);
      window.setTimeout(() => {
        introEl.hidden = true;
        introEl.classList.remove('is-visible');
        root.classList.remove('intro-pending', 'intro-leaving');
        if (introPage) introPage.removeAttribute('inert');
        pinTop();
        // Release the decoder and its buffers once the curtain is gone.
        if (introVideo) {
          introVideo.pause();
          introVideo.removeAttribute('src');
          introVideo.load();
        }
        window.dispatchEvent(new Event('intro:done'));
      }, 1250);
    };

    const settleIntro = () => {
      if (introLoaded || introExiting) return;
      introLoaded = true;
      finishIntro();
    };

    requestAnimationFrame(() => {
      introEl.classList.add('is-visible');
      if (!leanNet) playIntroFilm();
    });

    // Let the moment breathe, but never hold the page hostage to slow assets.
    const MIN_DWELL = 1650;
    const HARD_CAP = 2600;
    window.setTimeout(settleIntro, MIN_DWELL);
    window.setTimeout(settleIntro, HARD_CAP);
    if (document.readyState !== 'complete') {
      window.addEventListener('load', () => window.setTimeout(settleIntro, MIN_DWELL), { once: true });
    }
  } else if (introEl && root.classList.contains('intro-pending')) {
    // No motion allowed (or no controller): show the page immediately.
    introEl.hidden = true;
    root.classList.remove('intro-pending', 'intro-leaving');
    if (introPage) introPage.removeAttribute('inert');
  }

  /* ------------------------------------------------------------- Theme */
  const themeBtn = $('[data-theme-toggle]');
  const themeMeta = $('meta[name="theme-color"]');

  let themeSpreading = false;
  let activeTransition = null;
  let activeAnim = null;

  const setTheme = (next) => {
    root.dataset.theme = next;
    root.style.colorScheme = next;
    if (themeMeta) {
      themeMeta.setAttribute('content', next === 'light' ? '#faf9f6' : '#101114');
    }
    if (themeBtn) {
      themeBtn.setAttribute(
        'aria-label',
        next === 'light' ? 'Switch to dark theme' : 'Switch to light theme'
      );
    }
    try {
      localStorage.setItem('vu-v6-theme', next);
    } catch (_) {}
  };

  /* New theme opens at the toggle and travels to the far corner of the viewport.
     Permanent fix for multi-click hangs: only one view transition may exist at a
     time. Any click during a ripple skips the ripple and commits the theme
     immediately, so a clipped snapshot can never be left behind. */
  const stopActiveThemeTransition = () => {
    const t = activeTransition;
    const a = activeAnim;
    activeTransition = null;
    activeAnim = null;
    try { if (a) a.cancel(); } catch (_) {}
    try { if (t && typeof t.skipTransition === 'function') t.skipTransition(); } catch (_) {}
    themeSpreading = false;
    root.classList.remove('is-theme-spread');
    root.style.removeProperty('--theme-origin-x');
    root.style.removeProperty('--theme-origin-y');
  };

  const spreadTheme = (next) => {
    const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const canSpread = !reduce
      && themeBtn
      && typeof document.startViewTransition === 'function';

    // If a ripple is already running, finish it instantly and apply the new theme
    // without starting another view transition. This is the "never hang" rule.
    if (themeSpreading) {
      stopActiveThemeTransition();
      setTheme(next);
      return;
    }

    if (!canSpread) {
      if (!reduce) {
        root.classList.add('is-theming');
        window.setTimeout(() => root.classList.remove('is-theming'), 380);
      }
      setTheme(next);
      return;
    }

    const rect = themeBtn.getBoundingClientRect();
    const x = Math.min(Math.max(rect.left + rect.width / 2, 0), window.innerWidth);
    const y = Math.min(Math.max(rect.top + rect.height / 2, 0), window.innerHeight);
    // Provisional ratios only seed the 0% hold; the real ones are measured from
    // the snapshot box once the transition is ready (see below).
    const xPct = (x / window.innerWidth) * 100;
    const yPct = (y / window.innerHeight) * 100;

    root.style.setProperty('--theme-origin-x', `${xPct}%`);
    root.style.setProperty('--theme-origin-y', `${yPct}%`);
    root.classList.add('is-theme-spread');
    themeSpreading = true;

    let transition;
    let finished = false;
    let safety = 0;
    const cleanup = (opts) => {
      if (finished) return;
      finished = true;
      window.clearTimeout(safety);
      const cancelAnim = !opts || opts.cancelAnim !== false;
      if (cancelAnim) {
        try { if (activeAnim) activeAnim.cancel(); } catch (_) {}
      }
      if (activeTransition === transition) activeTransition = null;
      activeAnim = null;
      themeSpreading = false;
      root.classList.remove('is-theme-spread');
      root.style.removeProperty('--theme-origin-x');
      root.style.removeProperty('--theme-origin-y');
    };
    // Hard failsafe: never leave the clip class behind.
    safety = window.setTimeout(() => cleanup({ cancelAnim: true }), 1200);

    try {
      transition = document.startViewTransition(() => {
        setTheme(next);
      });
    } catch (_) {
      cleanup();
      setTheme(next);
      return;
    }

    activeTransition = transition;

    transition.ready.then(() => {
      if (finished || activeTransition !== transition) return;

      /* The snapshot's box is not always the viewport measured in CSS pixels:
         when the page overflows it is the scroll area, and on some scaled
         displays it is sized in device pixels. Divide by the box we are really
         clipping, otherwise the circle opens toward the page corner instead of
         the toggle. */
      const boxPx = (pseudo) => {
        const style = getComputedStyle(document.documentElement, pseudo);
        const px = (value) => {
          const match = /^([\d.]+)px$/.exec(String(value || '').trim());
          return match ? parseFloat(match[1]) : 0;
        };
        return { w: px(style.width), h: px(style.height) };
      };
      const groupBox = boxPx('::view-transition-group(root)');
      const newBox = boxPx('::view-transition-new(root)');
      const boxW = groupBox.w || newBox.w || window.innerWidth;
      const boxH = groupBox.h || newBox.h || window.innerHeight;

      const atX = (x / boxW) * 100;
      const atY = (y / boxH) * 100;
      // Keep the 0% hold in the same coordinate space, in case the animation
      // attaches a frame after the class is dropped.
      root.style.setProperty('--theme-origin-x', `${atX}%`);
      root.style.setProperty('--theme-origin-y', `${atY}%`);
      // Radius that just covers the farthest corner. A percentage circle radius
      // resolves against sqrt(w² + h²) / sqrt(2), so normalise by that.
      const reach = Math.hypot(
        Math.max(x, boxW - x),
        Math.max(y, boxH - y)
      );
      const radius = Math.min(
        (reach * Math.SQRT2 / Math.hypot(boxW, boxH)) * 100 * 1.02,
        220
      );

      const anim = document.documentElement.animate(
        {
          clipPath: [
            `circle(0% at ${atX}% ${atY}%)`,
            `circle(${radius}% at ${atX}% ${atY}%)`,
          ],
        },
        {
          duration: 560,
          easing: 'cubic-bezier(0.25, 0.5, 0.75, 1)',
          pseudoElement: '::view-transition-new(root)',
        }
      );
      activeAnim = anim;
      // The WAAPI animation now owns the clip. Drop the 0% CSS hold so when the
      // animation ends the pseudo-element stays fully revealed (clip-path: none)
      // instead of snapping back to the 0% class rule for a frame (end flash).
      root.classList.remove('is-theme-spread');
    }).catch(() => {
      // If the animation couldn't attach, reveal the committed theme cleanly.
      try { if (activeTransition && typeof activeTransition.skipTransition === 'function') activeTransition.skipTransition(); } catch (_) {}
      cleanup();
    });

    transition.finished.then(() => cleanup({ cancelAnim: false }), () => cleanup({ cancelAnim: true }));
  };

  setTheme(root.dataset.theme === 'light' ? 'light' : 'dark');
  // Safety net: never carry a stuck spread state across loads.
  root.classList.remove('is-theme-spread');
  root.style.removeProperty('--theme-origin-x');
  root.style.removeProperty('--theme-origin-y');

  themeBtn?.addEventListener('click', () => {
    const next = root.dataset.theme === 'light' ? 'dark' : 'light';
    spreadTheme(next);
  });

  /* --------------------------------------------------- Sticky Topbar & Nav */
  const topbar = $('[data-topbar]');
  const navLinks = $$('.topnav a[href^="#"]');
  const sections = navLinks
    .map((a) => $(a.getAttribute('href')))
    .filter(Boolean);
  let sectionTops = [];
  const measureSections = () => {
    sectionTops = sections.map((sec) => ({ id: sec.id, top: sec.offsetTop }));
  };
  measureSections();

  /* Sliding glass indicator for the nav pill — glides as sections change */
  const navThumbs = new Map();
  let navLocked = false;
  const NAV_FLIP_KEY = 'vu-nav-thumb-flip';
  const placeNavThumb = (nav, instant = false) => {
    const thumb = navThumbs.get(nav);
    if (!thumb) return;
    const link = thumb.lock || nav.querySelector('a.is-current, a.is-active');
    if (!link) {
      thumb.el.classList.remove('is-visible');
      thumb.current = null;
      return;
    }
    if (link === thumb.current && !instant) return;

    const x = link.offsetLeft;
    const w = link.offsetWidth;
    const el = thumb.el;
    const shouldSnap = instant || reducedMotion || !thumb.placed;

    thumb.placed = true;
    thumb.current = link;
    el.classList.add('is-visible');

    if (shouldSnap) {
      el.classList.add('is-instant');
      el.style.transform = `translateX(${x}px)`;
      el.style.width = `${w}px`;
      void el.offsetWidth;
      el.classList.remove('is-instant');
      return;
    }

    // CSS transition interpolates from the current computed transform/width
    el.style.transform = `translateX(${x}px)`;
    el.style.width = `${w}px`;
  };
  const syncNavThumb = () => {
    navThumbs.forEach((_, nav) => placeNavThumb(nav, false));
  };
  const stashNavFlip = (nav) => {
    const thumb = navThumbs.get(nav);
    if (!thumb || reducedMotion) return;
    const el = thumb.el;
    const tr = getComputedStyle(el).transform;
    let fromX = 0;
    if (tr && tr !== 'none') {
      try { fromX = new DOMMatrixReadOnly(tr).m41; } catch (_) {
        fromX = thumb.current ? thumb.current.offsetLeft : 0;
      }
    } else if (thumb.current) {
      fromX = thumb.current.offsetLeft;
    }
    try {
      sessionStorage.setItem(NAV_FLIP_KEY, JSON.stringify({
        fromX,
        fromW: el.getBoundingClientRect().width || (thumb.current ? thumb.current.offsetWidth : 0),
        ts: Date.now(),
      }));
    } catch (_) {}
  };
  $$('.topnav').forEach((nav) => {
    const el = document.createElement('span');
    el.className = 'topnav__thumb';
    el.setAttribute('aria-hidden', 'true');
    nav.prepend(el);
    navThumbs.set(nav, { el, current: null, placed: false, lock: null });

    // Cross-page FLIP: resume the glass from where it left off on the previous page
    let didFlip = false;
    try {
      const raw = sessionStorage.getItem(NAV_FLIP_KEY);
      sessionStorage.removeItem(NAV_FLIP_KEY);
      const flip = raw ? JSON.parse(raw) : null;
      if (flip && Date.now() - flip.ts < 2500 && Number.isFinite(flip.fromX)) {
        el.classList.add('is-instant', 'is-visible');
        el.style.transform = `translateX(${flip.fromX}px)`;
        el.style.width = `${Math.max(flip.fromW || 0, 40)}px`;
        void el.offsetWidth;
        el.classList.remove('is-instant');
        navThumbs.get(nav).placed = true;
        didFlip = true;
      }
    } catch (_) {}

    if (didFlip) {
      // Guarantee the "from" position actually paints before we tween to "to"
      window.requestAnimationFrame(() => {
        window.requestAnimationFrame(() => {
          window.setTimeout(() => placeNavThumb(nav, false), 48);
        });
      });
    } else {
      placeNavThumb(nav, true);
    }

    $$('a', nav).forEach((a) => {
      a.addEventListener('click', () => {
        const thumb = navThumbs.get(nav);
        if (!thumb) return;
        const href = a.getAttribute('href') || '';
        const samePageHash = href.startsWith('#');
        if (samePageHash) {
          thumb.lock = a;
          navLocked = true;
          $$('a', nav).forEach((l) => {
            if ((l.getAttribute('href') || '').startsWith('#')) l.classList.remove('is-active');
          });
          a.classList.add('is-active');
          placeNavThumb(nav, false);
        } else {
          // Leaving the page — stash so the next document can keep the glide going
          stashNavFlip(nav);
        }
      });
    });
  });
  const clearNavLocks = () => {
    navLocked = false;
    navThumbs.forEach((thumb) => { thumb.lock = null; });
  };
  window.addEventListener('scrollend', clearNavLocks);
  let lockClearTimer = 0;
  const armLockClear = () => {
    if (!navLocked) return;
    window.clearTimeout(lockClearTimer);
    lockClearTimer = window.setTimeout(clearNavLocks, 700);
  };
  let navThumbRaf = 0;
  window.addEventListener('resize', () => {
    window.cancelAnimationFrame(navThumbRaf);
    navThumbRaf = window.requestAnimationFrame(() => {
      measureSections();
      navThumbs.forEach((_, nav) => placeNavThumb(nav, true));
      onScroll();
    });
  }, { passive: true });
  if (document.fonts && document.fonts.ready) {
    document.fonts.ready.then(() => {
      measureSections();
      navThumbs.forEach((thumb, nav) => {
        if (thumb.current) placeNavThumb(nav, true);
      });
      onScroll();
    });
  }
  // Section positions move when images, fonts or the work gallery settle.
  if ('ResizeObserver' in window && sections.length) {
    let sectionMeasureRaf = 0;
    new ResizeObserver(() => {
      if (sectionMeasureRaf) return;
      sectionMeasureRaf = window.requestAnimationFrame(() => {
        sectionMeasureRaf = 0;
        measureSections();
        onScroll();
      });
    }).observe(document.body);
  }

  const onScroll = () => {
    if (topbar) topbar.classList.toggle('is-scrolled', window.scrollY > 12);
    if (sectionTops.length) {
      const y = window.scrollY + 140;
      let activeId = '';
      for (const sec of sectionTops) {
        if (sec.top <= y) activeId = sec.id;
      }
      navLinks.forEach((a) => {
        const nav = a.closest('.topnav');
        const thumb = nav && navThumbs.get(nav);
        if (thumb?.lock) {
          a.classList.toggle('is-active', a === thumb.lock);
          return;
        }
        a.classList.toggle('is-active', a.getAttribute('href') === `#${activeId}`);
      });
      syncNavThumb();
    }
    armLockClear();
  };

  let scrollQueued = false;
  window.addEventListener('scroll', () => {
    if (scrollQueued) return;
    scrollQueued = true;
    window.requestAnimationFrame(() => {
      scrollQueued = false;
      onScroll();
    });
  }, { passive: true });
  onScroll();

  /* --------------------------------------------------------- Phone menu */
  const menuBtn = $('[data-menu-toggle]');
  const menuPanel = $('[data-menu-panel]');
  if (menuBtn && menuPanel) {
    const setMenu = (open) => {
      menuPanel.hidden = !open;
      menuBtn.setAttribute('aria-expanded', open ? 'true' : 'false');
    };
    menuBtn.addEventListener('click', () => setMenu(menuPanel.hidden));
    menuPanel.addEventListener('click', (e) => {
      if (e.target.closest('a')) setMenu(false);
    });
    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape' && !menuPanel.hidden) {
        setMenu(false);
        menuBtn.focus();
      }
    });
    document.addEventListener('click', (e) => {
      if (menuPanel.hidden) return;
      if (!e.target.closest('[data-topbar]')) setMenu(false);
    });
    const wide = window.matchMedia('(min-width: 861px)');
    const closeOnWide = (e) => { if (e.matches) setMenu(false); };
    if (wide.addEventListener) wide.addEventListener('change', closeOnWide);
  }

  /* --------------------------------------------------- Local Time & Year */
  const timeEls = $$('[data-local-time]');
  const centralTimeEls = $$('[data-central-time]');
  const timeFormatters = {};
  const formatTime = (timeZone, suffix) => {
    try {
      const formatter = timeFormatters[timeZone] || (timeFormatters[timeZone] = new Intl.DateTimeFormat('en-CA', {
        timeZone,
        hour: '2-digit',
        minute: '2-digit',
        hour12: false,
      }));
      return `${formatter.format(new Date())} ${suffix}`;
    } catch (_) {
      return suffix;
    }
  };
  const updateClock = () => {
    if (timeEls.length) {
      const etLabel = formatTime('America/Toronto', 'ET');
      timeEls.forEach((el) => { el.textContent = etLabel; });
    }
    if (centralTimeEls.length) {
      const ctLabel = formatTime('America/Chicago', 'CT');
      centralTimeEls.forEach((el) => { el.textContent = ctLabel; });
    }
  };
  updateClock();
  window.setInterval(updateClock, 15000);

  const yearEl = $('[data-year]');
  if (yearEl) yearEl.textContent = String(new Date().getFullYear());

  /* --------------------------------------------- Prose / Code Morph Toggle */
  const heroEl = $('[data-hero]');
  const codeToggle = $('[data-code-toggle]');

  codeToggle?.addEventListener('click', () => {
    if (!heroEl) return;
    const pressed = codeToggle.getAttribute('aria-pressed') === 'true';
    const next = !pressed;
    codeToggle.setAttribute('aria-pressed', String(next));
    heroEl.classList.toggle('is-code-mode', next);
  });

  /* --------------------------------------- Cursor-Reactive Reveal Grid */
  if (!reducedMotion && window.matchMedia('(hover: hover)').matches) {
    $$('[data-reveal-grid]').forEach((zone) => {
      let raf = 0;
      let targetX = 0;
      let targetY = 0;

      const paint = () => {
        raf = 0;
        zone.style.setProperty('--mx', `${targetX}px`);
        zone.style.setProperty('--my', `${targetY}px`);
      };

      zone.addEventListener('pointermove', (e) => {
        const rect = zone.getBoundingClientRect();
        targetX = e.clientX - rect.left;
        targetY = e.clientY - rect.top;
        zone.style.setProperty('--grid-active', '1');
        if (!raf) raf = window.requestAnimationFrame(paint);
      });

      zone.addEventListener('pointerleave', () => {
        zone.style.setProperty('--grid-active', '0');
      });
    });
  }

  /* ---------------------------------------- Project Screenshot Lightbox */
  const PREVIEWS = {
    fittrack: {
      name: 'FitTrack',
      icon: 'Ft',
      color: '#d63939',
      sub: 'WinHacks Finalist · AI Wellness',
      link: 'fittrack.html',
      phones: false,
      shots: [
        'images/LandingPage-winhacks.webp?v=20261209',
        'images/Fitness_Dashbaord-Winhacks.webp?v=20261209',
        'images/Recovery-Dashboard_WInhacks.webp?v=20261209',
        'images/DailyAnalysis-Winhacks.webp?v=20261209',
        'images/AI_guided_recovery_tips_advice.webp?v=20261209',
      ],
    },
    weatherwise: {
      name: 'WeatherWise',
      icon: 'Ww',
      color: '#2563eb',
      sub: 'NASA Space Apps · Earth Observation Data',
      link: 'weatherwise.html',
      phones: false,
      shots: [
        'images/Space_Apps_Screenshot.webp?v=20261211',
        'images/Nasa-Weathewise_Weather_Recommendation.webp?v=20261209',
        'images/Nasa-Weathewise_Weather_Recommendation_with_ActiveLayers.webp?v=20261209',
        'images/Nasa-Weathewise_Activites.webp?v=20261209',
      ],
    },
    etutor: {
      name: 'E-Tutor',
      icon: 'Et',
      color: '#0ca678',
      sub: 'Master’s Thesis · Mobile Intelligent Tutoring',
      link: 'etutor.html',
      phones: true,
      shots: [
        'images/ECATutor_Homescreen.webp',
        'images/e-tutor_darkmode.webp',
        'images/e-tutor_lockscreen.webp',
      ],
    },
    dhammapada: {
      name: 'Dhammapada',
      icon: 'Dh',
      color: '#e8590c',
      sub: 'Flutter · Daily Reading Mobile App',
      link: 'https://github.com/vimanga-x64/Dhammapada_App',
      phones: true,
      shots: [
        'images/Dhammapada_Homescreen.webp',
        'images/Dhammapada_Lockscreen.webp',
      ],
    },
    movies: {
      name: 'AI Movie Search',
      icon: 'Ai',
      color: '#c2255c',
      sub: 'NLP · Semantic Movie Discovery',
      link: 'https://github.com/vimanga-x64/AI-Movie-Search',
      phones: false,
      shots: ['images/movie-app.webp'],
    },
    games: {
      name: 'Free Game Scraper',
      icon: 'Fg',
      color: '#5c940d',
      sub: 'Python · Storefront API Aggregator',
      link: 'https://github.com/vimanga-x64/Free-Game-Scraper',
      phones: false,
      shots: ['images/free-games.webp?v=20261211'],
    },
  };

  const projectModal = $('#projectModal');
  if (projectModal) {
    const iconEl = $('[data-pmodal-icon]', projectModal);
    const nameEl = $('[data-pmodal-name]', projectModal);
    const subEl = $('[data-pmodal-sub]', projectModal);
    const linkEl = $('[data-pmodal-link]', projectModal);
    const bodyEl = $('[data-pmodal-body]', projectModal);
    const closeEl = $('[data-pmodal-close]', projectModal);

    const openPreview = (key) => {
      const data = PREVIEWS[key];
      if (!data) return;
      if (iconEl) {
        iconEl.textContent = data.icon;
        iconEl.style.setProperty('--ic', data.color);
      }
      if (nameEl) nameEl.textContent = data.name;
      if (subEl) subEl.textContent = data.sub;
      if (linkEl) {
        linkEl.href = data.link;
        const external = /^https?:/.test(data.link);
        linkEl.target = external ? '_blank' : '';
        linkEl.rel = external ? 'noopener noreferrer' : '';
        linkEl.textContent = external ? 'GitHub ↗' : 'Case study ↗';
      }
      if (bodyEl) {
        bodyEl.textContent = '';
        const wrap = document.createElement('div');
        wrap.className = data.phones ? 'modal__shots modal__shots--phones' : 'modal__shots';
        data.shots.forEach((src, i) => {
          const card = document.createElement('figure');
          card.className = 'modal__shot';
          const img = new Image();
          img.src = src;
          img.alt = `${data.name} screenshot ${i + 1}`;
          img.loading = i === 0 ? 'eager' : 'lazy';
          img.decoding = 'async';
          card.append(img);
          wrap.append(card);
        });
        bodyEl.append(wrap);
      }
      projectModal.showModal();
    };

    $$('[data-preview-open]').forEach((btn) => {
      btn.addEventListener('click', () => openPreview(btn.dataset.previewOpen));
    });

    closeEl?.addEventListener('click', () => projectModal.close());
    projectModal.addEventListener('click', (e) => {
      if (e.target === projectModal) projectModal.close();
    });
  }

  /* ---------------------------------------- Floating AI Vimanga Chat */
  const askChat = $('#askModal');
  if (askChat) {
    const askLog = $('[data-ask-log]', askChat);
    const askForm = $('[data-ask-form]', askChat);
    const askInput = $('#askInput', askChat);
    const askClose = $('[data-ask-close]', askChat);
    const chatAvatar = $('[data-chat-avatar]', askChat);
    let isOpen = false;
    let closeTimer = 0;
    let tourTimers = [];

    /* Drag the panel by its header. A press that moves more than a few pixels
       becomes a drag; a press that stays put is still a click, so the header
       keeps its close action. Left/top are used after the first drag so the
       position survives closing and reopening the panel. */
    const askHead = $('.ai-chat__head', askChat);
    if (askHead) {
      askHead.title = 'Drag to move - click to close';
      askHead.setAttribute('aria-description', 'Drag to move, or click to close');
    }
    const DRAG_MARGIN = 8;
    let dragState = null;
    let dragEndedAt = 0;

    const clampAskPosition = (left, top) => {
      const width = askChat.offsetWidth || 352;
      const height = askChat.offsetHeight || 420;
      // Fixed positioning is resolved against the layout viewport, which
      // excludes a desktop scrollbar; innerWidth would allow a small overshoot.
      const viewportW = document.documentElement.clientWidth || window.innerWidth;
      const viewportH = document.documentElement.clientHeight || window.innerHeight;
      const maxLeft = Math.max(DRAG_MARGIN, viewportW - width - DRAG_MARGIN);
      const maxTop = Math.max(DRAG_MARGIN, viewportH - height - DRAG_MARGIN);
      return {
        left: Math.min(Math.max(DRAG_MARGIN, left), maxLeft),
        top: Math.min(Math.max(DRAG_MARGIN, top), maxTop),
      };
    };

    let avatarRect = null;
    const placeAsk = (left, top) => {
      const next = clampAskPosition(left, top);
      askChat.style.left = `${next.left}px`;
      askChat.style.top = `${next.top}px`;
      askChat.style.right = 'auto';
      askChat.style.bottom = 'auto';
      avatarRect = null;
    };

    askHead?.addEventListener('pointerdown', (event) => {
      if (event.button !== 0 || dragState) return;
      const rect = askChat.getBoundingClientRect();
      dragState = {
        pointerId: event.pointerId,
        startX: event.clientX,
        startY: event.clientY,
        left: rect.left,
        top: rect.top,
        moved: false,
      };
      askHead.setPointerCapture?.(event.pointerId);
    });

    askHead?.addEventListener('pointermove', (event) => {
      if (!dragState || event.pointerId !== dragState.pointerId) return;
      const dx = event.clientX - dragState.startX;
      const dy = event.clientY - dragState.startY;
      if (!dragState.moved && Math.hypot(dx, dy) < 5) return;
      if (!dragState.moved) {
        dragState.moved = true;
        askChat.classList.add('is-dragging');
      }
      event.preventDefault();
      placeAsk(dragState.left + dx, dragState.top + dy);
    });

    const endAskDrag = (event) => {
      if (!dragState || event.pointerId !== dragState.pointerId) return;
      const moved = dragState.moved;
      dragState = null;
      askChat.classList.remove('is-dragging');
      if (askHead.hasPointerCapture?.(event.pointerId)) {
        askHead.releasePointerCapture(event.pointerId);
      }
      if (moved) dragEndedAt = performance.now();
    };

    askHead?.addEventListener('pointerup', endAskDrag);
    askHead?.addEventListener('pointercancel', endAskDrag);

    window.addEventListener('resize', () => {
      if (!askChat.style.left || askChat.hidden) return;
      placeAsk(parseFloat(askChat.style.left), parseFloat(askChat.style.top));
    });

    // The open animation moves and scales the panel; refresh the eye target
    // once it settles (drag and resize also clear avatarRect in placeAsk).
    askChat.addEventListener('transitionend', event => {
      if (event.target === askChat && isOpen) avatarRect = null;
    });

    /* Model endpoint from <meta name="vimanga-chat-api">. When it is empty the
       widget only tries the same-origin route on a local preview; on the public
       static site it goes straight to the keyword answers, so visitors never
       see a failing request before the Worker is deployed. */
    const chatEndpointMeta = $('meta[name="vimanga-chat-api"]');
    const metaEndpoint = (chatEndpointMeta?.content || '').trim();
    const isLocalPreview = /^(localhost|127\.0\.0\.1|\[::1\])$/.test(window.location.hostname);
    const chatEndpoint = metaEndpoint || (isLocalPreview ? '/api/chat' : '');
    const chatHistory = [];
    let chatPending = false;

    const clearTour = () => {
      tourTimers.forEach((id) => window.clearTimeout(id));
      tourTimers = [];
    };

    const answerFor = (raw) => {
      const q = raw.toLowerCase();
      if (/salary|compensation|\bpay\b|package|\brate\b/.test(q)) {
        return 'I don’t publish salary expectations — compensation is best discussed directly. Email vimangau@gmail.com and we can talk numbers.';
      }
      if (/authoriz|visa|sponsor|work permit|legally|relocat|notice period|start date|when can you start|available to start/.test(q)) {
        return 'Those details are best confirmed directly rather than guessed. Email vimangau@gmail.com and I’ll give you an accurate answer.';
      }
      if (/reference/.test(q)) {
        return 'References are available on request — email vimangau@gmail.com and I’ll connect you.';
      }
      if (/gpa|grade|marks|percentage/.test(q)) {
        return 'I finished in the top 15% of my M.Sc. program at the University of Windsor. A numeric GPA isn’t published; email vimangau@gmail.com if you need it.';
      }
      if (/why.*(company|work here|want to work)|company.*fit/.test(q)) {
        return 'That depends on the team and the role, so I’d rather not guess from here — email vimangau@gmail.com and I’ll give you a specific answer.';
      }
      if (/weakness|failure|conflict|disagree|criticism/.test(q)) {
        return 'I’d rather discuss that honestly in an interview than script it here. Email vimangau@gmail.com and we can set up a conversation.';
      }
      if (/teamwork|worked on a team|collaborat|team project/.test(q)) {
        return 'For my WSU GO senior capstone I worked on a four-person team building a cross-platform student-management prototype. As a Graduate Assistant I also supported 100+ Computer Networks students, which meant explaining technical tradeoffs clearly. I’m comfortable owning a piece and keeping the rest of the team in the loop.';
      }
      if (/why.*(hire|you)|strength|tell me about yourself|introduce yourself|pitch|about you/.test(q)) {
        return 'I bring 3+ years of production IT ownership plus an M.Sc. in AI (top 15%). I’ve led a zero-downtime migration for 100+ users, cut scrap parts by 40%, and my thesis tutor raised learning gain by 3.6% over a teaching-only tutor. I like shipping end-to-end systems that hold up under real constraints.';
      }
      if (/thesis|pomdp|dqn|tutor|e-tutor|latency|research|paper|publish/.test(q)) {
        return 'My M.Sc. thesis (University of Windsor, 2026) built a Hybrid POMDP solved with a Deep Q-Network for mobile intelligent tutoring. It jointly picks pedagogy, edge/cloud compute placement, and avatar fidelity — 3.6% more normalized learning gain than a pedagogy-only tutor, with 98.8% of steps under 500 ms. I also co-authored papers on Hypergraph Neural Networks, low-resource Transformer glossing, and clinical ML.';
      }
      if (/stack|skill|tech|language|python|react|pytorch|flutter|tool/.test(q)) {
        return 'My core stack: Python, TypeScript, React, PyTorch, FastAPI, Node.js, Flutter/Dart, SQL, MongoDB, Docker, Google Cloud, plus OpenAI & Hugging Face APIs — backed by hands-on networking and systems work (TCP/IP, Wireshark, identity, servers).';
      }
      if (/challenge|pressure|team|conflict|deadline|proud|failure|leadership|collaborat|tell me about a time/.test(q)) {
        return 'A good example is my zero-downtime domain migration for 100+ users at Etezazi Industries — I kept services running through the cutover in a defense-manufacturing environment. My thesis is another: a DQN controller that met a 500 ms threshold in 98.8% of steps. I like owning the outcome when the constraints are real.';
      }
      if (/etezazi|work|experience|job|intern|information technology|it specialist|windsor|teach|assistant/.test(q)) {
        return 'I was a Graduate Assistant at the University of Windsor (2025 – Aug 2026), supporting 100+ Computer Networks students. Before that I was IT Specialist (2021–2024) and IT Intern (2021) at Etezazi Industries in the US — I led a zero-downtime 100+ user domain migration, ran server/network/VPN infrastructure, and built a Python inventory workflow that cut scrap parts by 40%.';
      }
      if (/project|fittrack|weatherwise|dhammapada|movie|game|built|portfolio/.test(q)) {
        return 'My favorite builds: FitTrack (WinHacks Finalist AI wellness assistant), WeatherWise (NASA Space Apps Earth-observation weather platform), E-Tutor (my thesis adaptive tutoring app), Dhammapada (a calm Flutter daily reader), AI Movie Search (semantic NLP discovery), Free Game Scraper (a Python storefront aggregator), and WSU GO (my Flutter senior capstone).';
      }
      if (/edu|degree|school|university|msc|bsc|wichita/.test(q)) {
        return 'I hold an M.Sc. in Computer Science (AI specialization, Top 15%) from the University of Windsor (completed October 2026) and a B.Sc. in Computer Science from Wichita State University, Kansas (2021).';
      }
      if (/hire|role|available|open|contact|email|phone|call|linkedin|github|resume|cv|location|where|based/.test(q)) {
        return 'I’m based in Windsor, Canada and open to software engineering, applied AI/ML, full-stack, and systems roles. Email vimangau@gmail.com, call +1 519 816 9683, or grab my Résumé PDF from the site.';
      }
      if (/archive|older|previous|v5|v4|booth/.test(q)) {
        return 'Earlier editions of my portfolio (Original, Studio, Signal Garden, Sketchbook, and Editorial) live at archive.html — tap the red telephone booth in the footer to browse them.';
      }
      return 'I’m a software engineer and M.Sc. Computer Science (AI) grad in Windsor, Canada with 3+ years in production IT and applied AI research. Ask me about my thesis, stack, Etezazi experience, projects, education, or availability — or say “Show me around”.';
    };

    const appendMsg = (text, who) => {
      if (!askLog) return;
      const div = document.createElement('div');
      div.className = `ai-chat__msg ai-chat__msg--${who}`;
      div.textContent = text;
      askLog.append(div);
      askLog.scrollTop = askLog.scrollHeight;
      return div;
    };

    const appendTyping = () => {
      if (!askLog) return null;
      const div = document.createElement('div');
      div.className = 'ai-chat__msg ai-chat__msg--bot is-typing';
      div.setAttribute('role', 'status');
      div.setAttribute('aria-label', 'AI Vimanga is typing');
      div.innerHTML = '<span></span><span></span><span></span>';
      askLog.append(div);
      askLog.scrollTop = askLog.scrollHeight;
      return div;
    };

    /* Ask the serverless endpoint. Resolves to null on any failure so the
       caller can fall back to the built-in keyword answers. */
    const askModel = async (history) => {
      if (!/^https?:|^\//.test(chatEndpoint)) return null;
      const controller = new AbortController();
      const timer = window.setTimeout(() => controller.abort(), 12000);
      try {
        const response = await fetch(chatEndpoint, {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify({ history: history.slice(-8) }),
          signal: controller.signal,
        });
        if (!response.ok) return null;
        const data = await response.json();
        const reply = typeof data?.reply === 'string' ? data.reply.trim() : '';
        return reply || null;
      } catch (_) {
        return null;
      } finally {
        window.clearTimeout(timer);
      }
    };

    const runTour = () => {
      clearTour();
      const stops = [
        { sel: '#work', note: 'First up: Selected Work — six projects across mobile AI, NASA Earth data, and full-stack tools.' },
        { sel: '#research', note: 'Next: Research & Writing — four research papers led by my Hybrid POMDP mobile tutoring thesis.' },
        { sel: '#experience', note: 'Here’s Experience, Education & my everyday tech stack — UWindsor GA, Etezazi Industries, and M.Sc. AI.' },
        { sel: '#contact', note: 'And at the bottom: get in touch, or tap the red telephone booth in the footer to explore earlier editions.' },
      ].filter((s) => $(s.sel));

      if (!stops.length) {
        appendMsg('The guided tour lives on the homepage — head back there and say the word.', 'bot');
        return;
      }
      appendMsg('Sure — let’s take a quick lap around the site.', 'bot');

      if (reducedMotion) {
        $(stops[0].sel)?.scrollIntoView({ block: 'start' });
        appendMsg(stops[0].note, 'bot');
        return;
      }

      stops.forEach((stop, i) => {
        const id = window.setTimeout(() => {
          if (!isOpen) return;
          $(stop.sel)?.scrollIntoView({ behavior: 'smooth', block: 'start' });
          appendMsg(stop.note, 'bot');
        }, 550 + i * 2400);
        tourTimers.push(id);
      });
    };

    const handleQuestion = async (q) => {
      const clean = q.trim();
      if (!clean) {
        appendMsg('Show me around', 'user');
        window.setTimeout(runTour, 140);
        return;
      }
      appendMsg(clean, 'user');
      if (/^(show me around|tour|walk me through|give me a tour)/i.test(clean)) {
        window.setTimeout(runTour, 140);
        return;
      }

      const typing = appendTyping();
      const reply = await askModel([...chatHistory, { role: 'user', content: clean }]);
      typing?.remove();
      const text = reply || answerFor(clean);
      chatHistory.push({ role: 'user', content: clean }, { role: 'assistant', content: text });
      if (chatHistory.length > 16) chatHistory.splice(0, chatHistory.length - 16);
      appendMsg(text, 'bot');
    };

    /* Cursor-tracking eyes + gentle micro-tilt on the peeking avatar while open */
    const resetEyes = () => {
      if (!chatAvatar) return;
      avatarMove = null;
      chatAvatar.style.setProperty('--eye-x', '0px');
      chatAvatar.style.setProperty('--eye-y', '0px');
      chatAvatar.style.setProperty('--head-rx', '0deg');
      chatAvatar.style.setProperty('--head-ry', '0deg');
    };

    let avatarMove = null;
    let avatarRaf = 0;
    const measureAvatar = () => {
      avatarRect = chatAvatar ? chatAvatar.getBoundingClientRect() : null;
    };
    const paintEyes = () => {
      avatarRaf = 0;
      if (!isOpen || !chatAvatar || !avatarMove || reducedMotion) return;
      if (!avatarRect) avatarRect = chatAvatar.getBoundingClientRect();
      const r = avatarRect;
      if (!r.width) return;
      const eyeCenterX = r.left + r.width * 0.5;
      const eyeCenterY = r.top + r.height * 0.357;
      const dx = avatarMove.x - eyeCenterX;
      const dy = avatarMove.y - eyeCenterY;
      const dist = Math.hypot(dx, dy) || 1;
      const pull = Math.min(1, dist / 240);
      const nx = (dx / dist) * pull;
      const ny = (dy / dist) * pull;
      const maxEyeX = Math.max(1.4, r.width * 0.022);
      const maxEyeY = Math.max(1.1, r.width * 0.016);
      chatAvatar.style.setProperty('--eye-x', `${(nx * maxEyeX).toFixed(2)}px`);
      chatAvatar.style.setProperty('--eye-y', `${(ny * maxEyeY).toFixed(2)}px`);
      chatAvatar.style.setProperty('--head-ry', `${(nx * 5).toFixed(2)}deg`);
      chatAvatar.style.setProperty('--head-rx', `${(-ny * 3.5).toFixed(2)}deg`);
    };

    const onPointerMove = (e) => {
      if (!isOpen || !chatAvatar || reducedMotion) return;
      avatarMove = { x: e.clientX, y: e.clientY };
      if (!avatarRaf) avatarRaf = window.requestAnimationFrame(paintEyes);
    };

    const openAsk = () => {
      if (closeTimer) {
        window.clearTimeout(closeTimer);
        closeTimer = 0;
      }
      if (isOpen) {
        askInput?.focus();
        return;
      }
      isOpen = true;
      askChat.hidden = false;
      askChat.setAttribute('aria-hidden', 'false');
      void askChat.offsetWidth;
      if (askChat.style.left) {
        placeAsk(parseFloat(askChat.style.left), parseFloat(askChat.style.top));
      }
      askChat.classList.add('is-open');
      avatarRect = null;
      window.addEventListener('pointermove', onPointerMove, { passive: true });
      window.addEventListener('resize', measureAvatar, { passive: true });
      document.documentElement.addEventListener('pointerleave', resetEyes);
      window.setTimeout(() => askInput?.focus(), 90);
    };

    const closeAsk = () => {
      if (!isOpen) return;
      isOpen = false;
      clearTour();
      resetEyes();
      if (avatarRaf) { window.cancelAnimationFrame(avatarRaf); avatarRaf = 0; }
      avatarRect = null;
      window.removeEventListener('pointermove', onPointerMove);
      window.removeEventListener('resize', measureAvatar);
      document.documentElement.removeEventListener('pointerleave', resetEyes);
      askChat.classList.remove('is-open');
      askChat.setAttribute('aria-hidden', 'true');
      closeTimer = window.setTimeout(() => {
        if (!isOpen) askChat.hidden = true;
      }, 260);
    };

    $$('[data-ask-open]').forEach((btn) =>
      btn.addEventListener('click', () => (isOpen ? closeAsk() : openAsk()))
    );
    askClose?.addEventListener('click', () => {
      // A drag releases over the header and would otherwise close the panel.
      if (dragEndedAt && performance.now() - dragEndedAt < 400) {
        dragEndedAt = 0;
        return;
      }
      closeAsk();
    });

    askForm?.addEventListener('submit', (e) => {
      e.preventDefault();
      if (!askInput || chatPending) return;
      const value = askInput.value;
      askInput.value = '';
      chatPending = true;
      handleQuestion(value).finally(() => {
        chatPending = false;
        askInput?.focus();
      });
    });

    window.addEventListener('keydown', (e) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        if (isOpen) closeAsk();
        else openAsk();
      } else if (e.key === 'Escape' && isOpen) {
        closeAsk();
      }
    });
  }

  /* ------------------------------------------------------- Copy Email */
  $$('[data-copy]').forEach((btn) => {
    const hint = $('[data-copy-hint]', btn);
    let timer = 0;
    btn.addEventListener('click', async () => {
      const text = btn.dataset.copy || '';
      try {
        await navigator.clipboard.writeText(text);
        btn.classList.add('is-copied');
        if (hint) hint.textContent = 'Copied ✓';
      } catch (_) {
        if (hint) hint.textContent = 'Select to copy';
      }
      window.clearTimeout(timer);
      timer = window.setTimeout(() => {
        btn.classList.remove('is-copied');
        if (hint) hint.textContent = 'Copy';
      }, 2200);
    });
  });

  /* ------------------------------------------- Experience flow (thread) */
  const expFlow = $('[data-exp-flow]');
  if (expFlow) {
    const rows = $$('.exp-ledger__row', expFlow);
    const measureThread = () => {
      if (rows.length < 2) return;
      const flowTop = expFlow.getBoundingClientRect().top;
      const nodeOffset = window.innerWidth <= 860 ? 36.5 : 38.5;
      const firstY = rows[0].getBoundingClientRect().top - flowTop + nodeOffset;
      const lastY = rows[rows.length - 1].getBoundingClientRect().top - flowTop + nodeOffset;
      expFlow.style.setProperty('--thread-top', `${Math.round(firstY)}px`);
      expFlow.style.setProperty('--thread-height', `${Math.max(0, Math.round(lastY - firstY))}px`);
    };

    measureThread();
    if (document.fonts && document.fonts.ready) {
      document.fonts.ready.then(measureThread);
    }

    if (reducedMotion || !('IntersectionObserver' in window)) {
      rows.forEach((r) => r.classList.add('is-in', 'is-lit'));
      window.addEventListener('resize', measureThread);
    } else {
      expFlow.classList.add('flow-ready');
      rows.forEach((r, i) => r.style.setProperty('--i', i));

      // Rows rise in once as they enter the viewport.
      const rowIO = new IntersectionObserver((entries) => {
        entries.forEach((entry) => {
          if (!entry.isIntersecting) return;
          entry.target.classList.add('is-in');
          rowIO.unobserve(entry.target);
        });
      }, { threshold: 0.16, rootMargin: '0px 0px -6% 0px' });
      rows.forEach((r) => rowIO.observe(r));

      // The thread draws cleanly from first node center to last node center.
      let pending = false;
      const update = () => {
        pending = false;
        measureThread();
        if (rows.length < 2) return;
        const nodeOffset = window.innerWidth <= 860 ? 36.5 : 38.5;
        const startY = rows[0].getBoundingClientRect().top + nodeOffset;
        const endY = rows[rows.length - 1].getBoundingClientRect().top + nodeOffset;
        const anchor = window.innerHeight * 0.62;
        const span = Math.max(1, endY - startY);
        const progress = Math.min(1, Math.max(0, (anchor - startY) / span));
        expFlow.style.setProperty('--flow', progress.toFixed(4));
        expFlow.classList.toggle('is-traveling', progress > 0.02 && progress < 0.98);
        rows.forEach((r) => {
          r.classList.toggle('is-lit', r.getBoundingClientRect().top + nodeOffset <= anchor + 4);
        });
      };
      const queue = () => {
        if (pending) return;
        pending = true;
        window.requestAnimationFrame(update);
      };
      window.addEventListener('scroll', queue, { passive: true });
      window.addEventListener('resize', queue);
      update();
    }
  }

  /* ------------------------------------------- Contact twilight starfield */
  const fieldCanvas = $('.contact-field');
  if (fieldCanvas && fieldCanvas.getContext) {
    const ctx = fieldCanvas.getContext('2d');
    const host = fieldCanvas.parentElement;
    const palette = { star: '#f4f6ff' };
    let w = 0, h = 0, dpr = 1, stars = [], raf = 0, visible = false, last = 0;
    let isLight = false;
    const mouse = { x: -9999, y: -9999, on: false };

    const readTheme = () => {
      isLight = document.documentElement.getAttribute('data-theme') === 'light';
      // Only dots now: white on the dark field, near-black on the light one.
      palette.star = isLight ? '#2b2e3a' : '#f4f6ff';
    };

    const seed = () => {
      const area = w * h;
      const starCount = Math.round(Math.min(130, Math.max(48, area / 7600)));
      stars = Array.from({ length: starCount }, () => {
        const layer = Math.random(); // 0 = distant, 1 = closer
        return {
          x: Math.random() * w,
          y: Math.random() * h,
          vx: (Math.random() - 0.5) * (0.04 + layer * 0.06),
          vy: -(0.025 + layer * 0.075),
          r: 0.5 + layer * 1.05,
          t: Math.random() * Math.PI * 2,
          s: 0.35 + Math.random() * 0.9,
          maxA: 0.3 + layer * 0.55
        };
      });
    };

    const resize = () => {
      const r = host.getBoundingClientRect();
      dpr = Math.min(window.devicePixelRatio || 1, 2);
      w = Math.round(r.width);
      h = Math.round(r.height);
      fieldCanvas.width = w * dpr;
      fieldCanvas.height = h * dpr;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      seed();
      draw(0);
    };

    const draw = (dt) => {
      ctx.clearRect(0, 0, w, h);

      // Plain dots with a gentle cursor shimmer — no glow, no colour.
      const themeScale = isLight ? 0.7 : 0.92;
      for (const s of stars) {
        let boost = 0;
        if (dt) {
          s.t += dt * 0.0012 * s.s;
          s.x += s.vx * dt * 0.06;
          s.y += s.vy * dt * 0.06;
          if (s.y < -6) { s.y = h + 6; s.x = Math.random() * w; }
          if (s.x < -6) s.x = w + 6;
          if (s.x > w + 6) s.x = -6;
        }
        if (mouse.on) {
          const dx = s.x - mouse.x, dy = s.y - mouse.y;
          const d2 = dx * dx + dy * dy;
          if (d2 < 26000) {
            const prox = 1 - d2 / 26000;
            boost = prox * 0.45;
            if (dt) {
              const inv = 1 / Math.sqrt(d2 + 1);
              s.x += dx * inv * prox * 0.22;
              s.y += dy * inv * prox * 0.22;
            }
          }
        }

        const twinkle = 0.38 + 0.62 * (0.5 + 0.5 * Math.sin(s.t));
        const alpha = Math.min(1, s.maxA * twinkle * themeScale + boost);

        ctx.globalAlpha = alpha;
        ctx.fillStyle = palette.star;
        ctx.beginPath();
        ctx.arc(s.x, s.y, s.r, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.globalAlpha = 1;
    };

    // The field is a slow drift: 30fps keeps it smooth and halves canvas work.
    const FRAME_GAP = 32;
    let lastDraw = 0;
    const frame = (now) => {
      raf = 0;
      if (!visible) return;
      if (lastDraw && now - lastDraw < FRAME_GAP) {
        raf = window.requestAnimationFrame(frame);
        return;
      }
      lastDraw = now;
      const dt = Math.min(48, now - (last || now));
      last = now;
      draw(dt);
      raf = window.requestAnimationFrame(frame);
    };

    const start = () => { if (!raf && visible && !reducedMotion) { last = 0; lastDraw = 0; raf = window.requestAnimationFrame(frame); } };

    readTheme();
    resize();

    if (!reducedMotion) {
      host.addEventListener('pointermove', (e) => {
        const r = host.getBoundingClientRect();
        mouse.x = e.clientX - r.left;
        mouse.y = e.clientY - r.top;
        mouse.on = true;
      }, { passive: true });
      host.addEventListener('pointerleave', () => { mouse.on = false; });
    }

    if ('IntersectionObserver' in window) {
      new IntersectionObserver((entries) => {
        visible = entries[0].isIntersecting;
        if (visible) start();
      }, { rootMargin: '120px 0px' }).observe(host);
    } else {
      visible = true;
      start();
    }

    if ('ResizeObserver' in window) {
      let rt = 0;
      new ResizeObserver(() => { clearTimeout(rt); rt = setTimeout(resize, 120); }).observe(host);
    }

    new MutationObserver(() => {
      readTheme();
      draw(0);
    }).observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] });
  }

  /* --------------------------------------------------- Scroll Reveal */
  const revealNodes = $$('[data-reveal]');
  const revealInView = () => {
    const cutoff = window.innerHeight + 180;
    revealNodes.forEach((el) => {
      if (!el.classList.contains('is-visible') && el.getBoundingClientRect().top <= cutoff) {
        el.classList.add('is-visible');
      }
    });
  };

  if (!reducedMotion && 'IntersectionObserver' in window) {
    const io = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          if (entry.isIntersecting) {
            entry.target.classList.add('is-visible');
            io.unobserve(entry.target);
          }
        });
      },
      { threshold: 0.01, rootMargin: '180px 0px 180px 0px' }
    );
    revealNodes.forEach((el) => io.observe(el));
    revealInView();
    window.addEventListener('hashchange', () => window.setTimeout(revealInView, 60));
    window.addEventListener('load', revealInView, { once: true });
  } else {
    revealNodes.forEach((el) => el.classList.add('is-visible'));
  }

  /* ------------------------------------------- Beyond-the-footer bumper */
  const signoff = $('[data-footer-signoff]');
  const signoffMessage = $('[data-footer-message]');
  const signoffKicker = signoff ? signoff.querySelector('p') : null;
  const signoffHint = signoff ? signoff.querySelector('small') : null;
  const pageSurface = $('[data-page-surface]');
  if (signoff && signoffMessage && signoffKicker && signoffHint && pageSurface && !reducedMotion) {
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
    const clamp01 = (v) => Math.min(1, Math.max(0, v));
    const fadeIn = (v, from, span) => clamp01((v - from) / span);
    // Labels stay put behind the fixed pane while the page edge slides up over
    // them; fade each one in only once the edge has cleared its top, or a held
    // mid-pull just shows its lowest glyph rows as a stray hairline.
    const panelH = signoff.clientHeight || 240;
    const kickerClear = panelH - signoffKicker.offsetTop;
    const hintClear = panelH - signoffHint.offsetTop;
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

    document.documentElement.style.overscrollBehaviorY = 'none';
    document.body.style.overscrollBehaviorY = 'none';

    const rubber = (x) => (1 - 1 / ((x * RESISTANCE / MAX) + 1)) * MAX;
    const rubberInverse = (y) => (y * MAX) / (RESISTANCE * (MAX - y));
    const atBottom = () => Math.ceil(window.scrollY + window.innerHeight) >= document.documentElement.scrollHeight - 2;
    const pickMessage = () => {
      let next;
      do { next = Math.floor(Math.random() * messages.length); }
      while (next === lastMessage && messages.length > 1);
      lastMessage = next;
      signoffMessage.textContent = messages[next];
    };
    const paint = () => {
      if (display <= 0) {
        pageSurface.style.transform = 'none';
        pageSurface.style.willChange = 'auto';
        signoff.style.visibility = 'hidden';
        signoff.setAttribute('aria-hidden', 'true');
        signoffMessage.style.opacity = '0';
        signoffMessage.style.transform = 'translateY(36px)';
        signoffKicker.style.opacity = '0';
        signoffHint.style.opacity = '0';
        return;
      }
      pageSurface.style.willChange = 'transform';
      const lift = Math.max(1, Math.round(display));
      pageSurface.style.transform = `translate3d(0, ${-lift}px, 0)`;
      signoff.style.visibility = 'visible';
      signoff.setAttribute('aria-hidden', 'false');
      const progress = clamp01(display / MAX);
      signoffMessage.style.opacity = Math.min(1, progress * 4).toFixed(3);
      signoffMessage.style.transform = `translate3d(0, ${((1 - progress) * 18).toFixed(1)}px, 0)`;
      signoffKicker.style.opacity = fadeIn(lift, kickerClear + 2, 10).toFixed(3);
      signoffHint.style.opacity = fadeIn(lift, hintClear + 2, 10).toFixed(3);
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
      if (springing || Math.abs(target - display) > 0.15) frame = window.requestAnimationFrame(tickOverscroll);
      else { frame = 0; lastFrame = 0; }
    };
    const schedulePaint = () => {
      if (!frame) {
        lastFrame = 0;
        frame = window.requestAnimationFrame(tickOverscroll);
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
  /* ------------------------------------------- Flower garden (botanical sway) */
  const gardenEl = $('[data-garden]');
  if (gardenEl) {
    // Pure M/L/C/Z path + circle builders so every vertex bends organically from the root
    const stem = (x0, y0, c1x, c1y, c2x, c2y, x1, y1, w = 5.4) =>
      `<path d="M${x0} ${y0} C${c1x} ${c1y} ${c2x} ${c2y} ${x1} ${y1}" stroke="currentColor" stroke-width="${w}" stroke-linecap="round" fill="none"/>`;

    const leaf = (x0, y0, deg, len = 36, wid = 16) => {
      const rad = (deg * Math.PI) / 180;
      const ux = Math.cos(rad), uy = Math.sin(rad);
      const px = -uy, py = ux;
      const pt = (f, s) => `${(x0 + ux * len * f + px * wid * s).toFixed(1)} ${(y0 + uy * len * f + py * wid * s).toFixed(1)}`;
      return `<path d="M${x0} ${y0} C${pt(0.28, 0.85)} ${pt(0.76, 0.72)} ${pt(1, 0)} C${pt(0.76, -0.72)} ${pt(0.28, -0.85)} ${x0} ${y0} Z" fill="currentColor"/>`;
    };

    const daisy = (cx, cy, r = 21, petals = 5) => {
      const pr = +(r * 0.56).toFixed(1);
      const dist = r * 0.62;
      let out = '';
      for (let k = 0; k < petals; k++) {
        const a = -Math.PI / 2 + (k * Math.PI * 2) / petals;
        out += `<circle cx="${(cx + Math.cos(a) * dist).toFixed(1)}" cy="${(cy + Math.sin(a) * dist).toFixed(1)}" r="${pr}" fill="currentColor"/>`;
      }
      out += `<circle cx="${cx}" cy="${cy}" r="${(r * 0.42).toFixed(1)}" fill="currentColor"/>`;
      out += `<circle cx="${cx}" cy="${cy}" r="${(r * 0.31).toFixed(1)}" fill="var(--bg)"/>`;
      return out;
    };

    const tulip = (cx, cy, s = 1, deg = 0) => {
      const rad = (deg * Math.PI) / 180;
      const cos = Math.cos(rad), sin = Math.sin(rad);
      const tx = (x, y) => `${(cx + (x * cos - y * sin) * s).toFixed(1)} ${(cy + (x * sin + y * cos) * s).toFixed(1)}`;
      return `<path d="M${tx(0, 18)} C${tx(-18, 17)} ${tx(-23, -1)} ${tx(-18, -17)} C${tx(-15, -24)} ${tx(-8, -19)} ${tx(-6, -12)} C${tx(-4, -23)} ${tx(0, -28)} ${tx(0, -28)} C${tx(0, -28)} ${tx(4, -23)} ${tx(6, -12)} C${tx(8, -19)} ${tx(15, -24)} ${tx(18, -17)} C${tx(23, -1)} ${tx(18, 17)} ${tx(0, 18)} Z" fill="currentColor"/>`;
    };

    // 7 distinct lush botanical clusters matching cyze.dev proportions
    const clusters = [
      {
        w: 56, h: 72, vw: 160, vh: 206,
        svg: [
          stem(64, 206, 60, 152, 56, 102, 58, 50, 5.6),
          stem(108, 206, 108, 166, 114, 134, 118, 100, 5.2),
          leaf(60, 160, -148, 42, 17),
          leaf(60, 128, -32, 34, 14),
          leaf(109, 178, -28, 34, 14),
          leaf(111, 150, -145, 30, 13),
          daisy(58, 44, 29, 5),
          daisy(118, 92, 23, 5),
        ].join(''),
      },
      {
        w: 59, h: 62, vw: 168, vh: 177,
        svg: [
          stem(58, 177, 50, 136, 40, 96, 36, 56, 5.2),
          stem(108, 177, 108, 148, 116, 126, 124, 96, 5.2),
          stem(110, 177, 126, 162, 138, 152, 148, 138, 4.4),
          leaf(50, 144, -152, 36, 15),
          leaf(44, 116, -24, 30, 13),
          leaf(112, 154, -148, 32, 13),
          tulip(35, 42, 1.02, -10),
          daisy(125, 86, 23, 5),
          tulip(150, 130, 0.56, 36),
        ].join(''),
      },
      {
        w: 51, h: 81, vw: 146, vh: 231,
        svg: [
          stem(64, 231, 66, 174, 72, 116, 80, 50, 5.4),
          stem(68, 231, 86, 206, 104, 188, 118, 168, 4.6),
          leaf(66, 198, -148, 38, 15),
          leaf(70, 158, -34, 36, 14),
          leaf(73, 122, -146, 34, 14),
          leaf(77, 90, -32, 28, 12),
          daisy(81, 44, 27, 5),
          tulip(122, 158, 0.72, 32),
        ].join(''),
      },
      {
        w: 48, h: 52, vw: 137, vh: 148,
        svg: [
          stem(36, 148, 34, 126, 30, 108, 28, 88, 4.8),
          stem(68, 148, 68, 118, 68, 92, 68, 56, 5.0),
          stem(100, 148, 102, 128, 106, 110, 108, 92, 4.8),
          leaf(34, 130, -150, 26, 11),
          leaf(68, 120, -30, 26, 11),
          leaf(102, 132, -26, 26, 11),
          daisy(28, 80, 20, 5),
          daisy(68, 48, 23, 5),
          daisy(108, 84, 20, 5),
        ].join(''),
      },
      {
        w: 42, h: 55, vw: 120, vh: 157,
        svg: [
          stem(66, 157, 68, 126, 72, 92, 74, 52, 5.2),
          stem(60, 157, 46, 142, 34, 132, 24, 120, 4.4),
          leaf(68, 132, -30, 32, 13),
          leaf(70, 100, -148, 32, 13),
          tulip(75, 38, 1.08, 4),
          tulip(21, 113, 0.56, -40),
        ].join(''),
      },
      {
        w: 56, h: 57, vw: 160, vh: 163,
        svg: [
          stem(46, 163, 44, 128, 42, 94, 42, 60, 5.2),
          stem(92, 163, 102, 126, 114, 92, 126, 52, 5.4),
          leaf(44, 132, -148, 34, 14),
          leaf(44, 106, -28, 28, 12),
          leaf(100, 134, -148, 38, 15),
          leaf(108, 114, -22, 36, 14),
          daisy(42, 52, 24, 5),
          tulip(130, 38, 1.04, 18),
        ].join(''),
      },
      {
        w: 30, h: 59, vw: 86, vh: 168,
        svg: [
          stem(44, 168, 42, 130, 44, 90, 48, 46, 5.0),
          leaf(43, 138, -148, 32, 13),
          leaf(44, 110, -30, 30, 12),
          leaf(46, 84, -146, 26, 11),
          daisy(48, 38, 24, 5),
        ].join(''),
      },
    ];

    clusters.forEach((c, idx) => {
      const span = document.createElement('span');
      span.className = 'bloom';
      span.style.width = `${c.w}px`;
      span.style.height = `${c.h}px`;
      span.innerHTML = `<svg viewBox="0 0 ${c.vw} ${c.vh}" width="${c.w}" height="${c.h}" overflow="visible" aria-hidden="true">${c.svg}</svg>`;
      const svg = span.firstChild;
      if (svg) svg.style.transitionDelay = `${idx * 75}ms`;
      gardenEl.appendChild(span);
    });

    // Christmas trees: one on each side, shorter than the tallest bloom, behind the end flowers
    [
      { cls: 'bloom--winter-left', file: 'christmas-tree.svg', w: 48, h: 58, delay: 420 },
      { cls: 'bloom--winter-right', file: 'christmas-tree.svg', w: 48, h: 58, delay: 520 },
    ].forEach((s) => {
      const span = document.createElement('span');
      span.className = `bloom bloom--winter ${s.cls}`;
      span.style.width = `${s.w}px`;
      span.style.height = `${s.h}px`;
      span.innerHTML = `<img class="winter-art" src="images/${s.file}" alt="" width="${s.w}" height="${s.h}" decoding="async">`;
      const art = span.firstChild;
      if (art) art.style.transitionDelay = `${s.delay}ms`;
      gardenEl.appendChild(span);
    });

    const grow = () => gardenEl.classList.add('is-grown');
    if ('IntersectionObserver' in window) {
      const io = new IntersectionObserver((entries) => {
        if (entries[0].isIntersecting) { grow(); io.disconnect(); }
      }, { threshold: 0.15 });
      io.observe(gardenEl);
    } else {
      grow();
    }

    const canSway = !reducedMotion
      && window.matchMedia('(hover: hover)').matches
      && window.matchMedia('(pointer: fine)').matches;

    if (canSway) {
      // Parse absolute M/L/C/Z paths so every stem & leaf curves quadratically from the root
      const parsePath = (d) => {
        const tokens = d.match(/[A-Z]|-?\d*\.?\d+/g);
        if (!tokens) return null;
        const arity = { M: 2, L: 2, C: 6 };
        const cmds = [];
        let cmd = '', k = 0;
        while (k < tokens.length) {
          if (/[A-Z]/.test(tokens[k])) cmd = tokens[k++];
          if (cmd === 'Z') { cmds.push({ c: 'Z', n: [] }); continue; }
          const len = arity[cmd];
          if (!len) return null;
          const nums = tokens.slice(k, k + len).map(Number);
          if (nums.length < len || nums.some(Number.isNaN)) return null;
          k += len;
          cmds.push({ c: cmd, n: nums });
        }
        return cmds;
      };

      const flowers = [...gardenEl.querySelectorAll('.bloom:not(.bloom--winter) svg')].map((svg, idx) => ({
        svg,
        height: svg.viewBox.baseVal.height || 200,
        paths: [...svg.querySelectorAll('path')]
          .map((el) => ({ el, cmds: parsePath(el.getAttribute('d') || ''), d0: el.getAttribute('d') || '' }))
          .filter((p) => p.cmds !== null),
        dots: [...svg.querySelectorAll('circle')].map((el) => ({
          el,
          x0: Number(el.getAttribute('cx')),
          y0: Number(el.getAttribute('cy')),
        })),
        sway: 0,
        vel: 0,
        bent: false,
        stiff: 0.032 * (1 + ((idx % 3) - 1) * 0.14),
        damp: 0.87,
        phase: idx * 1.17,
      }));

      const pointer = { x: 0, y: 0, active: false };
      let raf = 0;
      let inView = false;
      const smooth = (t) => t * t * (3 - 2 * t);
      const SWAY_GAP = 30;
      let lastSway = 0;

      const tick = (now) => {
        raf = 0;
        if (!inView) return;
        if (lastSway && now - lastSway < SWAY_GAP) {
          raf = window.requestAnimationFrame(tick);
          return;
        }
        lastSway = now;
        let still = !pointer.active;

        // Read all flower boxes before any SVG write so the browser never has
        // to re-layout in the middle of the loop.
        const boxes = pointer.active ? flowers.map((f) => f.svg.getBoundingClientRect()) : null;

        for (let fi = 0; fi < flowers.length; fi++) {
          const f = flowers[fi];
          let goal = 0;
          if (boxes) {
            const box = boxes[fi];
            const cx = box.left + box.width / 2;
            const cy = box.top + box.height / 2;
            const dist = Math.hypot(pointer.x - cx, pointer.y - cy);
            if (dist < 165) {
              goal = (Math.sign(cx - pointer.x) || 1) * 0.115 * smooth(1 - dist / 165);
            }
          }
          // Subtle living breeze even at rest
          const breeze = 0.011 * Math.sin(now * 0.0011 + f.phase);
          const target = goal + breeze;

          f.vel += (target - f.sway) * f.stiff;
          f.vel *= f.damp;
          f.sway += f.vel;

          const h = f.height;
          const bend = (x, y) => {
            const t = Math.max(0, 1 - y / h);
            const a = (f.sway + f.vel * 3 * t) * t * t;
            const r = h * t;
            return [x + r * Math.sin(a), y + r * (1 - Math.cos(a)) * 2.6];
          };

          for (const p of f.paths) {
            let out = '';
            for (const c of p.cmds) {
              if (c.c === 'Z') { out += 'Z'; continue; }
              out += c.c;
              for (let i = 0; i < c.n.length; i += 2) {
                const [nx, ny] = bend(c.n[i], c.n[i + 1]);
                out += `${nx.toFixed(1)} ${ny.toFixed(1)} `;
              }
            }
            p.el.setAttribute('d', out);
          }
          for (const d of f.dots) {
            const [nx, ny] = bend(d.x0, d.y0);
            d.el.setAttribute('cx', nx.toFixed(1));
            d.el.setAttribute('cy', ny.toFixed(1));
          }
          f.bent = true;
          still = false;
        }

        if (!still) raf = window.requestAnimationFrame(tick);
        else lastSway = 0;
      };

      const startSway = () => { if (inView && !raf) raf = window.requestAnimationFrame(tick); };
      const zone = gardenEl.closest('.footer-frame') || gardenEl;
      zone.addEventListener('pointermove', (e) => {
        pointer.x = e.clientX;
        pointer.y = e.clientY;
        pointer.active = true;
        startSway();
      }, { passive: true });
      zone.addEventListener('pointerleave', () => { pointer.active = false; }, { passive: true });

      if ('IntersectionObserver' in window) {
        new IntersectionObserver((entries) => {
          inView = entries[0].isIntersecting;
          if (inView) startSway();
        }, { rootMargin: '140px 0px' }).observe(zone);
      } else {
        inView = true;
        startSway();
      }
    }
  }

  /* ------------------------------------- Footer Ordered Bayer 8x8 Dither */
  const ditherEl = $('[data-footer-dither]');
  if (ditherEl) {
    const BAYER8 = [
      [ 0, 32,  8, 40,  2, 34, 10, 42],
      [48, 16, 56, 24, 50, 18, 58, 26],
      [12, 44,  4, 36, 14, 46,  6, 38],
      [60, 28, 52, 20, 62, 30, 54, 22],
      [ 3, 35, 11, 43,  1, 33,  9, 41],
      [51, 19, 59, 27, 49, 17, 57, 25],
      [15, 47,  7, 39, 13, 45,  5, 37],
      [63, 31, 55, 23, 61, 29, 53, 21],
    ];
    let lastKey = '';

    const paintFooterDither = () => {
      const cell = 2;
      const h = Math.ceil(ditherEl.getBoundingClientRect().height);
      if (h < 8) return;
      const rows = Math.ceil(h / cell);
      const isLight = root.dataset.theme === 'light';
      const bg = getComputedStyle(root).getPropertyValue('--bg').trim()
        || (isLight ? '#faf9f6' : '#101114');
      const key = `${bg}|${rows}`;
      if (key === lastKey) return;
      lastKey = key;

      const tileW = 8 * cell;
      const tileH = rows * cell;
      const c = document.createElement('canvas');
      c.width = tileW;
      c.height = tileH;
      const ctx = c.getContext('2d');
      if (!ctx) return;
      ctx.fillStyle = bg;

      for (let y = 0; y < rows; y++) {
        const u = rows === 1 ? 1 : y / (rows - 1);
        const norm = Math.max(0, Math.min(1, (u - 0.02) / 0.92));
        const t = Math.pow(norm, 1.38);
        const row = BAYER8[y & 7];
        const forceSolid = y >= rows - 8;
        for (let x = 0; x < 8; x++) {
          if (forceSolid || t > (row[x] + 0.5) / 64) {
            ctx.fillRect(x * cell, y * cell, cell, cell);
          }
        }
      }

      ditherEl.style.backgroundImage = `url(${c.toDataURL('image/png')})`;
      ditherEl.style.backgroundRepeat = 'repeat-x';
      ditherEl.style.backgroundPosition = 'left bottom';
      ditherEl.style.backgroundSize = `${tileW}px ${tileH}px`;
    };

    paintFooterDither();

    if ('ResizeObserver' in window) {
      new ResizeObserver(paintFooterDither).observe(ditherEl);
    }

    if ('MutationObserver' in window) {
      new MutationObserver(paintFooterDither).observe(root, {
        attributes: true,
        attributeFilter: ['data-theme'],
      });
    }
  }
})();
