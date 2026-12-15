#!/usr/bin/env node
// Turn student emails into Common Room fingerprints, so the emails themselves
// never go into the repo.
//
//   printf '%s\n' 'jane@example.com' 'sam@example.com' | node tools/hash-email.mjs winter-series-2027
//
// Reads emails from stdin (one per line; commas and spaces also separate),
// prints one fingerprint per line in the same order. Paste the fingerprints
// into the room's ALLOW list. Do not save the emails to any file in the repo.
//
// The settings MUST stay identical to commonroom/gate.js.
import { pbkdf2Sync } from "node:crypto";

const CR_ITERATIONS = 600000;
const CR_SALT_PREFIX = "tywatsonyoga:commonroom:";

const slug = process.argv[2];
if (!slug || !/^[a-z0-9-]+$/.test(slug)) {
  console.error("usage: node tools/hash-email.mjs <room-slug>   (emails on stdin)");
  process.exit(1);
}

let input = "";
for await (const chunk of process.stdin) input += chunk;

const emails = input.split(/[\s,;]+/).map((e) => e.trim().toLowerCase()).filter(Boolean);
if (!emails.length) {
  console.error("no emails on stdin");
  process.exit(1);
}

for (const email of emails) {
  if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) {
    console.error("skipped (not an email address): entry " + (emails.indexOf(email) + 1));
    continue;
  }
  console.log(pbkdf2Sync(email, CR_SALT_PREFIX + slug, CR_ITERATIONS, 32, "sha256").toString("hex"));
}
