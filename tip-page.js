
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
import {
  escapeHTML,
  getItemTitle,
  loadPublishedItemById
} from "./content.js";

document.addEventListener("DOMContentLoaded", async () => {

  const container = document.getElementById("tip-page");
  const params = new URLSearchParams(window.location.search);
  const tipId = params.get("id");

  let tip = null;
  let currentUser = null;
  let isFavorite = false;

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
          title: getItemTitle(tip, "Untitled tip"),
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
      alert("sorry, we couldn't update your favorites. please try again.");
    }
  }

  // =========================================
  // DISPLAY TIP
  // =========================================

  function renderTip() {
    if (!tip) return;

    const title = getItemTitle(tip, "Untitled tip");
    document.title = `${title} — go-to's`;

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
          ${escapeHTML(title)}
        </h2>

        <p class="tip-full-byline">
          shared by ${escapeHTML(tip.submittedBy || "a friend")}
        </p>

        ${tip.photoURL
          ? `
            <div class="tip-photo-section">
              <img
                class="tip-submitted-photo"
                src="${escapeHTML(tip.photoURL)}"
                alt="${escapeHTML(title)}"
                loading="lazy"
              >
            </div>
          `
          : ""
        }

        <div class="tip-full-description">
          ${escapeHTML(tip.description || "No description provided.")}
        </div>

        <div class="tip-full-actions">
          <button type="button" id="tip-favorite" class="classic-button">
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
    const remoteItem = await loadPublishedItemById(db, tipId);

    if (!remoteItem || remoteItem.displayType !== "tip") {
      container.innerHTML = "<p>This tip couldn't be found.</p>";
      return;
    }

    tip = remoteItem;
    renderTip();

    onAuthStateChanged(auth, async user => {
      currentUser = user && !user.isAnonymous ? user : null;
      isFavorite = false;

      if (currentUser) {
        try {
          const favoriteRef = doc(
            db,
            "users",
            currentUser.uid,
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
