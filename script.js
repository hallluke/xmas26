"use strict";
// Configuration
const CURL_DELAY = 2000;
const TURN_DURATION = 800;
const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)");
// State and DOM
const stage = document.getElementById("stage");
const faces = Array.from(stage.querySelectorAll(".face"));
const frontFace = stage.querySelector(".front");
const openButton = document.getElementById("open-card");
const closeButton = document.getElementById("close-card");
const signature = document.getElementById("signature");
const penAudio = document.getElementById("pen-audio");
const cardStatus = document.getElementById("card-status");
let turning = false;
let curlReady = false;
function renderCard(recipient) {
  document.getElementById("recipient-name").textContent = recipient.name;
  document.getElementById("dear").textContent = recipient.name ? "Dear" : "Dear friend";
  if (recipient.name) document.title = "Merry Christmas, " + recipient.name;
  const name = document.getElementById("recipient-name");
  if (recipient.name.length > 25) name.style.fontSize = "calc(var(--w) * 0.062)";
  if (recipient.name.length > 50) name.style.fontSize = "calc(var(--w) * 0.052)";
  const { crystal, rotation } = mainCrystal(recipient.seed);
  positionCrystal(crystal, rotation);
  document.getElementById("central-flake").append(crystal);
}
// Page navigation
function updateInteraction() {
  const inside = stage.dataset.side === "inside";
  for (const face of faces) {
    const visible = inside ? face.matches(".inside-left, .inside-right") : face === frontFace;
    face.inert = turning || !visible;
  }
  openButton.disabled = inside || turning || !curlReady;
  closeButton.disabled = !inside || turning;
}
async function signCard() {
  if (signature.classList.contains("signed")) return;
  if (!reducedMotion.matches) {
    try {
      penAudio.currentTime = 0;
      await penAudio.play();
      await new Promise((resolve) => setTimeout(resolve, 250));
    } catch {}
  }
  signature.classList.add("signed");
  signature.removeAttribute("aria-hidden");
}
function finishTurn() {
  turning = false;
  stage.classList.add("ready");
  updateInteraction();
  const inside = stage.dataset.side === "inside";
  cardStatus.textContent = inside ? "Card open" : "Front cover";
  if (inside) signCard();
  (inside ? closeButton : openButton).focus({ preventScroll: true });
}
function turnCard(side) {
  if (turning || !curlReady || side === stage.dataset.side) return;
  turning = true;
  if (side === "front") penAudio.pause();
  stage.classList.remove("ready");
  stage.dataset.side = side;
  updateInteraction();
  window.setTimeout(finishTurn, reducedMotion.matches ? 0 : TURN_DURATION + 30);
}
// Initialise only after decrypting a valid card.
async function initialise() {
  const token = location.hash.slice(1);
  if (!/^[A-Za-z0-9_-]{43}$/.test(token)) {
    location.replace("./");
    return;
  }
  try {
    const manifest = await CardAccess.loadManifest();
    const recipient = await CardAccess.readCard(token, manifest);
    renderCard(recipient);
    stage.classList.add("ready");
    updateInteraction();
    document.getElementById("card-loading").hidden = true;
    document.getElementById("app").hidden = false;
    window.setTimeout(
      () => {
        curlReady = true;
        stage.classList.add("curl-ready");
        updateInteraction();
        cardStatus.textContent = "Your card is ready to open";
      },
      reducedMotion.matches ? 0 : CURL_DELAY,
    );
    openButton.addEventListener("click", () => turnCard("inside"));
    closeButton.addEventListener("click", () => turnCard("front"));
  } catch (error) {
    if (error instanceof CardAccess.InvalidCardError) {
      location.replace("./");
      return;
    }
    document.getElementById("load-message").textContent =
      "Unable to open the card. Please try again.";
    document.getElementById("load-return").hidden = false;
  }
}
initialise();
window.addEventListener("hashchange", () => location.reload());
