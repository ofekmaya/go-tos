
import { auth, db } from "./firebase.js";

import {
  onAuthStateChanged
} from "https://www.gstatic.com/firebasejs/13.5.1/firebase-auth.js";

import {
  collection,
  getDocs
} from "https://www.gstatic.com/firebasejs/13.5.1/firebase-firestore.js";


// =========================================
// ACCOUNT AND FAVORITES NAVIGATION
// =========================================

const accountLink = document.getElementById("account-nav");
const favoritesLink = document.getElementById("favorites-nav");
const favoritesDivider = document.getElementById("favorites-nav-divider");

onAuthStateChanged(auth, (user) => {
  if (user) {
    accountLink.textContent = "my account ★";
    favoritesLink.hidden = false;
    favoritesDivider.hidden = false;
  } else {
    accountLink.textContent = "sign in ★";
    favoritesLink.hidden = true;
    favoritesDivider.hidden = true;
  }
});


// =========================================
// RECENTLY ADDED TIPS & TRICKS
// =========================================

const tipsContainer = document.getElementById("home-tips-list");

function getPublishedDate(item) {
  if (item.publishedAt?.toMillis) {
    return item.publishedAt.toMillis();
  }

  if (item.publishedAt?.seconds) {
    return item.publishedAt.seconds * 1000;
  }

  if (item.publishedAt) {
    return new Date(item.publishedAt).getTime() || 0;
  }

  return 0;
}

function createTipCard(tip, id) {
  const card = document.createElement("a");
  card.className = "home-tip-card";
  card.href = `tip.html?id=${encodeURIComponent(id)}`;

  const titlebar = document.createElement("div");
  titlebar.className = "titlebar";
  titlebar.textContent = tip.category || "tip";

  const body = document.createElement("div");
  body.className = "home-tip-card-body";

  const title = document.createElement("h3");
  title.textContent = tip.title || "Untitled tip";

  const description = document.createElement("p");
  description.className = "home-tip-preview";

  const fullDescription = tip.description || "";
  const preview = fullDescription.length > 170
    ? fullDescription.slice(0, 170).trim() + "..."
    : fullDescription;

  description.textContent = preview || "check it out";

  const footer = document.createElement("div");
  footer.className = "home-tip-card-footer";

  const contributor = document.createElement("span");
  contributor.textContent = tip.submittedBy
    ? `by ${tip.submittedBy}`
    : "shared by a friend";

  const category = document.createElement("span");
  category.className = "home-tip-category";
  category.textContent = tip.category || "tip";

  footer.appendChild(contributor);
  footer.appendChild(category);

  body.appendChild(title);
  body.appendChild(description);
  body.appendChild(footer);

  card.appendChild(titlebar);
  card.appendChild(body);

  return card;
}

async function loadRecentTips() {
  try {
    const publishedRef = collection(db, "publishedItems");
    const snapshot = await getDocs(publishedRef);

    const tips = snapshot.docs
      .map((document) => ({
        id: document.id,
        ...document.data()
      }))
      .filter((item) => item.type === "tip")
      .sort((a, b) => getPublishedDate(b) - getPublishedDate(a))
      .slice(0, 4);

    tipsContainer.innerHTML = "";

    if (tips.length === 0) {
      tipsContainer.textContent = "no tips just yet - check back soon!";
      return;
    }

    tips.forEach((tip) => {
      const card = createTipCard(tip, tip.id);
      tipsContainer.appendChild(card);
    });

  } catch (error) {
    console.error("could not load recent tips:", error);
    tipsContainer.textContent = "couldn't load the latest tips. please try again later.";
  }
}

loadRecentTips();
