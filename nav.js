import { auth } from "./firebase.js";
import { onAuthStateChanged } from "https://www.gstatic.com/firebasejs/13.5.1/firebase-auth.js";

// Highlight current page in the shared header nav
const currentFile = window.location.pathname.split("/").pop() || "index.html";
const activeMap = {
  "": "index.html",
  "index.html": "index.html",
  "recipes.html": "recipes.html",
  "recipe.html": "recipes.html",
  "tips.html": "tips.html",
  "tip.html": "tips.html",
  "go-tos.html": "go-tos.html",
  "go-to.html": "go-tos.html",
  "submit.html": "submit.html",
  "account.html": "account.html",
  "favorites.html": "favorites.html"
};

const activeHref = activeMap[currentFile] || currentFile;

document.querySelectorAll(".inner-nav a").forEach((link) => {
  const href = link.getAttribute("href");
  if (href === activeHref) {
    link.classList.add("active");
    link.setAttribute("aria-current", "page");
  }
});

// Show favorites link when signed in with a non-anonymous account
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
