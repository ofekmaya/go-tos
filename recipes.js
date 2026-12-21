document.addEventListener('DOMContentLoaded', () => {
  const recipes = Array.isArray(window.GOTO_RECIPES) ? window.GOTO_RECIPES : [];
  const list = document.getElementById('recipe-list');
  const search = document.getElementById('recipe-search');
  const filters = document.getElementById('recipe-filters');
  const count = document.getElementById('recipe-count');
  const empty = document.getElementById('recipe-empty');
  if (!list || !search || !filters || !count || !empty) return;
  let activeCategory = 'All';
  const categories = ['All', ...new Set(recipes.map(r => r.category).filter(Boolean))];

  categories.forEach(category => {
    const button = document.createElement('button');
    button.type = 'button';
    button.textContent = category;
    if (category === 'All') button.classList.add('active');
    button.addEventListener('click', () => {
      activeCategory = category;
      filters.querySelectorAll('button').forEach(b => b.classList.toggle('active', b === button));
      render();
    });
    filters.appendChild(button);
  });

  const addText = (parent, tag, className, value) => {
    const element = document.createElement(tag);
    if (className) element.className = className;
    element.textContent = value || '';
    parent.appendChild(element);
    return element;
  };

  function render() {
    const term = search.value.trim().toLowerCase();
    const visible = recipes.filter(recipe => {
      const categoryMatch = activeCategory === 'All' || recipe.category === activeCategory;
      const searchable = [recipe.name, recipe.description, recipe.submittedBy, recipe.category, recipe.ingredients, recipe.instructions, recipe.notes].join(' ').toLowerCase();
      return categoryMatch && searchable.includes(term);
    });
    list.replaceChildren();
    count.textContent = `${visible.length} ${visible.length === 1 ? 'recipe' : 'recipes'}`;
    empty.hidden = visible.length > 0;

    visible.forEach(recipe => {
      const entry = document.createElement('article');
      entry.className = 'recipe-entry';
      const summary = document.createElement('details');
      const heading = document.createElement('summary');
      heading.textContent = recipe.name || 'Untitled recipe';
      summary.appendChild(heading);
      const detail = document.createElement('div');
      detail.className = 'recipe-detail';
      if (recipe.description) addText(detail, 'p', '', recipe.description);
      if (recipe.submittedBy) addText(detail, 'p', 'recipe-meta', `shared by ${recipe.submittedBy}`);
      if (recipe.servings) addText(detail, 'p', 'recipe-meta', `Servings: ${recipe.servings}`);
      if (recipe.ingredients) { addText(detail, 'h3', '', 'Ingredients'); addText(detail, 'p', '', recipe.ingredients); }
      if (recipe.instructions) { addText(detail, 'h3', '', 'Instructions'); addText(detail, 'p', '', recipe.instructions); }
      if (recipe.notes) { addText(detail, 'h3', '', 'Submitter notes'); addText(detail, 'p', '', recipe.notes); }
      summary.appendChild(detail);
      entry.appendChild(summary);
      list.appendChild(entry);
    });
  }
  search.addEventListener('input', render);
  render();
});
