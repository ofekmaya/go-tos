
import { auth, db } from "./firebase.js";

import {
  onAuthStateChanged
} from "https://www.gstatic.com/firebasejs/13.5.1/firebase-auth.js";

import {
  doc,
  getDocs,
  collection,
  setDoc,
  deleteDoc,
  serverTimestamp
} from "https://www.gstatic.com/firebasejs/13.5.1/firebase-firestore.js";

document.addEventListener("DOMContentLoaded", () => {
  const recipes = Array.isArray(window.GOTO_RECIPES)
    ? window.GOTO_RECIPES
    : [];

  const list = document.getElementById("recipe-list");
  const search = document.getElementById("recipe-search");
  const filters = document.getElementById("recipe-filters");
  const count = document.getElementById("recipe-count");
  const empty = document.getElementById("recipe-empty");

  if (!list || !search || !filters || !count || !empty) return;

  let activeCategory = "All";
  let currentUser = null;
  let authReady = false;
  let savedIds = new Set();

  // Create a consistent ID for each recipe.
  function getRecipeId(recipe) {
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

  const categories = [
    "All",
    ...new Set(recipes.map(recipe => recipe.category).filter(Boolean))
  ];

  categories.forEach(category => {
    const button = document.createElement("button");
    button.type = "button";
    button.textContent = category;

    if (category === "All") button.classList.add("active");

    button.addEventListener("click", () => {
      activeCategory = category;

      filters.querySelectorAll("button").forEach(button => {
        button.classList.toggle("active", button === event.currentTarget);
      });

      render();
    });

    filters.appendChild(button);
  });

  function addText(parent, tag, className, value) {
    const element = document.createElement(tag);

    if (className) element.className = className;

    element.textContent = value || "";
    parent.appendChild(element);

    return element;
  }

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
      button.classList.toggle("is-saved", savedIds.has(id));
      button.setAttribute(
        "aria-label",
        savedIds.has(id) ? "Remove from favorites" : "Save to favorites"
      );
    } catch (error) {
      console.error("Could not update favorite:", error);
      alert("Sorry, we couldn't update your favorites. Please try again.");
    } finally {
      button.disabled = false;
    }
  }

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

      const details = document.createElement("details");
      const heading = document.createElement("summary");

      const title = document.createElement("span");
      title.textContent = recipe.name || "Untitled recipe";

      const favoriteButton = document.createElement("button");
      favoriteButton.type = "button";
      favoriteButton.className = "recipe-favorite";
      favoriteButton.textContent = savedIds.has(getRecipeId(recipe))
        ? "♥"
        : "♡";

      favoriteButton.classList.toggle(
        "is-saved",
        savedIds.has(getRecipeId(recipe))
      );

      favoriteButton.disabled = !authReady;

      favoriteButton.setAttribute(
        "aria-label",
        savedIds.has(getRecipeId(recipe))
          ? "Remove from favorites"
          : "Save to favorites"
      );

      favoriteButton.addEventListener("click", event => {
        event.preventDefault();
        event.stopPropagation();
        toggleFavorite(recipe, favoriteButton);
      });

      heading.appendChild(title);
      heading.appendChild(favoriteButton);
      details.appendChild(heading);

      const detail = document.createElement("div");
      detail.className = "recipe-detail";

      if (recipe.description) {
        addText(detail, "p", "", recipe.description);
      }

      if (recipe.submittedBy) {
        addText(detail, "p", "recipe-meta", `shared by ${recipe.submittedBy}`);
      }

      if (recipe.servings) {
        addText(detail, "p", "recipe-meta", `Servings: ${recipe.servings}`);
      }

      if (recipe.ingredients) {
        addText(detail, "h3", "", "Ingredients");
        addText(detail, "p", "", recipe.ingredients);
      }

      if (recipe.instructions) {
        addText(detail, "h3", "", "Instructions");
        addText(detail, "p", "", recipe.instructions);
      }

      if (recipe.notes) {
        addText(detail, "h3", "", "Submitter notes");
        addText(detail, "p", "", recipe.notes);
      }

      details.appendChild(detail);
      entry.appendChild(details);
      list.appendChild(entry);
    });
  }

  search.addEventListener("input", render);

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

        savedIds = new Set(snapshot.docs.map(item => item.id));
      } catch (error) {
        console.error("Could not load favorites:", error);
      }
    }

    authReady = true;
    render();
  });

  render();
});
