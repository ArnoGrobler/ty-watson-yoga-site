/* Common Room email gate — shared by every room page.
 *
 * Student emails are NEVER stored in this repo. Each room page lists only
 * fingerprints: PBKDF2-SHA256 of the lowercased, trimmed email, salted with
 * the room's slug, run for CR_ITERATIONS rounds. The slow hash makes guessing
 * addresses in bulk expensive; a single login takes a fraction of a second.
 *
 * Make fingerprints with:  node tools/hash-email.mjs <room-slug>
 * (it reads emails from stdin and prints one fingerprint per line).
 * The settings below MUST stay identical to tools/hash-email.mjs.
 *
 * Usage in a room page:
 *   <script src="/commonroom/gate.js"></script>
 *   crGate.check(typedEmail, "<room-slug>", ALLOW).then(function (ok) { ... });
 */
(function () {
  var CR_ITERATIONS = 600000;
  var CR_SALT_PREFIX = "tywatsonyoga:commonroom:";

  function normalise(email) {
    return String(email || "").trim().toLowerCase();
  }

  function toHex(buf) {
    return Array.prototype.map.call(new Uint8Array(buf), function (b) {
      return ("0" + b.toString(16)).slice(-2);
    }).join("");
  }

  function hash(email, slug) {
    var enc = new TextEncoder();
    return crypto.subtle.importKey("raw", enc.encode(normalise(email)), "PBKDF2", false, ["deriveBits"])
      .then(function (key) {
        return crypto.subtle.deriveBits(
          { name: "PBKDF2", hash: "SHA-256", salt: enc.encode(CR_SALT_PREFIX + slug), iterations: CR_ITERATIONS },
          key, 256);
      })
      .then(toHex);
  }

  function check(email, slug, allow) {
    if (!normalise(email) || !(window.crypto && crypto.subtle)) return Promise.resolve(false);
    return hash(email, slug).then(function (h) { return allow.indexOf(h) >= 0; });
  }

  window.crGate = { hash: hash, check: check, normalise: normalise };
})();
