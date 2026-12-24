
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
    return item.name || item.title || "untitled rec";
  }

  // =========================================
  // FAVORITES
  // =========================================

  function renderFavoriteButton() {
    const button = document.getElementById("go-to-favorite");

    if (!button) return;

    if (!currentUser) {
      button.textContent = "♡ sign in to save";
      button.title = "sign in to save this rec";
      return;
    }

    button.textContent = isFavorite
      ? "♥ saved"
      : "♡ save this rec";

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

      alert("sorry, we couldn't update your favorites. please try again.");
    }
  }

  // =========================================
  // DISPLAY GO-TO
  // =========================================

  function renderItem() {
    if (!item) return;

    document.title = `${getTitle(item)} — go-to's`;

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

        ${item.photoURL
          ? `
            <div class="rec-photo-section">
              <img
                class="rec-submitted-photo"
                src="${escapeHTML(item.photoURL)}"
                alt="${escapeHTML(getTitle(item))}"
                loading="lazy"
              >
            </div>
          `
          : ""
        }

        <div class="tip-full-description">
          ${escapeHTML(item.description || "No description provided.")}
        </div>

        <div class="tip-full-actions">
          <button type="button" id="go-to-favorite">
            ♡ save this rec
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
    container.innerHTML = "<p>We couldn't find that rec.</p>";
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
      !["other", "rec"].includes(itemSnapshot.data().type)
    ) {
      container.innerHTML = "<p>this rec couldn't be found.</p>";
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
      currentUser = user && !user.isAnonymous ? user : null;
      isFavorite = false;

      if (currentUser) {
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
      <p>something went wrong loading this rec. please try again later.</p>
    `;
  }

});
