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
const unpublishedCount = document.getElementById("unpublished-count");
const feedbackCount = document.getElementById("feedback-count");

let allSubmissions = [];
let publishedItems = [];
let allFeedback = [];
let activeTab = "pending";

function getDate(timestamp) {
  if (timestamp?.toMillis) return timestamp.toMillis();
  if (typeof timestamp?.seconds === "number") return timestamp.seconds * 1000;
  if (timestamp) return new Date(timestamp).getTime() || 0;
  return 0;
}

function getSubmissionType(type) {
  const value = String(type || "").trim().toLowerCase();

  if (value === "recipe" || value === "recipes") return "recipe";
  if (["tip", "tips", "trick", "tips & tricks"].includes(value)) return "tip";
  if (["other", "rec", "recs", "go-to", "go-tos", "go-to's", "recommendation"].includes(value)) {
    return "other";
  }

  return "";
}

function getPublishedForSubmission(submission) {
  const directMatch = publishedItems.find(item =>
    item.id === submission.id ||
    item.submissionId === submission.id
  );
  if (directMatch) return directMatch;

  // Older manually published documents may not have submissionId.
  // Match their core fields so they are not mistakenly offered for republishing.
  const submissionType = getSubmissionType(submission.type);
  const signature = [
    submissionType,
    submission.name || submission.title || "",
    submission.category || "",
    submission.submittedBy || ""
  ].map(value => String(value).trim().toLowerCase()).join("|");

  return publishedItems.find(item => {
    const itemSignature = [
      getSubmissionType(item.type),
      item.name || item.title || "",
      item.category || "",
      item.submittedBy || ""
    ].map(value => String(value).trim().toLowerCase()).join("|");

    return itemSignature === signature;
  }) || null;
}

function showMessage(message, isError = false) {
  adminMessage.textContent = message;
  adminMessage.style.color = isError ? "darkred" : "darkgreen";
}

function updateCounts() {
  const pending = allSubmissions.filter(item => item.status === "pending").length;
  const approved = allSubmissions.filter(item => item.status === "approved");
  const rejected = allSubmissions.filter(item => item.status === "rejected").length;
  const notYetPublished = approved.filter(item => !getPublishedForSubmission(item)).length;

  pendingCount.textContent = pending;
  publishedCount.textContent = approved.length;
  rejectedCount.textContent = rejected;
  if (unpublishedCount) unpublishedCount.textContent = notYetPublished;
  if (feedbackCount) feedbackCount.textContent = allFeedback.length;
}

async function loadSubmissions() {
  submissionsList.textContent = "loading submissions...";

  try {
    const [submissionSnapshot, publishedSnapshot, feedbackSnapshot] = await Promise.all([
      getDocs(collection(db, "submissions")),
      getDocs(collection(db, "publishedItems")),
      getDocs(collection(db, "siteFeedback"))
    ]);

    allSubmissions = submissionSnapshot.docs.map(document => ({
      id: document.id,
      ...document.data()
    }));

    publishedItems = publishedSnapshot.docs.map(document => ({
      id: document.id,
      ...document.data()
    }));

    allFeedback = feedbackSnapshot.docs.map(document => ({
      id: document.id,
      ...document.data()
    }));
    allFeedback.sort((a, b) => getDate(b.submittedAt) - getDate(a.submittedAt));

    allSubmissions.sort((a, b) => getDate(b.submittedAt) - getDate(a.submittedAt));

    updateCounts();
    renderSubmissions();
  } catch (error) {
    console.error("Could not load submissions:", error);
    submissionsList.textContent =
      "couldn't load submissions. please check your permissions and try again.";
  }
}

function renderSubmissions() {
  submissionsList.replaceChildren();

  if (activeTab === "feedback") {
    if (!allFeedback.length) {
      submissionsList.textContent = "no ideas or feedback yet.";
      return;
    }
    allFeedback.forEach(item => {
      const card = document.createElement("article");
      card.className = "admin-card";
      const titlebar = document.createElement("div");
      titlebar.className = "titlebar";
      titlebar.textContent = "site feedback / private note";
      const body = document.createElement("div");
      body.className = "admin-card-body";
      const meta = document.createElement("p");
      meta.className = "admin-meta";
      const date = getDate(item.submittedAt);
      meta.textContent = `from ${item.submittedBy || "anonymous"}` +
        (date ? ` · ${new Date(date).toLocaleDateString()}` : "");
      const message = document.createElement("p");
      message.style.whiteSpace = "pre-wrap";
      message.textContent = item.message || "(empty note)";
      body.append(meta, message);
      card.append(titlebar, body);
      submissionsList.appendChild(card);
    });
    return;
  }

  const wantedStatus = activeTab === "published" ? "approved" : activeTab;
  const items = allSubmissions.filter(item => item.status === wantedStatus);

  if (!items.length) {
    const empty = document.createElement("p");
    empty.textContent = `no ${activeTab} submissions right now.`;
    submissionsList.appendChild(empty);
    return;
  }

  items.forEach(item => submissionsList.appendChild(createSubmissionCard(item)));
}

