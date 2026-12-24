
import { db, storage, ensureUserSession } from "./firebase.js";
import { loadPublishedItems } from "./content.js";

import {
  collection,
  addDoc,
  serverTimestamp
} from "https://www.gstatic.com/firebasejs/13.5.1/firebase-firestore.js";

import {
  ref as storageRef,
  uploadBytes,
  deleteObject
} from "https://www.gstatic.com/firebasejs/13.5.1/firebase-storage.js";

const CUSTOM_CATEGORY_VALUE = "__custom__";
const MAX_PHOTO_SIZE = 5 * 1024 * 1024;
const ALLOWED_PHOTO_TYPES = [
  "image/jpeg",
  "image/png",
  "image/webp",
  "image/gif"
];


// ========================================
// CUSTOM CATEGORIES
// ========================================

function setupCustomCategory(selectId, wrapperId, inputId) {
  const select = document.getElementById(selectId);
  const wrapper = document.getElementById(wrapperId);
  const input = document.getElementById(inputId);

  if (!select || !wrapper || !input) return;

  const update = () => {
    const isCustom = select.value === CUSTOM_CATEGORY_VALUE;
    wrapper.hidden = !isCustom;
    input.required = isCustom;

    if (!isCustom) input.value = "";
  };

  select.addEventListener("change", update);
  update();
}


function getSelectedCategory(form, customInputId) {
  const value =
    form.querySelector("select[name='category']")?.value || "";

  if (value === CUSTOM_CATEGORY_VALUE) {
    return (
      document.getElementById(customInputId)?.value || ""
    ).trim().toLowerCase();
  }

  return value.trim().toLowerCase();
}


async function addExistingCustomCategories(
  selectId,
  displayType,
  defaults
) {
  const select = document.getElementById(selectId);
  if (!select) return;

  try {
    const items = await loadPublishedItems(db);

    const categories = new Set(
      items
        .filter(item => item.displayType === displayType)
        .map(item =>
          String(item.category || "").trim().toLowerCase()
        )
        .filter(category =>
          category && !defaults.includes(category)
        )
    );

    const customOption = Array.from(select.options)
      .find(option => option.value === CUSTOM_CATEGORY_VALUE);

    [...categories].sort().forEach(category => {
      if (
        Array.from(select.options)
          .some(option => option.value === category)
      ) return;

      const option = document.createElement("option");
      option.value = category;
      option.textContent = category;

      if (customOption) {
        select.insertBefore(option, customOption);
      } else {
        select.appendChild(option);
      }
    });

  } catch (error) {
    console.warn("could not load existing categories:", error);
  }
}


// ========================================
// CATEGORY LISTS
// ========================================

const recipeCategories = [
  "entree",
  "breakfast",
  "salad",
  "snack",
  "drink",
  "side dish",
  "dessert"
];

const tipCategories = [
  "kitchen wisdom",
  "life hacks",
  "diy",
  "advice",
  "personal care",
  "household things"
];

const recCategories = [
  "beauty / skincare",
  "travel",
  "fashion",
  "health",
  "websites",
  "movies",
  "music",
  "books",
  "tv shows",
  "podcasts",
  "activities",
  "places",
  "restaurants"
];

setupCustomCategory(
  "recipe-category",
  "recipe-custom-category-wrap",
  "recipe-custom-category"
);

setupCustomCategory(
  "tips-category",
  "tips-custom-category-wrap",
  "tips-custom-category"
);

setupCustomCategory(
  "other-category",
  "other-custom-category-wrap",
  "other-custom-category"
);

addExistingCustomCategories(
  "recipe-category",
  "recipe",
  recipeCategories
);

addExistingCustomCategories(
  "tips-category",
  "tip",
  tipCategories
);

addExistingCustomCategories(
  "other-category",
  "rec",
  recCategories
);


// ========================================
// PHOTO UPLOAD HELPERS
// ========================================

function getPhotoExtension(file) {
  const extensions = {
    "image/jpeg": "jpg",
    "image/png": "png",
    "image/webp": "webp",
    "image/gif": "gif"
  };

  return extensions[file.type] || null;
}


function validatePhoto(file, message) {
  if (!file) return true;

  if (!ALLOWED_PHOTO_TYPES.includes(file.type)) {
    message.textContent =
      "please choose a JPG, PNG, WebP, or GIF image.";
    return false;
  }

  if (file.size > MAX_PHOTO_SIZE) {
    message.textContent =
      "that photo is too large. please choose an image under 5 MB.";
    return false;
  }

  return true;
}


// ========================================
// SAVE SUBMISSION
// ========================================

// Save a submission privately.
// If a photo is attached, upload it to the submitter's
// private pending folder and store its Storage path in Firestore.

