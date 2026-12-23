
import { auth, db } from "./firebase.js";

import {
  onAuthStateChanged,
  signOut
} from "https://www.gstatic.com/firebasejs/13.5.1/firebase-auth.js";

import {
  collection,
  getDocs,
  doc,
  writeBatch,
  serverTimestamp
} from "https://www.gstatic.com/firebasejs/13.5.1/firebase-firestore.js";

const ADMIN_EMAIL = "ofek.maya@gmail.com";

const loginMessage = document.getElementById("admin-login-message");
const dashboard = document.getElementById("admin-dashboard");
const submissionsList = document.getElementById("admin-submissions-list");
const adminMessage = document.getElementById("admin-message");

const adminEmail = document.getElementById("admin-email");
const logoutButton = document.getElementById("admin-logout");

const pendingCount = document.getElementById("pending-count");
const publishedCount = document.getElementById("published-count");
const rejectedCount = document.getElementById("rejected-count");

let allSubmissions = [];
let activeTab = "pending";


// ========================================
// AUTHENTICATION
// ========================================

onAuthStateChanged(auth, async (user) => {
  if (!user) {
    loginMessage.classList.remove("admin-hidden");
    dashboard.classList.add("admin-hidden");
    loginMessage.innerHTML =
      '<p>please <a href="account.html">sign in</a> to access the admin dashboard.</p>';
    return;
  }

  if ((user.email || "").toLowerCase() !== ADMIN_EMAIL || !user.emailVerified) {
    loginMessage.classList.remove("admin-hidden");
    dashboard.classList.add("admin-hidden");

    loginMessage.textContent =
      (user.email || "").toLowerCase() === ADMIN_EMAIL
        ? "please verify your administrator email address, then sign in again."
        : "sorry, this account does not have administrator access.";

    return;
  }

  loginMessage.classList.add("admin-hidden");
  dashboard.classList.remove("admin-hidden");

  adminEmail.textContent = user.email;

  await loadSubmissions();
});


logoutButton.addEventListener("click", async () => {
  await signOut(auth);
  window.location.href = "account.html";
});


// ========================================
// MESSAGE DISPLAY
// ========================================

function showMessage(message, isError = false) {
  adminMessage.textContent = message;
  adminMessage.style.color = isError ? "darkred" : "darkgreen";
}


// ========================================
// LOAD SUBMISSIONS
// ========================================

async function loadSubmissions() {
  submissionsList.textContent = "loading submissions...";

  try {
    const snapshot = await getDocs(collection(db, "submissions"));

    allSubmissions = snapshot.docs.map(document => ({
      id: document.id,
      ...document.data()
    }));

    allSubmissions.sort((a, b) => {
      return getDate(b.submittedAt) - getDate(a.submittedAt);
    });

    updateCounts();
    renderSubmissions();

  } catch (error) {
    console.error("Could not load submissions:", error);

    submissionsList.textContent =
      "couldn't load submissions. please check your permissions and try again.";
  }
}


function getDate(timestamp) {
  if (timestamp?.toMillis) return timestamp.toMillis();
  if (timestamp?.seconds) return timestamp.seconds * 1000;
  if (timestamp) return new Date(timestamp).getTime() || 0;
  return 0;
}


function updateCounts() {
  pendingCount.textContent =
    allSubmissions.filter(item => item.status === "pending").length;

  publishedCount.textContent =
    allSubmissions.filter(item => item.status === "approved").length;

  rejectedCount.textContent =
    allSubmissions.filter(item => item.status === "rejected").length;
}


// ========================================
// TABS
// ========================================

document.querySelectorAll("[data-tab]").forEach(button => {
  button.addEventListener("click", () => {
    activeTab = button.dataset.tab;
    renderSubmissions();
  });
});


