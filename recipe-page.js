
import { auth, db } from "./firebase.js";
import {
  escapeHTML,
  getItemTitle,
  getRecipeId,
  loadPublishedItemById
} from "./content.js";

import {
  onAuthStateChanged
} from "https://www.gstatic.com/firebasejs/13.5.1/firebase-auth.js";

import {
  doc,
  getDoc,
  setDoc,
  deleteDoc,
  serverTimestamp
} from "https://www.gstatic.com/firebasejs/13.5.1/firebase-firestore.js";

document.addEventListener("DOMContentLoaded", async () => {

  const container = document.getElementById("recipe-page");
  const params = new URLSearchParams(window.location.search);
  const recipeId = params.get("id");

  let recipe = null;
  let currentUser = null;
  let isFavorite = false;

  function renderIngredients(value) {
    if (!value) return "";

    const items = String(value)
      .split("\n")
      .map(item => item.trim())
      .filter(Boolean);

    return `
      <section class="recipe-detail-section">
        <h3 class="recipe-section-heading">ingredients</h3>
        <ul class="recipe-ingredients-list">
          ${items.map(item => `<li>${escapeHTML(item)}</li>`).join("")}
        </ul>
      </section>
    `;
  }

  function renderInstructions(value) {
    if (!value) return "";

    const lines = String(value)
      .split("\n")
      .map(line => line.trim())
      .filter(Boolean);

    let html = "";
    let inList = false;

    lines.forEach(line => {
      const isNumbered = /^\d+[\.\)]\s*/.test(line);
      const isBullet = /^[-•*]\s*/.test(line);

      if (isNumbered) {
        if (!inList) {
          html += '<ol class="recipe-instructions-list">';
          inList = true;
        }

        html += `<li>${escapeHTML(line.replace(/^\d+[\.\)]\s*/, ""))}</li>`;
      } else if (isBullet) {
        if (inList) {
          html += "</ol>";
          inList = false;
        }

        html += `<p class="recipe-instruction-note">${escapeHTML(line.replace(/^[-•*]\s*/, ""))}</p>`;
      } else {
        if (inList) {
          html += "</ol>";
          inList = false;
        }

        html += `<p class="recipe-instruction-note">${escapeHTML(line)}</p>`;
      }
    });

    if (inList) html += "</ol>";

    return `
      <section class="recipe-detail-section">
        <h3 class="recipe-section-heading">instructions</h3>
        ${html}
      </section>
    `;
  }

  // =========================================
  // PHOTO
  // =========================================

  function renderPhoto() {
    if (!recipe.photoURL) return "";

    return `
      <section class="recipe-photo-section">
        <img
          class="recipe-submitted-photo"
          src="${escapeHTML(recipe.photoURL)}"
          alt="${escapeHTML(getItemTitle(recipe, "Recipe photo"))}"
          loading="lazy"
        >
      </section>
    `;
  }

  // =========================================
  // FAVORITES
  // =========================================

  function renderFavoriteButton() {
    const button = document.getElementById("recipe-favorite");
    if (!button) return;

    if (!currentUser) {
      button.textContent = "♡ sign in to save";
      button.title = "Sign in to save this recipe";
      return;
    }

    button.textContent = isFavorite
      ? "♥ saved"
      : "♡ save this recipe";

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
      recipeId
    );

    try {
      if (isFavorite) {
        await deleteDoc(favoriteRef);
        isFavorite = false;
      } else {
        await setDoc(favoriteRef, {
          itemId: recipeId,
          title: getItemTitle(recipe, "Untitled recipe"),
          type: "recipe",
          category: recipe.category || "",
          submittedBy: recipe.submittedBy || "",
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
  // DISPLAY RECIPE
  // =========================================

  function renderRecipe() {
    if (!recipe) return;

    const title = getItemTitle(recipe, "Untitled recipe");
    document.title = `${title} — go-to's`;

    container.innerHTML = `
      <article class="recipe-full">
        <div class="recipe-page-heading">
          <h2 class="page-heading">${escapeHTML(title)}</h2>
        </div>

        ${recipe.description
          ? `<p class="recipe-description">${escapeHTML(recipe.description)}</p>`
          : ""
        }

        ${renderPhoto()}

        <div class="recipe-meta-group">
          <p class="recipe-meta">
            shared by ${escapeHTML(recipe.submittedBy || "a friend")}
          </p>

          <p class="recipe-meta">
            ${escapeHTML(recipe.category || "")}
            ${recipe.servings
              ? ` · serves ${escapeHTML(recipe.servings)}`
              : ""
            }
          </p>
        </div>

        ${renderIngredients(recipe.ingredients)}

        ${renderInstructions(recipe.instructions)}

        ${recipe.notes
          ? `
            <section class="recipe-detail-section">
              <h3 class="recipe-section-heading">notes</h3>
              <p class="recipe-page-text">${escapeHTML(recipe.notes)}</p>
            </section>
          `
          : ""
        }

        <div class="tip-full-actions">
          <button type="button" id="recipe-favorite" class="classic-button">
            ♡ save this recipe
          </button>
        </div>
      </article>
    `;

    renderFavoriteButton();

    document.getElementById("recipe-favorite")
      .addEventListener("click", toggleFavorite);
  }

  // =========================================
  // FIND RECIPE
  // =========================================

  if (!recipeId) {
    container.innerHTML = "<p>We couldn't find that recipe.</p>";
    return;
  }

  try {
    const existingRecipes = Array.isArray(window.GOTO_RECIPES)
      ? window.GOTO_RECIPES
      : [];

    recipe = existingRecipes.find(
      item => getRecipeId(item) === recipeId
    );

    if (!recipe) {
      const remoteItem = await loadPublishedItemById(db, recipeId);

      if (remoteItem && remoteItem.displayType === "recipe") {
        recipe = remoteItem;
      }
    }

    if (!recipe) {
      container.innerHTML = "<p>This recipe couldn't be found.</p>";
      return;
    }

    renderRecipe();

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
            recipeId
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
    console.error("Could not load recipe:", error);
    container.innerHTML = `
      <p>Something went wrong loading this recipe. Please try again later.</p>
    `;
  }

});
