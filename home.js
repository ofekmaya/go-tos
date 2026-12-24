import { db, ensureUserSession } from "./firebase.js";
import {
  collection,
  addDoc,
  serverTimestamp
} from "https://www.gstatic.com/firebasejs/13.5.1/firebase-firestore.js";
import {
  getItemTitle,
  getRecipeId,
  loadPublishedItems
} from "./content.js";

const recentRecipesList = document.getElementById("recent-list");
const tipsContainer = document.getElementById("home-tips-list");
const recsContainer = document.getElementById("home-recs-list");

function renderRecentRecipes(publishedRecipes) {
  if (!recentRecipesList) return;

  const existingRecipes = Array.isArray(window.GOTO_RECIPES) ? window.GOTO_RECIPES : [];
  const seenKeys = new Set();
  const combined = [];

  const makeKey = recipe => [
    recipe.name || "", recipe.category || "", recipe.submittedBy || ""
  ].join("|").toLowerCase();

  for (const recipe of publishedRecipes) {
    const key = makeKey(recipe);
    if (seenKeys.has(key)) continue;
    seenKeys.add(key);
    combined.push({ ...recipe, id: recipe.id || getRecipeId(recipe) });
  }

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

  topRecipes.forEach(recipe => {
    const item = document.createElement("li");
    const link = document.createElement("a");
    link.href = `recipe.html?id=${encodeURIComponent(getRecipeId(recipe))}`;
    link.textContent = getItemTitle(recipe, "untitled recipe");
    item.appendChild(link);

    const parts = [];
    if (recipe.category) parts.push(String(recipe.category).toLowerCase());
    if (recipe.submittedBy) parts.push(`by ${recipe.submittedBy}`);
    if (parts.length) {
      const meta = document.createElement("span");
      meta.className = "recipe-meta";
      meta.textContent = ` — ${parts.join(" · ")}`;
      item.appendChild(meta);
    }
    recentRecipesList.appendChild(item);
  });
}

function createArchiveCard(item, type) {
  const isRec = type === "rec";
  const card = document.createElement("a");
  card.className = "home-tip-card";
  card.href = isRec
    ? `go-to.html?id=${encodeURIComponent(item.id)}`
    : `tip.html?id=${encodeURIComponent(item.id)}`;

  const titlebar = document.createElement("div");
  titlebar.className = "titlebar";
  titlebar.textContent = String(item.category || (isRec ? "rec" : "tip")).toLowerCase();

  const body = document.createElement("div");
  body.className = "home-tip-card-body";

  const title = document.createElement("h3");
  title.textContent = getItemTitle(item, isRec ? "untitled rec" : "untitled tip");

  const description = document.createElement("p");
  description.className = "home-tip-preview";
  const fullDescription = String(item.description || "").replace(/\s+/g, " ").trim();
  description.textContent = fullDescription.length > 170
    ? `${fullDescription.slice(0, 170).trim()}...`
    : fullDescription || "check it out";

  const footer = document.createElement("div");
  footer.className = "home-tip-card-footer";
  const contributor = document.createElement("span");
  contributor.textContent = item.submittedBy ? `by ${item.submittedBy}` : "shared by a friend";
  const category = document.createElement("span");
  category.className = "home-tip-category";
  category.textContent = String(item.category || (isRec ? "rec" : "tip")).toLowerCase();

  footer.append(contributor, category);
  body.append(title, description, footer);
  card.append(titlebar, body);
  return card;
}

function renderArchive(container, items, type) {
  if (!container) return;
  container.innerHTML = "";
  const latest = items.slice(0, 4);

  if (!latest.length) {
    container.textContent = type === "rec"
      ? "no recs just yet - check back soon!"
      : "no tips just yet - check back soon!";
    return;
  }

  latest.forEach(item => container.appendChild(createArchiveCard(item, type)));
}

async function loadHomeContent() {
  try {
    const items = await loadPublishedItems(db);
    renderRecentRecipes(items.filter(item => item.displayType === "recipe"));
    renderArchive(tipsContainer, items.filter(item => item.displayType === "tip"), "tip");
    renderArchive(recsContainer, items.filter(item => item.displayType === "rec"), "rec");
  } catch (error) {
    console.error("could not load recent items:", error);
    renderRecentRecipes([]);
    if (tipsContainer) tipsContainer.textContent = "couldn't load the latest tips. please try again later.";
    if (recsContainer) recsContainer.textContent = "couldn't load the latest recs. please try again later.";
  }
}

loadHomeContent();


/* Private homepage note to the admin */
const homeFeedbackForm = document.getElementById("home-feedback-form");

homeFeedbackForm?.addEventListener("submit", async event => {
  event.preventDefault();

  const button = homeFeedbackForm.querySelector("button[type='submit']");
  const message = homeFeedbackForm.querySelector(".home-feedback-message");
  const formData = new FormData(homeFeedbackForm);

  button.disabled = true;
  button.textContent = "sending...";
  message.textContent = "";

  try {
    const user = await ensureUserSession();

    await addDoc(collection(db, "siteFeedback"), {
      submittedBy: String(formData.get("submittedBy") || "").trim(),
      message: String(formData.get("message") || "").trim(),
      userId: user.uid,
      submittedAt: serverTimestamp()
    });

    message.textContent = "thank you. your note went straight to the site admin.";
    homeFeedbackForm.reset();
  } catch (error) {
    console.error("feedback submission error:", error);
    message.textContent = "something went wrong. please try again in a moment.";
  } finally {
    button.disabled = false;
    button.textContent = "send note";
  }
});
