/* global firebase */
(function () {
  const firebaseConfig = {
    apiKey: "AIzaSyCGDVrHGaYHX3uxQsWBFN1QIRZ97132OZc",
    authDomain: "foodstore-project-49263.firebaseapp.com",
    projectId: "foodstore-project-49263",
    // For most projects this is: "<project-id>.appspot.com"
    // Keep your console's exact value if different.
    storageBucket: "foodstore-project-49263.firebasestorage.app",
    messagingSenderId: "451585594600",
    appId: "1:451585594600:web:901bcbf994a5a77212a55d",
  };

  try {
    if (!firebase?.apps) throw new Error("Firebase SDK not loaded. Check your script tags.");
    if (!firebase.apps.length) firebase.initializeApp(firebaseConfig);

    const auth = firebase.auth();
    const db = firebase.firestore();
    const storage = firebase.storage();

    // Firestore-only build (no Realtime Database).
    window.fb = { auth, db, storage, rtdb: null, firebase };
  } catch (err) {
    // Always define window.fb so other modules don't crash with "fb is not defined".
    // eslint-disable-next-line no-console
    console.error("Firebase init failed:", err);
    window.fb = {
      auth: null,
      db: null,
      storage: null,
      rtdb: null,
      firebase,
      __initError: String(err?.message || err),
    };
  }
})();

