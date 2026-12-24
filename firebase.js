
import { initializeApp } from "https://www.gstatic.com/firebasejs/13.5.1/firebase-app.js";

import {
  getAuth,
  GoogleAuthProvider,
  onAuthStateChanged,
  signInAnonymously
} from "https://www.gstatic.com/firebasejs/13.5.1/firebase-auth.js";

import {
  getFirestore
} from "https://www.gstatic.com/firebasejs/13.5.1/firebase-firestore.js";

import {
  getStorage
} from "https://www.gstatic.com/firebasejs/13.5.1/firebase-storage.js";

// Firebase project configuration
const firebaseConfig = {
  apiKey: "AIzaSyB7Jijc54gOf4tUwRQoMtpFTG22QD7Ilc4",
  authDomain: "go-tos-b7ab9.firebaseapp.com",
  projectId: "go-tos-b7ab9",
  storageBucket: "go-tos-b7ab9.firebasestorage.app",
  messagingSenderId: "457040179995",
  appId: "1:457040179995:web:3ba8629c9aa83e150dd9be"
};

// Initialize Firebase
const app = initializeApp(firebaseConfig);

// Authentication
export const auth = getAuth(app);
export const googleProvider = new GoogleAuthProvider();

// Databases and storage
export const db = getFirestore(app);
export const storage = getStorage(app);


// =========================================
// ANONYMOUS USER SESSION
// =========================================

// Reuse an existing signed-in user.
// If nobody is signed in, create an anonymous user.
export function ensureUserSession() {
  return new Promise((resolve, reject) => {
    const unsubscribe = onAuthStateChanged(
      auth,
      async (user) => {
        unsubscribe();

        try {
          if (user) {
            resolve(user);
            return;
          }

          const credential = await signInAnonymously(auth);
          resolve(credential.user);

        } catch (error) {
          reject(error);
        }
      },
      (error) => {
        unsubscribe();
        reject(error);
      }
    );
  });
}
