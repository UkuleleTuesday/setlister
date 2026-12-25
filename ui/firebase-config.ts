// apiKey is a public client identifier, safe to commit: firestore.rules
// governs access. From `firebase apps:sdkconfig web` (README > One-time setup).
export const firebaseConfig = {
  apiKey: "AIzaSyB9KKaxWVjCeyfyhsHmSVZtHP5MWocwHDs",
  authDomain: "songbook-generator.firebaseapp.com",
  projectId: "songbook-generator",
  storageBucket: "songbook-generator.firebasestorage.app",
  messagingSenderId: "993670465212",
  appId: "1:993670465212:web:eed269c004eef2d7b8b2b9",
};

// `?.`: Playwright imports this file under plain Node, where there's no env.
export const firestoreDatabase: string = import.meta.env?.VITE_FIRESTORE_DATABASE || "(default)";
