
import {
  collection,
  getDocs
} from "https://www.gstatic.com/firebasejs/13.5.1/firebase-firestore.js";

import { db } from "./firebase.js";

document.addEventListener("DOMContentLoaded", async () => {

  const list = document.getElementById("go-tos-list");
  const search = document.getElementById("go-tos-search");
  const searchButton = document.getElementById("go-tos-search-button");
  const categories = document.getElementById("go-tos-categories");
  const count = document.getElementById("go-tos-count");
  const empty = document.getElementById("go-tos-empty");

  let items = [];
  let selectedCategory = "all";

  function escapeHTML(value) {
    return String(value || "").replace(/[&<>"']/g, character => ({
      "&": "&amp;",
      "<": "&lt;",
      ">": "&gt;",
      '"': "&quot;",
      "'": "&#039;"
    })[character]);
  }

  function getTitle(item) {
    return item.name || item.title || "Untitled go-to";
  }

  function getCategories(item) {
    return String(item.category || "")
      .split(",")
      .map(category => category.trim())
      .filter(Boolean);
  }

  // =========================================
  // CATEGORY FILTERS
  // =========================================

  function renderCategories() {
    const allCategories = [
      ...new Set(items.flatMap(getCategories))
    ].sort((a, b) => a.localeCompare(b));

    categories.innerHTML = `
      <button
        class="${selectedCategory === "all" ? "active" : ""}"
        data-category="all">
        all go-to's
      </button>

      ${allCategories.map(category => `
        <button
          class="${selectedCategory === category ? "active" : ""}"
          data-category="${escapeHTML(category)}">
          ${escapeHTML(category)}
        </button>
      `).join("")}
    `;
  }

  // =========================================
  // DISPLAY GO-TO'S
  // =========================================

  function renderItems() {
    const query = search.value.trim().toLowerCase();

    const filteredItems = items.filter(item => {

      const matchesCategory =
        selectedCategory === "all" ||
        getCategories(item).includes(selectedCategory);

      const searchableText = [
        getTitle(item),
        item.description,
        item.category,
        item.submittedBy
      ].join(" ").toLowerCase();

      return matchesCategory && searchableText.includes(query);
    });

    count.textContent =
      `${filteredItems.length} ${filteredItems.length === 1 ? "go-to" : "go-to's"} in the archive`;

    empty.hidden = filteredItems.length !== 0;

    list.innerHTML = filteredItems.map(item => {

      const preview = String(item.description || "")
        .replace(/\s+/g, " ")
        .trim();

      const shortPreview = preview.length > 145
        ? preview.substring(0, 145) + "..."
        : preview;

      const itemCategories = getCategories(item);

      return `
        <a class="tip-window window"
          href="go-to.html?id=${encodeURIComponent(item.id)}">

          <div class="titlebar">
            <span>${escapeHTML(itemCategories[0] || "a good thing")}</span>

            <span class="window-controls">
              <b>_</b><b>□</b><b>×</b>
            </span>
          </div>

          <div class="tip-window-body">

            <div class="tip-window-category">
              ${escapeHTML(itemCategories.join(" · ") || "miscellaneous")}
            </div>

            <h3>${escapeHTML(getTitle(item))}</h3>

            <p class="tip-card-description">
              ${escapeHTML(shortPreview || "A little something worth sharing.")}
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

  // =========================================
  // CATEGORY CLICKING
  // =========================================

  categories.addEventListener("click", event => {
    const button = event.target.closest("button[data-category]");

    if (!button) return;

    selectedCategory = button.dataset.category;

    renderCategories();
    renderItems();
  });

  // =========================================
  // SEARCH
  // =========================================

  search.addEventListener("input", renderItems);
  searchButton.addEventListener("click", renderItems);

  // =========================================
  // LOAD PUBLISHED GO-TO'S
  // =========================================

  try {
    const snapshot = await getDocs(
      collection(db, "publishedItems")
    );

    items = snapshot.docs
      .map(document => ({
        id: document.id,
        ...document.data()
      }))
      .filter(item => item.type === "other");

    renderCategories();
    renderItems();

  } catch (error) {
    console.error("Could not load go-to's:", error);

    count.textContent = "couldn't load the archive";

    list.innerHTML = `
      <p>Something went wrong loading the go-to's. Please try again later.</p>
    `;
  }

});
