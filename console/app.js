import { FIREBASE_CONFIG, CONSOLE_OWNER_UID, FIREBASE_BASE } from '../js/console-config.js?v=3';

/* --------------------------------------------------------------------------
   Helpers
   -------------------------------------------------------------------------- */

const $ = (selector, root = document) => root.querySelector(selector);
const $$ = (selector, root = document) => [...root.querySelectorAll(selector)];

const esc = (value = '') => String(value).replace(/[&<>"']/g, (char) => ({
  '&': '&amp;',
  '<': '&lt;',
  '>': '&gt;',
  '"': '&quot;',
  "'": '&#39;',
}[char]));

const truncate = (value = '', length = 160) => {
  const text = String(value).replace(/\s+/g, ' ').trim();
  return text.length > length ? `${text.slice(0, length - 1)}…` : text;
};

const safeUrl = (value = '') => (/^https?:\/\//i.test(value) ? value : '');

const todayISO = () => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};

const fmtDate = (iso) => new Date(iso).toLocaleDateString(undefined, { month: 'short', day: 'numeric' });

const fmtDay = (value) => {
  const [year, month, day] = String(value).split('-').map(Number);
  if (!year || !month || !day) return String(value || '');
  return new Date(year, month - 1, day).toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
};

const fmtDateTime = (iso) => new Date(iso).toLocaleString(undefined, {
  month: 'short', day: 'numeric', year: 'numeric', hour: 'numeric', minute: '2-digit',
});

const toIso = (value) => {
  if (value?.toDate) return value.toDate().toISOString();
  if (value) {
    const date = new Date(value);
    if (!Number.isNaN(date.getTime())) return date.toISOString();
  }
  return new Date().toISOString();
};

const statusLabel = (value) => value.charAt(0).toUpperCase() + value.slice(1);
const previewUrl = (token) => new URL(`preview.html?token=${encodeURIComponent(token)}`, location.href).href;

const fmtDuration = (seconds) => {
  const total = Math.round(Number(seconds));
  if (!Number.isFinite(total) || total <= 0) return '—';
  const minutes = Math.floor(total / 60);
  const rest = total % 60;
  if (minutes && rest) return `${minutes}m ${rest}s`;
  if (minutes) return `${minutes}m`;
  return `${rest}s`;
};

const groupTop = (items, label, limit = 5) => {
  const counts = new Map();
  items.forEach((item) => {
    const key = label(item);
    counts.set(key, (counts.get(key) || 0) + 1);
  });
  return [...counts.entries()].sort((a, b) => b[1] - a[1]).slice(0, limit);
};

const COPY = {
  emptyNote: 'No notes yet. Write one on the left.',
  emptyApp: 'No applications yet. Add one on the left.',
  emptyDraft: 'No drafts yet. Start one on the left.',
  emptyPreview: 'No preview links yet. Create one from a draft.',
};

/* --------------------------------------------------------------------------
   State and elements
   -------------------------------------------------------------------------- */

const state = {
  auth: null,
  authApi: null,
  db: null,
  fs: null,
  user: null,
  demo: false,
  store: null,
  notes: [],
  applications: [],
  drafts: [],
  previews: [],
  views: [],
  durations: [],
  liveViews: null,
  tab: 'overview',
  confirmAction: null,
  previewDraft: null,
};

let liveTimer = null;

const els = {
  authForm: $('[data-auth-form]'),
  authNote: $('[data-auth-note]'),
  authLabel: $('[data-auth-label]'),
  noteForm: $('[data-note-form]'),
  noteList: $('[data-note-list]'),
  appForm: $('[data-app-form]'),
  appList: $('[data-app-list]'),
  draftForm: $('[data-draft-form]'),
  draftList: $('[data-draft-list]'),
  previewList: $('[data-preview-list]'),
  chart: $('[data-chart]'),
  previewDialog: $('[data-preview-dialog]'),
  confirmDialog: $('[data-confirm-dialog]'),
  toast: $('[data-toast]'),
};

/* --------------------------------------------------------------------------
   Init
   -------------------------------------------------------------------------- */

async function init() {
  bindChrome();
  els.appForm.elements.applied_on.value = todayISO();

  const params = new URLSearchParams(location.search);
  state.demo = params.has('demo');

  if (state.demo) {
    startDemo();
    return;
  }

  if (!isConfigured()) {
    showView('setup');
    return;
  }

  try {
    const [appModule, authModule, firestoreModule] = await Promise.all([
      import(`${FIREBASE_BASE}/firebase-app.js`),
      import(`${FIREBASE_BASE}/firebase-auth.js`),
      import(`${FIREBASE_BASE}/firebase-firestore.js`),
    ]);

    const app = appModule.initializeApp(FIREBASE_CONFIG);
    state.authApi = authModule;
    state.auth = authModule.getAuth(app);
    state.db = firestoreModule.getFirestore(app);
    state.fs = firestoreModule;
    state.store = realStore;

    authModule.onAuthStateChanged(state.auth, handleAuthState);
  } catch (error) {
    console.error(error);
    showFatal('Could not open the console. Reload the page and try again.');
  }
}

function isConfigured() {
  return Boolean(
    FIREBASE_CONFIG.apiKey
    && FIREBASE_CONFIG.authDomain
    && FIREBASE_CONFIG.projectId
    && FIREBASE_CONFIG.appId
    && CONSOLE_OWNER_UID,
  );
}

function handleAuthState(user) {
  if (!user) {
    state.user = null;
    state.liveViews = null;
    stopLiveTimer();
    showView('auth');
    return;
  }

  if (user.uid !== CONSOLE_OWNER_UID) {
    state.user = null;
    state.liveViews = null;
    stopLiveTimer();
    state.authApi.signOut(state.auth);
    showView('auth');
    setNote(els.authNote, 'This account is not allowed to open the console.', 'error');
    return;
  }

  if (state.user?.id === user.uid) return;
  enterApp(user);
}

async function enterApp(user) {
  state.user = { id: user.uid, email: user.email || 'Signed in' };
  $('[data-user-email]').textContent = state.user.email;
  showView('app');
  await loadData();
}

function showView(name) {
  $$('[data-view]').forEach((view) => {
    view.hidden = view.dataset.view !== name;
  });
  if (name === 'app') {
    window.scrollTo({ top: 0, behavior: 'instant' });
  }
  const target = $(`[data-view="${name}"] h1`);
  if (target) {
    target.setAttribute('tabindex', '-1');
    target.focus({ preventScroll: true });
  }
}

function showFatal(message) {
  const main = $('.main');
  main.innerHTML = `
    <section class="gate">
      <div class="card card--auth">
        <p class="eyebrow">CONSOLE</p>
        <h1>Could not open the console.</h1>
        <p class="lede">${esc(message)}</p>
        <a class="btn" href="./">Reload <span aria-hidden="true">↻</span></a>
        <a class="back-link" href="../">← Back to the portfolio</a>
      </div>
    </section>`;
}

/* --------------------------------------------------------------------------
   Auth
   -------------------------------------------------------------------------- */

function setNote(element, message, kind = '') {
  if (!element) return;
  element.textContent = message;
  element.hidden = !message;
  element.dataset.state = kind;
}

function setBusy(form, busy, label, text) {
  const submit = form.querySelector('button[type="submit"]');
  if (submit) submit.disabled = busy;
  if (label) label.textContent = text;
}

