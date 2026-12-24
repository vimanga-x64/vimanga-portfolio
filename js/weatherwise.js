// Shared helper (js/case-study.js). If it failed to load on a stale cached page,
// keep the page readable and skip the enhanced effects.
const CaseStudy = window.CaseStudy;
if (!CaseStudy) document.querySelectorAll('.reveal-el').forEach((el) => el.classList.add('visible'));
const noop = () => {};
const {
  initPointerEffects = noop,
  initReveals = noop,
  initScrollUI = noop,
  initStickySections = noop,
  wrapStatementWords = noop,
} = CaseStudy || {};

// ====== SCROLL REVEAL & TEXT HIGHLIGHT SETUP ======
wrapStatementWords();
initReveals('.overview-grid, .tech-grid, .pipeline, .feature-showcase, .learnings-grid');
initPointerEffects();

// ====== SCROLL WORK (nav title, word highlight, impact bars) ======
initScrollUI();

// ====== SMART STICKY SCROLL ======
// Keep sticky stacking, but size tall boards from real height so
// the full Product desk can scroll through before the next pin covers it.
initStickySections({
  height: (el) => Math.max(el.offsetHeight, el.scrollHeight),
  buffer: (el, viewportH) => {
    if (el.querySelector('.ww-desk')) {
      // Extra runway so Mission clears before the next section slides over
      return Math.max(320, Math.round(viewportH * 0.4));
    }
    return Math.max(80, Math.round(viewportH * 0.08));
  },
  watch: document.querySelector('.ww-desk'),
});
