
import {
  createUserWithEmailAndPassword,
  signInWithEmailAndPassword,
  signInWithPopup,
  sendPasswordResetEmail,
  sendEmailVerification,
  signOut,
  onAuthStateChanged,
  EmailAuthProvider,
  linkWithCredential,
  linkWithPopup
} from "https://www.gstatic.com/firebasejs/13.5.1/firebase-auth.js";

import {
  doc,
  setDoc,
  serverTimestamp,
  collection,
  getDocs
} from "https://www.gstatic.com/firebasejs/13.5.1/firebase-firestore.js";

import { auth, db, googleProvider } from "./firebase.js";


// =========================================
// PAGE ELEMENTS
// =========================================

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

const submissionsList = document.getElementById("my-submissions-list");
const favoritesList = document.getElementById("my-favorites-list");


// =========================================
// MESSAGES AND ERRORS
// =========================================

function showMessage(text) {
  message.textContent = text;
}

function getFriendlyError(error) {
  const messages = {
    "auth/email-already-in-use":
      "An account already exists with this email. Try signing in.",

    "auth/invalid-email":
      "Please enter a valid email address.",

    "auth/weak-password":
      "Please choose a stronger password.",

    "auth/invalid-credential":
      "Email or password is incorrect.",

    "auth/popup-closed-by-user":
      "The Google sign-in window was closed.",

    "auth/unauthorized-domain":
      "This website isn't authorized in Firebase yet.",

    "auth/too-many-requests":
      "Too many attempts. Please try again later.",

    "auth/network-request-failed":
      "Network error. Please check your connection.",

    "auth/operation-not-allowed":
      "This sign-in method isn't enabled in Firebase.",

    "auth/credential-already-in-use":
      "This email already belongs to another account. Please sign in to that account instead."
  };

  return messages[error.code] ||
    "Something went wrong. Please try again.";
}


// =========================================
// SAVE USER PROFILE
// =========================================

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


// =========================================
// LOAD MY SUBMISSIONS
// =========================================

async function loadMySubmissions(user) {
  submissionsList.innerHTML = "";

  try {
    const submissionsRef = collection(db, "submissions");

    const snapshot = await getDocs(submissionsRef);

    const submissions = snapshot.docs
      .map(document => ({
        id: document.id,
        ...document.data()
      }))
      .filter(item => item.userId === user.uid)
      .sort((a, b) => {
        const dateA = a.submittedAt?.toMillis?.() || 0;
        const dateB = b.submittedAt?.toMillis?.() || 0;

        return dateB - dateA;
      });

    if (submissions.length === 0) {
      submissionsList.innerHTML =
        '<p class="account-empty">you haven\'t submitted anything yet. go share something! ♡</p>';

      return;
    }

    submissions.forEach(item => {
      const entry = document.createElement("div");
      entry.className = "account-entry";

      const title = document.createElement("strong");
      title.textContent = item.name || "untitled submission";

      const details = document.createElement("p");
      details.textContent =
        `${item.type || "submission"} / ${item.category || "uncategorized"}`;

      const status = document.createElement("span");
      status.className = "account-status";
      status.textContent = item.status || "pending";

      entry.appendChild(title);
      entry.appendChild(details);
      entry.appendChild(status);

      submissionsList.appendChild(entry);
    });

  } catch (error) {
    console.error("Could not load submissions:", error);

    submissionsList.innerHTML =
      '<p class="account-empty">could not load your submissions. please try again.</p>';
  }
}


// =========================================
// LOAD MY FAVORITES
// =========================================

async function loadMyFavorites(user) {
  favoritesList.innerHTML = "";

  try {
    const favoritesRef = collection(
      db,
      "users",
      user.uid,
      "favorites"
    );

    const snapshot = await getDocs(favoritesRef);

    const favorites = snapshot.docs.map(document => ({
      id: document.id,
      ...document.data()
    }));

    if (favorites.length === 0) {
      favoritesList.innerHTML =
        '<p class="account-empty">you haven\'t saved anything yet. go explore and give some hearts! ♥</p>';

      return;
    }

    favorites.forEach(item => {
      const entry = document.createElement("div");
      entry.className = "account-entry";

      const link = document.createElement("a");

      link.className = "recipe-title-link";
      link.textContent = item.title || "saved go-to";

      if (item.type === "recipe" && item.itemId) {
        link.href =
          `recipe.html?id=${encodeURIComponent(item.itemId)}`;

      } else if (item.type === "tip" && item.itemId) {
        link.href =
          `tip.html?id=${encodeURIComponent(item.itemId)}`;

      } else {
        link.href = "#";
      }

      const details = document.createElement("p");

      details.textContent =
        `${item.type || "go-to"} / ${item.category || ""}`;

      entry.appendChild(link);
      entry.appendChild(details);

      favoritesList.appendChild(entry);
    });

  } catch (error) {
    console.error("Could not load favorites:", error);

    favoritesList.innerHTML =
      '<p class="account-empty">could not load your favorites. please try again.</p>';
  }
}


