/*
 * Page transitions — a coloured curtain that wipes up over the page when an
 * internal link is followed, and wipes away again on the next page.
 *
 * Load it synchronously in <head> so the curtain can already be covering the
 * screen when the next page starts to paint (no flash of un-curtained content).
 */
(function () {
  'use strict';

  var KEY = 'v5-pt';
  var MAX_AGE = 6000; // a stale flag (e.g. left by a page without this script) is ignored
  var root = document.documentElement;
  var reduce = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  // The live portfolio and Version 05 share these case studies.
  if (/\/(?:fittrack|weatherwise)\.html$/.test(location.pathname)) {
    var archived = new URLSearchParams(location.search).get('edition') === 'v5';
    document.addEventListener('DOMContentLoaded', function () {
      document.querySelectorAll('a[href="index.html#work"], a[href="index.html#contact"]').forEach(function (link) {
        if (archived) link.setAttribute('href', 'v5.html' + link.hash);
        else link.setAttribute('data-no-transition', '');
      });
    });
  }

  var arriving = false;
  try {
    var stamp = Number(sessionStorage.getItem(KEY));
    sessionStorage.removeItem(KEY);
    arriving = !!stamp && Date.now() - stamp < MAX_AGE && !reduce;
  } catch (e) { /* storage blocked: transitions simply degrade to normal navigation */ }

  var style = document.createElement('style');
  style.textContent =
    '.pt{position:fixed;inset:0;z-index:2147483000;pointer-events:none;visibility:hidden;' +
    'background:var(--pt-bg,#5a46ff);transform:translate3d(0,100%,0);display:grid;place-items:center;' +
    'color:#fff;font:800 clamp(28px,4vw,52px)/1 Inter,system-ui,sans-serif;letter-spacing:-.06em}' +
    '.pt::before,.pt::after{content:"";position:absolute;left:0;right:0;height:14vh;background:inherit;' +
    'transition:border-radius .7s cubic-bezier(.76,0,.24,1)}' +
    '.pt::before{bottom:100%;border-radius:50% 50% 0 0/100% 100% 0 0}' +
    '.pt::after{top:100%;border-radius:0 0 50% 50%/0 0 100% 100%}' +
    '.pt span{opacity:0;transform:translateY(12px);transition:opacity .35s ease .2s,transform .5s ease .2s}' +
    '.pt.is-in,.pt.is-cover,.pt.is-out{visibility:visible}' +
    '.pt.is-in{pointer-events:auto;transform:none;transition:transform .7s cubic-bezier(.76,0,.24,1)}' +
    '.pt.is-in span,.pt.is-cover span{opacity:1;transform:none}' +
    '.pt.is-cover{transform:none;transition:none}' +
    '.pt.is-out{transform:translate3d(0,-100%,0);transition:transform .8s cubic-bezier(.76,0,.24,1)}' +
    '.pt.is-in::before,.pt.is-cover::before,.pt.is-out::after{border-radius:0}';
  document.head.appendChild(style);

  var panel = document.createElement('div');
  panel.className = 'pt';
  panel.setAttribute('aria-hidden', 'true');
  panel.innerHTML = '<span>vimanga.</span>';
  root.appendChild(panel);

  if (arriving) {
    root.classList.add('pt-arrive');
    window.__ptArrive = true;
    panel.classList.add('is-cover');

    var reveal = function () {
      // two frames so the incoming page has laid out before the curtain lifts
      requestAnimationFrame(function () {
        requestAnimationFrame(function () {
          panel.classList.remove('is-cover');
          panel.classList.add('is-out');
          window.setTimeout(function () {
            panel.className = 'pt';
            root.classList.remove('pt-arrive');
            window.__ptArrive = false;
            window.dispatchEvent(new Event('pt:done'));
          }, 850);
        });
      });
    };

    if (document.readyState === 'complete') window.setTimeout(reveal, 120);
    else window.addEventListener('load', function () { window.setTimeout(reveal, 120); }, { once: true });
    // never leave the user stuck behind the curtain
    window.setTimeout(function () { if (panel.classList.contains('is-cover')) reveal(); }, 3500);
  }

  function shouldHandle(a, e) {
    if (reduce || e.defaultPrevented || e.button !== 0) return false;
    if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return false;
    if (a.target && a.target !== '_self') return false;
    if (a.hasAttribute('download') || a.hasAttribute('data-no-transition')) return false;
    var url;
    try { url = new URL(a.href, location.href); } catch (err) { return false; }
    if (url.origin !== location.origin) return false;
    if (/\.(pdf|zip|glb|png|jpe?g|webp|svg)$/i.test(url.pathname)) return false;
    // in-page anchors scroll normally
    if (url.pathname === location.pathname && url.search === location.search) return false;
    return url;
  }

  document.addEventListener('click', function (e) {
    var a = e.target.closest && e.target.closest('a[href]');
    if (!a) return;
    var url = shouldHandle(a, e);
    if (!url) return;
    e.preventDefault();
    try { sessionStorage.setItem(KEY, String(Date.now())); } catch (err) { /* ignore */ }
    panel.className = 'pt is-in';
    window.dispatchEvent(new Event('pt:leave'));
    window.setTimeout(function () { location.href = url.href; }, 720);
  });

  // coming back via the browser's back button should never show a stuck curtain
  window.addEventListener('pageshow', function (e) {
    if (e.persisted) {
      panel.className = 'pt';
      root.classList.remove('pt-arrive');
    }
  });
})();
