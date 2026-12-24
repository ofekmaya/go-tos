import {
  collection,
  doc,
  getDoc,
  getDocs
} from "https://www.gstatic.com/firebasejs/13.5.1/firebase-firestore.js";

// shared helpers for recipes, tips & tricks, and recs

export function escapeHTML(value) {
  return String(value ?? "").replace(/[&<>"']/g, character => ({
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
    "'": "&#039;"
  })[character]);
}

export function getItemTitle(item, fallback = "untitled") {
  return item?.name || item?.title || fallback;
}

export function getItemDate(item) {
  const candidate = item?.publishedAt || item?.approvedAt ||
    item?.submittedAt || item?.createdAt;

  if (!candidate) return 0;
  if (typeof candidate.toMillis === "function") return candidate.toMillis();
  if (typeof candidate.seconds === "number") return candidate.seconds * 1000;
  if (typeof candidate === "number") return candidate;

  const parsed = new Date(candidate).getTime();
  return Number.isNaN(parsed) ? 0 : parsed;
}

export function getRecipeId(recipe) {
  if (recipe?.id) return recipe.id;

  const original = [
    recipe?.name || "",
    recipe?.category || "",
    recipe?.submittedBy || ""
  ].join("|").toLowerCase();

  let hash = 0;
  for (let i = 0; i < original.length; i++) {
    hash = ((hash << 5) - hash) + original.charCodeAt(i);
    hash |= 0;
  }

  const slug = original.replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "").slice(0, 70);

  return `${slug}-${Math.abs(hash).toString(36)}`;
}

// keep the Firestore type "other" for compatibility; display it as "rec"
export function normalizeType(type) {
  const value = String(type || "").trim().toLowerCase();

  if (["recipe", "recipes"].includes(value)) return "recipe";
  if (["tip", "tips", "trick", "tips & tricks"].includes(value)) return "tip";
  if (["other", "rec", "recs", "go-to", "go-tos", "go-to's", "recommendation"].includes(value)) {
    return "rec";
  }

  // Unknown types should not silently appear in the tips directory.
  return null;
}

export function getCategories(item) {
  return String(item?.category || "")
    .split(",")
    .map(category => category.trim().toLowerCase())
    .filter(Boolean);
}

function normalizeDoc(docSnap) {
  const data = docSnap.data();
  return {
    ...data,
    id: docSnap.id,
    displayType: normalizeType(data.type)
  };
}

// Public archive content is read from publishedItems.
// Submissions remain private until an administrator publishes them.
export async function loadPublishedItems(db) {
  const snapshot = await getDocs(collection(db, "publishedItems"));
  const items = snapshot.docs.map(normalizeDoc);

  items.sort((a, b) => getItemDate(b) - getItemDate(a));
  return items;
}

export async function loadPublishedItemById(db, id) {
  if (!id) return null;

  const snapshot = await getDoc(doc(db, "publishedItems", id));
  if (!snapshot.exists()) return null;

  return normalizeDoc(snapshot);
}
