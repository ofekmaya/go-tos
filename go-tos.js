import { db } from "./firebase.js";
import {
  escapeHTML,
  getItemTitle,
  getCategories,
  loadPublishedItems
} from "./content.js";

const DEFAULT_CATEGORIES = [
  "beauty / skincare", "travel", "fashion", "health", "websites",
  "movies", "music", "books", "tv shows", "podcasts", "activities",
  "places", "restaurants"
];

document.addEventListener("DOMContentLoaded", async () => {
  const list = document.getElementById("go-tos-list");
  const search = document.getElementById("go-tos-search");
  const searchButton = document.getElementById("go-tos-search-button");
  const categories = document.getElementById("go-tos-categories");
  const count = document.getElementById("go-tos-count");
  const empty = document.getElementById("go-tos-empty");

  let items = [];
  let selectedCategory = "all";

  function renderCategories() {
    const customCategories = items.flatMap(getCategories)
      .filter(category => !DEFAULT_CATEGORIES.includes(category));

    const allCategories = [
      ...DEFAULT_CATEGORIES,
      ...new Set(customCategories)
    ];

    categories.innerHTML = `
      <button type="button" class="${selectedCategory === "all" ? "active" : ""}"
        data-category="all">all recs</button>
      ${allCategories.map(category => `
        <button type="button"
          class="${selectedCategory === category ? "active" : ""}"
          data-category="${escapeHTML(category)}">${escapeHTML(category)}</button>
      `).join("")}
    `;
  }

  function renderItems() {
    const query = search.value.trim().toLowerCase();

    const filtered = items.filter(item => {
      const matchesCategory = selectedCategory === "all" ||
        getCategories(item).includes(selectedCategory);

      const searchable = [
        getItemTitle(item, ""),
        item.description,
        item.category,
        item.submittedBy
      ].join(" ").toLowerCase();

      return matchesCategory && searchable.includes(query);
    });

    count.textContent =
      `${filtered.length} ${filtered.length === 1 ? "rec" : "recs"} in the archive`;
    empty.hidden = filtered.length > 0;

    list.innerHTML = filtered.map(item => {
      const preview = String(item.description || "").replace(/\s+/g, " ").trim();
      const shortPreview = preview.length > 145
        ? `${preview.substring(0, 145)}...`
        : preview;
      const itemCategories = getCategories(item);

      return `
        <a class="tip-window window" href="go-to.html?id=${encodeURIComponent(item.id)}">
          <div class="titlebar">
            <span>${escapeHTML(itemCategories[0] || "a good thing")}</span>
          </div>
          <div class="tip-window-body">
            <div class="tip-window-category">
              ${escapeHTML(itemCategories.join(" · ") || "uncategorized")}
            </div>
            <h3>${escapeHTML(getItemTitle(item, "untitled rec"))}</h3>
            <p class="tip-card-description">
              ${escapeHTML(shortPreview || "a little something worth sharing.")}
            </p>
            <div class="tip-card-footer">
              <span>from ${escapeHTML(item.submittedBy || "a friend")}</span>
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
    renderItems();
  });

  search.addEventListener("input", renderItems);
  searchButton.addEventListener("click", renderItems);

  try {
    const allItems = await loadPublishedItems(db);
    items = allItems.filter(item => item.displayType === "rec");
    renderCategories();
    renderItems();
  } catch (error) {
    console.error("could not load recs:", error);
    count.textContent = "couldn't load the archive";
    list.textContent = "something went wrong loading the recs. please try again later.";
  }
});
