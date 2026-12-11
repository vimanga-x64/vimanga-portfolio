// Cookie-free page counter for the private console.
// It writes one Firestore document per page per session. Local development is
// not counted.
import { FIREBASE_CONFIG, GEO_ENDPOINT } from './console-config.js?v=3';

const LOCAL_HOSTS = new Set(['localhost', '127.0.0.1', '::1', '[::1]']);
const startedAt = Date.now();
let pageContext = null;
let durationSent = false;

function clean(value, maxLength) {
  const text = String(value ?? '').replace(/\s+/g, ' ').trim();
  return text.slice(0, maxLength);
}

function sessionId() {
  const key = 'vu-visit-session';
  try {
    const saved = sessionStorage.getItem(key);
    if (saved) return saved;
    const next = (crypto.randomUUID && crypto.randomUUID()) || `${Date.now()}-${Math.random().toString(36).slice(2)}`;
    sessionStorage.setItem(key, next);
    return next;
  } catch (_) {
    return `${Date.now()}-${Math.random().toString(36).slice(2)}`;
  }
}

function deviceType() {
  const ua = navigator.userAgent;
  if (/iPad|Tablet|PlayBook|Silk/i.test(ua) || (/Android/i.test(ua) && !/Mobile/i.test(ua))) return 'Tablet';
  if (/Mobi|iPhone|iPod|Android/i.test(ua)) return 'Mobile';
  return 'Desktop';
}

function browserName() {
  const ua = navigator.userAgent;
  if (/EdgiOS|Edg\//i.test(ua)) return 'Edge';
  if (/OPR\/|Opera/i.test(ua)) return 'Opera';
  if (/FxiOS|Firefox\//i.test(ua)) return 'Firefox';
  if (/CriOS|Chrome\//i.test(ua) && !/Chromium/i.test(ua)) return 'Chrome';
  if (/Safari\//i.test(ua)) return 'Safari';
  return 'Other';
}

// Ask the existing Cloudflare Worker for the caller's coarse location. The
// worker reads the request's Cloudflare headers; this page stores only the
// country and city names, never the IP.
async function locate() {
  if (!GEO_ENDPOINT) return {};
  const controller = new AbortController();
  const timer = window.setTimeout(() => controller.abort(), 700);
  try {
    const response = await fetch(GEO_ENDPOINT, {
      signal: controller.signal,
      headers: { accept: 'application/json' },
    });
    if (!response.ok) return {};
    const data = await response.json();
    return { country: clean(data.country, 80), city: clean(data.city, 80) };
  } catch (_) {
    return {};
  } finally {
    window.clearTimeout(timer);
  }
}

function sendDuration() {
  if (!pageContext || durationSent) return;
  durationSent = true;

  const seconds = Math.round((Date.now() - startedAt) / 1000);
  if (seconds < 2) return;

  const { projectId, apiKey } = FIREBASE_CONFIG;
  if (!projectId || !apiKey) return;

  const fields = {
    path: { stringValue: pageContext.path },
    sessionId: { stringValue: pageContext.session },
    duration: { integerValue: String(Math.min(seconds, 1800)) },
    // A few seconds in the past so a small clock difference cannot fail the rules.
    createdAt: { timestampValue: new Date(Date.now() - 5000).toISOString() },
  };

  fetch(`https://firestore.googleapis.com/v1/projects/${encodeURIComponent(projectId)}/databases/(default)/documents/pageDurations?key=${encodeURIComponent(apiKey)}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ fields }),
    keepalive: true,
  }).catch(() => {});
}

async function track() {
  const { projectId, apiKey } = FIREBASE_CONFIG;
  if (!projectId || !apiKey) return;
  if (LOCAL_HOSTS.has(location.hostname)) return;
  if (navigator.webdriver) return;
  if (document.visibilityState === 'prerender') return;

  const path = location.pathname.slice(0, 200);
  if (!path) return;

  const seenKey = `vu-pv:${path}`;
  try {
    if (sessionStorage.getItem(seenKey)) return;
    sessionStorage.setItem(seenKey, '1');
  } catch (_) {}

  const session = sessionId();
  pageContext = { path, session };

  let referrer = '';
  try {
    if (document.referrer) {
      const url = new URL(document.referrer);
      if (url.hostname !== location.hostname) referrer = url.hostname.slice(0, 300);
    }
  } catch (_) {}

  const place = await locate();
  const fields = {
    path: { stringValue: path },
    sessionId: { stringValue: session },
    device: { stringValue: deviceType() },
    browser: { stringValue: browserName() },
    // A few seconds in the past so a small clock difference cannot fail the rules.
    createdAt: { timestampValue: new Date(Date.now() - 5000).toISOString() },
  };
  if (referrer) fields.referrer = { stringValue: referrer };
  if (place.country) fields.country = { stringValue: place.country };
  if (place.city) fields.city = { stringValue: place.city };

  fetch(`https://firestore.googleapis.com/v1/projects/${encodeURIComponent(projectId)}/databases/(default)/documents/pageViews?key=${encodeURIComponent(apiKey)}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ fields }),
    keepalive: true,
  }).catch(() => {});
}

// Send the time spent on the page when it is hidden or closed. The value is
// approximate; background tabs stop at the moment they are hidden.
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'hidden') sendDuration();
});
window.addEventListener('pagehide', sendDuration);

// Wait for the page to settle so the counter never competes with the hero.
if (document.readyState === 'complete') {
  window.setTimeout(track, 1200);
} else {
  window.addEventListener('load', () => window.setTimeout(track, 1200), { once: true });
}
