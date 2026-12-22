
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

const container = document.getElementById("recipe-page");

let currentUser = null;
let savedIds = new Set();
let currentRecipe = null;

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

function addText(parent, tag, className, value) {
  const element = document.createElement(tag);

  if (className) element.className = className;

  element.textContent = value || "";
  parent.appendChild(element);

  return element;
}

function renderRecipe(recipe) {
  container.replaceChildren();

  const heading = document.createElement("div");
  heading.className = "recipe-page-heading";

  addText(heading, "h2", "page-heading", recipe.name || "Untitled recipe");

  const favoriteButton = document.createElement("button");
  favoriteButton.type = "button";
  favoriteButton.className = "recipe-favorite";
  favoriteButton.textContent = savedIds.has(getRecipeId(recipe)) ? "♥" : "♡";
  favoriteButton.setAttribute(
    "aria-label",
    savedIds.has(getRecipeId(recipe))
      ? "Remove from favorites"
      : "Save to favorites"
  );

  favoriteButton.addEventListener("click", async () => {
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

    favoriteButton.disabled = true;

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

      favoriteButton.textContent = savedIds.has(id) ? "♥" : "♡";
      favoriteButton.classList.toggle("is-saved", savedIds.has(id));
      favoriteButton.setAttribute(
        "aria-label",
        savedIds.has(id) ? "Remove from favorites" : "Save to favorites"
      );
    } catch (error) {
      console.error("Could not update favorite:", error);
      alert("Sorry, we couldn't update your favorites. Please try again.");
    } finally {
      favoriteButton.disabled = false;
    }
  });

  favoriteButton.classList.toggle(
    "is-saved",
    savedIds.has(getRecipeId(recipe))
  );

  heading.appendChild(favoriteButton);
  container.appendChild(heading);

  if (recipe.description) {
    addText(container, "p", "recipe-description", recipe.description);
  }

  if (recipe.submittedBy) {
    addText(container, "p", "recipe-meta", `shared by ${recipe.submittedBy}`);
  }

  if (recipe.category) {
    addText(container, "p", "recipe-meta", recipe.category);
  }

  if (recipe.servings) {
    addText(container, "p", "recipe-meta", `Servings: ${recipe.servings}`);
  }

  if (recipe.ingredients) {
    addText(container, "h3", "", "Ingredients");
    addText(container, "p", "recipe-page-text", recipe.ingredients);
  }

  if (recipe.instructions) {
    addText(container, "h3", "", "Instructions");
    addText(container, "p", "recipe-page-text", recipe.instructions);
  }

  if (recipe.notes) {
    addText(container, "h3", "", "Submitter notes");
    addText(container, "p", "recipe-page-text", recipe.notes);
  }
}

const params = new URLSearchParams(window.location.search);
const recipeId = params.get("id");

const recipes = Array.isArray(window.GOTO_RECIPES)
  ? window.GOTO_RECIPES
  : [];

currentRecipe = recipes.find(recipe => getRecipeId(recipe) === recipeId);

if (!currentRecipe) {
  container.textContent = "Sorry, we couldn't find that recipe. It may have moved or been removed.";
} else {
  renderRecipe(currentRecipe);

  onAuthStateChanged(auth, async user => {
    currentUser = user;
    savedIds = new Set();

    if (user) {
      try {
        const favoriteRef = doc(
          db,
          "users",
          user.uid,
          "favorites",
          getRecipeId(currentRecipe)
        );

        const snapshot = await getDoc(favoriteRef);

        if (snapshot.exists()) {
          savedIds.add(getRecipeId(currentRecipe));
        }
      } catch (error) {
        console.error("Could not check favorite:", error);
      }
    }

    renderRecipe(currentRecipe);
  });
}
