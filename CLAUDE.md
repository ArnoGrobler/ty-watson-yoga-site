# Ty Watson Yoga site — rules for Claude

This repo is **public** and served by GitHub Pages. Anything committed, including
old commits, can be read by anyone.

## Student emails: never store them in the repo

Ty gives Claude the email addresses of students who registered for a Common Room.
Those addresses must **never** be written to any file in this repo, or to a commit
message, in any form other than a fingerprint. That includes temporary files,
comments, `data-members` attributes and notes in GUIDE.md.

To give students access to a room:

1. Turn each address into a fingerprint by piping it to the hashing script
   (stdin only; never save the list to a file):

   ```bash
   printf '%s\n' 'first@example.com' 'second@example.com' | node tools/hash-email.mjs <room-slug>
   ```

2. Add only the printed fingerprints to that room page's `ALLOW` list, with a
   comment giving the count and date (no names, no addresses), e.g.
   `// 3 students added 2027-01-04`.
3. Before committing, check the diff has no `@` addresses other than Ty's public
   contact address.
4. In your reply to Ty, refer to students by count, not by repeating their addresses.

The fingerprint is PBKDF2-SHA256 (600,000 rounds) of the lowercased, trimmed email,
salted with `tywatsonyoga:commonroom:<room-slug>`. `commonroom/gate.js` checks logins
the same way. The settings in `gate.js` and `tools/hash-email.mjs` must stay identical;
if you change one, change both and re-hash every room.

To remove a student, Ty must give the address again: hash it and delete the matching
fingerprint.

A project hook (`.claude/hooks/no-student-emails.sh`) blocks edits and commands that
contain an email address, except calls to the hashing script. Do not disable or work
around it. If it blocks you, you were about to store an email.

## Other rules

- Read `commonroom/GUIDE.md` before any Common Room work.
- **Making a Spring, Summer or Autumn room?** The look is already designed and approved:
  use `commonroom/seasons.css` and `commonroom/seasons.js` on top of the Winter room's
  layout. Do not design a new one. Follow "Season rooms" in `commonroom/GUIDE.md`.
- Common Room access (Ty's decision, December 2026): each room uses **one shared room
  password** that Ty sends to registered students, so there is no email list to keep.
  The room's content is encrypted in the page (`#room-data`) and only decrypted in the
  browser with that password. The password and the readable content live outside this
  repo (`ty-watson-yoga-site-private/`); never put either in the repo, a commit message
  or a comment. New password and fresh Zoom links each season. No master passwords.
- If student emails are ever needed (for any feature), use the fingerprint approach
  above: never store the addresses themselves.
- Do not commit or push without Ty's explicit go-ahead. Pushing to `main` deploys the site.