document.querySelectorAll("[data-tab]").forEach(button => {
  button.addEventListener("click", () => {
    activeTab = button.dataset.tab;
    renderSubmissions();
  });
});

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

  wrapper.append(label, content);
  container.appendChild(wrapper);
}

function createSubmissionCard(item) {
  const card = document.createElement("article");
  card.className = "admin-card";

  const canonicalType = getSubmissionType(item.type);
  const typeLabel = canonicalType === "recipe"
    ? "recipe"
    : canonicalType === "tip" ? "tip" : canonicalType === "other" ? "rec" : "unknown type";

  const titlebar = document.createElement("div");
  titlebar.className = "titlebar";
  titlebar.textContent = `${typeLabel} / ${item.name || item.title || "untitled"}`;

  const body = document.createElement("div");
  body.className = "admin-card-body";

  const meta = document.createElement("p");
  meta.className = "admin-meta";
  const date = getDate(item.submittedAt);
  meta.textContent =
    `submitted by ${item.submittedBy || "unknown"}` +
    (date ? ` · ${new Date(date).toLocaleDateString()}` : "");
  body.appendChild(meta);

  const published = getPublishedForSubmission(item);
  const editorSource = activeTab === "published" && published ? published : item;
  const canEditAndPublish =
    activeTab === "pending" ||
    (activeTab === "published" && !published);

  const canEditPublished = activeTab === "published" && Boolean(published);

  if (canEditAndPublish || canEditPublished) {
    addEditableField(body, "name / title", "name", editorSource.name || editorSource.title || "");
    addEditableField(body, "category", "category", editorSource.category || "");
    addEditableField(body, "submitted by", "submittedBy", editorSource.submittedBy || "");

    if (canonicalType === "recipe") {
      addEditableField(body, "description", "description", editorSource.description || "", true);
      addEditableField(body, "ingredients (one per line)", "ingredients", editorSource.ingredients || "", true);
      addEditableField(body, "instructions (one step per line; start a line with 1. / 2. to control numbering)", "instructions", editorSource.instructions || "", true);
      addEditableField(body, "servings", "servings", editorSource.servings || "");
      addEditableField(body, "notes", "notes", editorSource.notes || "", true);
    } else {
      addEditableField(body, "description (line breaks are preserved)", "description", editorSource.description || "", true);
    }

    const actions = document.createElement("div");
    actions.className = "admin-actions";

    const publishButton = document.createElement("button");
    publishButton.type = "button";
    publishButton.textContent = canEditPublished ? "save changes" :
      (activeTab === "published" ? "publish now" : "publish");
    publishButton.addEventListener("click", () => {
      if (canEditPublished) {
        savePublishedEdits(item, published, card);
      } else {
        publishSubmission(item.id, card);
      }
    });

    actions.appendChild(publishButton);

    if (activeTab === "pending") {
      const rejectButton = document.createElement("button");
      rejectButton.type = "button";
      rejectButton.textContent = "reject";
      rejectButton.addEventListener("click", () => rejectSubmission(item.id, card));
      actions.appendChild(rejectButton);
    }

    body.appendChild(actions);
  } else {
    addReadOnlyField(body, "name / title", item.name || item.title);
    addReadOnlyField(body, "category", item.category);
    addReadOnlyField(body, "submitted by", item.submittedBy);

    if (canonicalType === "recipe") {
      addReadOnlyField(body, "ingredients", item.ingredients);
      addReadOnlyField(body, "instructions", item.instructions);
      addReadOnlyField(body, "servings", item.servings);
      addReadOnlyField(body, "notes", item.notes);
    } else {
      addReadOnlyField(body, "description", item.description);
    }

    const status = document.createElement("p");
    status.className = "admin-status";
    if (activeTab === "published") {
      status.textContent = published
        ? "✓ live on the website"
        : "approved, but not yet published — use publish now to add it to the website.";
    } else {
      status.textContent = "rejected";
    }
    body.appendChild(status);
  }

  if (activeTab === "published" && !published) {
    const note = document.createElement("p");
    note.className = "admin-status";
    note.textContent = "this approved submission does not have a matching published item yet.";
    body.appendChild(note);
  }

  card.append(titlebar, body);
  return card;
}