function authMessage(error) {
  const code = error?.code || '';
  if (['auth/invalid-credential', 'auth/wrong-password', 'auth/user-not-found'].includes(code)) {
    return 'Email or password is not correct.';
  }
  if (code === 'auth/too-many-requests') return 'Too many attempts. Wait a minute, then try again.';
  if (code === 'auth/network-request-failed') return 'Could not reach the server. Check your connection.';
  if (code === 'auth/invalid-email') return 'That email address does not look right.';
  if (code === 'auth/user-disabled') return 'This account is disabled.';
  return error?.message || 'Could not sign in. Check your details and try again.';
}

function bindThemeToggle(button) {
  const root = document.documentElement;
  if (!button) return;

  let spreading = false;
  let activeTransition = null;
  let activeAnim = null;

  const applyTheme = (next) => {
    root.dataset.theme = next;
    root.style.colorScheme = next;
    button.setAttribute('aria-label', next === 'light' ? 'Switch to dark theme' : 'Switch to light theme');
    try { localStorage.setItem('vu-theme', next); } catch (_) {}
  };

  const stop = () => {
    const transition = activeTransition;
    const anim = activeAnim;
    activeTransition = null;
    activeAnim = null;
    try { if (anim) anim.cancel(); } catch (_) {}
    try { if (transition && typeof transition.skipTransition === 'function') transition.skipTransition(); } catch (_) {}
    spreading = false;
    root.classList.remove('is-theme-spread');
    root.style.removeProperty('--theme-origin-x');
    root.style.removeProperty('--theme-origin-y');
  };

  /* The new theme opens as a circle from the toggle. Only one view transition
     may exist at a time; a second click finishes the first one instantly. */
  const spread = (next) => {
    const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const canSpread = !reduce && typeof document.startViewTransition === 'function';

    if (spreading) {
      stop();
      applyTheme(next);
      return;
    }

    if (!canSpread) {
      if (!reduce) {
        root.classList.add('is-theming');
        window.setTimeout(() => root.classList.remove('is-theming'), 380);
      }
      applyTheme(next);
      return;
    }

    const rect = button.getBoundingClientRect();
    const x = Math.min(Math.max(rect.left + rect.width / 2, 0), window.innerWidth);
    const y = Math.min(Math.max(rect.top + rect.height / 2, 0), window.innerHeight);
    const xPct = (x / window.innerWidth) * 100;
    const yPct = (y / window.innerHeight) * 100;

    root.style.setProperty('--theme-origin-x', `${xPct}%`);
    root.style.setProperty('--theme-origin-y', `${yPct}%`);
    root.classList.add('is-theme-spread');
    spreading = true;

    let transition;
    let finished = false;
    let safety = 0;
    const cleanup = (options) => {
      if (finished) return;
      finished = true;
      window.clearTimeout(safety);
      if (!options || options.cancelAnim !== false) {
        try { if (activeAnim) activeAnim.cancel(); } catch (_) {}
      }
      if (activeTransition === transition) activeTransition = null;
      activeAnim = null;
      spreading = false;
      root.classList.remove('is-theme-spread');
      root.style.removeProperty('--theme-origin-x');
      root.style.removeProperty('--theme-origin-y');
    };
    safety = window.setTimeout(() => cleanup({ cancelAnim: true }), 1200);

    try {
      transition = document.startViewTransition(() => applyTheme(next));
    } catch (_) {
      cleanup();
      applyTheme(next);
      return;
    }

    activeTransition = transition;

    transition.ready.then(() => {
      if (finished || activeTransition !== transition) return;

      const boxPx = (pseudo) => {
        const style = getComputedStyle(document.documentElement, pseudo);
        const px = (value) => {
          const match = /^([\d.]+)px$/.exec(String(value || '').trim());
          return match ? parseFloat(match[1]) : 0;
        };
        return { w: px(style.width), h: px(style.height) };
      };
      const groupBox = boxPx('::view-transition-group(root)');
      const newBox = boxPx('::view-transition-new(root)');
      const boxW = groupBox.w || newBox.w || window.innerWidth;
      const boxH = groupBox.h || newBox.h || window.innerHeight;

      const atX = (x / boxW) * 100;
      const atY = (y / boxH) * 100;
      root.style.setProperty('--theme-origin-x', `${atX}%`);
      root.style.setProperty('--theme-origin-y', `${atY}%`);
      const reach = Math.hypot(
        Math.max(x, boxW - x),
        Math.max(y, boxH - y),
      );
      const radius = Math.min(
        (reach * Math.SQRT2 / Math.hypot(boxW, boxH)) * 100 * 1.02,
        220,
      );

      const anim = document.documentElement.animate(
        {
          clipPath: [
            `circle(0% at ${atX}% ${atY}%)`,
            `circle(${radius}% at ${atX}% ${atY}%)`,
          ],
        },
        {
          duration: 560,
          easing: 'cubic-bezier(0.25, 0.5, 0.75, 1)',
          pseudoElement: '::view-transition-new(root)',
        },
      );
      activeAnim = anim;
      root.classList.remove('is-theme-spread');
    }).catch(() => {
      try { if (activeTransition && typeof activeTransition.skipTransition === 'function') activeTransition.skipTransition(); } catch (_) {}
      cleanup();
    });

    transition.finished.then(
      () => cleanup({ cancelAnim: false }),
      () => cleanup({ cancelAnim: true }),
    );
  };

  applyTheme(root.dataset.theme === 'light' ? 'light' : 'dark');
  root.classList.remove('is-theme-spread');
  root.style.removeProperty('--theme-origin-x');
  root.style.removeProperty('--theme-origin-y');

  button.addEventListener('click', () => {
    spread(root.dataset.theme === 'light' ? 'dark' : 'light');
  });
}

