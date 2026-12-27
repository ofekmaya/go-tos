
import { auth } from "./firebase.js";
import { onAuthStateChanged } from "https://www.gstatic.com/firebasejs/13.5.1/firebase-auth.js";

// =========================================
// HIGHLIGHT CURRENT PAGE IN SHARED HEADER NAV
// =========================================

// Get current URL and remove trailing slashes
const currentPath = window.location.pathname.replace(/\/+$/, "") || "/";

// Match pages and recipe/tip/rec detail pages
const activeMap = {
  "/": "/",

  // Recipes
  "/recipes": "/recipes",
  "/recipes.html": "/recipes",
  "/recipe.html": "/recipes",

  // Tips & tricks
  "/tips": "/tips",
  "/tips.html": "/tips",
  "/tip.html": "/tips",

  // Recs
  "/recs": "/recs",
  "/go-tos.html": "/recs",
  "/go-to.html": "/recs",

  // Other pages
  "/submit": "/submit",
  "/submit.html": "/submit",

  "/account": "/account",
  "/account.html": "/account",

  "/faves": "/faves",
  "/favorites.html": "/faves",

  "/admin": "/admin",
  "/admin.html": "/admin"
};

const activeHref = activeMap[currentPath] || currentPath;

// Highlight matching navigation link
document.querySelectorAll(".inner-nav a").forEach((link) => {
  const href = link.getAttribute("href");

  if (href === activeHref) {
    link.classList.add("active");
    link.setAttribute("aria-current", "page");
  }
});


// =========================================
// SHOW FAVORITES ONLY WHEN SIGNED IN
// =========================================

const favoritesLink = document.getElementById("favorites-nav");
const accountLink = document.getElementById("account-nav");

if (accountLink) {
  accountLink.textContent = "my account";
}

onAuthStateChanged(auth, (user) => {
  const isSignedIn = Boolean(user && !user.isAnonymous);

  if (favoritesLink) {
    favoritesLink.hidden = !isSignedIn;
  }
});