function getEditedData(card, original) {
  const edited = { ...original };

  card.querySelectorAll("[data-field]").forEach(input => {
    edited[input.dataset.field] = input.value.trim();
  });

  edited.type = getSubmissionType(original.type);
  edited.category = String(edited.category || "").trim().toLowerCase();
  return edited;
}

async function publishSubmission(submissionId, card) {
  const original = allSubmissions.find(item => item.id === submissionId);
  if (!original) {
    showMessage("couldn't find that submission.", true);
    return;
  }

  const edited = getEditedData(card, original);

  if (!edited.type) {
    showMessage("this submission has an unrecognized type. please review it in firestore before publishing.", true);
    return;
  }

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
    submissionId,
    publishedAt: serverTimestamp()
  };

  if (edited.type === "recipe") {
    publishedItem.ingredients = edited.ingredients;
    publishedItem.instructions = edited.instructions;
    publishedItem.description = edited.description || "";
    publishedItem.servings = edited.servings || "";
    publishedItem.notes = edited.notes || "";
  } else {
    publishedItem.description = edited.description;
  }

  try {
    card.querySelectorAll("button").forEach(button => {
      button.disabled = true;
    });

    const batch = writeBatch(db);
    batch.set(doc(db, "publishedItems", submissionId), publishedItem);
    batch.update(doc(db, "submissions", submissionId), {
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
        : { description: edited.description }),
      status: "approved",
      publishedAt: serverTimestamp()
    });

    await batch.commit();
    showMessage(`"${edited.name}" is now live on the website.`);
    await loadSubmissions();
  } catch (error) {
    console.error("Could not publish submission:", error);
    showMessage("couldn't publish this submission. please try again.", true);
    card.querySelectorAll("button").forEach(button => {
      button.disabled = false;
    });
  }
}

async function savePublishedEdits(submission, published, card) {
  const edited = getEditedData(card, published);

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
    showMessage("please add a description before saving.", true);
    return;
  }

  const content = {
    type: getSubmissionType(published.type),
    name: edited.name,
    category: edited.category,
    submittedBy: edited.submittedBy,
    description: edited.description || ""
  };

  if (content.type === "recipe") {
    content.ingredients = edited.ingredients || "";
    content.instructions = edited.instructions || "";
    content.servings = edited.servings || "";
    content.notes = edited.notes || "";
  }

  try {
    card.querySelectorAll("button").forEach(button => button.disabled = true);

    const batch = writeBatch(db);
    batch.set(doc(db, "publishedItems", published.id), {
      ...content,
      editedAt: serverTimestamp()
    }, { merge: true });

    // Keep the private submission record in sync where it exists.
    batch.set(doc(db, "submissions", submission.id), {
      ...content,
      status: "approved",
      editedAt: serverTimestamp()
    }, { merge: true });

    await batch.commit();
    showMessage(`"${edited.name}" has been updated on the website.`);
    await loadSubmissions();
  } catch (error) {
    console.error("Could not save published item:", error);
    showMessage("couldn't save these changes. please try again.", true);
    card.querySelectorAll("button").forEach(button => button.disabled = false);
  }
}

async function rejectSubmission(submissionId, card) {
  if (!window.confirm("are you sure you want to reject this submission?")) return;

  try {
    card.querySelectorAll("button").forEach(button => {
      button.disabled = true;
    });

    const batch = writeBatch(db);
    batch.update(doc(db, "submissions", submissionId), {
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

logoutButton.addEventListener("click", async () => {
  try {
    await signOut(auth);
    window.location.href = "account.html";
  } catch (error) {
    console.error("Could not sign out:", error);
    showMessage("couldn't sign out. please try again.", true);
  }
});

onAuthStateChanged(auth, async user => {
  if (!user) {
    loginMessage.classList.remove("admin-hidden");
    dashboard.classList.add("admin-hidden");
    loginMessage.textContent = "";
    const message = document.createElement("p");
    message.textContent = "please sign in to access the admin dashboard.";
    const link = document.createElement("a");
    link.href = "account.html";
    link.textContent = "sign in";
    loginMessage.append(message, link);
    return;
  }

  try {
    await user.reload();
    await user.getIdToken(true);
  } catch (error) {
    console.error("Could not refresh administrator sign-in:", error);
  }

  if ((user.email || "").toLowerCase() !== ADMIN_EMAIL || !user.emailVerified) {
    loginMessage.classList.remove("admin-hidden");
    dashboard.classList.add("admin-hidden");
    loginMessage.textContent =
      (user.email || "").toLowerCase() === ADMIN_EMAIL
        ? "please verify your administrator email address, then refresh this page."
        : "sorry, this account does not have administrator access.";
    return;
  }

  loginMessage.classList.add("admin-hidden");
  dashboard.classList.remove("admin-hidden");
  adminEmail.textContent = user.email;
  await loadSubmissions();
});
