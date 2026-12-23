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
    showMessage("you haven't saved anything yet. go explore and give some hearts!");
    return;
  }

  showMessage(`you've saved ${items.length} ${items.length === 1 ? "go-to" : "go-to's"} ♥`);

  items.forEach(item => {
    const card = document.createElement("div");
    card.className = "account-entry";

    const link = document.createElement("a");
    link.className = "recipe-title-link";
    link.textContent = item.title || "Saved go-to";

    if (item.type === "recipe" && item.itemId) {
      link.href = `recipe.html?id=${encodeURIComponent(item.itemId)}`;
    } else if (item.itemId) {
      // Both "tip" and legacy "other" live in tips & tricks now
      link.href = `tip.html?id=${encodeURIComponent(item.itemId)}`;
    } else {
      link.href = "#";
    }

    const category = document.createElement("p");
    category.className = "recipe-meta";

    const typeLabel = item.type === "recipe" ? "RECIPE" : "TIP & TRICK";
    category.textContent = item.category
      ? `${typeLabel} / ${item.category}`
      : typeLabel;

    card.appendChild(link);
    card.appendChild(category);
    favoritesList.appendChild(card);
  });
}

onAuthStateChanged(auth, async user => {
  favoritesList.innerHTML = "";

  if (!user || user.isAnonymous) {
    showMessage("please sign in to see your saved go-to's.");

    const link = document.createElement("a");
    link.href = "account.html";
    link.textContent = "sign in or create an account";

    favoritesList.appendChild(link);
    return;
  }

  try {
    showMessage("loading your favorites...");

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
    showMessage("sorry, we couldn't load your favorites. please try again.");
  }
});
