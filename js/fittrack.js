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
  isNear = () => false,
  wrapStatementWords = noop,
} = CaseStudy || {};

// ====== SCROLL REVEAL & TEXT HIGHLIGHT SETUP ======
wrapStatementWords();
initReveals('.overview-grid, .tech-grid, .pipeline, .learnings-grid');
initPointerEffects();

// ====== GOGGINS VIDEO PLAY/PAUSE & UNLOCK ======
(function () {
  const video = document.getElementById('gogginsVideo');
  const gogginsSection = document.getElementById('gogginsSection');
  if (!video || !gogginsSection) return;

  let isIntersecting = false;

  const ensureSrc = () => {
    if (video.getAttribute('src') || !video.dataset.src) return;
    video.src = video.dataset.src;
  };

  // Wait until the film is a real part of the viewport. A wide root margin
  // pulled the 2 MB file in during the hero, before the visitor scrolled.
  const observer = new IntersectionObserver((entries) => {
    entries.forEach((entry) => {
      isIntersecting = entry.isIntersecting;
      if (isIntersecting) {
        ensureSrc();
        if (!document.hidden) video.play().catch(() => {});
      } else {
        video.pause();
      }
    });
  }, { threshold: 0.25, rootMargin: '0px' });
  observer.observe(gogginsSection);

  document.addEventListener('visibilitychange', () => {
    if (document.hidden) video.pause();
    else if (isIntersecting) {
      ensureSrc();
      video.play().catch(() => {});
    }
  });

  // Hack for strict browsers (Edge / Safari):
  // Unlock the media engine on the first user interaction anywhere on the page
  const unlockMedia = () => {
    if (isIntersecting && !document.hidden && video.paused) {
      ensureSrc();
      video.play().catch(() => {});
    }
    document.removeEventListener('click', unlockMedia);
    document.removeEventListener('touchstart', unlockMedia);
  };

  document.addEventListener('click', unlockMedia, { once: true });
  document.addEventListener('touchstart', unlockMedia, { once: true });
})();

// ====== SMART STICKY SCROLL (runs on load/resize, not on scroll) ======
initStickySections();

// ====== SCROLL WORK (nav title, word highlight, impact bars, video scale) ======
(function () {
  const gogginsWrapper = document.getElementById('gogginsWrapper');
  const gogginsSection = document.getElementById('gogginsSection');
  let lastGogginsScale = '';

  initScrollUI((windowH) => {
    if (!gogginsWrapper || !gogginsSection) return;
    const rect = gogginsSection.getBoundingClientRect();
    if (!isNear(rect, windowH)) return;
    const progress = Math.max(0, Math.min(1, 1 - rect.top / windowH));
    const scale = (0.5 + 0.5 * progress).toFixed(3);
    if (scale === lastGogginsScale) return;
    lastGogginsScale = scale;
    gogginsWrapper.style.transform = `scale(${scale})`;
  });
})();
