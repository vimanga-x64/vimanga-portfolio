# Ask AI Vimanga - chat backend

The chat widget is grounded in a compact knowledge base (`api/chat.mjs`) and
answers with a free-tier Groq model. Nothing is fine-tuned and there is no
vector database: the knowledge base is a few hundred words, and a lightweight
section selector sends only the parts that match the question.

- **Model:** `openai/gpt-oss-120b` (Groq free tier: no credit card, request and
  token-per-minute caps). Change `GROQ_MODEL` to try another model.
- **Retrieval:** `selectKnowledge()` scores the question against the knowledge
  headings and sends 2-5 relevant sections instead of the whole file. This keeps
  prompts around 1-3 KB and leaves room under the free tier's tokens-per-minute
  limit, so fewer answers fall back to the keyword replies.
- **Curated answers:** `QUICK_ANSWERS` handles the high-risk recruiter questions
  first (salary, authorization, start date, GPA, references, weakness, company fit,
  teamwork, behavioral examples, intro, why-hire, the IT-to-software switch, the
  missing full-time software title, the thesis in plain words, the five-year plan,
  why the search is happening now, and questions to ask the team). These return
  without a model call, so they cannot invent a number or a company value. The
  model answers everything else from the retrieved sections.
- **Hosting:** `cloudflare/worker.mjs` - Cloudflare Workers free plan,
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
`503` for model-only questions (curated recruiter answers still work) and the
widget uses the keyword fallback - useful for UI work. To force that path
without a key:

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

- History is clamped to 8 turns and 900 characters per message.
- Replies are capped at 360 tokens with a strict system prompt: portfolio facts
  only, exact job titles, no invented metrics or company values, 2-4 sentences.
- Salary, work authorization, relocation, start date, references, and GPA are
  answered from the "Recruiter quick answers" section - never guessed.
- The Worker applies a best-effort 30 requests / 10 minutes / IP limit. For
  stronger protection add a Cloudflare Rate Limiting rule on the route.
- Prompts are processed by Groq's API; the free tier may log them. Do not send
  anything private through the widget.

## Editing the bot's knowledge

Edit `KNOWLEDGE` in `api/chat.mjs` (thesis numbers, roles, projects, stack,
contact, recruiter Q&A, behavioral evidence). Keep it factual and keep job titles
exact - the full base is only sent for reference; `SECTION_RULES` decides which
sections go into a real request. Add or adjust a rule when you add a new heading.
`QUICK_ANSWERS` holds the curated recruiter replies; put subjective answers there
only after you have decided what to say (for example, your real weakness).

After changing the knowledge or rules:

```bash
npx wrangler deploy
```

## Why not train a model?

For one person's portfolio, fine-tuning is unnecessary and harder to keep
accurate. The base model already writes well; the missing ingredient is facts.
Grounding it in a small, current knowledge base gives better answers, instant
updates, and no training cost. Fine-tuning would also bake in old metrics and
make every resume edit a new training run. If the base later grows to hundreds
of pages, add embeddings/retrieval; a resume-sized base does not need it.
