/* ==========================================================================
   Cloudflare Worker entry point for the "Ask AI Vimanga" endpoint and the
   private visit counter's location lookup.
   Free plan: 100,000 requests/day, no cold starts, no credit card.

   Deploy:
     npx wrangler login
     npx wrangler secret put GROQ_API_KEY
     npx wrangler deploy

   Then put the printed https://<name>.<account>.workers.dev URL into the
   <meta name="vimanga-chat-api" content="..."> tag on the site pages.
   ========================================================================== */

import { chatReply } from '../api/chat.mjs';

const DEFAULT_ALLOWED = [
  'https://vimanga-x64.github.io',
  'http://127.0.0.1:4173',
  'http://localhost:4173',
];

const WINDOW_MS = 10 * 60 * 1000;
const MAX_PER_WINDOW = 30;
const hits = new Map();

function rateLimited(ip) {
  const now = Date.now();
  const bucket = hits.get(ip);
  if (!bucket || now - bucket.start > WINDOW_MS) {
    hits.set(ip, { start: now, count: 1 });
    if (hits.size > 5000) hits.clear();
    return false;
  }
  bucket.count += 1;
  return bucket.count > MAX_PER_WINDOW;
}

function allowedOrigin(request, env) {
  const origin = request.headers.get('origin');
  if (!origin) return null;
  const extra = String(env.ALLOWED_ORIGINS || '')
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);
  return [...DEFAULT_ALLOWED, ...extra].includes(origin) ? origin : null;
}

function corsHeaders(origin) {
  const headers = {
    'cache-control': 'no-store',
    vary: 'Origin',
  };
  if (origin) {
    headers['access-control-allow-origin'] = origin;
    headers['access-control-allow-methods'] = 'GET, POST, OPTIONS';
    headers['access-control-allow-headers'] = 'content-type';
    headers['access-control-max-age'] = '86400';
  }
  return headers;
}

function json(body, status, origin) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'content-type': 'application/json; charset=utf-8', ...corsHeaders(origin) },
  });
}

export default {
  async fetch(request, env) {
    const origin = allowedOrigin(request, env);
    const url = new URL(request.url);

    if (request.method === 'OPTIONS') {
      return new Response(null, { status: origin ? 204 : 403, headers: corsHeaders(origin) });
    }

    // Coarse location for the private visit counter. Cloudflare provides the
    // country and city from the request; this route does not store the IP.
    if (url.pathname === '/api/geo') {
      if (request.method !== 'GET') {
        return json({ error: 'method_not_allowed' }, 405, origin);
      }
      if (!origin) {
        return json({ error: 'origin_not_allowed' }, 403, null);
      }
      const cf = request.cf || {};
      return json({
        country: cf.country || '',
        city: cf.city || '',
        region: cf.region || '',
      }, 200, origin);
    }

    if (url.pathname !== '/' && url.pathname !== '/api/chat') {
      return json({ error: 'not_found' }, 404, origin);
    }
    if (request.method !== 'POST') {
      return json({ error: 'method_not_allowed' }, 405, origin);
    }
    if (!origin) {
      return json({ error: 'origin_not_allowed' }, 403, null);
    }

    const ip = request.headers.get('cf-connecting-ip') || 'unknown';
    if (rateLimited(ip)) {
      return json({ error: 'rate_limited' }, 429, origin);
    }

    let payload;
    try {
      payload = await request.json();
    } catch {
      return json({ error: 'invalid_json' }, 400, origin);
    }

    const result = await chatReply({ history: payload?.history, env });
    return json(result.json, result.status, origin);
  },
};
