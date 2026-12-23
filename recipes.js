
import { auth, db } from "./firebase.js";

import {
  onAuthStateChanged
} from "https://www.gstatic.com/firebasejs/13.5.1/firebase-auth.js";

import {
  collection,
  getDocs,
  doc,
  setDoc,
  deleteDoc,
  serverTimestamp
} from "https://www.gstatic.com/firebasejs/13.5.1/firebase-firestore.js";

document.addEventListener("DOMContentLoaded", async () => {

  const existingRecipes = Array.isArray(window.GOTO_RECIPES)
    ? window.GOTO_RECIPES
    : [];

  const list = document.getElementById("recipe-list");
  const search = document.getElementById("recipe-search");
  const filters = document.getElementById("recipe-filters");
  const count = document.getElementById("recipe-count");
  const empty = document.getElementById("recipe-empty");

  if (!list || !search || !filters || !count || !empty) return;

  let recipes = [];
  let activeCategory = "All";
  let currentUser = null;
  let authReady = false;
  let savedIds = new Set();

  // =========================================
  // RECIPE IDS
  // =========================================

  function getRecipeId(recipe) {
    if (recipe.id) return recipe.id;

    const original = [
      recipe.name || "",
      recipe.category || "",
      recipe.submittedBy || ""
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
  // LOAD PUBLISHED RECIPES
  // =========================================

  async function loadRecipes() {
    const snapshot = await getDocs(collection(db, "publishedItems"));

    const publishedRecipes = snapshot.docs
      .map(document => ({
        id: document.id,
        ...document.data()
      }))
      .filter(recipe => recipe.type === "recipe");

    // Avoid duplicating existing recipes if one is
    // subsequently published from a submission.
    const existingKeys = new Set(
      existingRecipes.map(recipe =>
        [
          recipe.name || "",
          recipe.category || "",
          recipe.submittedBy || ""
        ].join("|").toLowerCase()
      )
    );

    const newRecipes = publishedRecipes.filter(recipe => {
      const key = [
        recipe.name || "",
        recipe.category || "",
        recipe.submittedBy || ""
      ].join("|").toLowerCase();

      return !existingKeys.has(key);
    });

    recipes = [
      ...existingRecipes.map(recipe => ({
        ...recipe,
        id: getRecipeId(recipe),
        source: "existing"
      })),
      ...newRecipes.map(recipe => ({
        ...recipe,
        source: "published"
      }))
    ];
  }

  // =========================================
  // CATEGORIES
  // =========================================

  function renderCategories() {
    filters.innerHTML = "";

    const categories = [
      "All",
      ...new Set(
        recipes
          .map(recipe => recipe.category)
          .filter(Boolean)
      )
    ];

    categories.forEach(category => {
      const button = document.createElement("button");

      button.type = "button";
      button.textContent = category;

      if (category === activeCategory) {
        button.classList.add("active");
      }

      button.addEventListener("click", () => {
        activeCategory = category;

        filters.querySelectorAll("button").forEach(item => {
          item.classList.toggle("active", item === button);
        });

        render();
      });

      filters.appendChild(button);
    });
  }

  // =========================================
  // FAVORITES
  // =========================================

  async function toggleFavorite(recipe, button) {
    if (!authReady) return;

    if (!currentUser) {
      window.location.href = "account.html";
      return;
    }

    const id = getRecipeId(recipe);

    const favoriteRef = doc(
      db,
      "users",
      currentUser.uid,
      "favorites",
      id
    );

    button.disabled = true;

    try {
      if (savedIds.has(id)) {
        await deleteDoc(favoriteRef);
        savedIds.delete(id);

      } else {
        await setDoc(favoriteRef, {
          title: recipe.name || "Untitled recipe",
          category: recipe.category || "Recipe",
          type: "recipe",
          itemId: id,
          savedAt: serverTimestamp()
        });

        savedIds.add(id);
      }

      button.textContent = savedIds.has(id) ? "♥" : "♡";

      button.classList.toggle(
        "is-saved",
        savedIds.has(id)
      );

      button.setAttribute(
        "aria-label",
        savedIds.has(id)
          ? "Remove from favorites"
          : "Save to favorites"
      );

    } catch (error) {
      console.error("Could not update favorite:", error);

      alert("Sorry, we couldn't update your favorites. Please try again.");

    } finally {
      button.disabled = false;
    }
  }

  // =========================================
  // DISPLAY RECIPES
  // =========================================

  function render() {
    const term = search.value.trim().toLowerCase();

    const visible = recipes.filter(recipe => {

      const categoryMatch =
        activeCategory === "All" ||
        recipe.category === activeCategory;

      const searchable = [
        recipe.name,
        recipe.description,
        recipe.submittedBy,
        recipe.category,
        recipe.ingredients,
        recipe.instructions,
        recipe.notes
      ].join(" ").toLowerCase();

      return categoryMatch && searchable.includes(term);
    });

    list.replaceChildren();

    count.textContent =
      `${visible.length} ${visible.length === 1 ? "recipe" : "recipes"}`;

    empty.hidden = visible.length > 0;

    visible.forEach(recipe => {

      const entry = document.createElement("article");
      entry.className = "recipe-entry";

      const heading = document.createElement("div");
      heading.className = "recipe-entry-heading";

      const titleLink = document.createElement("a");
      titleLink.className = "recipe-title-link";

      titleLink.href =
        `recipe.html?id=${encodeURIComponent(getRecipeId(recipe))}`;

      titleLink.textContent =
        recipe.name || "Untitled recipe";

      const favoriteButton = document.createElement("button");

      favoriteButton.type = "button";
      favoriteButton.className = "recipe-favorite";

      const id = getRecipeId(recipe);

      favoriteButton.textContent =
        savedIds.has(id) ? "♥" : "♡";

      favoriteButton.classList.toggle(
        "is-saved",
        savedIds.has(id)
      );

      favoriteButton.disabled = !authReady;

      favoriteButton.setAttribute(
        "aria-label",
        savedIds.has(id)
          ? "Remove from favorites"
          : "Save to favorites"
      );

      favoriteButton.addEventListener("click", event => {
        event.preventDefault();
        event.stopPropagation();

        toggleFavorite(recipe, favoriteButton);
      });

      heading.appendChild(titleLink);
      heading.appendChild(favoriteButton);

      entry.appendChild(heading);
      list.appendChild(entry);
    });
  }

  // =========================================
  // SEARCH
  // =========================================

  search.addEventListener("input", render);

  // =========================================
  // INITIALIZE
  // =========================================

  try {
    await loadRecipes();

    renderCategories();
    render();

  } catch (error) {
    console.error("Could not load recipes:", error);

    count.textContent = "couldn't load the recipes";

    list.textContent =
      "Something went wrong loading the recipes. Please try again later.";
  }

  // =========================================
  // AUTHENTICATION AND FAVORITES
  // =========================================

  onAuthStateChanged(auth, async user => {
    currentUser = user;
    savedIds = new Set();

    if (user) {
      try {
        const favoritesRef = collection(
          db,
          "users",
          user.uid,
          "favorites"
        );

        const snapshot = await getDocs(favoritesRef);

        savedIds = new Set(
          snapshot.docs.map(item => item.id)
        );

      } catch (error) {
        console.error("Could not load favorites:", error);
      }
    }

    authReady = true;
    render();
  });

});
