document.addEventListener('DOMContentLoaded', () => {
  const labels = { tips: 'tips & tricks', style: 'style', beauty: 'beauty', travel: 'travel', home: 'home', other: 'other things' };
  const key = new URLSearchParams(window.location.search).get('type') || 'other';
  const label = labels[key] || 'other things';
  document.title = `${label} — go-to's`;
  document.getElementById('collection-title').textContent = label;
  document.getElementById('collection-heading').textContent = label;
});
