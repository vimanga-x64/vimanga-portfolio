# Ask AI Vimanga — chat backend

The chat widget is grounded in a small knowledge base (`api/chat.mjs`) and answers
with a free-tier Groq model. No training and no vector database: the knowledge
base is ~400 words, so it is sent with every request as the system prompt.

- **Model:** `openai/gpt-oss-120b` (Groq free tier: no credit card, 30 req/min,
  daily cap). Change `GROQ_MODEL` to try another model.
- **Hosting:** `cloudflare/worker.mjs` — Cloudflare Workers free plan,
  100,000 requests/day, no cold starts.
- **Fallback:** if the endpoint is missing, rate-limited, or offline, the widget
  instantly answers with the built-in keyword replies in `js/portfolio-v6.js`.
  The key never reaches the browser.

## Local preview

```bash
cp .env.example .env      # then paste your Groq key
npm run dev               # http://127.0.0.1:4173
```

The server prints whether a key was found. Without a key the endpoint returns
`503` and the widget uses the keyword fallback — useful for UI work. To force
that path without a key:

```bash
CHAT_MOCK=1 npm run dev
```

## Deploy the endpoint (free)

1. Create a free Cloudflare account, then in the repo root:

   ```bash
   npx wrangler login
   npx wrangler secret put GROQ_API_KEY     # paste the key when prompted
   npx wrangler deploy
   ```

2. Copy the printed URL (`https://vimanga-chat.<account>.workers.dev`).

3. Put it in the meta tag on `index.html`, `about.html`, `ai.html`, `etutor.html`:

   ```html
   <meta name="vimanga-chat-api" content="https://vimanga-chat.<account>.workers.dev">
   ```

   Leave it empty to use the keyword fallback on the public site (local previews
   still try the same-origin `/api/chat`).

4. Commit and push. GitHub Pages keeps serving the static site; the Worker only
   handles `POST /api/chat`.

## CORS

The Worker allows `https://vimanga-x64.github.io`, `http://127.0.0.1:4173`,
`http://localhost:4173`, plus anything in the `ALLOWED_ORIGINS` var
(comma-separated). Add a custom domain there if you use one.

## Limits and safety

- History is clamped to 10 turns and 1,200 characters per message.
- Replies are capped at 320 tokens with a strict system prompt: portfolio facts
  only, no invented metrics, 1–3 sentences.
- The Worker applies a best-effort 30 requests / 10 minutes / IP limit. For
  stronger protection add a Cloudflare Rate Limiting rule on the route.
- Prompts are processed by Groq's API; the free tier may log them. Do not send
  anything private through the widget.

## Editing the bot's knowledge

Edit `KNOWLEDGE` in `api/chat.mjs` (thesis numbers, roles, projects, stack,
contact). Keep it factual and short — it is sent on every request. Redeploy the
Worker (`npx wrangler deploy`) after changing it.
