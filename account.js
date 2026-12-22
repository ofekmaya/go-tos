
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

// Page elements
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

// Display messages
function showMessage(text) {
  message.textContent = text;
}

// Friendly error messages
function getFriendlyError(error) {
  const messages = {
    "auth/email-already-in-use": "An account already exists with this email. Try signing in.",
    "auth/invalid-email": "Please enter a valid email address.",
    "auth/weak-password": "Please choose a stronger password.",
    "auth/invalid-credential": "Email or password is incorrect.",
    "auth/popup-closed-by-user": "The Google sign-in window was closed.",
    "auth/unauthorized-domain": "This website isn't authorized in Firebase yet.",
    "auth/too-many-requests": "Too many attempts. Please try again later.",
    "auth/network-request-failed": "Network error. Please check your connection.",
    "auth/operation-not-allowed": "This sign-in method isn't enabled in Firebase."
  };

  return messages[error.code] || "Something went wrong. Please try again.";
}

// Save user profile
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

// SIGN IN WITH EMAIL AND PASSWORD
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
    console.error("Sign-in error:", error);
    showMessage(getFriendlyError(error));
  }
});

// CREATE ACCOUNT
signupButton.addEventListener("click", async () => {
  try {
    const email = emailInput.value.trim();
    const password = passwordInput.value;

    if (!email || !password) {
      showMessage("Please enter your email and password first.");
      return;
    }

    showMessage("Creating your account...");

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

  } catch (error) {
    console.error("Account creation error:", error);
    showMessage(getFriendlyError(error));
  }
});

// RESET PASSWORD
resetButton.addEventListener("click", async (event) => {
  event.preventDefault();

  const email = emailInput.value.trim();

  if (!email) {
    showMessage("Please enter your email address first.");
    emailInput.focus();
    return;
  }

  try {
    resetButton.disabled = true;
    showMessage("Sending password reset email...");

    await sendPasswordResetEmail(auth, email);

    showMessage("Password reset email sent! Check your inbox.");

  } catch (error) {
    console.error("Password reset error:", error);
    showMessage(getFriendlyError(error));

  } finally {
    resetButton.disabled = false;
  }
});

// SIGN IN WITH GOOGLE
googleButton.addEventListener("click", async () => {
  try {
    showMessage("Opening Google sign-in...");

    const result = await signInWithPopup(auth, googleProvider);

    await saveUserProfile(result.user);

    showMessage("You're signed in!");

  } catch (error) {
    console.error("Google sign-in error:", error);
    showMessage(getFriendlyError(error));
  }
});

// RESEND VERIFICATION EMAIL
resendVerificationButton.addEventListener("click", async () => {
  const user = auth.currentUser;

  if (!user) {
    showMessage("Please sign in first.");
    return;
  }

  try {
    resendVerificationButton.disabled = true;

    await sendEmailVerification(user);

    showMessage("Verification email sent! Check your inbox.");

  } catch (error) {
    console.error("Verification email error:", error);
    showMessage(getFriendlyError(error));

  } finally {
    resendVerificationButton.disabled = false;
  }
});

// SIGN OUT
logoutButton.addEventListener("click", async () => {
  try {
    await signOut(auth);
    showMessage("You've signed out.");

  } catch (error) {
    console.error("Sign-out error:", error);
    showMessage("Couldn't sign out. Please try again.");
  }
});

// UPDATE PAGE WHEN AUTHENTICATION CHANGES
onAuthStateChanged(auth, async (user) => {
  if (user) {
    try {
      await user.reload();
    } catch (error) {
      console.error("Could not refresh user information:", error);
    }

    loginForm.hidden = true;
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
    googleButton.hidden = false;
    signedInSection.hidden = true;
  }
});
