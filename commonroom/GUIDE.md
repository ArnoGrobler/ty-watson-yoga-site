# Common Room area — how it works & how Claude extends it

Written so **Ty describes what he wants in plain language and Claude makes the
edit + deploys**. Ty never has to touch code.

> Not real security: a gentle gate to keep pages private, not a lock. Student
> emails are **never** stored in this repo, only fingerprints made with
> `tools/hash-email.mjs` and checked by `commonroom/gate.js`. See `CLAUDE.md`.

> **Status, 29 November 2026:** the four 2026 rooms were closed and removed, and
> the dashboard no longer has a password or member lists. To build a 2027 room,
> start from `commonroom/autumn-series-2026/index.html` in the git history, and
> replace its inline `AL_SALT` / `alHash` check with `commonroom/gate.js`
> (Step 7, item 5). Rules for new rooms: no plain student emails,
> no shared master password in the code, fresh Zoom links each season. The rest
> of this guide describes the 2026 setup and is kept for reference.

> **How rooms work from Winter 2027 on (Ty's decision): shared room password +
> encryption, no email list.** Each room has its own password, sent to registered
> students by Ty. The room's readable content and its password live in the private
> folder `ty-watson-yoga-site-private/commonroom/<slug>/` (content.html, room.json),
> outside this public repo. `ty-watson-yoga-site-private/tools/build-room.mjs <slug>`
> encrypts content.html into the `#room-data` slot of `commonroom/<slug>/index.html`
> (PBKDF2-SHA256 → AES-GCM; the page decrypts in the browser). Edit content.html,
> rebuild, then deploy. Never put the password, Zoom links or student emails in this
> repo. The email-fingerprint gate (`gate.js`) is kept for any future feature that
> needs student emails.

---

## Season rooms: Spring, Summer and Autumn (approved look, December 2026)

**When Ty asks for a Spring, Summer or Autumn room, use this. Do not design a new
look and do not start from the 2026 rooms.** Every season shares the Winter room's
layout; only the colours and what moves are different.

| Season | Body classes and attribute | What it looks like | See it |
|---|---|---|---|
| Winter | `al-body al-body--dark` (uses `snow.js`, not `seasons.css`) | midnight blue, snow | `/commonroom/winter-series-2027/` |
| Spring | `al-body al-body--dark al-season al-spring` + `data-season="spring"` | blue falling to dark green, petals | `/commonroom/mock-spring/` |
| Summer | `al-body al-body--dark al-season al-summer` + `data-season="summer"` | evening blue sunset, fireflies | `/commonroom/mock-summer/` |
| Autumn | `al-body al-body--dark al-season al-autumn` + `data-season="autumn"` | dark blue into brown, falling leaves | `/commonroom/mock-autumn/` |

The files:

- `alumni.css`: the shared layout. `seasons.css`: each season's colours, loaded after it.
- `seasons.js`: what moves. It reads `data-season` and starts once the room has loaded.
- `mock-*/`: previews only. They borrow the live Winter page, so they show Winter's
  dates, links and text and open with Winter's password. **Never send a mock to
  students, and never copy a mock page to make a room.**

### Building one

`spring-`, `summer-` and `autumn-series-2027/` already exist as plain, older-style
pages, linked from the dashboard. Replace the page and keep its address.

1. Copy `commonroom/winter-series-2027/index.html` over
   `commonroom/<season>-series-2027/index.html`.
2. In the copy, change every "winter" (search for it, ignoring case): the page title,
   the login title, `CAL_TITLE`, the calendar `UID` and file name, and the saved-password
   key `al-winter2027-pw`, **which appears twice** and must be different for each room.
3. In `<head>`, after the `alumni.css` line, add
   `<link rel="stylesheet" href="/commonroom/seasons.css?v=N">`.
4. Set the body classes and `data-season` from the table.
5. Replace the `snow.js` script tag with
   `<script src="/commonroom/seasons.js?v=N" defer></script>`.
   For both files use the `?v=` number the mock pages use now.
6. **The copy still holds Winter's encrypted content.** Write the new season's
   `content.html` in the private folder, using the same markup as Winter's, with its own
   dates, new Zoom links and a new password, then run `build-room.mjs <slug>` to replace
   `#room-data`. Never publish the page before this is done. If the private folder is not
   on this computer, stop and tell Ty.
7. Check it at desktop and phone width: the new password opens it, Winter's does not, the
   dates are right, and the petals, leaves or fireflies appear.
8. Get Ty's go-ahead before publishing.

### Changing a look

Colours are in that season's block in `seasons.css`; amounts, sizes and speeds are in
`KINDS` (petals and leaves) or the fireflies section of `seasons.js`. After any change,
raise the `?v=` number on every page that loads the file, mocks included. What was
settled on: dark and subtle, no bright backgrounds, no purple in the sunset, no
pictures of leaves in the background, and petals that stay on the Notice Board.

---

## What exists today

- **`/commonroom` — the dashboard.** Password `wip`. Shows a grid of tiles, one per
  workshop. Each tile is a landscape card showing that workshop's background
  image with the title bottom-left; on hover the image blurs and two buttons
  appear bottom-right — a round **copy-link icon** (to send students) and a
  **Members** button (shows who has access). Clicking a tile opens that workshop
  *without* asking for a password (the dashboard is already gated).

- **`/commonroom/<slug>/` — a workshop page.** A frosted glass panel over a
  background painting. A student enters the email Ty registered → the login
  fades out, the panel expands, and the widgets fade in (white text on the
  glass). Arriving from the dashboard skips the login entirely.

- **Everything is self-contained inline HTML/CSS/JS** — no build step and no
  shared data file. Each workshop page holds its own content and its own email
  allowlist. Shared look lives in `commonroom/commonroom.css`.

- The default background is **Botticelli — *La Primavera* (Le Printemps)** at
  `assets/back.jpg`.

**Legacy/unused:** `commonroom/data.js`, `commonroom/page.js`, `commonroom/index.js` are
from an earlier version and are **not used** by any page. Ignore them (or delete
on request). Do not wire new work through them.

### The widgets on a workshop page
| Widget | What it is | Where it lives in the HTML |
|--------|------------|-----------------------------|
| Header | Workshop title + "Ty Watson" underneath | `.al-header` |
| Notice board | A free-text note from Ty | `.al-updates__body` |
| Next live call | The Zoom button + a live countdown to the next session | `.al-zoom` (button `.al-zoom__btn` href = Zoom link) |
| Schedule | List of sessions; auto-highlights the next one; **Add to calendar** downloads an `.ics` with the Zoom link on every event | `.al-schedule` (`<li class="al-session" data-when="...">`) |
| Materials | File download cards (click = download) | `.al-files` (`<a class="al-file" href="files/x.pdf" download="...">`) |
| Listen | Spotify embeds | `.al-listen` (`<iframe class="al-spotify">`) |
| Reading | Book covers by ISBN | `.al-books` (`<a class="al-book">`) |

The **countdown** and the **.ics** both read the Schedule's `data-when` dates,
so the schedule is the single source of truth for session times. Dates use an
explicit timezone offset, e.g. `2026-07-12T10:00:00-04:00` (US Eastern).

---

## Creating a NEW workshop page

When Ty says something like *"set up the Autumn Series"*, **have this
conversation with him first, then build.** Ask these in order and wait for
answers — don't assume.

### Step 1 — Starting point
> "Do you want to **copy a recent workshop** (which one?) or start from the
> **default template** (the Summer Series 2026 layout)?"

Whichever he picks becomes the structure you copy.

### Step 2 — Background image
> "Same background image — **Botticelli's *La Primavera*** — or do you want a
> **new one**?"

If new: ask him to drop the image in the **`assets/` folder** (tell him the full
path: `assets/`), or to send it and you'll place it there. Note the filename.

### Step 3 — Workshop basics
> "What's the **title**?"

### Step 4 — Walk every widget, ask for this workshop's details
Go through the widgets **of the template he chose**, one at a time, and collect:

1. **Zoom link** — the single recurring link for all calls.
2. **Notice board** — the welcome/update text.
3. **Schedule** — for each session: date, start time, timezone, and a title
   (e.g. "Week 1 — Foundations"). Confirm the timezone explicitly.
4. **Materials** — the downloadable files.
5. **Listen** — Spotify episode/playlist links.
6. **Reading** — book titles + authors.

### Step 5 — Chase down anything missing
If a widget needs an asset you don't have, **help him get it and tell him where
to put it**:

- **Files (Materials):** ask him to place them in
  `commonroom/<slug>/files/` (create the folder), or paste share links
  (Google Drive/Dropbox). Files committed to that folder download cleanly;
  external links may open instead of download.
- **Spotify:** he can "Share → Copy link"; you only need the part after
  `open.spotify.com/` (e.g. `episode/<id>`).
- **Book covers:** covers load automatically from the **ISBN-13** — just ask for
  the ISBN. If a cover doesn't exist on Open Library, ask him for an image file
  to drop in `commonroom/<slug>/files/`.

### Step 6 — Student access (emails)
> "Do you already have the **emails of the students who signed up**, or will you
> send them later?"

Remind him: **he can add them any time — that list is exactly how students get
access**, and until an email is on the list that person can't log in. Missing
emails are fine to start; the page still works, students just can't get in yet.

### Step 7 — Build it
Once you have the details:

1. **Create the folder** `commonroom/<slug>/` and copy the chosen template's
   `index.html` into it. `<slug>` is lowercase-with-dashes and becomes the URL.
2. Fill in the content: title + `.al-header__by` (keep "Ty Watson"), notice
   board text, `.al-zoom__btn` Zoom link, the `.al-session` rows (set both the
   visible date text **and** the `data-when` ISO+offset), Spotify iframes,
   book `<a class="al-book">` blocks (ISBN in the cover URL).
3. **Materials:** create `commonroom/<slug>/files/`, add the files, and point each
   `.al-file` at `files/<name>` with a `download="Friendly Name.ext"` attribute.
4. **Background:** default uses `.al-body--photo` (→ `assets/back.jpg`). For a
   new image, set it inline on the body instead:
   `<body class="al-body" style="background:url('/assets/<file>') center/cover fixed no-repeat;">`.
5. **Allowlist (fingerprints only, never emails):** load the shared gate with
   `<script src="/commonroom/gate.js"></script>`, keep a `var ALLOW = [ ... ]` list
   of fingerprints in the page's inline script, and in `alEnter()` call
   `crGate.check(email, "<slug>", ALLOW)`. Make fingerprints with
   `printf '%s\n' <emails> | node tools/hash-email.mjs <slug>` and paste only the
   output. The slug passed to the script must match the one in `crGate.check`.
   No master password.
6. **Add the dashboard tile** in `commonroom/index.html`, next to the existing tiles
   inside `.al-grid`. Copy an existing tile block and update. The tile is a
   **landscape rectangle** (3:2) showing the **workshop's own background image**,
   with the **title bottom-left** and, on hover, the image blurs and two buttons
   appear bottom-right: a round **copy-icon** button and a **Members** pill.
   Update these fields on the copied block:
   - `data-members="<n>"` — the **number** of students with access (never emails
     or names); the Members button shows this count
   - `data-title="<Title>"`
   - `.al-tile__bg` inline `background-image:url('/assets/<image>')` — use the
     **same image as that workshop's background** (default `back.jpg`)
   - the link `href="/commonroom/<slug>/"` (keep the `onclick` that sets
     `sessionStorage 'al-from-dash'`)
   - the `.al-tile__title` text
   - the copy button's URL (it hardcodes `/commonroom/<slug>/`). Leave the two SVGs
     (copy icon + check icon) as-is — the check shows briefly after copying.
   - the **status indicator** `.al-tile__status` modifier — `--open` (green),
     `--waitlist` (orange), or `--past` (grey) — and its label text. It sits
     top-right as a coloured dot and expands to show the label on hover. Ask Ty
     which status the workshop is (open for signups / waitlist / past).
7. **Cache-bust:** bump the `alumni.css?v=N` number on any page whose CSS you
   changed (and match it across pages so it stays consistent).
8. Verify in the preview, then **ask Ty before committing/deploying** (see below).

---

## Common one-off requests

- **"Give jane@example.com access to the Summer Series."** Run
  `printf '%s\n' 'jane@example.com' | node tools/hash-email.mjs <slug>`, add the
  fingerprint to that page's `ALLOW` list, and bump the tile's `data-members`
  count. Never write the address itself anywhere in the repo or commit message.
- **"Update the notice / add a file / add a podcast / add a book / change a date."**
  Edit that widget in the workshop page's `index.html`.
- **"Change the /commonroom password."** It's inline in `commonroom/index.html`
  (currently `wip`, checked in the Enter button + input `onkeydown`).

## Deploying
The site auto-deploys from `main` via GitHub Actions. **Do not commit or push
without Ty's explicit go-ahead.** Make the edits, verify in the preview, show
him, and wait for "deploy". If a deploy fails with "Deployment failed, try again
later", just re-run the workflow — it's an intermittent GitHub Pages hiccup.