// =========================================
// LOAD ACCOUNT DASHBOARD
// =========================================

async function loadAccountDashboard(user) {
  await Promise.all([
    loadMySubmissions(user),
    loadMyFavorites(user)
  ]);
}


// =========================================
// SIGN IN WITH EMAIL AND PASSWORD
// =========================================

loginForm.addEventListener("submit", async event => {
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


// =========================================
// CREATE ACCOUNT
// =========================================

signupButton.addEventListener("click", async () => {
  try {
    const email = emailInput.value.trim();
    const password = passwordInput.value;

    if (!email || !password) {
      showMessage("Please enter your email and password first.");
      return;
    }

    showMessage("Creating your account...");

    let user;

    // Link the existing anonymous identity to the new account.
    // This preserves submissions made during that anonymous session.

    if (auth.currentUser?.isAnonymous) {
      const credential = EmailAuthProvider.credential(
        email,
        password
      );

      const result = await linkWithCredential(
        auth.currentUser,
        credential
      );

      user = result.user;

    } else {
      const result = await createUserWithEmailAndPassword(
        auth,
        email,
        password
      );

      user = result.user;
    }

    await saveUserProfile(user);

    await sendEmailVerification(user);

    showMessage(
      "Your account has been created! Check your inbox for a verification email."
    );

  } catch (error) {
    console.error("Account creation error:", error);
    showMessage(getFriendlyError(error));
  }
});


// =========================================
// RESET PASSWORD
// =========================================

resetButton.addEventListener("click", async () => {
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


// =========================================
// GOOGLE SIGN IN
// =========================================

googleButton.addEventListener("click", async () => {
  try {
    showMessage("Opening Google sign-in...");

    let user;

    if (auth.currentUser?.isAnonymous) {
      const result = await linkWithPopup(
        auth.currentUser,
        googleProvider
      );

      user = result.user;

    } else {
      const result = await signInWithPopup(
        auth,
        googleProvider
      );

      user = result.user;
    }

    await saveUserProfile(user);

    showMessage("You're signed in!");

  } catch (error) {
    console.error("Google sign-in error:", error);
    showMessage(getFriendlyError(error));
  }
});


// =========================================
// RESEND VERIFICATION EMAIL
// =========================================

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


// =========================================
// SIGN OUT
// =========================================

logoutButton.addEventListener("click", async () => {
  try {
    await signOut(auth);

    showMessage("You've signed out.");

  } catch (error) {
    console.error("Sign-out error:", error);

    showMessage("Couldn't sign out. Please try again.");
  }
});


// =========================================
// UPDATE PAGE WHEN AUTHENTICATION CHANGES
// =========================================

onAuthStateChanged(auth, async user => {

  if (user && !user.isAnonymous) {

    try {
      await user.reload();

      loginForm.hidden = true;
      googleButton.hidden = true;
      signedInSection.hidden = false;

      userEmail.textContent =
        `signed in as ${user.email}`;

      if (user.emailVerified) {
        verificationStatus.textContent =
          "✓ your email is verified!";

        resendVerificationButton.hidden = true;

      } else {
        verificationStatus.textContent =
          "your email hasn't been verified yet.";

        resendVerificationButton.hidden = false;
      }

      await loadAccountDashboard(user);

    } catch (error) {
      console.error("Account loading error:", error);

      showMessage("Couldn't load your account. Please refresh the page.");
    }

  } else {

    // Anonymous visitors can still create or sign into an account.
    loginForm.hidden = false;
    googleButton.hidden = false;
    signedInSection.hidden = true;

    submissionsList.innerHTML = "";
    favoritesList.innerHTML = "";
  }
});