function bindChrome() {
  bindThemeToggle($('[data-theme-toggle]'));

  // Sign in
  els.authForm.addEventListener('submit', async (event) => {
    event.preventDefault();
    if (!els.authForm.reportValidity()) return;

    const form = new FormData(els.authForm);
    const email = String(form.get('email') || '').trim();
    const password = String(form.get('password') || '');

    setNote(els.authNote, '');
    setBusy(els.authForm, true, els.authLabel, 'Signing in…');

    try {
      await state.authApi.signInWithEmailAndPassword(state.auth, email, password);
      els.authForm.reset();
    } catch (error) {
      setNote(els.authNote, authMessage(error), 'error');
    } finally {
      setBusy(els.authForm, false, els.authLabel, 'Sign in');
    }
  });

  // Forgot password. Firebase sends the email and hosts the reset page.
  $('[data-forgot]').addEventListener('click', async () => {
    const email = String(new FormData(els.authForm).get('email') || '').trim();
    if (!email) {
      setNote(els.authNote, 'Type your email first, then choose “Forgot your password?”.', 'error');
      els.authForm.elements.email.focus();
      return;
    }

    setNote(els.authNote, 'Sending…');
    try {
      await state.authApi.sendPasswordResetEmail(state.auth, email);
      setNote(els.authNote, 'If that email has an account, a reset link is on the way.', 'ok');
    } catch (error) {
      setNote(els.authNote, authMessage(error), 'error');
    }
  });

  // Sign out
  $('[data-signout]').addEventListener('click', async () => {
    stopLiveTimer();
    if (state.demo) {
      location.href = './';
      return;
    }
    await state.authApi.signOut(state.auth);
  });

  // Refresh
  $('[data-refresh]').addEventListener('click', () => loadData());

  // Tabs
  $$('.tab').forEach((tab) => {
    tab.addEventListener('click', () => switchTab(tab.dataset.tab));
  });
  $$('[data-go]').forEach((button) => {
    button.addEventListener('click', () => switchTab(button.dataset.go));
  });

  // Notes
  els.noteForm.addEventListener('submit', saveNote);
  $('[data-note-cancel]').addEventListener('click', resetNoteForm);
  els.noteList.addEventListener('click', (event) => {
    const edit = event.target.closest('[data-edit-note]');
    const remove = event.target.closest('[data-del-note]');
    if (edit) editNote(edit.dataset.editNote);
    if (remove) deleteNote(remove.dataset.delNote);
  });

  // Applications
  els.appForm.addEventListener('submit', saveApplication);
  $('[data-app-cancel]').addEventListener('click', resetAppForm);
  els.appList.addEventListener('click', (event) => {
    const edit = event.target.closest('[data-edit-app]');
    const remove = event.target.closest('[data-del-app]');
    if (edit) editApplication(edit.dataset.editApp);
    if (remove) deleteApplication(remove.dataset.delApp);
  });

  // Drafts
  els.draftForm.addEventListener('submit', saveDraft);
  $('[data-draft-cancel]').addEventListener('click', resetDraftForm);
  els.draftList.addEventListener('click', (event) => {
    const edit = event.target.closest('[data-edit-draft]');
    const remove = event.target.closest('[data-del-draft]');
    const preview = event.target.closest('[data-preview-draft]');
    if (edit) editDraft(edit.dataset.editDraft);
    if (remove) deleteDraft(remove.dataset.delDraft);
    if (preview) openPreview(preview.dataset.previewDraft);
  });

  // Preview links
  els.previewList.addEventListener('click', (event) => {
    const copy = event.target.closest('[data-copy-preview]');
    const remove = event.target.closest('[data-del-preview]');
    if (copy) copyPreview(copy.dataset.copyPreview);
    if (remove) revokePreview(remove.dataset.delPreview);
  });

  // Dialogs
  $$('[data-dialog-close]').forEach((button) => {
    button.addEventListener('click', () => button.closest('dialog')?.close());
  });
  els.previewDialog.addEventListener('click', (event) => {
    if (event.target === els.previewDialog) els.previewDialog.close();
  });
  els.confirmDialog.addEventListener('click', (event) => {
    if (event.target === els.confirmDialog) els.confirmDialog.close();
  });
  els.confirmDialog.addEventListener('close', () => {
    state.confirmAction = null;
  });

  $('[data-preview-form]').addEventListener('submit', createPreview);
  $('[data-preview-copy]').addEventListener('click', () => {
    const link = $('[data-preview-link]');
    copyText(link.value).then((ok) => toast(ok ? 'Link copied' : 'Could not copy the link'));
  });

  $('[data-confirm-cancel]').addEventListener('click', () => els.confirmDialog.close());
  $('[data-confirm-ok]').addEventListener('click', async () => {
    const action = state.confirmAction;
    if (!action) {
      els.confirmDialog.close();
      return;
    }
    const button = $('[data-confirm-ok]');
    button.disabled = true;
    try {
      await action();
    } catch (error) {
      console.error(error);
      toast('Could not delete the item. Try again.');
    } finally {
      button.disabled = false;
      els.confirmDialog.close();
    }
  });
}

function switchTab(name) {
  state.tab = name;
  $$('.tab').forEach((tab) => {
    const active = tab.dataset.tab === name;
    tab.classList.toggle('is-active', active);
    if (active) tab.setAttribute('aria-current', 'page');
    else tab.removeAttribute('aria-current');
  });
  $$('[data-panel]').forEach((panel) => {
    panel.hidden = panel.dataset.panel !== name;
  });
  if (name === 'visits') startLiveTimer();
  else stopLiveTimer();
}

/* --------------------------------------------------------------------------
   Loading and rendering
   -------------------------------------------------------------------------- */

async function loadData() {
  if (!state.store) return;
  const refresh = $('[data-refresh]');
  refresh.disabled = true;
  refresh.textContent = 'Loading…';

  const results = await Promise.allSettled([
    state.store.listNotes(),
    state.store.listApplications(),
    state.store.listDrafts(),
    state.store.listPreviews(),
    state.store.listViews(),
    state.store.listDurations(),
  ]);

  const [notes, applications, drafts, previews, views, durations] = results;

  state.notes = notes.status === 'fulfilled' ? notes.value : [];
  state.applications = applications.status === 'fulfilled' ? applications.value : [];
  state.drafts = drafts.status === 'fulfilled' ? drafts.value : [];
  state.previews = previews.status === 'fulfilled' ? previews.value : [];
  state.views = views.status === 'fulfilled' ? views.value : [];
  state.durations = durations.status === 'fulfilled' ? durations.value : [];
  state.liveViews = null;

  const failed = results.find((result) => result.status === 'rejected');
  if (failed) {
    console.error(failed.reason);
    toast('Some data did not load. Check the Firestore rules.');
  }

  renderAll();
  if (state.tab === 'visits') refreshLive();

  refresh.disabled = false;
  refresh.textContent = 'Refresh';
}

function renderAll() {
  renderStats();
  renderChart();
  renderTopPages();
  renderVisits();
  renderRecentNotes();
  renderNotes();
  renderApplications();
  renderDrafts();
  renderPreviews();
}

function renderStats() {
  const now = new Date();
  const today = new Date(now); today.setHours(0, 0, 0, 0);
  const week = new Date(now); week.setDate(now.getDate() - 7);
  const month = new Date(now); month.setDate(now.getDate() - 30);

  const todayCount = state.views.filter((view) => new Date(view.created_at) >= today).length;
  const weekCount = state.views.filter((view) => new Date(view.created_at) >= week).length;
  const monthViews = state.views.filter((view) => new Date(view.created_at) >= month);
  const visitors = new Set(monthViews.map((view) => view.session_id)).size;

  $('[data-stat="today"]').textContent = todayCount.toLocaleString();
  $('[data-stat="week"]').textContent = weekCount.toLocaleString();
  $('[data-stat="month"]').textContent = monthViews.length.toLocaleString();
  $('[data-stat="visitors"]').textContent = visitors.toLocaleString();
}

function renderChart() {
  if (!els.chart) return;

  const days = [];
  for (let i = 13; i >= 0; i -= 1) {
    const date = new Date();
    date.setHours(0, 0, 0, 0);
    date.setDate(date.getDate() - i);
    days.push({ date, count: 0 });
  }

  const byDay = new Map(days.map((day) => [day.date.toDateString(), day]));
  state.views.forEach((view) => {
    const date = new Date(view.created_at);
    date.setHours(0, 0, 0, 0);
    const day = byDay.get(date.toDateString());
    if (day) day.count += 1;
  });

  const max = Math.max(1, ...days.map((day) => day.count));
  const total = days.reduce((sum, day) => sum + day.count, 0);

  els.chart.innerHTML = days.map((day, index) => {
    const label = String(day.date.getDate());
    const showLabel = index % 2 === 0;
    const height = Math.max(2, Math.round((day.count / max) * 100));
    const full = day.date.toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
    return `<div class="chart__col" title="${full}: ${day.count} view${day.count === 1 ? '' : 's'}">
      <div class="chart__track"><span class="chart__bar${day.count ? '' : ' chart__bar--zero'}" style="height:${height}%"></span></div>
      <span class="chart__label">${showLabel ? label : ''}</span>
    </div>`;
  }).join('');

  els.chart.setAttribute('aria-label', `Page views for the last 14 days. Total ${total}.`);
  $('[data-chart-window]').textContent = `${total.toLocaleString()} views`;
}

