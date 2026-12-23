
import { auth, db } from "./firebase.js";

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

  // =========================================
  // RECIPE IDS
  // =========================================

  function getRecipeId(item) {
    if (item.id) return item.id;

    const original = [
      item.name || "",
      item.category || "",
      item.submittedBy || ""
    ].join("|").toLowerCase();

    let hash = 0;

    for (let i = 0; i < original.length; i++) {
      hash = ((hash << 5) - hash) + original.charCodeAt(i);
      hash |= 0;
    }

    const slug = original
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-|-$/g, "")
      .slice(0, 70);

    return `${slug}-${Math.abs(hash).toString(36)}`;
  }

  // =========================================
  // HTML HELPERS
  // =========================================

  function escapeHTML(value) {
    return String(value || "").replace(/[&<>"']/g, character => ({
      "&": "&amp;",
      "<": "&lt;",
      ">": "&gt;",
      '"': "&quot;",
      "'": "&#039;"
    })[character]);
  }

  function addText(parent, label, value) {
    if (!value) return;

    const section = document.createElement("section");
    section.className = "recipe-detail-section";

    const heading = document.createElement("h3");
    heading.textContent = label;

    const paragraph = document.createElement("p");
    paragraph.textContent = value;

    section.appendChild(heading);
    section.appendChild(paragraph);

    parent.appendChild(section);
  }

  function renderIngredients(value) {
    if (!value) return "";

    const items = value
      .split("\n")
      .map(item => item.trim())
      .filter(Boolean);

    return `
      <section class="recipe-detail-section">
        <h3>ingredients</h3>
        <ul>
          ${items.map(item => `<li>${escapeHTML(item)}</li>`).join("")}
        </ul>
      </section>
    `;
  }

  function renderInstructions(value) {
    if (!value) return "";

    const lines = value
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
          html += "<ol>";
          inList = true;
        }

        html += `<li>${escapeHTML(line.replace(/^\d+[\.\)]\s*/, ""))}</li>`;

      } else if (isBullet) {
        if (inList) {
          html += "</ol>";
          inList = false;
        }

        html += `<p>• ${escapeHTML(line.replace(/^[-•*]\s*/, ""))}</p>`;

      } else {
        if (inList) {
          html += "</ol>";
          inList = false;
        }

        html += `<p>${escapeHTML(line)}</p>`;
      }
    });

    if (inList) html += "</ol>";

    return `
      <section class="recipe-detail-section">
        <h3>instructions</h3>
        ${html}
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
          title: recipe.name || "",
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

      alert("Sorry, we couldn't update your favorites. Please try again.");
    }
  }

  // =========================================
  // DISPLAY RECIPE
  // =========================================

  function renderRecipe() {
    if (!recipe) return;

    container.innerHTML = `
      <article class="recipe-full">

        <h2 class="page-heading">
          ${escapeHTML(recipe.name)}
        </h2>

        ${recipe.description
          ? `<p>${escapeHTML(recipe.description)}</p>`
          : ""
        }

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

        ${renderIngredients(recipe.ingredients)}

        ${renderInstructions(recipe.instructions)}

        ${recipe.notes
          ? `
            <section class="recipe-detail-section">
              <h3>notes</h3>
              <p>${escapeHTML(recipe.notes)}</p>
            </section>
          `
          : ""
        }

        <div class="tip-full-actions">
          <button type="button" id="recipe-favorite">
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

    // First check the original recipe collection.
    const existingRecipes = Array.isArray(window.GOTO_RECIPES)
      ? window.GOTO_RECIPES
      : [];

    recipe = existingRecipes.find(
      item => getRecipeId(item) === recipeId
    );

    // If it isn't an original recipe, check Firestore.
    if (!recipe) {
      const recipeRef = doc(
        db,
        "publishedItems",
        recipeId
      );

      const recipeSnapshot = await getDoc(recipeRef);

      if (
        recipeSnapshot.exists() &&
        recipeSnapshot.data().type === "recipe"
      ) {
        recipe = {
          id: recipeSnapshot.id,
          ...recipeSnapshot.data()
        };
      }
    }

    if (!recipe) {
      container.innerHTML = "<p>This recipe couldn't be found.</p>";
      return;
    }

    renderRecipe();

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
