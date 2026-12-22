
import { initializeApp } from "https://www.gstatic.com/firebasejs/13.5.1/firebase-app.js";

import {
  getAuth,
  GoogleAuthProvider
} from "https://www.gstatic.com/firebasejs/13.5.1/firebase-auth.js";

import {
  getFirestore
} from "https://www.gstatic.com/firebasejs/13.5.1/firebase-firestore.js";

// Your Firebase project configuration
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

// Initialize authentication
export const auth = getAuth(app);

// Set up Google sign-in
export const googleProvider = new GoogleAuthProvider();

// Initialize database
export const db = getFirestore(app);
