
// GO-TO'S: WEBSITE INTERACTIONS

document.addEventListener("DOMContentLoaded", function () {

  // SEARCH THE RECOMMENDATIONS

  const searchInput = document.getElementById("search");
  const recommendationCards = document.querySelectorAll(
    ".recommendation-card"
  );
  const noResults = document.getElementById("no-results");

  if (searchInput) {

    searchInput.addEventListener("input", function () {

      const searchTerm = searchInput.value
        .toLowerCase()
        .trim();

      let visibleCount = 0;

      recommendationCards.forEach(function (card) {

        const searchableText = card.textContent.toLowerCase();

        const matches = searchableText.includes(searchTerm);

        card.style.display = matches ? "flex" : "none";

        if (matches) {
          visibleCount++;
        }

      });

      if (noResults) {
        noResults.hidden = visibleCount !== 0;
      }

    });

  }

});
