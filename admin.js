import { auth, db, storage } from "./firebase.js";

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

import {
  ref as storageRef,
  getBytes,
  getDownloadURL,
  uploadBytes,
  deleteObject
} from "https://www.gstatic.com/firebasejs/13.5.1/firebase-storage.js";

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
let publishedSubmissionIds = new Set();
let activeTab = "pending";
let previewObjectUrls = new Set();


// ========================================
// AUTHENTICATION
// ========================================

onAuthStateChanged(auth, async user => {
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
// HELPERS
// ========================================

function showMessage(message, isError = false) {
  adminMessage.textContent = message;
  adminMessage.style.color = isError ? "darkred" : "darkgreen";
}

function getDate(timestamp) {
  if (timestamp?.toMillis) return timestamp.toMillis();
  if (timestamp?.seconds) return timestamp.seconds * 1000;
  if (timestamp) return new Date(timestamp).getTime() || 0;
  return 0;
}

function normalizeSubmissionType(type) {
  const value = String(type || "").trim().toLowerCase();

  if (value === "recipe") return "recipe";

  if (
    value === "tip" ||
    value === "tips" ||
    value === "tips & tricks"
  ) {
    return "tip";
  }

  if ([
    "other",
    "rec",
    "go-to",
    "go-tos",
    "go-to's",
    "goto",
    "go_to"
  ].includes(value)) {
    return "other";
  }

  return "";
}

function clearPreviewObjectUrls() {
  previewObjectUrls.forEach(url => URL.revokeObjectURL(url));
  previewObjectUrls.clear();
}

function updateCounts() {
  const pending = allSubmissions.filter(
    item => item.status === "pending"
  ).length;

  const approvedNotLive = allSubmissions.filter(item =>
    item.status === "approved" &&
    !publishedSubmissionIds.has(item.id)
  ).length;

  const live = allSubmissions.filter(item =>
    item.status === "approved" &&
    publishedSubmissionIds.has(item.id)
  ).length;

  const rejected = allSubmissions.filter(
    item => item.status === "rejected"
  ).length;

  pendingCount.textContent = String(pending);

  publishedCount.textContent = approvedNotLive
    ? `${live} live · ${approvedNotLive} to publish`
    : String(live);

  rejectedCount.textContent = String(rejected);
}


// ========================================
// LOAD SUBMISSIONS AND PUBLISHED ITEMS
// ========================================

async function loadSubmissions() {
  submissionsList.textContent = "loading submissions...";

  try {
    const [submissionSnapshot, publishedSnapshot] = await Promise.all([
      getDocs(collection(db, "submissions")),
      getDocs(collection(db, "publishedItems"))
    ]);

    allSubmissions = submissionSnapshot.docs.map(snapshot => ({
      id: snapshot.id,
      ...snapshot.data()
    }));

    publishedSubmissionIds = new Set();

    publishedSnapshot.docs.forEach(snapshot => {
      const data = snapshot.data();

      publishedSubmissionIds.add(snapshot.id);

      if (data.submissionId) {
        publishedSubmissionIds.add(data.submissionId);
      }
    });

    allSubmissions.sort(
      (a, b) => getDate(b.submittedAt) - getDate(a.submittedAt)
    );

    updateCounts();
    renderSubmissions();

  } catch (error) {
    console.error("could not load submissions:", error);

    submissionsList.textContent =
      "couldn't load submissions. please check your permissions and try again.";
  }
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
  clearPreviewObjectUrls();

  const items = allSubmissions.filter(
    item => item.status === activeTabStatus()
  );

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

function activeTabStatus() {
  return activeTab === "published" ? "approved" : activeTab;
}


// ========================================
// PHOTO PREVIEW
// ========================================

async function showSubmissionPhoto(container, item) {
  if (!item.photoPath && !item.photoURL) return;

  const wrapper = document.createElement("div");
  wrapper.className = "admin-field";

  const label = document.createElement("strong");
  label.textContent = "submitted photo";

  const image = document.createElement("img");
  image.alt = item.name || "submission photo";
  image.style.display = "block";
  image.style.maxWidth = "100%";
  image.style.maxHeight = "280px";
  image.style.objectFit = "contain";
  image.style.marginTop = "8px";
  image.style.border = "1px solid #aaa";

  wrapper.appendChild(label);
  wrapper.appendChild(image);
  container.appendChild(wrapper);

  try {
    if (item.photoURL) {
      image.src = item.photoURL;
      return;
    }

    if (item.photoPath.startsWith("pending/")) {
      const photoRef = storageRef(storage, item.photoPath);
      const bytes = await getBytes(photoRef);

      const blob = new Blob([bytes], {
        type: item.photoContentType || "image/jpeg"
      });

      const objectUrl = URL.createObjectURL(blob);
      previewObjectUrls.add(objectUrl);

      if (!image.isConnected) {
        URL.revokeObjectURL(objectUrl);
        previewObjectUrls.delete(objectUrl);
        return;
      }

      image.src = objectUrl;
      return;
    }

    if (item.photoPath.startsWith("published/")) {
      const photoRef = storageRef(storage, item.photoPath);
      image.src = await getDownloadURL(photoRef);
    }

  } catch (error) {
    console.error("could not load submission photo:", error);

    if (image.isConnected) {
      image.alt = "photo preview unavailable";
      image.style.display = "none";

      const note = document.createElement("p");
      note.textContent = "photo preview unavailable.";
      wrapper.appendChild(note);
    }
  }
}


// ========================================
// SUBMISSION CARDS
// ========================================

function createSubmissionCard(item) {
  const card = document.createElement("article");
  card.className = "admin-card";

  const titlebar = document.createElement("div");
  titlebar.className = "titlebar";

  const type = normalizeSubmissionType(item.type);

  const typeLabel =
    type === "recipe" ? "recipe" :
    type === "tip" ? "tip" :
    type === "other" ? "rec" :
    "unrecognized type";

  titlebar.textContent =
    `${typeLabel} / ${item.name || item.title || "untitled"}`;

  const body = document.createElement("div");
  body.className = "admin-card-body";

  const meta = document.createElement("p");
  meta.className = "admin-meta";

  const date = getDate(item.submittedAt);

  meta.textContent =
    `submitted by ${item.submittedBy || "unknown"}` +
    (date ? ` · ${new Date(date).toLocaleDateString()}` : "");

  body.appendChild(meta);

  const isLive =
    item.status === "approved" &&
    publishedSubmissionIds.has(item.id);

  const canPublish =
    item.status === "pending" ||
    (item.status === "approved" && !isLive);

  // Show photo previews for pending, approved, and rejected submissions.
  showSubmissionPhoto(body, item);

  if (canPublish) {
    addEditableField(
      body,
      "name / title",
      "name",
      item.name || item.title || ""
    );

    addEditableField(
      body,
      "category",
      "category",
      item.category || ""
    );

    addEditableField(
      body,
      "submitted by",
      "submittedBy",
      item.submittedBy || ""
    );

    if (type === "recipe") {
      addEditableField(
        body,
        "description",
        "description",
        item.description || ""
      );

      addEditableField(
        body,
        "ingredients",
        "ingredients",
        item.ingredients || "",
        true
      );

      addEditableField(
        body,
        "instructions",
        "instructions",
        item.instructions || "",
        true
      );

      addEditableField(
        body,
        "servings",
        "servings",
        item.servings || ""
      );

      addEditableField(
        body,
        "notes",
        "notes",
        item.notes || "",
        true
      );

    } else {
      addEditableField(
        body,
        "description",
        "description",
        item.description || "",
        true
      );
    }

    const actions = document.createElement("div");
    actions.className = "admin-actions";

    const publishButton = document.createElement("button");
    publishButton.type = "button";
    publishButton.textContent =
      item.status === "approved" ? "publish now ✓" : "publish ✓";

    publishButton.addEventListener("click", () => {
      publishSubmission(item.id, card);
    });

    actions.appendChild(publishButton);

    if (item.status === "pending") {
      const rejectButton = document.createElement("button");
      rejectButton.type = "button";
      rejectButton.textContent = "reject";

      rejectButton.addEventListener("click", () => {
        rejectSubmission(item.id, card);
      });

      actions.appendChild(rejectButton);
    }

    body.appendChild(actions);

    const status = document.createElement("p");
    status.className = "admin-status";

    status.textContent =
      item.status === "approved"
        ? "approved, but not yet live on the website"
        : "waiting for review";

    body.appendChild(status);

  } else {
    addReadOnlyField(
      body,
      "name / title",
      item.name || item.title
    );

    addReadOnlyField(body, "category", item.category);
    addReadOnlyField(body, "submitted by", item.submittedBy);

    if (type === "recipe") {
      addReadOnlyField(body, "description", item.description);
      addReadOnlyField(body, "ingredients", item.ingredients);
      addReadOnlyField(body, "instructions", item.instructions);
      addReadOnlyField(body, "servings", item.servings);
      addReadOnlyField(body, "notes", item.notes);

    } else {
      addReadOnlyField(body, "description", item.description);
    }

    const status = document.createElement("p");
    status.className = "admin-status";

    status.textContent = isLive
      ? "✓ published and live on the website"
      : "rejected";

    body.appendChild(status);
  }

  card.appendChild(titlebar);
  card.appendChild(body);

  return card;
}


// ========================================
// EDITABLE AND READ-ONLY FIELDS
// ========================================

function addEditableField(
  container,
  labelText,
  fieldName,
  value,
  multiline = false
) {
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

function getEditedData(card, original) {
  const edited = { ...original };

  card.querySelectorAll("[data-field]").forEach(input => {
    edited[input.dataset.field] = input.value.trim();
  });

  return edited;
}


// ========================================
// MOVE PHOTO TO PUBLIC STORAGE
// ========================================

async function publishPhoto(edited, submissionId) {
  if (!edited.photoPath) {
    return null;
  }

  // Already moved to the published folder.
  if (edited.photoPath.startsWith("published/")) {
    const existingRef = storageRef(storage, edited.photoPath);

    return {
      photoPath: edited.photoPath,
      photoURL: edited.photoURL || await getDownloadURL(existingRef),
      photoName: edited.photoName || "",
      photoContentType: edited.photoContentType || "image/jpeg",
      pendingPhotoPath: null,
      publishedPhotoRef: null
    };
  }

  if (!edited.photoPath.startsWith("pending/")) {
    throw new Error("unrecognized photo storage path.");
  }

  const pendingPhotoRef = storageRef(storage, edited.photoPath);
  const bytes = await getBytes(pendingPhotoRef);

  const fileName = edited.photoPath.split("/").pop();
  const publishedPhotoPath =
    `published/${submissionId}/${fileName}`;

  const publishedPhotoRef = storageRef(
    storage,
    publishedPhotoPath
  );

  await uploadBytes(publishedPhotoRef, bytes, {
    contentType: edited.photoContentType || "image/jpeg"
  });

  const photoURL = await getDownloadURL(publishedPhotoRef);

  return {
    photoPath: publishedPhotoPath,
    photoURL,
    photoName: edited.photoName || "",
    photoContentType: edited.photoContentType || "image/jpeg",
    pendingPhotoPath: edited.photoPath,
    publishedPhotoRef
  };
}


// ========================================
// PUBLISH OR REPUBLISH AN APPROVED ITEM
// ========================================

async function publishSubmission(submissionId, card) {
  const original = allSubmissions.find(
    item => item.id === submissionId
  );

  if (!original) {
    showMessage("couldn't find that submission.", true);
    return;
  }

  const edited = getEditedData(card, original);
  const normalizedType = normalizeSubmissionType(edited.type);

  edited.category = String(edited.category || "")
    .trim()
    .toLowerCase();

  edited.name = String(
    edited.name || edited.title || ""
  ).trim();

  edited.submittedBy = String(
    edited.submittedBy || ""
  ).trim();

  if (!normalizedType) {
    showMessage(
      "this submission has an older or unrecognized type. please check its type in Firestore before publishing.",
      true
    );
    return;
  }

  if (!edited.name || !edited.category || !edited.submittedBy) {
    showMessage(
      "please fill in the name, category, and submitter.",
      true
    );
    return;
  }

  if (normalizedType === "recipe") {
    edited.ingredients = String(
      edited.ingredients || ""
    ).trim();

    edited.instructions = String(
      edited.instructions || ""
    ).trim();

    if (!edited.ingredients || !edited.instructions) {
      showMessage(
        "recipes need both ingredients and instructions.",
        true
      );
      return;
    }

  } else {
    edited.description = String(
      edited.description || ""
    ).trim();

    if (!edited.description) {
      showMessage(
        "please add a description before publishing.",
        true
      );
      return;
    }
  }

  const publishedItem = {
    type: normalizedType,
    name: edited.name,
    category: edited.category,
    submittedBy: edited.submittedBy,
    submissionId,
    publishedAt: serverTimestamp()
  };

  if (normalizedType === "recipe") {
    publishedItem.ingredients = edited.ingredients;
    publishedItem.instructions = edited.instructions;
    publishedItem.description = edited.description || "";
    publishedItem.servings = edited.servings || "";
    publishedItem.notes = edited.notes || "";

  } else {
    publishedItem.description = edited.description;
  }

  let photoResult = null;
  let batchCommitted = false;

  try {
    card.querySelectorAll("button").forEach(button => {
      button.disabled = true;
    });

    // Move the photo first, if one was submitted.
    photoResult = await publishPhoto(edited, submissionId);

    if (photoResult) {
      publishedItem.photoPath = photoResult.photoPath;
      publishedItem.photoURL = photoResult.photoURL;
      publishedItem.photoName = photoResult.photoName;
      publishedItem.photoContentType = photoResult.photoContentType;
    }

    const batch = writeBatch(db);

    const publishedRef = doc(
      db,
      "publishedItems",
      submissionId
    );

    const submissionRef = doc(
      db,
      "submissions",
      submissionId
    );

    batch.set(publishedRef, publishedItem);

    const submissionUpdate = {
      type: normalizedType,
      name: edited.name,
      category: edited.category,
      submittedBy: edited.submittedBy,
      status: "approved",
      publishedAt: serverTimestamp()
    };

    if (normalizedType === "recipe") {
      submissionUpdate.description = edited.description || "";
      submissionUpdate.ingredients = edited.ingredients;
      submissionUpdate.instructions = edited.instructions;
      submissionUpdate.servings = edited.servings || "";
      submissionUpdate.notes = edited.notes || "";

    } else {
      submissionUpdate.description = edited.description;
    }

    if (photoResult) {
      submissionUpdate.photoPath = photoResult.photoPath;
      submissionUpdate.photoURL = photoResult.photoURL;
      submissionUpdate.photoName = photoResult.photoName;
      submissionUpdate.photoContentType =
        photoResult.photoContentType;
    }

    batch.update(submissionRef, submissionUpdate);

    await batch.commit();
    batchCommitted = true;

    // Delete the private original only after publishing succeeds.
    if (photoResult?.pendingPhotoPath) {
      try {
        await deleteObject(
          storageRef(storage, photoResult.pendingPhotoPath)
        );
      } catch (cleanupError) {
        console.warn(
          "published successfully, but could not delete the pending photo:",
          cleanupError
        );
      }
    }

    showMessage(`"${edited.name}" has been published!`);
    await loadSubmissions();

  } catch (error) {
    console.error("could not publish submission:", error);

    // If Firestore publishing failed, remove the extra public copy.
    if (
      !batchCommitted &&
      photoResult?.publishedPhotoRef
    ) {
      try {
        await deleteObject(photoResult.publishedPhotoRef);
      } catch (cleanupError) {
        console.warn(
          "could not clean up the unpublished photo:",
          cleanupError
        );
      }
    }

    showMessage(
      "couldn't publish this submission. please check the browser console and try again.",
      true
    );

    card.querySelectorAll("button").forEach(button => {
      button.disabled = false;
    });
  }
}


// ========================================
// REJECT PENDING SUBMISSION
// ========================================

async function rejectSubmission(submissionId, card) {
  if (!window.confirm("are you sure you want to reject this submission?")) {
    return;
  }

  const original = allSubmissions.find(item => item.id === submissionId);

  try {
    card.querySelectorAll("button").forEach(button => {
      button.disabled = true;
    });

    // Mark the submission rejected and remove its pending-photo reference.
    // The Storage object is deleted only after Firestore saves successfully.
    const batch = writeBatch(db);
    const update = {
      status: "rejected",
      reviewedAt: serverTimestamp()
    };

    const pendingPhotoPath = original?.photoPath?.startsWith("pending/")
      ? original.photoPath
      : null;

    if (pendingPhotoPath) {
      update.photoPath = null;
      update.photoURL = null;
    }

    batch.update(doc(db, "submissions", submissionId), update);
    await batch.commit();

    if (pendingPhotoPath) {
      try {
        await deleteObject(storageRef(storage, pendingPhotoPath));
      } catch (cleanupError) {
        // Rejection is already saved; report cleanup separately.
        console.warn("submission rejected, but its pending photo could not be deleted:", cleanupError);
      }
    }

    showMessage("submission rejected.");
    await loadSubmissions();

  } catch (error) {
    console.error("could not reject submission:", error);

    showMessage(
      "couldn't reject this submission. please try again.",
      true
    );

    card.querySelectorAll("button").forEach(button => {
      button.disabled = false;
    });
  }
}
