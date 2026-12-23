
import { auth, db } from "./firebase.js";

import {
  onAuthStateChanged
} from "https://www.gstatic.com/firebasejs/13.5.1/firebase-auth.js";

import {
  collection,
  getDocs
} from "https://www.gstatic.com/firebasejs/13.5.1/firebase-firestore.js";

const favoritesMessage = document.getElementById("favorites-message");
const favoritesList = document.getElementById("favorites-list");

function showMessage(text) {
  favoritesMessage.textContent = text;
}

function displayFavorites(items) {
  favoritesList.innerHTML = "";

  if (items.length === 0) {
    showMessage("You haven't saved anything yet. Go explore and give some hearts!");
    return;
  }

  showMessage(`You've saved ${items.length} go-to's ♥`);

  items.forEach(item => {
    const card = document.createElement("div");
    card.className = "recipe-entry";

    const link = document.createElement("a");
    link.className = "recipe-title-link";
    link.textContent = item.title || "Saved go-to";

    if (item.type === "recipe" && item.itemId) {
      link.href = `recipe.html?id=${encodeURIComponent(item.itemId)}`;

    } else if (item.type === "tip" && item.itemId) {
      link.href = `tip.html?id=${encodeURIComponent(item.itemId)}`;

    } else if (item.type === "other" && item.itemId) {
      link.href = `go-to.html?id=${encodeURIComponent(item.itemId)}`;

    } else {
      link.href = "#";
    }

    const category = document.createElement("p");
    category.className = "recipe-meta";

    const typeLabel = document.createElement("span");

    if (item.type === "tip") {
      typeLabel.textContent = "TIP / ";
    } else if (item.type === "other") {
      typeLabel.textContent = "GO-TO / ";
    } else {
      typeLabel.textContent = "RECIPE / ";
    }

    category.textContent = item.category || "";
    category.prepend(typeLabel);

    card.appendChild(link);
    card.appendChild(category);
    favoritesList.appendChild(card);
  });
}

onAuthStateChanged(auth, async user => {
  favoritesList.innerHTML = "";

  if (!user || user.isAnonymous) {
    showMessage("Please sign in to see your saved go-to's.");

    const link = document.createElement("a");
    link.href = "account.html";
    link.textContent = "Sign in or create an account";

    favoritesList.appendChild(link);
    return;
  }

  try {
    showMessage("Loading your favorites...");

    const favoritesRef = collection(
      db,
      "users",
      user.uid,
      "favorites"
    );

    const snapshot = await getDocs(favoritesRef);

    const items = snapshot.docs.map(favoriteDoc => ({
      id: favoriteDoc.id,
      ...favoriteDoc.data()
    }));

    displayFavorites(items);

  } catch (error) {
    console.error("Could not load favorites:", error);
    showMessage("Sorry, we couldn't load your favorites. Please try again.");
  }
});
