import { db } from "./firebase.js";
import {
  escapeHTML,
  getItemTitle,
  loadPublishedItems
} from "./content.js";

document.addEventListener("DOMContentLoaded", async () => {

  const list = document.getElementById("tips-list");
  const search = document.getElementById("tips-search");
  const searchButton = document.getElementById("tips-search-button");
  const categories = document.getElementById("tips-categories");
  const count = document.getElementById("tips-count");
  const empty = document.getElementById("tips-empty");

  let tips = [];
  let selectedCategory = "all";

  function getCategories(tip) {
    return String(tip.category || "")
      .split(",")
      .map(category => category.trim())
      .filter(Boolean);
  }

  // =========================================
  // CATEGORY FILTERS
  // =========================================

  function renderCategories() {
    const allCategories = [
      ...new Set(tips.flatMap(getCategories))
    ].sort((a, b) => a.localeCompare(b));

    categories.innerHTML = `
      <button type="button" class="${selectedCategory === "all" ? "active" : ""}"
        data-category="all">all tips &amp; tricks</button>

      ${allCategories.map(category => `
        <button
          type="button"
          class="${selectedCategory === category ? "active" : ""}"
          data-category="${escapeHTML(category)}">
          ${escapeHTML(category)}
        </button>
      `).join("")}
    `;
  }

  // =========================================
  // DISPLAY TIPS
  // =========================================

  function renderTips() {
    const query = search.value.trim().toLowerCase();

    const filteredTips = tips.filter(tip => {
      const matchesCategory =
        selectedCategory === "all" ||
        getCategories(tip).includes(selectedCategory);

      const searchableText = [
        getItemTitle(tip, ""),
        tip.description,
        tip.category,
        tip.submittedBy
      ].join(" ").toLowerCase();

      return matchesCategory && searchableText.includes(query);
    });

    count.textContent =
      `${filteredTips.length} ${filteredTips.length === 1 ? "tip" : "tips"} in the archive`;

    empty.hidden = filteredTips.length !== 0;

    list.innerHTML = filteredTips.map(tip => {
      const preview = String(tip.description || "")
        .replace(/\s+/g, " ")
        .trim();

      const shortPreview = preview.length > 145
        ? preview.substring(0, 145) + "..."
        : preview;

      const tipCategories = getCategories(tip);

      return `
        <a class="tip-window window"
          href="tip.html?id=${encodeURIComponent(tip.id)}">

          <div class="titlebar">
            <span>${escapeHTML(tipCategories[0] || "a little tip")}</span>
          </div>

          <div class="tip-window-body">

            <div class="tip-window-category">
              ${escapeHTML(tipCategories.join(" · ") || "miscellaneous")}
            </div>

            <h3>${escapeHTML(getItemTitle(tip, "Untitled tip"))}</h3>

            <p class="tip-card-description">
              ${escapeHTML(shortPreview || "A little something useful.")}
            </p>

            <div class="tip-card-footer">
              <span>from ${escapeHTML(tip.submittedBy || "a friend")}</span>
              <span>read more →</span>
            </div>

          </div>
        </a>
      `;
    }).join("");
  }

  // =========================================
  // CATEGORY CLICKING
  // =========================================

  categories.addEventListener("click", event => {
    const button = event.target.closest("button[data-category]");
    if (!button) return;

    selectedCategory = button.dataset.category;
    renderCategories();
    renderTips();
  });

  // =========================================
  // SEARCH
  // =========================================

  search.addEventListener("input", renderTips);
  searchButton.addEventListener("click", renderTips);

  // =========================================
  // LOAD PUBLISHED & APPROVED TIPS (+ LEGACY "other")
  // =========================================

  try {
    const allItems = await loadPublishedItems(db);
    tips = allItems.filter(item => item.displayType === "tip");

    renderCategories();
    renderTips();
  } catch (error) {
    console.error("Could not load tips:", error);
    count.textContent = "couldn't load the archive";
    list.innerHTML = `
      <p>Something went wrong loading the tips. Please try again later.</p>
    `;
  }

});
