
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
  serverTimestamp,
  collection,
  getDocs,
  query,
  where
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

const submissionsList = document.getElementById("my-submissions-list");
const favoritesList = document.getElementById("my-favorites-list");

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
    "auth/operation-not-allowed": "This sign-in method isn't enabled in Firebase.",
    "auth/account-exists-with-different-credential": "An account already exists with this email. Try signing in another way."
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

// Create a submission or favorite entry
function createEntry(title, details, status = "") {
  const entry = document.createElement("div");
  entry.className = "account-entry";

  const heading = document.createElement("strong");
  heading.textContent = title;

  const description = document.createElement("p");
  description.textContent = details;

  entry.appendChild(heading);
  entry.appendChild(description);

  if (status) {
    const statusText = document.createElement("p");
    statusText.className = "account-entry-status";
    statusText.textContent = status;
    entry.appendChild(statusText);
  }

  return entry;
}

// Load this user's submissions
async function loadSubmissions(user) {
  submissionsList.innerHTML = "<p>Loading your submissions...</p>";

  try {
    const submissionsQuery = query(
      collection(db, "submissions"),
      where("userId", "==", user.uid)
    );

    const snapshot = await getDocs(submissionsQuery);

    submissionsList.innerHTML = "";

    if (snapshot.empty) {
      submissionsList.textContent =
        "You haven't submitted anything yet. Send us something good! ♡";
      return;
    }

    const submissions = snapshot.docs.map(item => item.data());

    submissions.sort((a, b) => {
      const dateA = a.submittedAt?.toMillis?.() || 0;
      const dateB = b.submittedAt?.toMillis?.() || 0;
      return dateB - dateA;
    });

    submissions.forEach(item => {
      const type = item.type === "recipe"
        ? "RECIPE"
        : item.type === "tip"
          ? "TIP"
          : "GO-TO";

      let status = "awaiting approval";

      if (item.status === "approved") {
        status = "✓ approved";
      } else if (item.status === "rejected") {
        status = "not published";
      }

      submissionsList.appendChild(
        createEntry(
          item.name || "Untitled submission",
          `${type} / ${item.category || "uncategorized"} · submitted by ${item.submittedBy || "anonymous"}`,
          status
        )
      );
    });

  } catch (error) {
    console.error("Could not load submissions:", error);
    submissionsList.textContent =
      "Sorry, we couldn't load your submissions.";
  }
}

// Load this user's favorites
async function loadFavorites(user) {
  favoritesList.innerHTML = "<p>Loading your favorites...</p>";

  try {
    const favoritesRef = collection(
      db,
      "users",
      user.uid,
      "favorites"
    );

    const snapshot = await getDocs(favoritesRef);

    favoritesList.innerHTML = "";

    if (snapshot.empty) {
      favoritesList.textContent =
        "You haven't saved anything yet. Go explore and give some hearts! ♡";
      return;
    }

    snapshot.docs.forEach(favoriteDoc => {
      const item = favoriteDoc.data();

      const entry = document.createElement("div");
      entry.className = "account-entry";

      const link = document.createElement("a");
      link.className = "recipe-title-link";
      link.textContent = item.title || "Saved go-to";

      if (item.type === "recipe" && item.itemId) {
        link.href = `recipe.html?id=${encodeURIComponent(item.itemId)}`;

      } else if (item.type === "tip" && item.itemId) {
        link.href = `tip.html?id=${encodeURIComponent(item.itemId)}`;

      } else if (item.type === "other" && item.itemId) {
        link.href = `go-to.html?id=${encodeURIComponent(item.itemId)}`;

      } else {
        link.href = "#";
      }

      const details = document.createElement("p");

      let typeLabel = "GO-TO";

      if (item.type === "recipe") {
        typeLabel = "RECIPE";
      } else if (item.type === "tip") {
        typeLabel = "TIP";
      }

      details.textContent =
        `${typeLabel} / ${item.category || ""}`;

      entry.appendChild(link);
      entry.appendChild(details);
      favoritesList.appendChild(entry);
    });

  } catch (error) {
    console.error("Could not load favorites:", error);
    favoritesList.textContent =
      "Sorry, we couldn't load your favorites.";
  }
}

// SIGN IN WITH EMAIL AND PASSWORD
loginForm.addEventListener("submit", async event => {
  event.preventDefault();

  try {
    showMessage("Signing in...");

    const email = emailInput.value.trim();
    const password = passwordInput.value;

    if (auth.currentUser?.isAnonymous) {
      await signOut(auth);
    }

    const result = await signInWithEmailAndPassword(
      auth,
      email,
      password
    );

    await saveUserProfile(result.user);
    showMessage("You're signed in! ♡");

  } catch (error) {
    console.error("Sign-in error:", error);
    showMessage(getFriendlyError(error));
  }
});

// CREATE A NEW ACCOUNT
signupButton.addEventListener("click", async () => {
  try {
    const email = emailInput.value.trim();
    const password = passwordInput.value;

    if (!email || !password) {
      showMessage("Please enter your email and password first.");
      return;
    }

    showMessage("Creating your account...");

    if (auth.currentUser?.isAnonymous) {
      await signOut(auth);
    }

    const result = await createUserWithEmailAndPassword(
      auth,
      email,
      password
    );

    await saveUserProfile(result.user);
    await sendEmailVerification(result.user);

    showMessage(
      "Your account has been created! Check your inbox for a verification email. ♡"
    );

  } catch (error) {
    console.error("Account creation error:", error);
    showMessage(getFriendlyError(error));
  }
});

// RESET PASSWORD
resetButton.addEventListener("click", async event => {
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

    if (auth.currentUser?.isAnonymous) {
      await signOut(auth);
    }

    const result = await signInWithPopup(
      auth,
      googleProvider
    );

    await saveUserProfile(result.user);
    showMessage("You're signed in! ♡");

  } catch (error) {
    console.error("Google sign-in error:", error);
    showMessage(getFriendlyError(error));
  }
});

// RESEND VERIFICATION EMAIL
resendVerificationButton.addEventListener("click", async () => {
  const user = auth.currentUser;

  if (!user || user.isAnonymous) {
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
onAuthStateChanged(auth, async user => {
  if (user && !user.isAnonymous) {
    try {
      await user.reload();

      loginForm.hidden = true;
      googleButton.hidden = true;
      signedInSection.hidden = false;

      userEmail.textContent = `Signed in as ${user.email}`;

      if (user.emailVerified) {
        verificationStatus.textContent = "✓ Your email is verified!";
        resendVerificationButton.hidden = true;
      } else {
        verificationStatus.textContent =
          "Your email hasn't been verified yet.";
        resendVerificationButton.hidden = false;
      }

      await Promise.all([
        loadSubmissions(user),
        loadFavorites(user)
      ]);

    } catch (error) {
      console.error("Account page error:", error);
      showMessage("Something went wrong loading your account.");
    }

  } else {
    loginForm.hidden = false;
    googleButton.hidden = false;
    signedInSection.hidden = true;

    userEmail.textContent = "";
    verificationStatus.textContent = "";
    resendVerificationButton.hidden = true;

    submissionsList.innerHTML = "";
    favoritesList.innerHTML = "";
  }
});
