# Private console

A small private area for the portfolio. It has real sign-in, notes, job
applications, draft case studies, expiring client preview links, and a
cookie-free visit counter.

There is no server to run. The console is a static page on GitHub Pages, and
Firebase handles the login and the data.

Open it at `/console/`. The demo needs no account: `/console/?demo=1`.

## One-time setup (about 10 minutes)

### 1. Use your Firebase project

Open <https://console.firebase.google.com/> and choose your project. The free
Spark plan is enough. No card is needed.

### 2. Turn on email sign-in

1. Open **Authentication → Sign-in method**.
2. Enable **Email/Password**.
3. Open **Authentication → Settings → Authorized domains** and add
   `vimanga-x64.github.io`. (`localhost` is already allowed for local tests.)

### 3. Add your user

1. Open **Authentication → Users → Add user**.
2. Use your email and a strong password.
3. Copy the user's **UID**. You need it in step 5.

### 4. Publish the Firestore rules

1. Open `console/firestore.rules`.
2. Replace `OWNER_UID` with your UID from step 3.
3. Open **Firestore Database → Rules**, paste the file, and press **Publish**.

The rules do the important work:

- only your UID can read or write notes, applications and drafts
- anyone may add a page view, but only you may read the log
- a preview link stops working after its expiry date

If you use the Firebase CLI, the included `firebase.json` deploys the same file:

```sh
npx firebase-tools use --add
npx firebase-tools deploy --only firestore:rules
```

### 5. Add the public settings

1. Open **Project settings → General → Your apps** and choose the web app.
2. Copy the `firebaseConfig` values.
3. Open `js/console-config.js` and fill in `FIREBASE_CONFIG` and
   `CONSOLE_OWNER_UID`.
4. Hard-reload `/console/` (Ctrl+Shift+R).

The Firebase web config is safe to publish. The security rules protect the
data. Do not put a service account key in this project.

### 6. Test

1. Open `http://127.0.0.1:5199/console/` (run `npm run dev` first).
2. Sign in with the user from step 3.
3. To test the counter, open the deployed site in a private window. Wait about
   2 seconds. Refresh the console. Local pages are not counted by design.

## What the visit counter records

- The page path, for example `/about.html`
- The referring host, for example `google.com` (no full URL)
- A coarse device type (desktop, mobile, tablet) and browser family (no full user-agent string)
- An approximate country and city from Cloudflare (no IP stored)
- A random session ID in `sessionStorage` (no cookie)
- The time
- The approximate time on page, sent when the page is hidden

Each page counts once per browser session. Local development is not counted.
The public pages send the visit with the Firestore REST API, so they do not load
the full Firebase SDK. To stop counting, remove
`<script type="module" src="js/page-views.js?v=3">` from the public pages.

The rules accept a visit only with a short path, a session ID, a timestamp
that is not in the future, and short optional labels. A page view and its time
on page are two small documents. The public API key can add them; it cannot read
them.

## Visit details

Open **Visits** in the console to see:

- Live sessions in the last 5 minutes
- The average time on page
- The latest 12 visits, with page, source, device, browser and location
- Top sources, devices, countries, cities and browsers for 30 days
- Average time per page

The live count refreshes every 60 seconds while the Visits tab is open. The
other numbers refresh when you press **Refresh**.

Country and city need the Cloudflare Worker. It reads Cloudflare's request
headers and returns the country and city. The page stores no IP. Deploy the
worker once after changing its code:

```sh
npx wrangler deploy
```

The worker already serves the AI chat. The new route is `/api/geo` and needs no
new secret. The city is approximate; it is the location of the nearby Cloudflare
edge, not a street address. If the route is not deployed, visits still count and
the location shows as Unknown.

## Client preview links

1. Save a draft.
2. Choose **Preview** on the draft.
3. Pick an expiry (7 to 90 days).
4. Copy the link and send it to the client.

The preview is a snapshot of the draft at that moment. Later edits do not change
it. The link is the secret: it has a long random ID, and the Firestore rules
refuse it after the expiry date. You can revoke it at any time.

There is no password on preview links in this version. Firestore rules cannot
check a password safely; that needs a server function. Use the expiry date and
send the link in a private message.

## Security notes

- The owner UID is checked in the rules and in the console. A stranger who
  creates an account sees an empty, blocked page.
- New accounts cannot read your notes, applications, drafts or visits.
- Preview links are readable by anyone who has the link until they expire.
- Country and city are coarse labels from Cloudflare. The site stores no IP.
  Device and browser are short labels, not the full user-agent string.
- The public visit log accepts anonymous writes. A bot could add fake views or
  durations and use the daily write quota. It cannot read or change your data.
- The console pages use `noindex`.
- Password reset is handled by Firebase. The email comes from your Firebase
  project.
- If you restrict the web API key to HTTP referrers, add
  `vimanga-x64.github.io/*` and `localhost/*`, or the visit counter will fail.

## What this first version does not do

- It does not edit the public biography, projects or images. Those are static
  files. Moving them into Firestore is a later step.
- It has no file uploads. Add Firebase Storage when you need images.
- It does not include the private AI demos. Those need an API key and a small
  server function.

## Free tier

The Spark plan is enough for a personal portfolio. Firestore allows 20,000
document writes and 50,000 reads per day. A page visit is up to two writes:
the page view and its time on page. The console reads the last 30 days when you
open it.
