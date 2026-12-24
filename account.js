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
const authSection = document.getElementById("auth-section");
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

// Normalize older content type labels when matching submissions to published items.
function normalizeContentType(type) {
  const value = String(type || "").trim().toLowerCase();
  if (["recipe", "recipes"].includes(value)) return "recipe";
  if (["tip", "tips", "trick", "tips & tricks"].includes(value)) return "tip";
  if (["other", "rec", "recs", "go-to", "go-tos", "go-to's", "recommendation"].includes(value)) {
    return "other";
  }
  return value;
}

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

// Create a submission entry. Approved items only link to a public page
// when a matching publishedItems document actually exists.
function createSubmissionEntry(item) {
  const entry = document.createElement("div");
  entry.className = "account-entry";

  const titleText = item.name || item.title || "untitled submission";

  if (item.status === "approved" && item.isPublished && item.publishedItemId) {
    const link = document.createElement("a");
    link.href = item.type === "recipe"
      ? `recipe.html?id=${encodeURIComponent(item.publishedItemId)}`
      : item.type === "tip"
        ? `tip.html?id=${encodeURIComponent(item.publishedItemId)}`
        : `go-to.html?id=${encodeURIComponent(item.publishedItemId)}`;
    link.textContent = titleText;
    entry.appendChild(link);
  } else {
    const heading = document.createElement("strong");
    heading.textContent = titleText;
    entry.appendChild(heading);
  }

  const typeLabel = item.type === "recipe"
    ? "recipe"
    : item.type === "tip" ? "tip & trick" : "rec";

  const description = document.createElement("p");
  description.textContent =
    `${typeLabel} / ${item.category || "uncategorized"} · submitted by ${item.submittedBy || "anonymous"}`;
  entry.appendChild(description);

  let status = "awaiting approval";
  if (item.status === "approved" && item.isPublished) {
    status = "✓ published";
  } else if (item.status === "approved") {
    status = "approved · awaiting publication";
  } else if (item.status === "rejected") {
    status = "not published";
  }

  const statusBadge = document.createElement("span");
  statusBadge.className = "account-status";
  statusBadge.textContent = status;
  entry.appendChild(statusBadge);

  return entry;
}

// Load this user's submissions
async function loadSubmissions(user) {
  submissionsList.innerHTML = "<p>loading your submissions...</p>";

  try {
    const submissionsQuery = query(
      collection(db, "submissions"),
      where("userId", "==", user.uid)
    );

    const [snapshot, publishedSnapshot] = await Promise.all([
      getDocs(submissionsQuery),
      getDocs(collection(db, "publishedItems"))
    ]);

    const publishedIds = new Map();
    const publishedRecords = publishedSnapshot.docs.map(publishedDoc => ({
      id: publishedDoc.id,
      ...publishedDoc.data()
    }));

    publishedRecords.forEach(publishedItem => {
      publishedIds.set(publishedItem.id, publishedItem.id);
      if (publishedItem.submissionId) {
        publishedIds.set(publishedItem.submissionId, publishedItem.id);
      }
    });

    submissionsList.innerHTML = "";

    if (snapshot.empty) {
      submissionsList.textContent =
        "you haven't added anything yet. send us something good.";
      return;
    }

    const submissions = snapshot.docs.map(item => {
      const data = item.data();
      let publishedItemId = publishedIds.get(item.id) || null;

      // Support older published records that predate submissionId.
      if (!publishedItemId && data.status === "approved") {
        const signature = [
          normalizeContentType(data.type),
          data.name || data.title || "",
          data.category || "",
          data.submittedBy || ""
        ].map(value => String(value).trim().toLowerCase()).join("|");

        const match = publishedRecords.find(publishedItem => {
          const publishedSignature = [
            normalizeContentType(publishedItem.type),
            publishedItem.name || publishedItem.title || "",
            publishedItem.category || "",
            publishedItem.submittedBy || ""
          ].map(value => String(value).trim().toLowerCase()).join("|");

          return publishedSignature === signature;
        });

        if (match) publishedItemId = match.id;
      }

      return {
        id: item.id,
        ...data,
        isPublished: Boolean(publishedItemId),
        publishedItemId
      };
    });

    submissions.sort((a, b) => {
      const dateA = a.submittedAt?.toMillis?.() || 0;
      const dateB = b.submittedAt?.toMillis?.() || 0;
      return dateB - dateA;
    });

    submissions.forEach(item => {
      submissionsList.appendChild(createSubmissionEntry(item));
    });

  } catch (error) {
    console.error("Could not load submissions:", error);
    submissionsList.textContent =
      "sorry, we couldn't load your submissions.";
  }
}