function renderSubmissions() {
  const statusMap = {
    pending: "pending",
    published: "approved",
    rejected: "rejected"
  };

  const wantedStatus = statusMap[activeTab];

  const items = allSubmissions.filter(item => {
    return item.status === wantedStatus;
  });

  submissionsList.innerHTML = "";

  if (items.length === 0) {
    const empty = document.createElement("p");
    empty.textContent = `no ${activeTab} submissions right now.`;
    submissionsList.appendChild(empty);
    return;
  }

  items.forEach(item => {
    submissionsList.appendChild(createSubmissionCard(item));
  });
}


// ========================================
// CREATE SUBMISSION CARD
// ========================================

function createSubmissionCard(item) {
  const card = document.createElement("article");
  card.className = "admin-card";

  const titlebar = document.createElement("div");
  titlebar.className = "titlebar";
  const typeLabel = item.type === "recipe" ? "recipe" : item.type === "tip" ? "tip" : "rec";
  titlebar.textContent = `${typeLabel} / ${item.name || "untitled"}`;

  const body = document.createElement("div");
  body.className = "admin-card-body";

  const meta = document.createElement("p");
  meta.className = "admin-meta";

  const date = getDate(item.submittedAt);

  meta.textContent =
    `submitted by ${item.submittedBy || "unknown"}`
    + (date ? ` · ${new Date(date).toLocaleDateString()}` : "");

  body.appendChild(meta);

  if (activeTab === "pending") {
    addEditableField(body, "Name / title", "name", item.name || "");
    addEditableField(body, "Category", "category", item.category || "");
    addEditableField(body, "Submitted by", "submittedBy", item.submittedBy || "");

    if (item.type === "recipe") {
      addEditableField(body, "Description", "description", item.description || "");
      addEditableField(body, "Ingredients", "ingredients", item.ingredients || "", true);
      addEditableField(body, "Instructions", "instructions", item.instructions || "", true);
      addEditableField(body, "Servings", "servings", item.servings || "");
      addEditableField(body, "Notes", "notes", item.notes || "", true);
    } else {
      addEditableField(body, "Description", "description", item.description || "", true);
    }

    const actions = document.createElement("div");
    actions.className = "admin-actions";

    const publishButton = document.createElement("button");
    publishButton.type = "button";
    publishButton.textContent = "publish ✓";
    publishButton.addEventListener("click", () => publishSubmission(item.id, card));

    const rejectButton = document.createElement("button");
    rejectButton.type = "button";
    rejectButton.textContent = "reject";
    rejectButton.addEventListener("click", () => rejectSubmission(item.id, card));

    actions.appendChild(publishButton);
    actions.appendChild(rejectButton);
    body.appendChild(actions);

  } else {
    addReadOnlyField(body, "Name / title", item.name);
    addReadOnlyField(body, "Category", item.category);
    addReadOnlyField(body, "Submitted by", item.submittedBy);

    if (item.type === "recipe") {
      addReadOnlyField(body, "Ingredients", item.ingredients);
      addReadOnlyField(body, "Instructions", item.instructions);
      addReadOnlyField(body, "Servings", item.servings);
      addReadOnlyField(body, "Notes", item.notes);
    } else {
      addReadOnlyField(body, "Description", item.description);
    }

    const status = document.createElement("p");
    status.className = "admin-status";
    status.textContent = activeTab === "published"
      ? "✓ published on the website"
      : "rejected";
    body.appendChild(status);
  }

  card.appendChild(titlebar);
  card.appendChild(body);

  return card;
}


// ========================================
// EDITABLE FIELDS
// ========================================

function addEditableField(container, labelText, fieldName, value, multiline = false) {
  const wrapper = document.createElement("div");
  wrapper.className = "admin-field";

  const label = document.createElement("label");
  label.textContent = labelText;

  const input = multiline
    ? document.createElement("textarea")
    : document.createElement("input");

  input.dataset.field = fieldName;
  input.value = value == null ? "" : String(value);

  label.appendChild(input);
  wrapper.appendChild(label);
  container.appendChild(wrapper);
}


