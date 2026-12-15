#!/bin/bash
# Claude Code PreToolUse hook: stop student email addresses from being written
# into this public repo. Common Room access uses fingerprints only; see CLAUDE.md.
payload=$(cat)

# The hashing script is the one place emails are allowed: piped in, never saved.
if printf '%s' "$payload" | grep -q 'tools/hash-email.mjs'; then exit 0; fi

found=$(printf '%s' "$payload" \
  | grep -oiE '[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}' \
  | tr 'A-Z' 'a-z' \
  | grep -vE '^tyrone13watson@gmail\.com$|@example\.(com|org|invalid)$|noreply' \
  | sort -u)

if [ -n "$found" ]; then
  echo "Blocked: this would put an email address into the public repo. Student emails must never be stored here. For Common Room access, run: printf '%s\n' <emails> | node tools/hash-email.mjs <room-slug> and add only the fingerprints. See CLAUDE.md." >&2
  exit 2
fi
exit 0
