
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

  const container = document.getElementById("go-to-page");

  const params = new URLSearchParams(window.location.search);
  const itemId = params.get("id");

  let item = null;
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
    return item.name || item.title || "Untitled go-to";
  }

  // =========================================
  // FAVORITES
  // =========================================

  function renderFavoriteButton() {
    const button = document.getElementById("go-to-favorite");

    if (!button) return;

    if (!currentUser) {
      button.textContent = "♡ sign in to save";
      button.title = "Sign in to save this go-to";
      return;
    }

    button.textContent = isFavorite
      ? "♥ saved"
      : "♡ save this go-to";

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
      itemId
    );

    try {
      if (isFavorite) {
        await deleteDoc(favoriteRef);
        isFavorite = false;

      } else {
        await setDoc(favoriteRef, {
          itemId: itemId,
          title: getTitle(item),
          type: "other",
          category: item.category || "",
          submittedBy: item.submittedBy || "",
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
  // DISPLAY GO-TO
  // =========================================

  function renderItem() {
    if (!item) return;

    const categories = String(item.category || "")
      .split(",")
      .map(category => category.trim())
      .filter(Boolean);

    container.innerHTML = `
      <article class="tip-full">

        <div class="tip-full-category">
          ${categories.map(escapeHTML).join(" · ") || "miscellaneous"}
        </div>

        <h2 class="page-heading">
          ${escapeHTML(getTitle(item))}
        </h2>

        <p class="tip-full-byline">
          shared by ${escapeHTML(item.submittedBy || "a friend")}
        </p>

        <div class="tip-full-description">
          ${escapeHTML(item.description || "No description provided.")}
        </div>

        <div class="tip-full-actions">
          <button type="button" id="go-to-favorite">
            ♡ save this go-to
          </button>
        </div>

      </article>
    `;

    renderFavoriteButton();

    document.getElementById("go-to-favorite")
      .addEventListener("click", toggleFavorite);
  }

  // =========================================
  // LOAD GO-TO
  // =========================================

  if (!itemId) {
    container.innerHTML = "<p>We couldn't find that go-to.</p>";
    return;
  }

  try {

    const itemRef = doc(
      db,
      "publishedItems",
      itemId
    );

    const itemSnapshot = await getDoc(itemRef);

    if (
      !itemSnapshot.exists() ||
      itemSnapshot.data().type !== "other"
    ) {
      container.innerHTML = "<p>This go-to couldn't be found.</p>";
      return;
    }

    item = {
      id: itemSnapshot.id,
      ...itemSnapshot.data()
    };

    renderItem();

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
            itemId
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
    console.error("Could not load go-to:", error);

    container.innerHTML = `
      <p>Something went wrong loading this go-to. Please try again later.</p>
    `;
  }

});
