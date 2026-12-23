import { db, ensureUserSession } from "./firebase.js";
import { loadPublishedItems } from "./content.js";

import {
  collection,
  addDoc,
  serverTimestamp
} from "https://www.gstatic.com/firebasejs/13.5.1/firebase-firestore.js";

const CUSTOM_CATEGORY_VALUE = "__custom__";

// =========================================
// CUSTOM CATEGORY TOGGLE & POPULATE
// =========================================

function setupCustomCategory(selectId, wrapperId, inputId) {
  const select = document.getElementById(selectId);
  const wrapper = document.getElementById(wrapperId);
  const input = document.getElementById(inputId);

  if (!select || !wrapper || !input) return;

  const updateVisibility = () => {
    const isCustom = select.value === CUSTOM_CATEGORY_VALUE;
    wrapper.hidden = !isCustom;
    input.required = isCustom;
    if (!isCustom) {
      input.value = "";
    }
  };

  select.addEventListener("change", updateVisibility);
  updateVisibility();
}

function getSelectedCategory(form, customInputId) {
  const selectValue = form.querySelector("select[name='category']")?.value || "";
  if (selectValue === CUSTOM_CATEGORY_VALUE) {
    return (document.getElementById(customInputId)?.value || "").trim();
  }
  return selectValue.trim();
}

async function populateExistingCategories() {
  const selects = [
    document.getElementById("tips-category"),
    document.getElementById("other-category")
  ].filter(Boolean);

  if (!selects.length) return;

  try {
    const items = await loadPublishedItems(db);
    const tipCategories = new Set();

    items
      .filter((item) => item.displayType === "tip")
      .forEach((item) => {
        String(item.category || "")
          .split(",")
          .map((cat) => cat.trim())
          .filter(Boolean)
          .forEach((cat) => tipCategories.add(cat));
      });

    selects.forEach((select) => {
      const existingValues = new Set(
        Array.from(select.options).map((opt) => opt.value.toLowerCase())
      );

      const customOption = Array.from(select.options).find(
        (opt) => opt.value === CUSTOM_CATEGORY_VALUE
      );

      Array.from(tipCategories)
        .sort((a, b) => a.localeCompare(b))
        .forEach((cat) => {
          if (existingValues.has(cat.toLowerCase())) return;
          const option = document.createElement("option");
          option.value = cat;
          option.textContent = cat;
          if (customOption) {
            select.insertBefore(option, customOption);
          } else {
            select.appendChild(option);
          }
          existingValues.add(cat.toLowerCase());
        });
    });
  } catch (error) {
    console.warn("Could not load existing categories:", error);
  }
}

setupCustomCategory("tips-category", "tips-custom-category-wrap", "tips-custom-category");
setupCustomCategory("other-category", "other-custom-category-wrap", "other-custom-category");
populateExistingCategories();


// =========================================
// SAVE SUBMISSION TO FIRESTORE
// =========================================

async function saveSubmission(type, data, form, defaultButtonText) {
  const button = form.querySelector(".submit-button");
  const message = form.querySelector(".submit-message");

  button.disabled = true;
  button.textContent = "sending... ♡";
  message.textContent = "";

  try {
    // Get the existing user or create an anonymous user.
    const user = await ensureUserSession();

    // Save the submission to Firestore.
    await addDoc(collection(db, "submissions"), {
      type: type,
      ...data,
      userId: user.uid,
      status: "pending",
      submittedAt: serverTimestamp()
    });

    message.textContent =
      "thank you!! your go-to has been received and is awaiting approval ♡";

    form.reset();

    // Hide custom category field after reset
    form.querySelectorAll(".custom-category-field").forEach((wrap) => {
      wrap.hidden = true;
      const input = wrap.querySelector("input");
      if (input) input.required = false;
    });

  } catch (error) {
    console.error("Submission error:", error);
    message.textContent =
      "oh no! something went wrong. please try again in a moment.";
  } finally {
    button.disabled = false;
    button.textContent = defaultButtonText;
  }
}


// =========================================
// RECIPE SUBMISSIONS
// =========================================

const recipeForm = document.getElementById("recipe-submission-form");

recipeForm.addEventListener("submit", async (event) => {
  event.preventDefault();

  const formData = new FormData(recipeForm);

  const data = {
    submittedBy: formData.get("submittedBy").trim(),
    name: formData.get("name").trim(),
    category: formData.get("category"),
    ingredients: formData.get("ingredients").trim(),
    instructions: formData.get("instructions").trim(),
    servings: formData.get("servings").trim(),
    notes: formData.get("notes").trim()
  };

  await saveSubmission("recipe", data, recipeForm, "send recipe ♡");
});


// =========================================
// TIPS & TRICKS SUBMISSIONS
// =========================================

const tipsForm = document.getElementById("tips-submission-form");

tipsForm.addEventListener("submit", async (event) => {
  event.preventDefault();

  const formData = new FormData(tipsForm);
  const category = getSelectedCategory(tipsForm, "tips-custom-category");

  if (!category) {
    const message = tipsForm.querySelector(".submit-message");
    message.textContent = "please choose or enter a category.";
    return;
  }

  const data = {
    submittedBy: formData.get("submittedBy").trim(),
    name: formData.get("name").trim(),
    category,
    description: formData.get("description").trim()
  };

  await saveSubmission("tip", data, tipsForm, "send tip ♡");
});


// =========================================
// SOMETHING ELSE -> TIPS & TRICKS (WITH CUSTOM CATEGORIES)
// =========================================

const otherForm = document.getElementById("other-submission-form");

otherForm.addEventListener("submit", async (event) => {
  event.preventDefault();

  const formData = new FormData(otherForm);
  const category = getSelectedCategory(otherForm, "other-custom-category");

  if (!category) {
    const message = otherForm.querySelector(".submit-message");
    message.textContent = "please choose or create a category.";
    return;
  }

  const data = {
    submittedBy: formData.get("submittedBy").trim(),
    name: formData.get("name").trim(),
    category,
    description: formData.get("description").trim()
  };

  await saveSubmission("tip", data, otherForm, "add to tips & tricks ♡");
});
