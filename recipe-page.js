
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


// =========================================
// RECIPE ID
// =========================================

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


// =========================================
// GENERAL TEXT HELPER
// =========================================

function addText(parent, tag, className, value) {
  const element = document.createElement(tag);

  if (className) element.className = className;

  element.textContent = value || "";
  parent.appendChild(element);

  return element;
}


// =========================================
// INGREDIENT LIST
// =========================================

function renderIngredients(parent, ingredients) {
  addText(parent, "h3", "recipe-section-heading", "Ingredients");

  const list = document.createElement("ul");
  list.className = "recipe-ingredients-list";

  const lines = ingredients
    .split(/\r?\n/)
    .map(line => line.trim())
    .filter(Boolean);

  lines.forEach(line => {
    const item = document.createElement("li");

    item.textContent = line.replace(/^[-•]\s*/, "");

    list.appendChild(item);
  });

  parent.appendChild(list);
}


// =========================================
// INSTRUCTIONS LIST
// =========================================

function renderInstructions(parent, instructions) {
  addText(parent, "h3", "recipe-section-heading", "Instructions");

  const lines = instructions
    .replace(/\s+(?=\d+\.\s)/g, "\n")
    .split(/\r?\n/)
    .map(line => line.trim())
    .filter(Boolean);

  let numberedList = null;
  let bulletList = null;

  function finishLists() {
    numberedList = null;
    bulletList = null;
  }

  lines.forEach(line => {

    // Numbered instruction steps
    const numberedMatch = line.match(/^\d+\.\s*(.+)$/);

    if (numberedMatch) {
      bulletList = null;

      if (!numberedList) {
        numberedList = document.createElement("ol");
        numberedList.className = "recipe-instructions-list";
        parent.appendChild(numberedList);
      }

      const item = document.createElement("li");
      item.textContent = numberedMatch[1];

      numberedList.appendChild(item);
      return;
    }

    // Additional bullet points, such as recipe tips
    if (/^[-•]\s*/.test(line)) {
      numberedList = null;

      if (!bulletList) {
        bulletList = document.createElement("ul");
        bulletList.className = "recipe-instruction-bullets";
        parent.appendChild(bulletList);
      }

      const item = document.createElement("li");
      item.textContent = line.replace(/^[-•]\s*/, "");

      bulletList.appendChild(item);
      return;
    }

    // Section labels or additional paragraphs
    finishLists();

    const paragraph = addText(
      parent,
      "p",
      "recipe-instruction-note",
      line
    );

    if (/^(tips?|notes?):?$/i.test(line)) {
      paragraph.classList.add("recipe-instruction-label");
    }
  });
}


// =========================================
// FAVORITES
// =========================================

function createFavoriteButton(recipe) {
  const favoriteButton = document.createElement("button");

  favoriteButton.type = "button";
  favoriteButton.className = "recipe-favorite";

  const id = getRecipeId(recipe);

  function updateButton() {
    const isSaved = savedIds.has(id);

    favoriteButton.textContent = isSaved ? "♥" : "♡";
    favoriteButton.classList.toggle("is-saved", isSaved);

    favoriteButton.setAttribute(
      "aria-label",
      isSaved ? "Remove from favorites" : "Save to favorites"
    );
  }

  updateButton();

  favoriteButton.addEventListener("click", async () => {
    if (!currentUser) {
      window.location.href = "account.html";
      return;
    }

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

      updateButton();

    } catch (error) {
      console.error("Could not update favorite:", error);
      alert("Sorry, we couldn't update your favorites. Please try again.");

    } finally {
      favoriteButton.disabled = false;
    }
  });

  return favoriteButton;
}


// =========================================
// DISPLAY RECIPE
// =========================================

function renderRecipe(recipe) {
  container.replaceChildren();

  const heading = document.createElement("div");
  heading.className = "recipe-page-heading";

  addText(
    heading,
    "h2",
    "page-heading",
    recipe.name || "Untitled recipe"
  );

  heading.appendChild(createFavoriteButton(recipe));

  container.appendChild(heading);

  if (recipe.description) {
    addText(
      container,
      "p",
      "recipe-description",
      recipe.description
    );
  }

  const meta = document.createElement("div");
  meta.className = "recipe-meta-group";

  if (recipe.submittedBy) {
    addText(meta, "p", "recipe-meta", `shared by ${recipe.submittedBy}`);
  }

  if (recipe.category) {
    addText(meta, "p", "recipe-meta", recipe.category);
  }

  if (recipe.servings) {
    addText(meta, "p", "recipe-meta", `Servings: ${recipe.servings}`);
  }

  if (meta.children.length) {
    container.appendChild(meta);
  }

  if (recipe.ingredients) {
    renderIngredients(container, recipe.ingredients);
  }

  if (recipe.instructions) {
    renderInstructions(container, recipe.instructions);
  }

  if (recipe.notes) {
    addText(
      container,
      "h3",
      "recipe-section-heading",
      "Submitter notes"
    );

    addText(
      container,
      "p",
      "recipe-page-text",
      recipe.notes
    );
  }
}


// =========================================
// LOAD RECIPE
// =========================================

const params = new URLSearchParams(window.location.search);
const recipeId = params.get("id");

const recipes = Array.isArray(window.GOTO_RECIPES)
  ? window.GOTO_RECIPES
  : [];

currentRecipe = recipes.find(
  recipe => getRecipeId(recipe) === recipeId
);

if (!currentRecipe) {
  container.textContent =
    "Sorry, we couldn't find that recipe. It may have moved or been removed.";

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