function renderTopPages() {
  const list = $('[data-top-pages]');
  const counts = new Map();

  state.views.forEach((view) => {
    counts.set(view.path, (counts.get(view.path) || 0) + 1);
  });

  const rows = [...counts.entries()].sort((a, b) => b[1] - a[1]).slice(0, 5);

  if (!rows.length) {
    list.innerHTML = '<li><span class="rank__path">No visits recorded yet.</span></li>';
    return;
  }

  list.innerHTML = rows.map(([path, count]) => `
    <li>
      <span class="rank__path" title="${esc(path)}">${esc(path)}</span>
      <span class="rank__count">${count.toLocaleString()}</span>
    </li>`).join('');
}

function renderVisits() {
  const now = new Date();
  const month = new Date(now);
  month.setDate(now.getDate() - 30);
  const monthViews = state.views.filter((view) => new Date(view.created_at) >= month);
  const visitors = new Set(monthViews.map((view) => view.session_id)).size;

  const cutoff = Date.now() - 5 * 60 * 1000;
  const liveSource = Array.isArray(state.liveViews)
    ? state.liveViews
    : state.views.filter((view) => new Date(view.created_at).getTime() >= cutoff);
  const live = new Set(liveSource.map((view) => view.session_id)).size;

  const durations = state.durations.filter((item) => Number(item.duration) > 0);
  const average = durations.length
    ? durations.reduce((sum, item) => sum + Number(item.duration), 0) / durations.length
    : NaN;

  $('[data-stat="live"]').textContent = live.toLocaleString();
  $('[data-stat="avg-time"]').textContent = fmtDuration(average);
  $('[data-stat="visit-month"]').textContent = monthViews.length.toLocaleString();
  $('[data-stat="visit-visitors"]').textContent = visitors.toLocaleString();

  const rows = [...state.views]
    .sort((a, b) => new Date(b.created_at) - new Date(a.created_at))
    .slice(0, 12);

  const tableWrap = $('[data-visit-table]');
  const empty = $('[data-visit-empty]');
  const hint = $('[data-visit-hint]');
  tableWrap.hidden = !rows.length;
  empty.hidden = Boolean(rows.length);
  if (hint) hint.hidden = !rows.length;
  $('[data-visit-rows]').innerHTML = rows.map((view) => {
    const place = [view.city, view.country].filter(Boolean).join(', ') || 'Unknown';
    const device = [view.device, view.browser].filter(Boolean).join(' · ') || 'Unknown';
    return `<tr>
      <td class="visit-when">${esc(fmtDateTime(view.created_at))}</td>
      <td><span class="visit-page">${esc(view.path)}</span></td>
      <td>${esc(view.referrer || 'Direct')}</td>
      <td>${esc(device)}</td>
      <td class="visit-loc">${esc(place)}</td>
    </tr>`;
  }).join('');

  renderRank($('[data-sources]'), groupTop(monthViews, (view) => view.referrer || 'Direct'));
  renderRank($('[data-devices]'), groupTop(monthViews, (view) => view.device || 'Unknown'));
  renderRank($('[data-countries]'), groupTop(monthViews, (view) => view.country || 'Unknown'));
  renderRank($('[data-cities]'), groupTop(monthViews, (view) => view.city || 'Unknown'));
  renderRank($('[data-browsers]'), groupTop(monthViews, (view) => view.browser || 'Unknown'));

  const byPath = new Map();
  durations.forEach((item) => {
    const bucket = byPath.get(item.path) || { total: 0, count: 0 };
    bucket.total += Number(item.duration);
    bucket.count += 1;
    byPath.set(item.path, bucket);
  });

  const timeRows = [...byPath.entries()]
    .map(([path, bucket]) => ({ path, seconds: bucket.total / bucket.count, views: bucket.count }))
    .sort((a, b) => b.views - a.views)
    .slice(0, 6);

  $('[data-time-rows]').innerHTML = timeRows.length
    ? timeRows.map((row) => `<tr>
        <td><span class="visit-page">${esc(row.path)}</span></td>
        <td>${fmtDuration(row.seconds)}</td>
      </tr>`).join('')
    : '<tr><td colspan="2" class="muted">No time data yet.</td></tr>';
}

function renderRank(list, rows) {
  if (!list) return;
  if (!rows.length) {
    list.innerHTML = '<li><span class="muted">No data yet.</span></li>';
    return;
  }
  list.innerHTML = rows.map(([label, count]) => `<li>
    <span class="rank__path" title="${esc(label)}">${esc(label)}</span>
    <span class="rank__count">${count.toLocaleString()}</span>
  </li>`).join('');
}

function startLiveTimer() {
  stopLiveTimer();
  refreshLive();
  liveTimer = window.setInterval(() => {
    if (document.visibilityState === 'visible') refreshLive();
  }, 60000);
}

function stopLiveTimer() {
  if (liveTimer) window.clearInterval(liveTimer);
  liveTimer = null;
}

async function refreshLive() {
  if (!state.store || !state.user) return;
  try {
    state.liveViews = await state.store.listLiveViews();
    if (state.tab === 'visits') renderVisits();
  } catch (error) {
    console.error(error);
  }
}

function renderRecentNotes() {
  const list = $('[data-recent-notes]');
  const notes = [...state.notes]
    .sort((a, b) => Number(b.pinned) - Number(a.pinned) || new Date(b.updated_at) - new Date(a.updated_at))
    .slice(0, 3);

  if (!notes.length) {
    list.innerHTML = `<li><span class="muted">${COPY.emptyNote}</span></li>`;
    return;
  }

  list.innerHTML = notes.map((note) => `
    <li>
      <strong>${esc(note.title)}${note.pinned ? '<span class="mini-list__pin" title="Pinned" aria-label="Pinned"></span>' : ''}</strong>
      <time datetime="${esc(note.updated_at)}">${fmtDate(note.updated_at)}</time>
    </li>`).join('');
}

function renderNotes() {
  const notes = [...state.notes]
    .sort((a, b) => Number(b.pinned) - Number(a.pinned) || new Date(b.updated_at) - new Date(a.updated_at));
  $('[data-note-count]').textContent = `${notes.length} note${notes.length === 1 ? '' : 's'}`;

  if (!notes.length) {
    els.noteList.innerHTML = `<div class="empty">${COPY.emptyNote}</div>`;
    return;
  }

  els.noteList.innerHTML = notes.map((note) => `
    <div class="row">
      <div class="row__main">
        <h3 class="row__title">${esc(note.title)}${note.pinned ? ' <span class="pill">Pinned</span>' : ''}</h3>
        <p class="row__meta">${fmtDate(note.updated_at)}</p>
        ${note.body ? `<p class="row__body">${esc(truncate(note.body))}</p>` : ''}
      </div>
      <div class="row__actions">
        <button class="btn btn--small btn--ghost" type="button" data-edit-note="${note.id}">Edit</button>
        <button class="btn btn--small btn--ghost" type="button" data-del-note="${note.id}">Delete</button>
      </div>
    </div>`).join('');
}

