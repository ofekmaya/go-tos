import { auth, db } from "./firebase.js";
import { onAuthStateChanged } from "https://www.gstatic.com/firebasejs/13.5.1/firebase-auth.js";
import { collection, getDocs } from "https://www.gstatic.com/firebasejs/13.5.1/firebase-firestore.js";

const favoritesMessage = document.getElementById("favorites-message");
const favoritesList = document.getElementById("favorites-list");

function showMessage(message) {
  favoritesMessage.textContent = message;
}

function displayFavorites(items) {
  favoritesList.innerHTML = "";

  if (!items.length) {
    showMessage("you haven't saved anything yet. go explore and give some hearts!");
    return;
  }

  showMessage(`you've saved ${items.length} ${items.length === 1 ? "favorite" : "favorites"} ♥`);

  items.forEach(item => {
    const card = document.createElement("div");
    card.className = "account-entry";

    const link = document.createElement("a");
    link.className = "recipe-title-link";
    link.textContent = item.title || "saved item";

    if (item.type === "recipe" && item.itemId) {
      link.href = `recipe.html?id=${encodeURIComponent(item.itemId)}`;
    } else if (item.type === "tip" && item.itemId) {
      link.href = `tip.html?id=${encodeURIComponent(item.itemId)}`;
    } else if (item.itemId) {
      link.href = `go-to.html?id=${encodeURIComponent(item.itemId)}`;
    } else {
      link.href = "#";
    }

    const details = document.createElement("p");
    const typeLabel = item.type === "recipe"
      ? "recipe"
      : item.type === "tip" ? "tip & trick" : "rec";
    details.textContent = item.category
      ? `${typeLabel} / ${item.category}`
      : typeLabel;

    card.appendChild(link);
    card.appendChild(details);
    favoritesList.appendChild(card);
  });
}

onAuthStateChanged(auth, async user => {
  favoritesList.innerHTML = "";

  if (!user || user.isAnonymous) {
    showMessage("please sign in to see your favorites.");
    const link = document.createElement("a");
    link.href = "account.html";
    link.textContent = "sign in or create an account";
    favoritesList.appendChild(link);
    return;
  }

  try {
    showMessage("loading your favorites...");
    const favoritesRef = collection(db, "users", user.uid, "favorites");
    const snapshot = await getDocs(favoritesRef);
    displayFavorites(snapshot.docs.map(item => ({
      id: item.id,
      ...item.data()
    })));
  } catch (error) {
    console.error("could not load favorites:", error);
    showMessage("sorry, we couldn't load your favorites. please try again.");
  }
});
