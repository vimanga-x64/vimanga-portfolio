import { FIREBASE_CONFIG, FIREBASE_BASE } from '../js/console-config.js?v=3';

const $ = (selector, root = document) => root.querySelector(selector);
const $$ = (selector, root = document) => [...root.querySelectorAll(selector)];

const token = new URLSearchParams(location.search).get('token');

function showView(name) {
  $$('[data-view]').forEach((view) => {
    view.hidden = view.dataset.view !== name;
  });
}

function showError(message) {
  $('[data-error-text]').textContent = message;
  showView('error');
}

function renderPreview(preview) {
  $('[data-title]').textContent = preview.title || 'Untitled preview';
  $('[data-summary]').textContent = preview.summary || '';
  $('[data-summary]').hidden = !preview.summary;
  $('[data-body]').textContent = preview.content || '';

  const expiry = preview.expiresAt?.toDate ? preview.expiresAt.toDate() : new Date(preview.expiresAt);
  $('[data-expiry]').textContent = `This link expires ${expiry.toLocaleDateString(undefined, {
    month: 'short', day: 'numeric', year: 'numeric',
  })}.`;

  document.title = `${preview.title || 'Private preview'} — Vimanga Umange`;
  showView('content');
}

async function openPreview() {
  if (!token || !FIREBASE_CONFIG.projectId || !FIREBASE_CONFIG.apiKey) {
    showError('The preview service is not connected yet. Ask Vimanga to send the link again.');
    return;
  }

  try {
    const [appModule, firestoreModule] = await Promise.all([
      import(`${FIREBASE_BASE}/firebase-app.js`),
      import(`${FIREBASE_BASE}/firebase-firestore.js`),
    ]);

    const app = appModule.initializeApp(FIREBASE_CONFIG);
    const db = firestoreModule.getFirestore(app);
    const snapshot = await firestoreModule.getDoc(
      firestoreModule.doc(db, 'sharedPreviews', token),
    );

    if (!snapshot.exists()) {
      showError('This preview link is not valid or has expired.');
      return;
    }

    const preview = snapshot.data();
    const expiry = preview.expiresAt?.toDate ? preview.expiresAt.toDate() : new Date(preview.expiresAt);

    if (expiry < new Date()) {
      showError('This preview link is not valid or has expired.');
      return;
    }

    renderPreview(preview);
  } catch (error) {
    console.error(error);
    showError('This preview link is not valid or has expired.');
  }
}

openPreview();
