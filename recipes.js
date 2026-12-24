import { auth, db } from "./firebase.js";
import { getItemTitle, getRecipeId, loadPublishedItems } from "./content.js";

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
  let activeCategory = "all";
  let currentUser = null;
  let authReady = false;
  let savedIds = new Set();

  // =========================================
  // LOAD PUBLISHED & APPROVED RECIPES
  // =========================================

  async function loadRecipes() {
    let publishedRecipes = [];

    try {
      const allItems = await loadPublishedItems(db);
      publishedRecipes = allItems.filter(item => item.displayType === "recipe");
    } catch (error) {
      // Keep the 57 locally bundled recipes available even if Firestore is unavailable.
      console.error("Could not load newly published recipes; showing the local recipe archive:", error);
    }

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
        getItemTitle(recipe, ""),
        recipe.category || "",
        recipe.submittedBy || ""
      ].join("|").toLowerCase();

      return !existingKeys.has(key);
    });

    // Show newly approved/published recipes first
    recipes = [
      ...newRecipes.map(recipe => ({
        ...recipe,
        name: getItemTitle(recipe, "Untitled recipe"),
        source: recipe.source || "published"
      })),
      ...existingRecipes.map(recipe => ({
        ...recipe,
        id: getRecipeId(recipe),
        source: "existing"
      }))
    ];
  }

  // =========================================
  // CATEGORIES
  // =========================================

  function renderCategories() {
    filters.innerHTML = "";

    const standardCategories = [
      "entree", "breakfast", "salad", "snack",
      "drink", "side dish", "dessert"
    ];

    const customCategories = recipes
      .map(recipe => String(recipe.category || "").trim().toLowerCase())
      .filter(category => category && !standardCategories.includes(category));

    const categories = ["all", ...standardCategories, ...new Set(customCategories)];

    categories.forEach(category => {
      const button = document.createElement("button");
      button.type = "button";
      button.textContent = category;
      if (category === activeCategory) button.classList.add("active");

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

    if (!currentUser || currentUser.isAnonymous) {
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
          title: getItemTitle(recipe, "Untitled recipe"),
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
      alert("sorry, we couldn't update your favorites. please try again.");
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
        activeCategory === "all" ||
        String(recipe.category || "").trim().toLowerCase() === activeCategory;

      const searchable = [
        getItemTitle(recipe, ""),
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

      const titleWrap = document.createElement("div");
      titleWrap.className = "recipe-entry-title-wrap";

      const id = getRecipeId(recipe);

      const titleLink = document.createElement("a");
      titleLink.className = "recipe-title-link";
      titleLink.href = `recipe.html?id=${encodeURIComponent(id)}`;
      titleLink.textContent = getItemTitle(recipe, "Untitled recipe");
      titleWrap.appendChild(titleLink);

      if (recipe.category || recipe.submittedBy) {
        const meta = document.createElement("span");
        meta.className = "recipe-meta recipe-entry-meta";
        const parts = [];
        if (recipe.category) parts.push(recipe.category);
        if (recipe.submittedBy) parts.push(`by ${recipe.submittedBy}`);
        meta.textContent = parts.join(" · ");
        titleWrap.appendChild(meta);
      }

      const favoriteButton = document.createElement("button");
      favoriteButton.type = "button";
      favoriteButton.className = "recipe-favorite";
      favoriteButton.textContent = savedIds.has(id) ? "♥" : "♡";
      favoriteButton.classList.toggle("is-saved", savedIds.has(id));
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

      heading.appendChild(titleWrap);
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
    currentUser = user && !user.isAnonymous ? user : null;
    savedIds = new Set();

    if (currentUser) {
      try {
        const favoritesRef = collection(
          db,
          "users",
          currentUser.uid,
          "favorites"
        );

        const snapshot = await getDocs(favoritesRef);
        savedIds = new Set(snapshot.docs.map(item => item.id));
      } catch (error) {
        console.error("Could not load favorites:", error);
      }
    }

    authReady = true;
    render();
  });

});
