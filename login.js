"use strict";
const form = document.getElementById("access-form");
const phrase = document.getElementById("phrase");
const unlock = document.getElementById("unlock");
const statusText = document.getElementById("access-status");
let manifest;
let busy = false;
function setBusy(value) {
  busy = value;
  phrase.disabled = value || !manifest;
  unlock.disabled = value || !manifest;
  unlock.textContent = value ? "Opening…" : "Open card";
}
async function start() {
  try {
    manifest = await CardAccess.loadManifest();
    setBusy(false);
  } catch {
    statusText.textContent = "Unable to load the cards. Please refresh and try again.";
  }
}
form.addEventListener("submit", async (event) => {
  event.preventDefault();
  if (busy || !manifest) return;
  const entered = phrase.value;
  if (!CardAccess.normalisePhrase(entered)) {
    statusText.textContent = "Please enter your passphrase.";
    return;
  }
  setBusy(true);
  statusText.textContent = "";
  let opened = false;
  try {
    const token = await CardAccess.deriveToken(entered, manifest);
    await CardAccess.readCard(token, manifest);
    phrase.value = "";
    location.assign("card.html#" + token);
    opened = true;
  } catch (error) {
    statusText.textContent =
      error instanceof CardAccess.InvalidCardError
        ? "That passphrase didn't match. Please try again."
        : "Unable to open the card. Please refresh and try again.";
  } finally {
    if (!opened) {
      setBusy(false);
      phrase.focus();
    }
  }
});
start();
window.addEventListener("pageshow", (event) => {
  if (event.persisted) {
    phrase.value = "";
    statusText.textContent = "";
    setBusy(false);
  }
});