// Load this user's favorites
async function loadFavorites(user) {
  favoritesList.innerHTML = "<p>loading your favorites...</p>";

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
        "you haven't saved anything yet. go explore and save your favorites as you browse.";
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
      } else if (item.itemId) {
        link.href = `go-to.html?id=${encodeURIComponent(item.itemId)}`;
      } else {
        link.href = "#";
      }

      const details = document.createElement("p");
      const typeLabel = item.type === "recipe"
        ? "recipe"
        : item.type === "tip" ? "tip & trick" : "rec";
      details.textContent = item.category
        ? `${typeLabel} / ${item.category}`
        : typeLabel;

      entry.appendChild(link);
      entry.appendChild(details);
      favoritesList.appendChild(entry);
    });

  } catch (error) {
    console.error("Could not load favorites:", error);
    favoritesList.textContent =
      "sorry, we couldn't load your favorites.";
  }
}

// SIGN IN WITH EMAIL AND PASSWORD
loginForm.addEventListener("submit", async event => {
  event.preventDefault();

  try {
    showMessage("signing in...");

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
    showMessage("you're signed in.");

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
      showMessage("please enter your email and password first.");
      return;
    }

    showMessage("creating your account...");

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
      "your account has been created! check your inbox for a verification email."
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
    showMessage("please enter your email address first.");
    emailInput.focus();
    return;
  }

  try {
    resetButton.disabled = true;
    showMessage("sending password reset email...");

    await sendPasswordResetEmail(auth, email);

    showMessage("password reset email sent! check your inbox.");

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
    showMessage("opening google sign-in...");

    if (auth.currentUser?.isAnonymous) {
      await signOut(auth);
    }

    const result = await signInWithPopup(
      auth,
      googleProvider
    );

    await saveUserProfile(result.user);
    showMessage("you're signed in.");

  } catch (error) {
    console.error("Google sign-in error:", error);
    showMessage(getFriendlyError(error));
  }
});

// RESEND VERIFICATION EMAIL
resendVerificationButton.addEventListener("click", async () => {
  const user = auth.currentUser;

  if (!user || user.isAnonymous) {
    showMessage("please sign in first.");
    return;
  }

  try {
    resendVerificationButton.disabled = true;
    await sendEmailVerification(user);
    showMessage("verification email sent! check your inbox.");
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
    showMessage("you've signed out.");
  } catch (error) {
    console.error("Sign-out error:", error);
    showMessage("couldn't sign out. please try again.");
  }
});

// UPDATE PAGE WHEN AUTHENTICATION CHANGES
onAuthStateChanged(auth, async user => {
  if (user && !user.isAnonymous) {
    try {
      await user.reload();

      if (authSection) authSection.hidden = true;
      signedInSection.hidden = false;

      userEmail.textContent = `signed in as ${user.email}`;

      if (user.emailVerified) {
        verificationStatus.textContent = "✓ your email is verified!";
        resendVerificationButton.hidden = true;
      } else {
        verificationStatus.textContent =
          "your email hasn't been verified yet.";
        resendVerificationButton.hidden = false;
      }

      await Promise.all([
        loadSubmissions(user),
        loadFavorites(user)
      ]);

    } catch (error) {
      console.error("Account page error:", error);
      showMessage("something went wrong loading your account.");
    }

  } else {
    if (authSection) authSection.hidden = false;
    signedInSection.hidden = true;

    userEmail.textContent = "";
    verificationStatus.textContent = "";
    resendVerificationButton.hidden = true;

    submissionsList.innerHTML = "";
    favoritesList.innerHTML = "";
  }
});