async function saveSubmission(
  type,
  data,
  form,
  buttonText,
  photoInputId
) {
  const button = form.querySelector(".submit-button");
  const message = form.querySelector(".submit-message");

  const photoInput = photoInputId
    ? document.getElementById(photoInputId)
    : null;

  const photo = photoInput?.files?.[0] || null;

  if (!validatePhoto(photo, message)) return;

  button.disabled = true;
  button.textContent = "sending...";
  message.textContent = "";

  let uploadedPhotoRef = null;

  try {
    const user = await ensureUserSession();

    const submissionData = {
      type,
      ...data,
      userId: user.uid,
      status: "pending",
      submittedAt: serverTimestamp()
    };

    // Upload optional photo
    if (photo) {
      const extension = getPhotoExtension(photo);
      const fileName = `${crypto.randomUUID()}.${extension}`;

      const photoPath =
        `pending/${user.uid}/${fileName}`;

      uploadedPhotoRef = storageRef(storage, photoPath);

      await uploadBytes(uploadedPhotoRef, photo, {
        contentType: photo.type,
        customMetadata: {
          originalName: photo.name.slice(0, 200),
          submittedBy: user.uid
        }
      });

      submissionData.photoPath = photoPath;
      submissionData.photoName = photo.name.slice(0, 200);
      submissionData.photoContentType = photo.type;
    }

    // Save submission to Firestore
    await addDoc(
      collection(db, "submissions"),
      submissionData
    );

    message.textContent = photo
      ? "thank you!! your submission and photo have been received and are awaiting approval."
      : "thank you!! your submission has been received and is awaiting approval.";

    form.reset();

    form.querySelectorAll(".custom-category-field")
      .forEach(wrapper => {
        wrapper.hidden = true;

        const input = wrapper.querySelector("input");
        if (input) input.required = false;
      });

  } catch (error) {
    console.error("submission error:", error);

    // Clean up uploaded photo if saving the submission fails
    if (uploadedPhotoRef) {
      try {
        await deleteObject(uploadedPhotoRef);
      } catch (cleanupError) {
        console.warn(
          "could not clean up pending photo:",
          cleanupError
        );
      }
    }

    message.textContent =
      "oh no! something went wrong. please try again in a moment.";

  } finally {
    button.disabled = false;
    button.textContent = buttonText;
  }
}


// ========================================
// RECIPE SUBMISSIONS
// ========================================

const recipeForm = document.getElementById(
  "recipe-submission-form"
);

recipeForm?.addEventListener("submit", async event => {
  event.preventDefault();

  const formData = new FormData(recipeForm);

  const category = getSelectedCategory(
    recipeForm,
    "recipe-custom-category"
  );

  if (!category) {
    recipeForm.querySelector(".submit-message").textContent =
      "please choose or enter a category.";
    return;
  }

  await saveSubmission(
    "recipe",
    {
      submittedBy: String(
        formData.get("submittedBy") || ""
      ).trim(),

      name: String(
        formData.get("name") || ""
      ).trim(),

      category,

      ingredients: String(
        formData.get("ingredients") || ""
      ).trim(),

      instructions: String(
        formData.get("instructions") || ""
      ).trim(),

      servings: String(
        formData.get("servings") || ""
      ).trim(),

      notes: String(
        formData.get("notes") || ""
      ).trim()
    },
    recipeForm,
    "send recipe ♡",
    "recipe-photo"
  );
});


// ========================================
// TIPS & TRICKS SUBMISSIONS
// ========================================

const tipsForm = document.getElementById(
  "tips-submission-form"
);

tipsForm?.addEventListener("submit", async event => {
  event.preventDefault();

  const formData = new FormData(tipsForm);

  const category = getSelectedCategory(
    tipsForm,
    "tips-custom-category"
  );

  if (!category) {
    tipsForm.querySelector(".submit-message").textContent =
      "please choose or enter a category.";
    return;
  }

  await saveSubmission(
    "tip",
    {
      submittedBy: String(
        formData.get("submittedBy") || ""
      ).trim(),

      name: String(
        formData.get("name") || ""
      ).trim(),

      category,

      description: String(
        formData.get("description") || ""
      ).trim()
    },
    tipsForm,
    "send tip ♡",
    "tips-photo"
  );
});


// ========================================
// REC SUBMISSIONS
// ========================================

// Recs are stored as type "other" for compatibility
// with existing Firestore content.

const otherForm = document.getElementById(
  "other-submission-form"
);

otherForm?.addEventListener("submit", async event => {
  event.preventDefault();

  const formData = new FormData(otherForm);

  const category = getSelectedCategory(
    otherForm,
    "other-custom-category"
  );

  if (!category) {
    otherForm.querySelector(".submit-message").textContent =
      "please choose or create a category.";
    return;
  }

  await saveSubmission(
    "other",
    {
      submittedBy: String(
        formData.get("submittedBy") || ""
      ).trim(),

      name: String(
        formData.get("name") || ""
      ).trim(),

      category,

      description: String(
        formData.get("description") || ""
      ).trim()
    },
    otherForm,
    "send rec ♡",
    "other-photo"
  );
});


// ========================================
// PRIVATE NOTE TO THE ADMIN
// ========================================

const feedbackForm = document.getElementById(
  "feedback-submission-form"
);

feedbackForm?.addEventListener("submit", async event => {
  event.preventDefault();

  const formData = new FormData(feedbackForm);

  const button = feedbackForm.querySelector(".submit-button");
  const message = feedbackForm.querySelector(".submit-message");

  button.disabled = true;
  button.textContent = "sending... ♡";
  message.textContent = "";

  try {
    const user = await ensureUserSession();

    await addDoc(
      collection(db, "siteFeedback"),
      {
        submittedBy: String(
          formData.get("submittedBy") || ""
        ).trim(),

        message: String(
          formData.get("message") || ""
        ).trim(),

        userId: user.uid,
        submittedAt: serverTimestamp()
      }
    );

    message.textContent =
      "thank you!! your note went straight to the site admin ♡";

    feedbackForm.reset();

  } catch (error) {
    console.error("feedback submission error:", error);

    message.textContent =
      "oh no! something went wrong. please try again in a moment.";

  } finally {
    button.disabled = false;
    button.textContent = "send to admin ♡";
  }
});
