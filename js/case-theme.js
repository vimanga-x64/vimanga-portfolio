/*
 * Theme toggle for the case study pages.
 * The head script has already set data-theme from localStorage; this only
 * flips it and keeps the browser UI colour in sync.
 *
 * The ripple matches js/portfolio-v6.js on the home page: the new theme opens
 * as a circle at the toggle. The 350ms colour fade stays as the fallback when
 * view transitions are unavailable or motion is reduced.
 */
(function () {
  'use strict';

  var root = document.documentElement;
  var btn = document.querySelector('[data-case-theme]');
  if (!btn) return;

  var meta = document.querySelector('meta[name="theme-color"]');

  var spreading = false;
  var activeTransition = null;
  var activeAnim = null;

  function paint(theme) {
    root.dataset.theme = theme;
    root.style.colorScheme = theme;
    if (meta) meta.setAttribute('content', theme === 'light' ? '#f6f1e7' : '#101114');
    btn.setAttribute('aria-label', theme === 'light' ? 'Switch to dark theme' : 'Switch to light theme');
  }

  function fade(next) {
    root.classList.add('is-theming');
    paint(next);
    window.setTimeout(function () { root.classList.remove('is-theming'); }, 380);
  }

  function stopRipple() {
    var t = activeTransition;
    var a = activeAnim;
    activeTransition = null;
    activeAnim = null;
    try { if (a) a.cancel(); } catch (e) { /* already finished */ }
    try { if (t && typeof t.skipTransition === 'function') t.skipTransition(); } catch (e) { /* already finished */ }
    spreading = false;
    root.classList.remove('is-theme-spread');
    root.style.removeProperty('--theme-origin-x');
    root.style.removeProperty('--theme-origin-y');
  }

  function spread(next) {
    var rect = btn.getBoundingClientRect();
    var x = Math.min(Math.max(rect.left + rect.width / 2, 0), window.innerWidth);
    var y = Math.min(Math.max(rect.top + rect.height / 2, 0), window.innerHeight);

    // Provisional ratios only seed the 0% hold; the real ones are measured from
    // the snapshot box once the transition is ready.
    root.style.setProperty('--theme-origin-x', (x / window.innerWidth) * 100 + '%');
    root.style.setProperty('--theme-origin-y', (y / window.innerHeight) * 100 + '%');
    root.classList.add('is-theme-spread');
    spreading = true;

    var transition;
    var finished = false;
    var safety = 0;

    function cleanup(cancelAnim) {
      if (finished) return;
      finished = true;
      window.clearTimeout(safety);
      if (cancelAnim) {
        try { if (activeAnim) activeAnim.cancel(); } catch (e) { /* already finished */ }
      }
      if (activeTransition === transition) activeTransition = null;
      activeAnim = null;
      spreading = false;
      root.classList.remove('is-theme-spread');
      root.style.removeProperty('--theme-origin-x');
      root.style.removeProperty('--theme-origin-y');
    }

    // Hard failsafe: never leave the clip class behind.
    safety = window.setTimeout(function () { cleanup(true); }, 1200);

    try {
      transition = document.startViewTransition(function () { paint(next); });
    } catch (e) {
      cleanup(false);
      fade(next);
      return;
    }

    activeTransition = transition;

    transition.ready.then(function () {
      if (finished || activeTransition !== transition) return;

      /* The snapshot box is not always the viewport in CSS pixels: when the page
         overflows it is the scroll area. Divide by the box we really clip, or
         the circle opens toward the page corner instead of the toggle. */
      function boxPx(pseudo) {
        var style = getComputedStyle(document.documentElement, pseudo);
        function px(value) {
          var match = /^([\d.]+)px$/.exec(String(value || '').trim());
          return match ? parseFloat(match[1]) : 0;
        }
        return { w: px(style.width), h: px(style.height) };
      }
      var groupBox = boxPx('::view-transition-group(root)');
      var newBox = boxPx('::view-transition-new(root)');
      var boxW = groupBox.w || newBox.w || window.innerWidth;
      var boxH = groupBox.h || newBox.h || window.innerHeight;

      var atX = (x / boxW) * 100;
      var atY = (y / boxH) * 100;
      root.style.setProperty('--theme-origin-x', atX + '%');
      root.style.setProperty('--theme-origin-y', atY + '%');

      // Radius that just covers the farthest corner.
      var reach = Math.hypot(Math.max(x, boxW - x), Math.max(y, boxH - y));
      var radius = Math.min(
        (reach * Math.SQRT2 / Math.hypot(boxW, boxH)) * 100 * 1.02,
        220
      );

      var anim = document.documentElement.animate(
        {
          clipPath: [
            'circle(0% at ' + atX + '% ' + atY + '%)',
            'circle(' + radius + '% at ' + atX + '% ' + atY + '%)',
          ],
        },
        {
          duration: 560,
          easing: 'cubic-bezier(0.25, 0.5, 0.75, 1)',
          pseudoElement: '::view-transition-new(root)',
        }
      );
      activeAnim = anim;
      // The animation now owns the clip; drop the 0% hold so the end state stays
      // fully revealed instead of snapping back for a frame.
      root.classList.remove('is-theme-spread');
    }).catch(function () {
      try {
        if (activeTransition && typeof activeTransition.skipTransition === 'function') {
          activeTransition.skipTransition();
        }
      } catch (e) { /* already finished */ }
      cleanup(false);
    });

    transition.finished.then(
      function () { cleanup(false); },
      function () { cleanup(true); }
    );
  }

  paint(root.dataset.theme === 'dark' ? 'dark' : 'light');
  // Safety net: never carry a stuck spread state across loads.
  root.classList.remove('is-theme-spread');
  root.style.removeProperty('--theme-origin-x');
  root.style.removeProperty('--theme-origin-y');

  btn.addEventListener('click', function () {
    var next = root.dataset.theme === 'dark' ? 'light' : 'dark';
    try { localStorage.setItem('vu-v6-theme', next); } catch (e) { /* storage blocked */ }

    var reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    var canSpread = !reduce && typeof document.startViewTransition === 'function';

    // If a ripple is already running, finish it instantly and apply the new
    // theme without starting another view transition.
    if (spreading) {
      stopRipple();
      paint(next);
      return;
    }
    if (!canSpread) {
      if (reduce) paint(next);
      else fade(next);
      return;
    }
    spread(next);
  });
})();