function renderApplications() {
  const apps = [...state.applications]
    .sort((a, b) => new Date(b.updated_at) - new Date(a.updated_at));
  $('[data-app-count]').textContent = `${apps.length} application${apps.length === 1 ? '' : 's'}`;

  if (!apps.length) {
    els.appList.innerHTML = `<div class="empty">${COPY.emptyApp}</div>`;
    return;
  }

  els.appList.innerHTML = apps.map((app) => `
    <div class="row">
      <div class="row__main">
        <h3 class="row__title">${esc(app.company)} <span class="pill pill--${esc(app.status)}">${statusLabel(app.status)}</span></h3>
        <p class="row__meta">${esc(app.role)} · applied ${fmtDay(app.applied_on)}</p>
        ${app.notes ? `<p class="row__body">${esc(truncate(app.notes))}</p>` : ''}
        ${app.url ? `<p class="row__meta"><a href="${esc(safeUrl(app.url))}" target="_blank" rel="noopener noreferrer">Job link ↗</a></p>` : ''}
      </div>
      <div class="row__actions">
        <button class="btn btn--small btn--ghost" type="button" data-edit-app="${app.id}">Edit</button>
        <button class="btn btn--small btn--ghost" type="button" data-del-app="${app.id}">Delete</button>
      </div>
    </div>`).join('');
}

function renderDrafts() {
  const drafts = [...state.drafts]
    .sort((a, b) => new Date(b.updated_at) - new Date(a.updated_at));
  $('[data-draft-count]').textContent = `${drafts.length} draft${drafts.length === 1 ? '' : 's'}`;

  if (!drafts.length) {
    els.draftList.innerHTML = `<div class="empty">${COPY.emptyDraft}</div>`;
    return;
  }

  els.draftList.innerHTML = drafts.map((draft) => `
    <div class="row">
      <div class="row__main">
        <h3 class="row__title">${esc(draft.title)} <span class="pill pill--${esc(draft.status)}">${statusLabel(draft.status)}</span></h3>
        <p class="row__meta">Updated ${fmtDate(draft.updated_at)}</p>
        ${draft.summary ? `<p class="row__body">${esc(truncate(draft.summary))}</p>` : ''}
      </div>
      <div class="row__actions">
        <button class="btn btn--small btn--ghost" type="button" data-preview-draft="${draft.id}">Preview</button>
        <button class="btn btn--small btn--ghost" type="button" data-edit-draft="${draft.id}">Edit</button>
        <button class="btn btn--small btn--ghost" type="button" data-del-draft="${draft.id}">Delete</button>
      </div>
    </div>`).join('');
}

function renderPreviews() {
  const previews = [...state.previews]
    .sort((a, b) => new Date(b.created_at) - new Date(a.created_at));
  $('[data-preview-count]').textContent = `${previews.length} link${previews.length === 1 ? '' : 's'}`;

  if (!previews.length) {
    els.previewList.innerHTML = `<div class="empty">${COPY.emptyPreview}</div>`;
    return;
  }

  els.previewList.innerHTML = previews.map((preview) => {
    const url = previewUrl(preview.token);
    const expired = new Date(preview.expires_at) < new Date();
    return `
      <div class="row">
        <div class="row__main">
          <h3 class="row__title">${esc(preview.draft_title || 'Draft')} ${expired ? '<span class="pill pill--rejected">Expired</span>' : ''}</h3>
          <p class="row__meta">Expires ${fmtDateTime(preview.expires_at)}</p>
          <p class="row__meta"><span title="${esc(url)}">${esc(url.replace(/^https?:\/\//, ''))}</span></p>
        </div>
        <div class="row__actions">
          <button class="btn btn--small btn--ghost" type="button" data-copy-preview="${esc(url)}">Copy</button>
          <a class="btn btn--small btn--ghost" href="${esc(url)}" target="_blank" rel="noopener noreferrer">Open</a>
          <button class="btn btn--small btn--ghost" type="button" data-del-preview="${preview.id}">Revoke</button>
        </div>
      </div>`;
  }).join('');
}

/* --------------------------------------------------------------------------
   Notes
   -------------------------------------------------------------------------- */

async function saveNote(event) {
  event.preventDefault();
  if (!els.noteForm.reportValidity()) return;

  const form = new FormData(els.noteForm);
  const note = {
    id: String(form.get('id') || ''),
    title: String(form.get('title') || '').trim(),
    body: String(form.get('body') || '').trim(),
    pinned: els.noteForm.elements.pinned.checked,
  };

  try {
    await state.store.saveNote(note);
    resetNoteForm();
    await reloadNotes();
    toast(note.id ? 'Note updated' : 'Note saved');
  } catch (error) {
    console.error(error);
    toast('Could not save the note.');
  }
}

function editNote(id) {
  const note = state.notes.find((item) => item.id === id);
  if (!note) return;

  const form = els.noteForm;
  form.elements.id.value = note.id;
  form.elements.title.value = note.title;
  form.elements.body.value = note.body;
  form.elements.pinned.checked = note.pinned;
  $('[data-note-form-title]').textContent = 'Edit note';
  $('[data-note-cancel]').hidden = false;
  form.scrollIntoView({ behavior: 'smooth', block: 'start' });
  form.elements.title.focus();
}

function resetNoteForm() {
  els.noteForm.reset();
  els.noteForm.elements.id.value = '';
  $('[data-note-form-title]').textContent = 'New note';
  $('[data-note-cancel]').hidden = true;
}

function deleteNote(id) {
  const note = state.notes.find((item) => item.id === id);
  if (!note) return;
  askConfirm('Delete this note?', `“${note.title}” will be removed.`, async () => {
    await state.store.deleteNote(id);
    await reloadNotes();
    toast('Note deleted');
  });
}

async function reloadNotes() {
  state.notes = await state.store.listNotes();
  renderNotes();
  renderRecentNotes();
}

/* --------------------------------------------------------------------------
   Applications
   -------------------------------------------------------------------------- */

async function saveApplication(event) {
  event.preventDefault();
  if (!els.appForm.reportValidity()) return;

  const form = new FormData(els.appForm);
  const app = {
    id: String(form.get('id') || ''),
    company: String(form.get('company') || '').trim(),
    role: String(form.get('role') || '').trim(),
    status: String(form.get('status') || 'applied'),
    url: String(form.get('url') || '').trim(),
    applied_on: String(form.get('applied_on') || '') || todayISO(),
    notes: String(form.get('notes') || '').trim(),
  };

  try {
    await state.store.saveApplication(app);
    resetAppForm();
    await reloadApplications();
    toast(app.id ? 'Application updated' : 'Application saved');
  } catch (error) {
    console.error(error);
    toast('Could not save the application.');
  }
}

function editApplication(id) {
  const app = state.applications.find((item) => item.id === id);
  if (!app) return;

  const form = els.appForm;
  form.elements.id.value = app.id;
  form.elements.company.value = app.company;
  form.elements.role.value = app.role;
  form.elements.status.value = app.status;
  form.elements.url.value = app.url || '';
  form.elements.applied_on.value = app.applied_on;
  form.elements.notes.value = app.notes || '';
  $('[data-app-form-title]').textContent = 'Edit application';
  $('[data-app-cancel]').hidden = false;
  form.scrollIntoView({ behavior: 'smooth', block: 'start' });
  form.elements.company.focus();
}

function resetAppForm() {
  els.appForm.reset();
  els.appForm.elements.id.value = '';
  els.appForm.elements.applied_on.value = todayISO();
  $('[data-app-form-title]').textContent = 'New application';
  $('[data-app-cancel]').hidden = true;
}

function deleteApplication(id) {
  const app = state.applications.find((item) => item.id === id);
  if (!app) return;
  askConfirm('Delete this application?', `${app.company} · ${app.role} will be removed.`, async () => {
    await state.store.deleteApplication(id);
    await reloadApplications();
    toast('Application deleted');
  });
}

