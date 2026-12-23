import { db } from "./firebase.js";
import {
  getItemTitle,
  getRecipeId,
  loadPublishedItems
} from "./content.js";

const recentRecipesList = document.getElementById("recent-list");
const tipsContainer = document.getElementById("home-tips-list");

function renderRecentRecipes(publishedRecipes) {
  if (!recentRecipesList) return;

  const existingRecipes = Array.isArray(window.GOTO_RECIPES)
    ? window.GOTO_RECIPES
    : [];

  const seenKeys = new Set();
  const combined = [];

  const makeKey = (recipe) =>
    [
      recipe.name || "",
      recipe.category || "",
      recipe.submittedBy || ""
    ].join("|").toLowerCase();

  // Show newly published / approved recipes first
  for (const recipe of publishedRecipes) {
    const key = makeKey(recipe);
    if (seenKeys.has(key)) continue;
    seenKeys.add(key);
    combined.push({ ...recipe, id: recipe.id || getRecipeId(recipe) });
  }

  // Fill remaining slots with recipes from recipes-data.js
  for (const recipe of existingRecipes) {
    const key = makeKey(recipe);
    if (seenKeys.has(key)) continue;
    seenKeys.add(key);
    combined.push({ ...recipe, id: getRecipeId(recipe) });
  }

  recentRecipesList.innerHTML = "";

  const topRecipes = combined.slice(0, 4);

  if (!topRecipes.length) {
    recentRecipesList.innerHTML = "<li>no recent recipes just yet.</li>";
    return;
  }

  topRecipes.forEach((recipe) => {
    const item = document.createElement("li");

    const link = document.createElement("a");
    link.href = `recipe.html?id=${encodeURIComponent(getRecipeId(recipe))}`;
    link.textContent = getItemTitle(recipe, "Untitled recipe");
    item.appendChild(link);

    const metaParts = [];
    if (recipe.category) metaParts.push(recipe.category);
    if (recipe.submittedBy) metaParts.push(`by ${recipe.submittedBy}`);

    if (metaParts.length) {
      const meta = document.createElement("span");
      meta.className = "recipe-meta";
      meta.textContent = ` — ${metaParts.join(" · ")}`;
      item.appendChild(meta);
    }

    recentRecipesList.appendChild(item);
  });
}

function createTipCard(tip) {
  const card = document.createElement("a");
  card.className = "home-tip-card";
  card.href = `tip.html?id=${encodeURIComponent(tip.id)}`;

  const titlebar = document.createElement("div");
  titlebar.className = "titlebar";
  titlebar.textContent = tip.category || "tip";

  const body = document.createElement("div");
  body.className = "home-tip-card-body";

  const title = document.createElement("h3");
  title.textContent = getItemTitle(tip, "Untitled tip");

  const description = document.createElement("p");
  description.className = "home-tip-preview";

  const fullDescription = String(tip.description || "").replace(/\s+/g, " ").trim();
  const preview = fullDescription.length > 170
    ? fullDescription.slice(0, 170).trim() + "..."
    : fullDescription;

  description.textContent = preview || "check it out";

  const footer = document.createElement("div");
  footer.className = "home-tip-card-footer";

  const contributor = document.createElement("span");
  contributor.textContent = tip.submittedBy
    ? `by ${tip.submittedBy}`
    : "shared by a friend";

  const category = document.createElement("span");
  category.className = "home-tip-category";
  category.textContent = tip.category || "tip";

  footer.appendChild(contributor);
  footer.appendChild(category);

  body.appendChild(title);
  body.appendChild(description);
  body.appendChild(footer);

  card.appendChild(titlebar);
  card.appendChild(body);

  return card;
}

function renderRecentTips(tips) {
  if (!tipsContainer) return;

  tipsContainer.innerHTML = "";

  const recentTips = tips.slice(0, 4);

  if (!recentTips.length) {
    tipsContainer.textContent = "no tips just yet - check back soon!";
    return;
  }

  recentTips.forEach((tip) => {
    tipsContainer.appendChild(createTipCard(tip));
  });
}

async function loadHomeContent() {
  try {
    const items = await loadPublishedItems(db);

    const publishedRecipes = items.filter((item) => item.displayType === "recipe");
    const publishedTips = items.filter((item) => item.displayType === "tip");

    renderRecentRecipes(publishedRecipes);
    renderRecentTips(publishedTips);
  } catch (error) {
    console.error("could not load recent items:", error);
    renderRecentRecipes([]);

    if (tipsContainer) {
      tipsContainer.textContent = "couldn't load the latest tips. please try again later.";
    }
  }
}

loadHomeContent();
