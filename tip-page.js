
import {
  doc,
  getDoc,
  setDoc,
  deleteDoc,
  serverTimestamp
} from "https://www.gstatic.com/firebasejs/13.5.1/firebase-firestore.js";

import {
  onAuthStateChanged
} from "https://www.gstatic.com/firebasejs/13.5.1/firebase-auth.js";

import { auth, db } from "./firebase.js";

document.addEventListener("DOMContentLoaded", async () => {

  const container = document.getElementById("tip-page");

  const params = new URLSearchParams(window.location.search);
  const tipId = params.get("id");

  let tip = null;
  let currentUser = null;
  let isFavorite = false;

  function escapeHTML(value) {
    return String(value || "").replace(/[&<>"']/g, character => ({
      "&": "&amp;",
      "<": "&lt;",
      ">": "&gt;",
      '"': "&quot;",
      "'": "&#039;"
    })[character]);
  }

  function getTitle(item) {
    return item.name || item.title || "Untitled tip";
  }

  // =========================================
  // FAVORITES
  // =========================================

  function renderFavoriteButton() {
    const button = document.getElementById("tip-favorite");

    if (!button) return;

    if (!currentUser) {
      button.textContent = "♡ sign in to save";
      button.title = "Sign in to save this tip";
      return;
    }

    button.textContent = isFavorite
      ? "♥ saved"
      : "♡ save this tip";

    button.title = isFavorite
      ? "Remove from favorites"
      : "Add to favorites";
  }

  async function toggleFavorite() {
    if (!currentUser) {
      window.location.href = "account.html";
      return;
    }

    const favoriteRef = doc(
      db,
      "users",
      currentUser.uid,
      "favorites",
      tipId
    );

    try {
      if (isFavorite) {
        await deleteDoc(favoriteRef);
        isFavorite = false;

      } else {
        await setDoc(favoriteRef, {
          itemId: tipId,
          title: getTitle(tip),
          type: "tip",
          category: tip.category || "",
          submittedBy: tip.submittedBy || "",
          savedAt: serverTimestamp()
        });

        isFavorite = true;
      }

      renderFavoriteButton();

    } catch (error) {
      console.error("Could not update favorite:", error);

      alert("Sorry, we couldn't update your favorites. Please try again.");
    }
  }

  // =========================================
  // DISPLAY TIP
  // =========================================

  function renderTip() {
    if (!tip) return;

    const categories = String(tip.category || "")
      .split(",")
      .map(category => category.trim())
      .filter(Boolean);

    container.innerHTML = `
      <article class="tip-full">

        <div class="tip-full-category">
          ${categories.map(escapeHTML).join(" · ") || "miscellaneous"}
        </div>

        <h2 class="page-heading">
          ${escapeHTML(getTitle(tip))}
        </h2>

        <p class="tip-full-byline">
          shared by ${escapeHTML(tip.submittedBy || "a friend")}
        </p>

        <div class="tip-full-description">
          ${escapeHTML(tip.description || "No description provided.")}
        </div>

        <div class="tip-full-actions">
          <button type="button" id="tip-favorite">
            ♡ save this tip
          </button>
        </div>

      </article>
    `;

    renderFavoriteButton();

    document.getElementById("tip-favorite")
      .addEventListener("click", toggleFavorite);
  }

  // =========================================
  // LOAD TIP
  // =========================================

  if (!tipId) {
    container.innerHTML = "<p>We couldn't find that tip.</p>";
    return;
  }

  try {

    const tipRef = doc(
      db,
      "publishedItems",
      tipId
    );

    const tipSnapshot = await getDoc(tipRef);

    if (
      !tipSnapshot.exists() ||
      tipSnapshot.data().type !== "tip"
    ) {
      container.innerHTML = "<p>This tip couldn't be found.</p>";
      return;
    }

    tip = {
      id: tipSnapshot.id,
      ...tipSnapshot.data()
    };

    renderTip();

    // =========================================
    // AUTHENTICATION
    // =========================================

    onAuthStateChanged(auth, async user => {
      currentUser = user;
      isFavorite = false;

      if (user) {
        try {
          const favoriteRef = doc(
            db,
            "users",
            user.uid,
            "favorites",
            tipId
          );

          const favoriteSnapshot = await getDoc(favoriteRef);

          isFavorite = favoriteSnapshot.exists();

        } catch (error) {
          console.error("Could not check favorite:", error);
        }
      }

      renderFavoriteButton();
    });

  } catch (error) {
    console.error("Could not load tip:", error);

    container.innerHTML = `
      <p>Something went wrong loading this tip. Please try again later.</p>
    `;
  }

});
