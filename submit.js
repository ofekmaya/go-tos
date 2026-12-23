
import { auth, db, ensureUserSession } from "./firebase.js";

import {
  collection,
  addDoc,
  serverTimestamp
} from "https://www.gstatic.com/firebasejs/13.5.1/firebase-firestore.js";


// =========================================
// SAVE SUBMISSION TO FIRESTORE
// =========================================

async function saveSubmission(type, data, form) {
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
      "thank you!! your submission has been received and is awaiting approval ♡";

    form.reset();

  } catch (error) {
    console.error("Submission error:", error);

    message.textContent =
      "oh no! something went wrong. please try again in a moment.";

  } finally {
    button.disabled = false;

    if (type === "recipe") {
      button.textContent = "send recipe ♡";
    } else if (type === "tip") {
      button.textContent = "send tip ♡";
    } else {
      button.textContent = "send it in ♡";
    }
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

  await saveSubmission("recipe", data, recipeForm);
});


// =========================================
// TIPS & TRICKS SUBMISSIONS
// =========================================

const tipsForm = document.getElementById("tips-submission-form");

tipsForm.addEventListener("submit", async (event) => {
  event.preventDefault();

  const formData = new FormData(tipsForm);

  const data = {
    submittedBy: formData.get("submittedBy").trim(),
    name: formData.get("name").trim(),
    category: formData.get("category"),
    description: formData.get("description").trim()
  };

  await saveSubmission("tip", data, tipsForm);
});


// =========================================
// SOMETHING ELSE SUBMISSIONS
// =========================================

const otherForm = document.getElementById("other-submission-form");

otherForm.addEventListener("submit", async (event) => {
  event.preventDefault();

  const formData = new FormData(otherForm);

  const data = {
    submittedBy: formData.get("submittedBy").trim(),
    name: formData.get("name").trim(),
    category: formData.get("category"),
    description: formData.get("description").trim()
  };

  await saveSubmission("other", data, otherForm);
});
