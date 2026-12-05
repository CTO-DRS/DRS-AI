import { initializeApp, FirebaseApp } from 'firebase/app';
import { getAuth, GoogleAuthProvider, signInWithPopup, Auth } from 'firebase/auth';
import { authService } from './api';

// Firebase client sign-in (Google via Firebase Authentication). The web app
// config is public client config fetched from the server; secrets never reach
// the browser beyond the ID token, which the server verifies itself.

let app: FirebaseApp | null = null;
let auth: Auth | null = null;

export async function signInWithFirebaseGoogle(): Promise<string> {
  const response = await authService.firebaseConfig();
  const cfg = response.data?.data;
  if (!cfg?.enabled || !cfg.apiKey || !cfg.projectId || !cfg.appId) {
    throw new Error('Firebase sign-in is not configured');
  }
  if (!app) {
    app = initializeApp({
      apiKey: cfg.apiKey,
      authDomain: cfg.authDomain,
      projectId: cfg.projectId,
      appId: cfg.appId
    });
    auth = getAuth(app);
  }
  const result = await signInWithPopup(auth as Auth, new GoogleAuthProvider());
  return result.user.getIdToken();
}