async function reloadApplications() {
  state.applications = await state.store.listApplications();
  renderApplications();
}

/* --------------------------------------------------------------------------
   Drafts
   -------------------------------------------------------------------------- */

async function saveDraft(event) {
  event.preventDefault();
  if (!els.draftForm.reportValidity()) return;

  const form = new FormData(els.draftForm);
  const draft = {
    id: String(form.get('id') || ''),
    title: String(form.get('title') || '').trim(),
    summary: String(form.get('summary') || '').trim(),
    content: String(form.get('content') || ''),
    status: String(form.get('status') || 'draft'),
  };

  try {
    await state.store.saveDraft(draft);
    resetDraftForm();
    await reloadDrafts();
    toast(draft.id ? 'Draft updated' : 'Draft saved');
  } catch (error) {
    console.error(error);
    toast('Could not save the draft.');
  }
}

function editDraft(id) {
  const draft = state.drafts.find((item) => item.id === id);
  if (!draft) return;

  const form = els.draftForm;
  form.elements.id.value = draft.id;
  form.elements.title.value = draft.title;
  form.elements.summary.value = draft.summary || '';
  form.elements.content.value = draft.content || '';
  form.elements.status.value = draft.status;
  $('[data-draft-form-title]').textContent = 'Edit draft';
  $('[data-draft-cancel]').hidden = false;
  form.scrollIntoView({ behavior: 'smooth', block: 'start' });
  form.elements.title.focus();
}

function resetDraftForm() {
  els.draftForm.reset();
  els.draftForm.elements.id.value = '';
  $('[data-draft-form-title]').textContent = 'New draft';
  $('[data-draft-cancel]').hidden = true;
}

function deleteDraft(id) {
  const draft = state.drafts.find((item) => item.id === id);
  if (!draft) return;
  askConfirm('Delete this draft?', `“${draft.title}” and its preview links will be removed.`, async () => {
    await state.store.deleteDraft(id);
    await Promise.all([reloadDrafts(), reloadPreviews()]);
    toast('Draft deleted');
  });
}

async function reloadDrafts() {
  state.drafts = await state.store.listDrafts();
  renderDrafts();
}

/* --------------------------------------------------------------------------
   Previews
   -------------------------------------------------------------------------- */

function openPreview(draftId) {
  const draft = state.drafts.find((item) => item.id === draftId);
  if (!draft) return;

  state.previewDraft = draft;
  const form = $('[data-preview-form]');
  form.reset();
  form.elements.draft_id.value = draft.id;
  form.elements.days.value = '14';
  $('[data-preview-draft-name]').textContent = draft.title;
  $('[data-preview-note]').hidden = true;
  $('[data-preview-result]').hidden = true;
  $('[data-preview-actions]').hidden = false;
  els.previewDialog.showModal();
}

async function createPreview(event) {
  event.preventDefault();
  const form = $('[data-preview-form]');
  const data = new FormData(form);

  const note = $('[data-preview-note]');
  setNote(note, 'Creating…');
  const submit = form.querySelector('button[type="submit"]');
  submit.disabled = true;

  try {
    const result = await state.store.createPreview({
      draft_id: String(data.get('draft_id') || ''),
      days: Number(data.get('days') || 14),
    });

    const url = previewUrl(result.token);
    $('[data-preview-link]').value = url;
    $('[data-preview-expiry]').textContent = `Expires ${fmtDateTime(result.expires_at)}. Anyone with the link can read it until then.`;
    $('[data-preview-open]').href = url;
    setNote(note, '');
    $('[data-preview-actions]').hidden = true;
    $('[data-preview-result]').hidden = false;
    $('[data-preview-link]').select();

    if (state.demo) {
      setNote(note, 'Demo only — this link needs a live connection.');
    }

    await reloadPreviews();
  } catch (error) {
    console.error(error);
    setNote(note, 'Could not create the link. Try again.', 'error');
  } finally {
    submit.disabled = false;
  }
}

async function copyPreview(url) {
  const ok = await copyText(url);
  toast(ok ? 'Link copied' : 'Could not copy the link');
}

function revokePreview(id) {
  const preview = state.previews.find((item) => item.id === id);
  if (!preview) return;
  askConfirm('Revoke this preview link?', 'Anyone holding the link will lose access.', async () => {
    await state.store.deletePreview(id);
    await reloadPreviews();
    toast('Preview link revoked');
  });
}

async function reloadPreviews() {
  state.previews = await state.store.listPreviews();
  renderPreviews();
}

/* --------------------------------------------------------------------------
   Confirm and toast
   -------------------------------------------------------------------------- */

function askConfirm(title, text, action) {
  $('[data-confirm-title]').textContent = title;
  $('[data-confirm-text]').textContent = text;
  state.confirmAction = action;
  els.confirmDialog.showModal();
}

let toastTimer = null;
function toast(message) {
  if (!els.toast) return;
  els.toast.textContent = message;
  els.toast.hidden = false;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => {
    els.toast.hidden = true;
  }, 3200);
}

async function copyText(text) {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch (_) {
    try {
      const area = document.createElement('textarea');
      area.value = text;
      area.setAttribute('readonly', '');
      area.style.position = 'fixed';
      area.style.opacity = '0';
      document.body.appendChild(area);
      area.select();
      const ok = document.execCommand('copy');
      area.remove();
      return ok;
    } catch (_) {
      return false;
    }
  }
}

/* --------------------------------------------------------------------------
   Demo
   -------------------------------------------------------------------------- */

const demoSeed = {
  notes: [
    {
      id: 'demo-note-1',
      title: 'Questions for the WeatherWise interview',
      body: 'Ask about the data refresh cadence, the tile budget, and who owns the alert thresholds. Mention the layer cache seen in the performance trace.',
      pinned: true,
      created_at: daysAgo(1),
      updated_at: daysAgo(1),
    },
    {
      id: 'demo-note-2',
      title: 'Portfolio: next small change',
      body: 'The work section should show the poster first, then swap to the model. Measure the swap on a mid-range phone before changing the timing.',
      pinned: false,
      created_at: daysAgo(4),
      updated_at: daysAgo(3),
    },
    {
      id: 'demo-note-3',
      title: 'Reading list',
      body: 'Designing Data-Intensive Applications, chapter 5. The article on progressive enhancement for 3D on the web.',
      pinned: false,
      created_at: daysAgo(8),
      updated_at: daysAgo(8),
    },
  ],
  applications: [
    {
      id: 'demo-app-1', company: 'Northwind Labs', role: 'Software Engineer, Platform',
      status: 'interview', url: 'https://example.com/jobs/1', applied_on: daysAgo(9).slice(0, 10),
      notes: 'Second round with the platform team. They use Postgres and Go.', created_at: daysAgo(9), updated_at: daysAgo(2),
    },
    {
      id: 'demo-app-2', company: 'Cedar AI', role: 'Applied AI Engineer',
      status: 'applied', url: '', applied_on: daysAgo(5).slice(0, 10),
      notes: 'Referred by a former classmate. Follow up next week.', created_at: daysAgo(5), updated_at: daysAgo(5),
    },
    {
      id: 'demo-app-3', company: 'Museum of Making', role: 'Interactive Developer',
      status: 'offer', url: '', applied_on: daysAgo(21).slice(0, 10),
      notes: 'Offer to review. Ask about the exhibition timeline.', created_at: daysAgo(21), updated_at: daysAgo(1),
    },
    {
      id: 'demo-app-4', company: 'Orbit Studio', role: 'Frontend Engineer',
      status: 'rejected', url: '', applied_on: daysAgo(30).slice(0, 10),
      notes: 'Role closed. Keep the contact for later.', created_at: daysAgo(30), updated_at: daysAgo(16),
    },
  ],
  drafts: [
    {
      id: 'demo-draft-1', title: 'Designing a calmer portfolio',
      summary: 'How the 2026 rebuild trades spectacle for reading speed.',
      content: 'The first version of this portfolio was a showreel. Every section tried to prove something.\n\nThe second version asks a smaller question: can the work speak first?\n\nThis draft walks through the choices: fewer animations above the fold, a poster-first 3D section, and a colour system that stays quiet until the reader needs it.',
      status: 'ready', created_at: daysAgo(12), updated_at: daysAgo(2),
    },
    {
      id: 'demo-draft-2', title: 'A cache for WeatherWise layers',
      summary: 'Cutting repeat tile work without stale alerts.',
      content: 'WeatherWise fetches the same layers for each visitor. The cache stores rendered tiles for a short window and keys them by layer, time step and viewport. Alerts bypass the cache.\n\nEarly numbers: 38% fewer upstream requests on the demo data.',
      status: 'draft', created_at: daysAgo(6), updated_at: daysAgo(6),
    },
  ],
  previews: [
    {
      id: 'demo-preview-1', draft_id: 'demo-draft-1', draft_title: 'Designing a calmer portfolio',
      token: 'demo-preview-token', expires_at: daysFromNow(11), created_at: daysAgo(3),
    },
  ],
  views: demoViews(),
  durations: demoDurations(),
};

