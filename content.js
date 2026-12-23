import {
  collection,
  doc,
  getDoc,
  getDocs,
  query,
  where
} from "https://www.gstatic.com/firebasejs/13.5.1/firebase-firestore.js";

// =========================================
// SHARED HELPERS FOR ARCHIVE ITEMS
// =========================================

export function escapeHTML(value) {
  return String(value || "").replace(/[&<>"']/g, (character) => ({
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
    "'": "&#039;"
  })[character]);
}

export function getItemTitle(item, fallback = "Untitled") {
  return item?.name || item?.title || fallback;
}

export function getItemDate(item) {
  const candidate =
    item?.publishedAt ||
    item?.approvedAt ||
    item?.submittedAt ||
    item?.createdAt;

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

  const slug = original
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "")
    .slice(0, 70);

  return `${slug}-${Math.abs(hash).toString(36)}`;
}

// "other" items now live inside tips & tricks
export function normalizeType(type) {
  return type === "recipe" ? "recipe" : "tip";
}

export function getItemKey(item) {
  return [
    normalizeType(item?.type),
    getItemTitle(item, "").trim(),
    (item?.category || "").trim(),
    (item?.submittedBy || "").trim()
  ].join("|").toLowerCase();
}

function normalizeDoc(docSnap, source) {
  const data = docSnap.data();
  return {
    ...data,
    id: docSnap.id,
    source,
    displayType: normalizeType(data.type)
  };
}

// Load all live archive items from BOTH:
// 1. `publishedItems` (legacy / manually copied / Cloud Function items)
// 2. `submissions` where `status == "approved"` (direct approval in Firebase)
// Deduplicates by doc id, submissionId, and normalized content key.
export async function loadPublishedItems(db) {
  let publishedDocs = [];
  let approvedSubmissionDocs = [];

  try {
    const publishedSnap = await getDocs(collection(db, "publishedItems"));
    publishedDocs = publishedSnap.docs.map((snap) => normalizeDoc(snap, "published"));
  } catch (error) {
    console.warn("Could not read publishedItems:", error);
  }

  try {
    const approvedQuery = query(
      collection(db, "submissions"),
      where("status", "==", "approved")
    );
    const approvedSnap = await getDocs(approvedQuery);
    approvedSubmissionDocs = approvedSnap.docs.map((snap) =>
      normalizeDoc(snap, "submission")
    );
  } catch (error) {
    console.warn(
      "Could not read approved submissions (check Firestore security rules for submissions where status == 'approved'):",
      error
    );
  }

  const combined = [];
  const seenIds = new Set();
  const seenSubmissionIds = new Set();
  const seenKeys = new Set();

  for (const item of [...publishedDocs, ...approvedSubmissionDocs]) {
    const key = getItemKey(item);
    const submissionId = item.submissionId || (item.source === "submission" ? item.id : null);

    if (seenIds.has(item.id)) continue;
    if (submissionId && seenSubmissionIds.has(submissionId)) continue;
    if (key && seenKeys.has(key)) continue;

    seenIds.add(item.id);
    if (submissionId) seenSubmissionIds.add(submissionId);
    if (key) seenKeys.add(key);

    combined.push(item);
  }

  combined.sort((a, b) => getItemDate(b) - getItemDate(a));
  return combined;
}

// Load a single live item by ID from `publishedItems` or approved `submissions`.
export async function loadPublishedItemById(db, id) {
  if (!id) return null;

  try {
    const publishedSnap = await getDoc(doc(db, "publishedItems", id));
    if (publishedSnap.exists()) {
      return normalizeDoc(publishedSnap, "published");
    }
  } catch (error) {
    console.warn("Could not check publishedItems for", id, error);
  }

  try {
    const submissionSnap = await getDoc(doc(db, "submissions", id));
    if (submissionSnap.exists() && submissionSnap.data().status === "approved") {
      return normalizeDoc(submissionSnap, "submission");
    }
  } catch (error) {
    console.warn(
      "Could not check approved submission for",
      id,
      "(check Firestore security rules):",
      error
    );
  }

  return null;
}
