document.addEventListener('DOMContentLoaded', () => {
  const list = document.getElementById('recent-list');
  if (!list) return;
  const recipes = Array.isArray(window.GOTO_RECIPES) ? window.GOTO_RECIPES : [];
  list.innerHTML = '';
  recipes.slice(0, 3).forEach((recipe) => {
    const item = document.createElement('li');
    const link = document.createElement('a');
    link.href = 'recipes.html';
    link.textContent = recipe.name || 'Untitled recipe';
    item.appendChild(link);
    if (recipe.category) {
      const category = document.createElement('span');
      category.className = 'recipe-meta';
      category.textContent = ` — ${recipe.category}`;
      item.appendChild(category);
    }
    list.appendChild(item);
  });
  if (!recipes.length) list.innerHTML = '<li>No recent additions just yet.</li>';
});
