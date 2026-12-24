import { db, ensureUserSession } from "./firebase.js";
import { loadPublishedItems } from "./content.js";

import {
  collection,
  addDoc,
  serverTimestamp
} from "https://www.gstatic.com/firebasejs/13.5.1/firebase-firestore.js";

const CUSTOM_CATEGORY_VALUE = "__custom__";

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
  const value = form.querySelector("select[name='category']")?.value || "";
  if (value === CUSTOM_CATEGORY_VALUE) {
    return (document.getElementById(customInputId)?.value || "")
      .trim().toLowerCase();
  }
  return value.trim().toLowerCase();
}

async function addExistingCustomCategories(selectId, displayType, defaults) {
  const select = document.getElementById(selectId);
  if (!select) return;

  try {
    const items = await loadPublishedItems(db);
    const categories = new Set(
      items.filter(item => item.displayType === displayType)
        .map(item => String(item.category || "").trim().toLowerCase())
        .filter(category => category && !defaults.includes(category))
    );

    const customOption = Array.from(select.options)
      .find(option => option.value === CUSTOM_CATEGORY_VALUE);

    [...categories].sort().forEach(category => {
      if (Array.from(select.options).some(option => option.value === category)) return;
      const option = document.createElement("option");
      option.value = category;
      option.textContent = category;
      if (customOption) select.insertBefore(option, customOption);
      else select.appendChild(option);
    });
  } catch (error) {
    console.warn("could not load existing categories:", error);
  }
}

const recipeCategories = [
  "entree", "breakfast", "salad", "snack", "drink", "side dish", "dessert"
];
const tipCategories = [
  "kitchen wisdom", "life hacks", "diy", "advice", "personal care", "household things"
];
const recCategories = [
  "beauty / skincare", "travel", "fashion", "health", "websites", "movies",
  "music", "books", "tv shows", "podcasts", "activities", "places", "restaurants"
];

setupCustomCategory("recipe-category", "recipe-custom-category-wrap", "recipe-custom-category");
setupCustomCategory("tips-category", "tips-custom-category-wrap", "tips-custom-category");
setupCustomCategory("other-category", "other-custom-category-wrap", "other-custom-category");

addExistingCustomCategories("recipe-category", "recipe", recipeCategories);
addExistingCustomCategories("tips-category", "tip", tipCategories);
addExistingCustomCategories("other-category", "rec", recCategories);


// save a submission to the private submissions collection
async function saveSubmission(type, data, form, buttonText) {
  const button = form.querySelector(".submit-button");
  const message = form.querySelector(".submit-message");

  button.disabled = true;
  button.textContent = "sending... ♡";
  message.textContent = "";

  try {
    const user = await ensureUserSession();

    await addDoc(collection(db, "submissions"), {
      type,
      ...data,
      userId: user.uid,
      status: "pending",
      submittedAt: serverTimestamp()
    });

    message.textContent =
      "thank you!! your submission has been received and is awaiting approval ♡";

    form.reset();
    form.querySelectorAll(".custom-category-field").forEach(wrapper => {
      wrapper.hidden = true;
      const input = wrapper.querySelector("input");
      if (input) input.required = false;
    });
  } catch (error) {
    console.error("submission error:", error);
    message.textContent =
      "oh no! something went wrong. please try again in a moment.";
  } finally {
    button.disabled = false;
    button.textContent = buttonText;
  }
}


// recipes
const recipeForm = document.getElementById("recipe-submission-form");

const instructionsField = document.getElementById("recipe-instructions");

instructionsField?.addEventListener("keydown", event => {
  if (event.key !== "Enter" || event.shiftKey) return;

  const field = instructionsField;
  const value = field.value;
  const cursor = field.selectionStart;

  const lineStart = value.lastIndexOf("\n", cursor - 1) + 1;
  const lineEnd = value.indexOf("\n", cursor);
  const currentLineEnd = lineEnd === -1 ? value.length : lineEnd;

  let currentLine = value.slice(lineStart, currentLineEnd);

  // Determine the current step number.
  const match = currentLine.match(/^\s*(\d+)\.\s*/);
  let currentNumber;

  if (match) {
    currentNumber = Number(match[1]);
  } else {
    const previousLines = value.slice(0, lineStart)
      .split("\n")
      .filter(line => line.trim());

    currentNumber = previousLines.length + 1;

    currentLine = `${currentNumber}. ${currentLine}`;
  }

  event.preventDefault();

  const prefix = `${currentNumber + 1}. `;
  const before = value.slice(0, lineStart);
  const after = value.slice(currentLineEnd);

  field.value = `${before}${currentLine}\n${prefix}${after}`;

  const newCursor = lineStart + currentLine.length + 1 + prefix.length;
  field.setSelectionRange(newCursor, newCursor);
});

recipeForm?.addEventListener("submit", async event => {
  event.preventDefault();
  const formData = new FormData(recipeForm);
  const category = getSelectedCategory(recipeForm, "recipe-custom-category");

  if (!category) {
    recipeForm.querySelector(".submit-message").textContent =
      "please choose or enter a category.";
    return;
  }

  await saveSubmission("recipe", {
    submittedBy: String(formData.get("submittedBy") || "").trim(),
    name: String(formData.get("name") || "").trim(),
    category,
    ingredients: String(formData.get("ingredients") || "").trim(),
    instructions: String(formData.get("instructions") || "").trim(),
    servings: String(formData.get("servings") || "").trim(),
    notes: String(formData.get("notes") || "").trim()
  }, recipeForm, "send recipe ♡");
});


// tips & tricks
const tipsForm = document.getElementById("tips-submission-form");
tipsForm?.addEventListener("submit", async event => {
  event.preventDefault();
  const formData = new FormData(tipsForm);
  const category = getSelectedCategory(tipsForm, "tips-custom-category");

  if (!category) {
    tipsForm.querySelector(".submit-message").textContent =
      "please choose or enter a category.";
    return;
  }

  await saveSubmission("tip", {
    submittedBy: String(formData.get("submittedBy") || "").trim(),
    name: String(formData.get("name") || "").trim(),
    category,
    description: String(formData.get("description") || "").trim()
  }, tipsForm, "send tip ♡");
});


// recs (stored as type "other" for compatibility with existing Firestore content)
const otherForm = document.getElementById("other-submission-form");
otherForm?.addEventListener("submit", async event => {
  event.preventDefault();
  const formData = new FormData(otherForm);
  const category = getSelectedCategory(otherForm, "other-custom-category");

  if (!category) {
    otherForm.querySelector(".submit-message").textContent =
      "please choose or create a category.";
    return;
  }

  await saveSubmission("other", {
    submittedBy: String(formData.get("submittedBy") || "").trim(),
    name: String(formData.get("name") || "").trim(),
    category,
    description: String(formData.get("description") || "").trim()
  }, otherForm, "send rec ♡");
});
