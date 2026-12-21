document.addEventListener("DOMContentLoaded", function () {
  const recipes = window.GOTO_RECIPES || [];
  const list = document.getElementById("recipe-list");
  const search = document.getElementById("recipe-search");
  const filters = document.getElementById("recipe-filters");
  const count = document.getElementById("recipe-count");
  const empty = document.getElementById("recipe-empty");
  let activeCategory = "All";

  const categories = ["All", ...new Set(recipes.map(r => r.category).filter(Boolean))];

  categories.forEach(category => {
    const button = document.createElement("button");
    button.type = "button";
    button.className = "recipe-filter" + (category === "All" ? " active" : "");
    button.textContent = category;
    button.addEventListener("click", () => {
      activeCategory = category;
      filters.querySelectorAll("button").forEach(b => b.classList.toggle("active", b === button));
      render();
    });
    filters.appendChild(button);
  });

  function addText(parent, tag, className, value) {
    const el = document.createElement(tag);
    if (className) el.className = className;
    el.textContent = value || "";
    parent.appendChild(el);
    return el;
  }

  function render() {
    const term = search.value.trim().toLowerCase();
    const visible = recipes.filter(recipe => {
      const categoryMatch = activeCategory === "All" || recipe.category === activeCategory;
      const searchable = [recipe.name, recipe.description, recipe.submittedBy, recipe.category, recipe.ingredients, recipe.instructions, recipe.notes].join(" ").toLowerCase();
      return categoryMatch && searchable.includes(term);
    });

    list.replaceChildren();
    count.textContent = `${visible.length} ${visible.length === 1 ? "recipe" : "recipes"} in the collection`;
    empty.hidden = visible.length !== 0;

    visible.forEach((recipe, index) => {
      const article = document.createElement("article");
      article.className = "recipe-entry";

      const top = document.createElement("div");
      top.className = "recipe-entry-top";
      addText(top, "span", "category-label", recipe.category.toUpperCase());
      addText(top, "span", "recipe-number", String(index + 1).padStart(2, "0"));
      article.appendChild(top);

      addText(article, "h2", "recipe-title", recipe.name);
      if (recipe.description) addText(article, "p", "recipe-description", recipe.description);
      addText(article, "p", "recipe-byline", `shared by ${recipe.submittedBy}`);

      const toggle = document.createElement("button");
      toggle.type = "button";
      toggle.className = "recipe-toggle";
      toggle.textContent = "VIEW RECIPE +";
      toggle.setAttribute("aria-expanded", "false");

      const details = document.createElement("div");
      details.className = "recipe-details";
      details.hidden = true;

      if (recipe.servings) addText(details, "p", "recipe-servings", `Servings: ${recipe.servings}`);
      if (recipe.ingredients) {
        addText(details, "h3", "recipe-detail-heading", "INGREDIENTS");
        addText(details, "p", "recipe-copy", recipe.ingredients);
      }
      if (recipe.instructions) {
        addText(details, "h3", "recipe-detail-heading", "INSTRUCTIONS");
        addText(details, "p", "recipe-copy", recipe.instructions);
      }
      if (recipe.notes) {
        addText(details, "h3", "recipe-detail-heading", "A NOTE FROM THE CONTRIBUTOR");
        addText(details, "p", "recipe-copy recipe-notes", recipe.notes);
      }

      toggle.addEventListener("click", () => {
        const opening = details.hidden;
        details.hidden = !opening;
        toggle.textContent = opening ? "CLOSE RECIPE −" : "VIEW RECIPE +";
        toggle.setAttribute("aria-expanded", String(opening));
      });

      article.append(toggle, details);
      list.appendChild(article);
    });
  }

  search.addEventListener("input", render);
  render();
});
