"use strict";
(() => {
  const VERSION = 1;
  const ITERATIONS = 600000;
  const encoder = new TextEncoder();
  const decoder = new TextDecoder("utf-8", { fatal: true });
  class InvalidCardError extends Error {
    constructor() {
      super("Card not found");
      this.name = "InvalidCardError";
    }
  }
  function normalisePhrase(value) {
    return String(value).normalize("NFKC").toLowerCase().replace(/\s+/gu, "");
  }
  function normaliseName(value) {
    return Array.from(String(value).normalize("NFC").trim().replace(/\s+/gu, " "))
      .slice(0, 80)
      .join("");
  }
  function encode(bytes) {
    return btoa(String.fromCharCode(...new Uint8Array(bytes)))
      .replace(/\+/g, "-")
      .replace(/\//g, "_")
      .replace(/=+$/, "");
  }
  function decode(value, length) {
    if (typeof value !== "string" || !/^[A-Za-z0-9_-]+$/.test(value))
      throw new Error("Invalid encoded value");
    const raw = atob(value.replace(/-/g, "+").replace(/_/g, "/"));
    const bytes = Uint8Array.from(raw, (c) => c.charCodeAt(0));
    if ((length !== undefined && bytes.length !== length) || encode(bytes) !== value)
      throw new Error("Invalid encoded length");
    return bytes;
  }
  function requireCrypto() {
    if (!globalThis.crypto?.subtle) throw new Error("Secure browser context required");
    return globalThis.crypto.subtle;
  }
  function validateManifest(data) {
    if (
      data?.version !== VERSION ||
      data.iterations !== ITERATIONS ||
      !data.records ||
      typeof data.records !== "object" ||
      Array.isArray(data.records)
    )
      throw new Error("Unsupported card data");
    decode(data.salt, 32);
    for (const [id, record] of Object.entries(data.records)) {
      decode(id, 32);
      decode(record.iv, 12);
      decode(record.data, 1040);
    }
    return data;
  }
  async function loadManifest() {
    requireCrypto();
    const response = await fetch("access.json", { cache: "no-store", credentials: "same-origin" });
    if (!response.ok) throw new Error("Card data unavailable");
    return validateManifest(await response.json());
  }
  async function deriveToken(phrase, manifest) {
    const normalised = normalisePhrase(phrase);
    if (!normalised || normalised.length > 200) throw new InvalidCardError();
    const subtle = requireCrypto();
    const material = await subtle.importKey("raw", encoder.encode(normalised), "PBKDF2", false, [
      "deriveBits",
    ]);
    const token = await subtle.deriveBits(
      { name: "PBKDF2", hash: "SHA-256", salt: decode(manifest.salt, 32), iterations: ITERATIONS },
      material,
      256,
    );
    return encode(token);
  }
  async function tokenDigest(token, purpose) {
    const bytes = decode(token, 32);
    const prefix = encoder.encode("xmas26:" + purpose + ":v1:");
    const message = new Uint8Array(prefix.length + bytes.length);
    message.set(prefix);
    message.set(bytes, prefix.length);
    return requireCrypto().digest("SHA-256", message);
  }
  async function cardId(token) {
    return encode(await tokenDigest(token, "lookup"));
  }
  async function cardKey(token, usage) {
    const key = await tokenDigest(token, "encryption");
    return requireCrypto().importKey("raw", key, "AES-GCM", false, [usage]);
  }
  async function readCard(token, manifest) {
    try {
      decode(token, 32);
    } catch {
      throw new InvalidCardError();
    }
    const id = await cardId(token);
    if (!Object.prototype.hasOwnProperty.call(manifest.records, id)) throw new InvalidCardError();
    const record = manifest.records[id];
    const key = await cardKey(token, "decrypt");
    const plaintext = await requireCrypto().decrypt(
      {
        name: "AES-GCM",
        iv: decode(record.iv, 12),
        additionalData: encoder.encode(id),
        tagLength: 128,
      },
      key,
      decode(record.data, 1040),
    );
    const payload = JSON.parse(decoder.decode(plaintext).trimEnd());
    if (
      typeof payload.name !== "string" ||
      !payload.name ||
      normaliseName(payload.name) !== payload.name
    )
      throw new Error("Invalid card record");
    return { name: payload.name, seed: payload.name.toLowerCase() };
  }
  globalThis.CardAccess = Object.freeze({
    VERSION,
    ITERATIONS,
    InvalidCardError,
    normalisePhrase,
    normaliseName,
    encode,
    decode,
    validateManifest,
    loadManifest,
    deriveToken,
    cardId,
    cardKey,
    readCard,
  });
})();
