// Shared interactions for the FitTrack and WeatherWise case studies.
// Load this file before fittrack.js or weatherwise.js. When it changes, bump
// its ?v= in fittrack.html, weatherwise.html, v2/fittrack.html and
// v2/weatherwise.html.
(() => {
  'use strict';

  const NEAR_MARGIN = 240;
  const isNear = (rect, windowH) => rect.bottom > -NEAR_MARGIN && rect.top < windowH + NEAR_MARGIN;

  // Wrap each word in `.reveal-word` so scroll can light it up.
  const wrapStatementWords = () => {
    document.querySelectorAll('.editorial-statement .big-text').forEach((el) => {
      const walker = document.createTreeWalker(el, NodeFilter.SHOW_TEXT, null, false);
      const textNodes = [];
      let node;
      while ((node = walker.nextNode())) {
        if (node.nodeValue.trim() !== '') textNodes.push(node);
      }

      textNodes.forEach((textNode) => {
        const fragment = document.createDocumentFragment();
        textNode.nodeValue.split(/(\s+)/).forEach((word) => {
          if (word.trim() === '') {
            fragment.appendChild(document.createTextNode(word));
          } else {
            const span = document.createElement('span');
            span.className = 'reveal-word';
            span.textContent = word;
            fragment.appendChild(span);
          }
        });
        textNode.parentNode.replaceChild(fragment, textNode);
      });
    });
  };

  // Reveal elements once they enter the viewport, and stagger the children of
  // the given grids. Uses IntersectionObserver, so scrolling costs nothing.
  const initReveals = (gridSelector) => {
    const revealObserver = new IntersectionObserver((entries) => {
      entries.forEach((entry) => {
        if (!entry.isIntersecting) return;
        entry.target.classList.add('visible');
        revealObserver.unobserve(entry.target);
      });
    }, { threshold: 0.12, rootMargin: '0px 0px -50px 0px' });

    document.querySelectorAll('.reveal-el').forEach((el) => revealObserver.observe(el));

    document.querySelectorAll(gridSelector).forEach((grid) => {
      const gridObserver = new IntersectionObserver((entries) => {
        entries.forEach((entry) => {
          if (!entry.isIntersecting) return;
          entry.target.querySelectorAll('.reveal-el').forEach((child, i) => {
            child.style.transitionDelay = `${i * 100}ms`;
            child.classList.add('visible');
          });
          gridObserver.unobserve(entry.target);
        });
      }, { threshold: 0.1 });
      gridObserver.observe(grid);
    });
  };

  // Run paint at most once per frame with the latest pointer position.
  const trackPointer = (el, paint) => {
    let frame = 0;
    let pointerX = 0;
    let pointerY = 0;
    const run = () => {
      frame = 0;
      paint(pointerX, pointerY, el.getBoundingClientRect());
    };
    el.addEventListener('pointermove', (event) => {
      if (event.pointerType === 'touch') return;
      pointerX = event.clientX;
      pointerY = event.clientY;
      if (!frame) frame = window.requestAnimationFrame(run);
    }, { passive: true });
    return { cancel: () => { if (frame) { window.cancelAnimationFrame(frame); frame = 0; } } };
  };

  // Magnetic buttons and the hover spotlight: pointer devices only, at most
  // one style write per frame.
  const initPointerEffects = () => {
    const canHoverTilt = window.matchMedia('(hover: hover) and (pointer: fine)').matches
      && !window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (!canHoverTilt) return;

    document.querySelectorAll('.cta-btn').forEach((btn) => {
      const inner = btn.querySelector('.cta-btn-inner');
      const tracker = trackPointer(btn, (px, py, rect) => {
        const x = px - rect.left - rect.width / 2;
        const y = py - rect.top - rect.height / 2;
        btn.style.transform = `translate(${x * 0.3}px, ${y * 0.3}px)`;
        if (inner) inner.style.transform = `translate(${x * 0.15}px, ${y * 0.15}px)`;
      });
      btn.addEventListener('pointerleave', () => {
        tracker.cancel();
        btn.style.transform = 'translate(0px, 0px)';
        if (inner) inner.style.transform = 'translate(0px, 0px)';
      });
    });

    document.querySelectorAll('.spotlight-card').forEach((card) => {
      trackPointer(card, (px, py, rect) => {
        card.style.setProperty('--x', `${px - rect.left}px`);
        card.style.setProperty('--y', `${py - rect.top}px`);
      });
    });
  };

  // Call fn after load, on resize, and when web fonts settle.
  const onLayoutChange = (fn) => {
    window.addEventListener('load', fn, { once: true });
    window.addEventListener('resize', fn, { passive: true });
    if (document.fonts && document.fonts.ready) document.fonts.ready.then(fn);
  };

  // Grow the impact bars and roll their numbers with the board position.
  const updateImpactBars = (bars, progress) => {
    bars.forEach((bar) => {
      const maxH = parseFloat(bar.dataset.maxHeight) || 300;
      const mult = parseFloat(bar.dataset.progressMult) || 1;
      const barProgress = Math.min(progress * mult * 1.3, 1);
      const height = Math.round(maxH * barProgress);
      if (bar._height !== height) {
        bar._height = height;
        bar.style.height = `${height}px`;
      }

      const valueEl = bar.querySelector('.impact-bar-value');
      if (!valueEl) return;
      const target = parseFloat(bar.dataset.target) || 0;
      const label = (bar.dataset.prefix || '') + Math.round(target * barProgress) + (bar.dataset.suffix || '');
      if (bar._label !== label) {
        bar._label = label;
        valueEl.textContent = label;
      }
    });
  };

  // One rAF-throttled scroll listener for the nav title, the statement word
  // highlight and the impact bars. The optional onFrame(windowH) callback adds
  // page-specific work inside the same frame.
  const initScrollUI = (onFrame) => {
    const navTitle = document.getElementById('navTitle');
    const hero = document.querySelector('.hero');
    const statements = document.querySelectorAll('.editorial-statement');
    const impactSection = document.getElementById('impactSection');
    const impactBars = impactSection ? impactSection.querySelectorAll('.impact-bar') : [];
    let heroHeight = hero ? hero.offsetHeight : 0;

    const update = () => {
      const windowH = window.innerHeight;
      const scrollY = window.scrollY;

      // Nav title fades in once the hero is mostly behind the visitor.
      if (navTitle && hero) navTitle.classList.toggle('visible', scrollY > heroHeight * 0.6);

      // Editorial word highlight.
      statements.forEach((section) => {
        const bigText = section.querySelector('.big-text');
        if (!bigText) return;
        const rect = bigText.getBoundingClientRect();
        if (!isNear(rect, windowH)) return;

        // Start when the top of the text enters the bottom 95% of the viewport,
        // and finish when its bottom reaches the top 40%.
        const startY = windowH * 0.95;
        const endY = windowH * 0.40;
        const totalDistance = rect.height + (startY - endY);
        const distanceScrolled = startY - rect.top;
        let progress = distanceScrolled > 0 ? distanceScrolled / totalDistance : 0;
        // 2x so every word lights before the block pins.
        progress = Math.max(0, Math.min(1, progress * 2.0));

        const words = bigText._words || (bigText._words = bigText.querySelectorAll('.reveal-word'));
        const activeCount = Math.floor(progress * words.length);
        if (bigText._lit === activeCount) return;
        bigText._lit = activeCount;
        words.forEach((word, index) => {
          word.classList.toggle('active', index < activeCount);
        });
      });

      // Impact bars grow as their board crosses the middle of the viewport.
      if (impactSection) {
        const rect = impactSection.getBoundingClientRect();
        if (isNear(rect, windowH)) {
          const sectionMid = rect.top + rect.height * 0.5;
          const progress = Math.max(0, Math.min(1, 1 - (sectionMid - windowH * 0.5) / (windowH * 0.8)));
          updateImpactBars(impactBars, progress);
        }
      }

      if (onFrame) onFrame(windowH);
    };

    const refresh = () => {
      if (hero) heroHeight = hero.offsetHeight;
      update();
    };
    let ticking = false;
    window.addEventListener('scroll', () => {
      if (ticking) return;
      ticking = true;
      window.requestAnimationFrame(() => {
        ticking = false;
        update();
      });
    }, { passive: true });
    onLayoutChange(() => window.requestAnimationFrame(refresh));

    // Bars start collapsed before the visitor reaches the board.
    updateImpactBars(impactBars, 0);
    update();
  };

  // Sticky stacking: read every height first, write every style after, and
  // only when the heights changed. `watch` is an optional extra element whose
  // size can also change the result.
  const initStickySections = ({ height, buffer, watch } = {}) => {
    const measureHeight = height || ((el) => el.getBoundingClientRect().height);
    const measureBuffer = buffer || (() => 50);
    const allSections = [...document.querySelectorAll(
      'section.hero, .section-dark, .section-cream, .section-cream-alt, .section-dark-alt'
    )];

    let lastSignature = '';
    let updateRaf = 0;

    const updateStickyTops = () => {
      const viewportH = window.innerHeight;
      const heights = allSections.map((el) => measureHeight(el));
      const signature = `${viewportH}|${heights.join(',')}`;
      if (signature === lastSignature) return;
      lastSignature = signature;

      let zCounter = 1;
      allSections.forEach((el, index) => {
        el.classList.add('sticky-section');
        // Negative top on tall sections: scroll through the full content, then pin.
        el.style.top = `${Math.min(0, viewportH - heights[index] - measureBuffer(el, viewportH))}px`;
        el.style.zIndex = String(zCounter++);
      });
    };

    const queueStickyUpdate = () => {
      if (updateRaf) return;
      updateRaf = window.requestAnimationFrame(() => {
        updateRaf = 0;
        updateStickyTops();
      });
    };

    updateStickyTops();
    onLayoutChange(queueStickyUpdate);

    if ('ResizeObserver' in window) {
      // One observer catches lazy images, font swaps and height changes in
      // place of a polling loop that re-laid out the page.
      const ro = new ResizeObserver(queueStickyUpdate);
      ro.observe(document.body);
      if (watch) ro.observe(watch);
    } else {
      document.querySelectorAll('img').forEach((img) => {
        if (!img.complete) img.addEventListener('load', queueStickyUpdate, { once: true });
      });
    }
  };

  window.CaseStudy = {
    isNear,
    wrapStatementWords,
    initReveals,
    initPointerEffects,
    initScrollUI,
    initStickySections,
  };
})();
