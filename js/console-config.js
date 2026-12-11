// Public Firebase settings for the private console and the visit counter.
// These values are safe to commit: the Firestore rules in
// console/firestore.rules decide what this project may read and write.
//
// Setup: console/README.md
export const FIREBASE_CONFIG = {
  apiKey: 'AIzaSyCX8yJ1j8KNMjCMYVKi4fPmFxYqBCTmnPo',
  authDomain: 'portfolio-website-7f1b7.firebaseapp.com',
  projectId: 'portfolio-website-7f1b7',
  appId: '1:880959016893:web:3ea42be0140f070dce8cd4',
};

// Firebase Authentication -> Users -> your user -> UID.
// The Firestore rules and the console both use this value.
export const CONSOLE_OWNER_UID = 'WrgWh81867Sh5bTu0ihvlHN1B8s2';

// Public endpoint that returns the caller's approximate Cloudflare location.
// It returns only country and city names; the page view stores no IP.
export const GEO_ENDPOINT = 'https://vimanga-chat.vimanga.workers.dev/api/geo';

// Pinned so the console does not change under you.
export const FIREBASE_VERSION = '13.5.0';
export const FIREBASE_BASE = `https://www.gstatic.com/firebasejs/${FIREBASE_VERSION}`;
