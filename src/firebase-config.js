// Konfiguracja projektu Firebase (Firebase Realtime Database) dla gry dutch.
export const firebaseConfig = {
  apiKey: 'AIzaSyBboAuxItb65fwUYgP5yCp-9izAYzFPwOY',
  authDomain: 'dutch-game-dc535.firebaseapp.com',
  databaseURL: 'https://dutch-game-dc535-default-rtdb.europe-west1.firebasedatabase.app',
  projectId: 'dutch-game-dc535',
  storageBucket: 'dutch-game-dc535.firebasestorage.app',
  messagingSenderId: '729396616010',
  appId: '1:729396616010:web:3559284054c727438a7fb3',
};

export function isFirebaseConfigured(cfg = firebaseConfig) {
  return Boolean(cfg && cfg.apiKey && cfg.databaseURL && cfg.projectId);
}