const demoStore = {
  async listNotes() {
    return demoSeed.notes.map((note) => ({ ...note }));
  },
  async saveNote(note) {
    const index = demoSeed.notes.findIndex((item) => item.id === note.id);
    if (index >= 0) {
      demoSeed.notes[index] = { ...demoSeed.notes[index], ...note, updated_at: new Date().toISOString() };
    } else {
      demoSeed.notes.push({
        ...note,
        id: `demo-note-${Date.now()}`,
        created_at: new Date().toISOString(),
        updated_at: new Date().toISOString(),
      });
    }
  },
  async deleteNote(id) {
    demoSeed.notes = demoSeed.notes.filter((note) => note.id !== id);
  },
  async listApplications() {
    return demoSeed.applications.map((app) => ({ ...app }));
  },
  async saveApplication(app) {
    const index = demoSeed.applications.findIndex((item) => item.id === app.id);
    if (index >= 0) {
      demoSeed.applications[index] = { ...demoSeed.applications[index], ...app, updated_at: new Date().toISOString() };
    } else {
      demoSeed.applications.push({
        ...app,
        id: `demo-app-${Date.now()}`,
        created_at: new Date().toISOString(),
        updated_at: new Date().toISOString(),
      });
    }
  },
  async deleteApplication(id) {
    demoSeed.applications = demoSeed.applications.filter((app) => app.id !== id);
  },
  async listDrafts() {
    return demoSeed.drafts.map((draft) => ({ ...draft }));
  },
  async saveDraft(draft) {
    const index = demoSeed.drafts.findIndex((item) => item.id === draft.id);
    if (index >= 0) {
      demoSeed.drafts[index] = { ...demoSeed.drafts[index], ...draft, updated_at: new Date().toISOString() };
    } else {
      demoSeed.drafts.push({
        ...draft,
        id: `demo-draft-${Date.now()}`,
        created_at: new Date().toISOString(),
        updated_at: new Date().toISOString(),
      });
    }
  },
  async deleteDraft(id) {
    demoSeed.drafts = demoSeed.drafts.filter((draft) => draft.id !== id);
    demoSeed.previews = demoSeed.previews.filter((preview) => preview.draft_id !== id);
  },
  async listPreviews() {
    return demoSeed.previews.map((preview) => ({ ...preview }));
  },
  async createPreview({ draft_id, days }) {
    const draft = demoSeed.drafts.find((item) => item.id === draft_id);
    const token = `demo-${crypto.randomUUID().replaceAll('-', '').slice(0, 20)}`;
    const expires_at = new Date(Date.now() + Math.max(1, Math.min(90, days)) * 864e5).toISOString();
    demoSeed.previews.push({
      id: token,
      draft_id,
      draft_title: draft?.title || 'Draft',
      token,
      expires_at,
      created_at: new Date().toISOString(),
    });
    return { token, expires_at };
  },
  async deletePreview(id) {
    demoSeed.previews = demoSeed.previews.filter((preview) => preview.id !== id);
  },
  async listViews() {
    return demoSeed.views.map((view) => ({ ...view }));
  },
  async listDurations() {
    return demoSeed.durations.map((item) => ({ ...item }));
  },
  async listLiveViews() {
    const cutoff = Date.now() - 5 * 60 * 1000;
    return demoSeed.views
      .filter((view) => new Date(view.created_at).getTime() >= cutoff)
      .map((view) => ({ ...view }));
  },
};

function daysAgo(days) {
  return new Date(Date.now() - days * 864e5).toISOString();
}

function daysFromNow(days) {
  return new Date(Date.now() + days * 864e5).toISOString();
}

function demoViews() {
  const paths = ['/', '/about.html', '/projects.html', '/ai.html', '/fittrack.html', '/etutor.html'];
  const sessions = Array.from({ length: 16 }, (_, index) => `demo-session-${index + 1}`);
  const places = [
    { country: 'India', city: 'Mumbai' },
    { country: 'India', city: 'Bengaluru' },
    { country: 'United States', city: 'New York' },
    { country: 'Germany', city: 'Berlin' },
    { country: 'United Kingdom', city: 'London' },
  ];
  const sources = ['', 'google.com', 'github.com', 'linkedin.com', 'x.com'];
  const devices = ['Desktop', 'Mobile', 'Mobile', 'Desktop', 'Tablet'];
  const browsers = ['Chrome', 'Safari', 'Chrome', 'Firefox', 'Edge'];
  const views = [];

  for (let back = 29; back >= 0; back -= 1) {
    const date = new Date();
    date.setHours(12, 0, 0, 0);
    date.setDate(date.getDate() - back);
    const count = back === 0 ? 6 : 7 + Math.round(12 * Math.abs(Math.sin(back * 1.7)));
    for (let index = 0; index < count; index += 1) {
      const slot = index + back;
      const place = places[slot % places.length];
      views.push({
        path: paths[slot % paths.length],
        session_id: sessions[(index * 3 + back) % sessions.length],
        referrer: sources[slot % sources.length],
        device: devices[slot % devices.length],
        browser: browsers[slot % browsers.length],
        country: place.country,
        city: place.city,
        created_at: new Date(date.getTime() - index * 60000).toISOString(),
      });
    }
  }

  const recent = [
    { minutes: 1, path: '/projects.html', session: 'demo-session-live-1', referrer: 'google.com', device: 'Desktop', browser: 'Chrome' },
    { minutes: 3, path: '/', session: 'demo-session-live-2', referrer: 'linkedin.com', device: 'Mobile', browser: 'Safari' },
    { minutes: 4, path: '/ai.html', session: 'demo-session-live-1', referrer: '', device: 'Desktop', browser: 'Chrome' },
  ];
  recent.forEach((item) => {
    views.push({
      path: item.path,
      session_id: item.session,
      referrer: item.referrer,
      device: item.device,
      browser: item.browser,
      country: 'India',
      city: 'Mumbai',
      created_at: new Date(Date.now() - item.minutes * 60000).toISOString(),
    });
  });

  return views;
}

