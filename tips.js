import { db } from "./firebase.js";
import {
  escapeHTML,
  getItemTitle,
  getCategories,
  loadPublishedItems
} from "./content.js";

const DEFAULT_CATEGORIES = [
  "kitchen wisdom", "life hacks", "diy", "advice",
  "personal care", "household things"
];

document.addEventListener("DOMContentLoaded", async () => {
  const list = document.getElementById("tips-list");
  const search = document.getElementById("tips-search");
  const searchButton = document.getElementById("tips-search-button");
  const categories = document.getElementById("tips-categories");
  const count = document.getElementById("tips-count");
  const empty = document.getElementById("tips-empty");

  let tips = [];
  let selectedCategory = "all";

  function renderCategories() {
    const customCategories = tips.flatMap(getCategories)
      .filter(category => !DEFAULT_CATEGORIES.includes(category));
    const allCategories = [...DEFAULT_CATEGORIES, ...new Set(customCategories)];

    categories.innerHTML = `
      <button type="button" class="${selectedCategory === "all" ? "active" : ""}"
        data-category="all">all tips &amp; tricks</button>
      ${allCategories.map(category => `
        <button type="button"
          class="${selectedCategory === category ? "active" : ""}"
          data-category="${escapeHTML(category)}">${escapeHTML(category)}</button>
      `).join("")}
    `;
  }

  function renderTips() {
    const query = search.value.trim().toLowerCase();

    const filtered = tips.filter(tip => {
      const matchesCategory = selectedCategory === "all" ||
        getCategories(tip).includes(selectedCategory);

      const searchable = [
        getItemTitle(tip, ""), tip.description, tip.category, tip.submittedBy
      ].join(" ").toLowerCase();

      return matchesCategory && searchable.includes(query);
    });

    count.textContent =
      `${filtered.length} ${filtered.length === 1 ? "tip" : "tips"} in the archive`;
    empty.hidden = filtered.length > 0;

    list.innerHTML = filtered.map(tip => {
      const preview = String(tip.description || "").replace(/\s+/g, " ").trim();
      const shortPreview = preview.length > 145 ? `${preview.substring(0, 145)}...` : preview;
      const tipCategories = getCategories(tip);

      return `
        <a class="tip-window window" href="tip.html?id=${encodeURIComponent(tip.id)}">
          <div class="titlebar">
            <span>${escapeHTML(tipCategories[0] || "a little tip")}</span>
          </div>
          <div class="tip-window-body">
            <div class="tip-window-category">
              ${escapeHTML(tipCategories.join(" · ") || "uncategorized")}
            </div>
            <h3>${escapeHTML(getItemTitle(tip, "untitled tip"))}</h3>
            <p class="tip-card-description">
              ${escapeHTML(shortPreview || "a little something useful.")}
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

  categories.addEventListener("click", event => {
    const button = event.target.closest("button[data-category]");
    if (!button) return;
    selectedCategory = button.dataset.category;
    renderCategories();
    renderTips();
  });

  search.addEventListener("input", renderTips);
  searchButton.addEventListener("click", renderTips);

  try {
    const allItems = await loadPublishedItems(db);
    tips = allItems.filter(item => item.displayType === "tip");
    renderCategories();
    renderTips();
  } catch (error) {
    console.error("could not load tips:", error);
    count.textContent = "couldn't load the archive";
    list.textContent = "something went wrong loading the tips. please try again later.";
  }
});