function addReadOnlyField(container, labelText, value) {
  if (value === undefined || value === null || value === "") return;

  const wrapper = document.createElement("div");
  wrapper.className = "admin-field";

  const label = document.createElement("strong");
  label.textContent = labelText;

  const content = document.createElement("p");
  content.style.whiteSpace = "pre-wrap";
  content.textContent = String(value);

  wrapper.appendChild(label);
  wrapper.appendChild(content);
  container.appendChild(wrapper);
}


// ========================================
// GET EDITED CONTENT
// ========================================

function getEditedData(card, original) {
  const edited = { ...original };

  card.querySelectorAll("[data-field]").forEach(input => {
    edited[input.dataset.field] = input.value.trim();
  });

  return edited;
}


// ========================================
// PUBLISH SUBMISSION
// ========================================

async function publishSubmission(submissionId, card) {
  const original = allSubmissions.find(item => item.id === submissionId);

  if (!original) {
    showMessage("couldn't find that submission.", true);
    return;
  }

  const edited = getEditedData(card, original);
  edited.category = String(edited.category || "").trim().toLowerCase();

  if (!edited.name || !edited.category || !edited.submittedBy) {
    showMessage("please fill in the name, category, and submitter.", true);
    return;
  }

  if (edited.type === "recipe") {
    if (!edited.ingredients || !edited.instructions) {
      showMessage("recipes need both ingredients and instructions.", true);
      return;
    }
  } else if (!edited.description) {
    showMessage("please add a description before publishing.", true);
    return;
  }

  const publishedItem = {
    type: edited.type,
    name: edited.name,
    category: edited.category,
    submittedBy: edited.submittedBy,
    submissionId: submissionId,
    publishedAt: serverTimestamp()
  };

  if (edited.type === "recipe") {
    publishedItem.ingredients = edited.ingredients;
    publishedItem.instructions = edited.instructions;

    if (edited.description) publishedItem.description = edited.description;
    if (edited.servings) publishedItem.servings = edited.servings;
    if (edited.notes) publishedItem.notes = edited.notes;

  } else {
    publishedItem.description = edited.description;
  }

  try {
    card.querySelectorAll("button").forEach(button => {
      button.disabled = true;
    });

    const batch = writeBatch(db);

    const publishedRef = doc(db, "publishedItems", submissionId);
    const submissionRef = doc(db, "submissions", submissionId);

    batch.set(publishedRef, publishedItem);

    batch.update(submissionRef, {
      name: edited.name,
      category: edited.category,
      submittedBy: edited.submittedBy,
      ...(edited.type === "recipe"
        ? {
            description: edited.description || "",
            ingredients: edited.ingredients,
            instructions: edited.instructions,
            servings: edited.servings || "",
            notes: edited.notes || ""
          }
        : {
            description: edited.description
          }),
      status: "approved",
      publishedAt: serverTimestamp()
    });

    await batch.commit();

    showMessage(`"${edited.name}" has been published!`);

    await loadSubmissions();

  } catch (error) {
    console.error("Could not publish submission:", error);
    showMessage("couldn't publish this submission. please check the console and try again.", true);

    card.querySelectorAll("button").forEach(button => {
      button.disabled = false;
    });
  }
}


// ========================================
// REJECT SUBMISSION
// ========================================

async function rejectSubmission(submissionId, card) {
  const confirmed = window.confirm(
    "are you sure you want to reject this submission?"
  );

  if (!confirmed) return;

  try {
    card.querySelectorAll("button").forEach(button => {
      button.disabled = true;
    });

    const submissionRef = doc(db, "submissions", submissionId);

    const batch = writeBatch(db);

    batch.update(submissionRef, {
      status: "rejected",
      reviewedAt: serverTimestamp()
    });

    await batch.commit();

    showMessage("submission rejected.");

    await loadSubmissions();

  } catch (error) {
    console.error("Could not reject submission:", error);
    showMessage("couldn't reject this submission. please try again.", true);

    card.querySelectorAll("button").forEach(button => {
      button.disabled = false;
    });
  }
}