function demoDurations() {
  const paths = ['/', '/about.html', '/projects.html', '/ai.html', '/fittrack.html', '/etutor.html'];
  return Array.from({ length: 18 }, (_, index) => ({
    path: paths[index % paths.length],
    session_id: `demo-session-${(index % 16) + 1}`,
    duration: 24 + ((index * 37) % 150),
    created_at: new Date(Date.now() - (index + 1) * 3600000).toISOString(),
  }));
}

function startDemo() {
  state.demo = true;
  state.user = { email: 'demo session' };
  state.store = demoStore;
  $('[data-demo-badge]').hidden = false;
  $('[data-signout]').textContent = 'Exit demo';
  $('[data-user-email]').textContent = 'Demo session — changes are not saved';
  showView('app');
  loadData();
}

/* --------------------------------------------------------------------------
   Firebase store
   -------------------------------------------------------------------------- */

function randomToken() {
  const bytes = crypto.getRandomValues(new Uint8Array(18));
  return [...bytes].map((byte) => byte.toString(16).padStart(2, '0')).join('');
}

function userCollection(name) {
  return state.fs.collection(state.db, 'users', state.user.id, name);
}

function normalizeDoc(snapshot) {
  const data = snapshot.data();
  return {
    id: snapshot.id,
    ...data,
    created_at: toIso(data.createdAt),
    updated_at: toIso(data.updatedAt),
  };
}

function normalizeView(snapshot) {
  const data = snapshot.data();
  return {
    path: data.path,
    session_id: data.sessionId,
    referrer: data.referrer || '',
    device: data.device || '',
    browser: data.browser || '',
    country: data.country || '',
    city: data.city || '',
    created_at: toIso(data.createdAt),
  };
}

async function listOwned(name) {
  const snapshot = await state.fs.getDocs(userCollection(name));
  return snapshot.docs.map(normalizeDoc);
}

const realStore = {
  async listNotes() {
    return listOwned('notes');
  },
  async saveNote(note) {
    const payload = { title: note.title, body: note.body, pinned: note.pinned };
    if (note.id) {
      await state.fs.updateDoc(
        state.fs.doc(state.db, 'users', state.user.id, 'notes', note.id),
        { ...payload, updatedAt: state.fs.serverTimestamp() },
      );
      return;
    }
    await state.fs.addDoc(userCollection('notes'), {
      ...payload,
      createdAt: state.fs.serverTimestamp(),
      updatedAt: state.fs.serverTimestamp(),
    });
  },
  async deleteNote(id) {
    await state.fs.deleteDoc(state.fs.doc(state.db, 'users', state.user.id, 'notes', id));
  },

  async listApplications() {
    return listOwned('applications');
  },
  async saveApplication(app) {
    const payload = {
      company: app.company,
      role: app.role,
      status: app.status,
      url: app.url || '',
      applied_on: app.applied_on,
      notes: app.notes,
    };
    if (app.id) {
      await state.fs.updateDoc(
        state.fs.doc(state.db, 'users', state.user.id, 'applications', app.id),
        { ...payload, updatedAt: state.fs.serverTimestamp() },
      );
      return;
    }
    await state.fs.addDoc(userCollection('applications'), {
      ...payload,
      createdAt: state.fs.serverTimestamp(),
      updatedAt: state.fs.serverTimestamp(),
    });
  },
  async deleteApplication(id) {
    await state.fs.deleteDoc(state.fs.doc(state.db, 'users', state.user.id, 'applications', id));
  },

  async listDrafts() {
    return listOwned('drafts');
  },
  async saveDraft(draft) {
    const payload = {
      title: draft.title,
      summary: draft.summary,
      content: draft.content,
      status: draft.status,
    };
    if (draft.id) {
      await state.fs.updateDoc(
        state.fs.doc(state.db, 'users', state.user.id, 'drafts', draft.id),
        { ...payload, updatedAt: state.fs.serverTimestamp() },
      );
      return;
    }
    await state.fs.addDoc(userCollection('drafts'), {
      ...payload,
      createdAt: state.fs.serverTimestamp(),
      updatedAt: state.fs.serverTimestamp(),
    });
  },
  async deleteDraft(id) {
    const linked = state.previews.filter((preview) => preview.draft_id === id);
    await Promise.all(linked.map((preview) => (
      state.fs.deleteDoc(state.fs.doc(state.db, 'sharedPreviews', preview.id))
    )));
    await state.fs.deleteDoc(state.fs.doc(state.db, 'users', state.user.id, 'drafts', id));
  },

  async listPreviews() {
    const snapshot = await state.fs.getDocs(state.fs.collection(state.db, 'sharedPreviews'));
    return snapshot.docs
      .map((document) => ({ id: document.id, ...document.data() }))
      .filter((preview) => preview.uid === state.user.id)
      .map((preview) => ({
        id: preview.id,
        draft_id: preview.draftId,
        draft_title: preview.draftTitle || 'Draft',
        token: preview.id,
        expires_at: toIso(preview.expiresAt),
        created_at: toIso(preview.createdAt),
      }));
  },
  async createPreview({ draft_id, days }) {
    const draft = state.drafts.find((item) => item.id === draft_id);
    if (!draft) throw new Error('Draft not found.');

    const token = randomToken();
    const expires = new Date(Date.now() + Math.max(1, Math.min(90, days)) * 864e5);

    await state.fs.setDoc(state.fs.doc(state.db, 'sharedPreviews', token), {
      uid: state.user.id,
      draftId: draft.id,
      draftTitle: draft.title,
      title: draft.title,
      summary: draft.summary || '',
      content: draft.content || '',
      expiresAt: state.fs.Timestamp.fromDate(expires),
      createdAt: state.fs.serverTimestamp(),
    });

    return { token, expires_at: expires.toISOString() };
  },
  async deletePreview(id) {
    await state.fs.deleteDoc(state.fs.doc(state.db, 'sharedPreviews', id));
  },

  async listViews() {
    const since = new Date();
    since.setDate(since.getDate() - 30);
    const snapshot = await state.fs.getDocs(state.fs.query(
      state.fs.collection(state.db, 'pageViews'),
      state.fs.where('createdAt', '>=', state.fs.Timestamp.fromDate(since)),
      state.fs.orderBy('createdAt', 'desc'),
      state.fs.limit(10000),
    ));

    return snapshot.docs.map(normalizeView);
  },
  async listLiveViews() {
    const since = new Date(Date.now() - 5 * 60 * 1000);
    const snapshot = await state.fs.getDocs(state.fs.query(
      state.fs.collection(state.db, 'pageViews'),
      state.fs.where('createdAt', '>=', state.fs.Timestamp.fromDate(since)),
      state.fs.limit(500),
    ));
    return snapshot.docs.map(normalizeView);
  },
  async listDurations() {
    const since = new Date();
    since.setDate(since.getDate() - 30);
    const snapshot = await state.fs.getDocs(state.fs.query(
      state.fs.collection(state.db, 'pageDurations'),
      state.fs.where('createdAt', '>=', state.fs.Timestamp.fromDate(since)),
      state.fs.limit(10000),
    ));
    return snapshot.docs.map((document) => ({
      path: document.data().path,
      session_id: document.data().sessionId,
      duration: Number(document.data().duration) || 0,
      created_at: toIso(document.data().createdAt),
    }));
  },
};

// Start after every const above is initialised.
init();
