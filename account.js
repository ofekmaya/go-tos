
import {
  createUserWithEmailAndPassword,
  signInWithEmailAndPassword,
  signInWithPopup,
  sendPasswordResetEmail,
  signOut,
  onAuthStateChanged
} from "https://www.gstatic.com/firebasejs/13.5.1/firebase-auth.js";

import {
  createUserWithEmailAndPassword,
  signInWithEmailAndPassword,
  signInWithPopup,
  sendPasswordResetEmail,
  sendEmailVerification,
  signOut,
  onAuthStateChanged
} from "https://www.gstatic.com/firebasejs/13.5.1/firebase-auth.js";

import {
  doc,
  setDoc,
  serverTimestamp
} from "https://www.gstatic.com/firebasejs/13.5.1/firebase-firestore.js";

import { auth, db, googleProvider } from "./firebase.js";

const loginForm = document.getElementById("login-form");
const emailInput = document.getElementById("email");
const passwordInput = document.getElementById("password");

const signupButton = document.getElementById("signup-button");
const resetButton = document.getElementById("reset-button");
const googleButton = document.getElementById("google-button");
const logoutButton = document.getElementById("logout-button");

const message = document.getElementById("account-message");
const signedInSection = document.getElementById("signed-in-section");
const userEmail = document.getElementById("user-email");
const verificationStatus = document.getElementById("verification-status");
const resendVerificationButton = document.getElementById("resend-verification-button");

function showMessage(text) {
  message.textContent = text;
}

function getFriendlyError(error) {
  const messages = {
    "auth/email-already-in-use": "An account already exists with this email. Try signing in.",
    "auth/invalid-email": "Please enter a valid email address.",
    "auth/weak-password": "Please choose a stronger password.",
    "auth/invalid-credential": "Email or password is incorrect.",
    "auth/popup-closed-by-user": "The Google sign-in window was closed.",
    "auth/unauthorized-domain": "This website isn't authorized in Firebase yet."
  };

  return messages[error.code] || "Something went wrong. Please try again.";
}

async function saveUserProfile(user) {
  await setDoc(
    doc(db, "users", user.uid),
    {
      email: user.email || "",
      displayName: user.displayName || "",
      updatedAt: serverTimestamp()
    },
    { merge: true }
  );
}

// Sign in with email and password
loginForm.addEventListener("submit", async (event) => {
  event.preventDefault();

  try {
    showMessage("Signing in...");

    const email = emailInput.value.trim();
    const password = passwordInput.value;

    const result = await signInWithEmailAndPassword(
      auth,
      email,
      password
    );

    await saveUserProfile(result.user);
    showMessage("You're signed in!");
  } catch (error) {
    showMessage(getFriendlyError(error));
  }
});

// Create a new account
signupButton.addEventListener("click", async () => {
  try {
    showMessage("Creating your account...");

    const email = emailInput.value.trim();
    const password = passwordInput.value;

    if (!email || !password) {
      showMessage("Please enter your email and password first.");
      return;
    }

    const result = await createUserWithEmailAndPassword(
      auth,
      email,
      password
    );

    await saveUserProfile(result.user);

await sendEmailVerification(result.user);

showMessage(
  "Your account has been created! Check your inbox for a verification email."
);


// Reset password
if (resetButton) {
  resetButton.addEventListener("click", async (event) => {
    event.preventDefault();

    const email = emailInput.value.trim();

    if (!email) {
      showMessage("Please enter your email address first.");
      emailInput.focus();
      return;
    }

    resetButton.disabled = true;
    showMessage("Sending password reset email...");

    try {
      await sendPasswordResetEmail(auth, email);
      showMessage("Password reset email sent! Check your inbox.");
    } catch (error) {
      console.error("Password reset error:", error);
      showMessage(
        `${error.code || "Error"}: ${error.message || "Please try again."}`
      );
    } finally {
      resetButton.disabled = false;
    }
  });
}

// Sign in with Google
googleButton.addEventListener("click", async () => {
  try {
    showMessage("Opening Google sign-in...");

    const result = await signInWithPopup(auth, googleProvider);

    await saveUserProfile(result.user);
    showMessage("You're signed in!");
  } catch (error) {
    showMessage(getFriendlyError(error));
  }
});

    // Resend verification email
resendVerificationButton.addEventListener("click", async () => {
  const user = auth.currentUser;

  if (!user) return;

  try {
    await sendEmailVerification(user);
    showMessage("Verification email sent! Check your inbox.");
  } catch (error) {
    console.error("Verification email error:", error);
    showMessage(getFriendlyError(error));
  }
});
    
// Sign out
logoutButton.addEventListener("click", async () => {
  try {
    await signOut(auth);
    showMessage("You've signed out.");
  } catch (error) {
    showMessage("Couldn't sign out. Please try again.");
  }
});

// Update the page when authentication changes
// Update the page when authentication changes
onAuthStateChanged(auth, async (user) => {
  if (user) {
    await user.reload();

    loginForm.hidden = true;
    signupButton.hidden = true;
    googleButton.hidden = true;

    signedInSection.hidden = false;
    userEmail.textContent = `Signed in as ${user.email}`;

    if (user.emailVerified) {
      verificationStatus.textContent = "✓ Your email is verified!";
      resendVerificationButton.hidden = true;
    } else {
      verificationStatus.textContent = "Your email hasn't been verified yet.";
      resendVerificationButton.hidden = false;
    }

  } else {
    loginForm.hidden = false;
    signupButton.hidden = false;
    googleButton.hidden = false;

    signedInSection.hidden = true;
  }
});
