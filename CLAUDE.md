# Grommet: project brief

## App
Grommet is a household maintenance tracker for cars, homes and other assets. Users upload a receipt, AI fills in a draft record, and they confirm it. One receipt can be split across several assets.

## Users
Me and my wife first, later other Canadian households. Prices in CAD.

## Stack
- Plain HTML, CSS and JavaScript (no framework)
- Supabase: auth, Postgres, storage
- One Supabase Edge Function that calls Gemini Flash
- Hosted on GitHub Pages

## Rules
- Keep it simple and readable for a beginner.
- Mobile-first.
- One feature at a time.
- Explain changes in plain words.
- Don't add features I didn't ask for. Suggest them instead.
- Don't commit or push until I say so.

## Security
- Every table must have row-level security (RLS) so a household only sees its own data. Test this whenever you add a table.
- Never put secret keys in front-end code.
- The repo is public: keep a `.gitignore`, and never commit `.env` files or the Supabase `service_role` key.

## Setup
- This folder is already my GitHub repo `Bekkele/grommet` (cloned with GitHub Desktop). Don't create a new repo.
- Work against my cloud Supabase project. No Docker, no local Supabase.

## Standards
- km, CAD and YYYY-MM-DD dates.
- Semantic HTML, labelled form fields, good colour contrast, and everything usable by keyboard.

## v1 shortcuts
- Reminders: an in-app "due soon" list (no push notifications).
- Export: a print-friendly page.
- Asset: picked from a dropdown (no auto-matching).
- No VIN decode, no billing, no landing page.

## Response style
- Be brief. No preamble, no recap of what you just did.
- After a change, reply with: files changed, and what to test.
- Don't print whole files back. Show only the changed lines.
- Ask before reading files I didn't point you to.

## Learning
I'm a UX designer becoming a UX engineer. When you introduce a new technical concept, end your reply with "New concept:" plus a 1-2 sentence plain-language explanation for a designer, ending with why it matters for UX.

## Notion upkeep
My project documentation lives in Notion under the "Grommet (Maintenance Tracker App)" page: https://app.notion.com/p/434188e9e83d8100ae89dbabd714c60a

Don't update Notion after every step. Do it all at once when I say "wrap up" (or before I clear or end the session). First add any decisions we made to the Decisions log below, then use the Notion tools to:

1. **Backlog & Roadmap** (https://app.notion.com/p/434188e9e83d81409016d672a24a71eb): set the matching item to In progress or Done (Done only once its "Check it works" list passed), and add a dated note with the commit. Add new rows for unplanned work or open bugs.
2. **Shortcuts**: if we skip or simplify a feature, add a backlog row with "Shortcut deferred" ticked, a Release and "Add when". Also add it to the shortcuts table on Back Burner Features (https://app.notion.com/p/434188e9e83d8152bbabf39a6f0df54c) and the roadmap table on Future Iteration & Test Plan (https://app.notion.com/p/434188e9e83d81de976de6d7648bd0db).
3. **Tests**: record test results (accuracy %, SUS score, bugs found) in the matching Test item's Notes.
4. **UX Engineer Learning Notes** (https://app.notion.com/p/434188e9e83d81c8b6ccce44d2580fee): add each "New concept" to the Learning log table (Date | Concept | What I learned | Where it came up). Skip concepts already on the page.
5. **Project page**: when the GitHub repo exists, fill in the "GitHub repo:" line.
6. When every item in a release is Done, mark that version shipped on the roadmap and move the next release's items to Up next.
7. **Token Usage** (https://app.notion.com/p/434188e9e83d817db010ceab18e6f520): at the end of each session, run `npx ccusage@latest daily --json`, and add or update one row for today with Source "Claude Code (build)", Date, Input, Output and Cache tokens (use 0 if none), Est. cost (USD), Model, and the backlog items worked on. Never log more than one row per day; update today's row instead. If ccusage won't run, log what /cost or /usage shows.
8. **Vibe Coding Build Guide** (https://app.notion.com/p/434188e9e83d8197a1c9e0d0da44d7ad): in the Progress checklist, tick each step whose "Check it works" list passed and is committed.

Only add or update. Never delete Notion content. Tell me in one line what you updated. If the Notion tools aren't connected, list the updates for me instead.

## Decisions log
- 2026-12-12: App named Grommet. Repo: https://github.com/Bekkele/grommet
- 2026-12-12: Project skeleton is three files (`index.html`, `styles.css`, `app.js`) at the repo root so GitHub Pages can serve it directly.
- 2026-12-12: Supabase project URL and publishable (`sb_publishable_…`) key live at the top of `app.js`. Safe because RLS decides access.
- 2026-12-12: Local testing: `npx serve -l 3000 .` and open `http://localhost:3000`. `http://localhost:3000` is in Supabase's Redirect URLs.
- 2026-12-13: Database changes live in numbered files `sql/NNN_name.sql`, run once by hand in the Supabase SQL Editor. Each table change has a matching `sql/NNN_name_test.sql` RLS test (pretend users, cleans up, every row must show `pass = true`). If the app says a table isn't in the "schema cache", run `notify pgrst, 'reload schema';`.
- 2026-12-13: One household per user. Households are only changed through database functions (`ensure_household`, `create_invite`, `join_household`), never by direct writes. Invite codes are 8 characters, single-use, expire after 7 days. Joining moves you; your old household is deleted if you were alone in it, and joining is refused if someone else shares it.
- 2026-12-13: `household_id` on assets and records defaults to `my_household_id()` in the database; the app never sends it.
- 2026-12-13: Assets are one table with `type` = vehicle, home or other; check constraints require each type's key fields. Deleting an asset deletes its records (on delete cascade), and the confirm message says so.
- 2026-12-13: Records: cost is optional `numeric(10,2)` in CAD; mileage only on vehicle records (enforced by a trigger, and the form hides the field). A trigger raises a vehicle's mileage when a record has a higher number; it never lowers it.
- 2026-12-13: If records fail to load, asset cards still show with "History couldn't load".
- 2026-12-13: Asset pages use hash routing (`#asset/<id>`), so Back, refresh and bookmarks work. Asset cards show only the last record; the full timeline (with record Edit/Delete) is on the asset page. The household timeline on the home screen is read-only and links each entry to its asset.
- 2026-12-13: Receipts go in a private `receipts` bucket at `<household id>/<uuid>.jpg|.pdf`. Images are resized in the browser to at most 1200 px wide and saved as JPEG; PDFs upload unchanged. Uploading needs at least one asset.
- 2026-12-13: The `read-receipt` Edge Function calls Gemini (model from the `GEMINI_MODEL` secret, default `gemini-3.8-flash`). The key is the `GEMINI_API_KEY` Supabase secret, never in code. `verify_jwt = false` in `supabase/config.toml` because the function checks sign-in itself. Deploy: `npx supabase functions deploy read-receipt --remote=zwbnzadmjqpigpmuyxyk --use-api`.
- 2026-12-13: Every Gemini call logs token counts and model to `usage_log` (insert and select only).
- 2026-12-13: Nothing from a receipt saves until Save on the confirm screen. The asset is never preselected. Records store `receipt_path`, which must be in your own household's folder.
- 2026-12-13: View receipt opens a 60-second signed link in a new tab.
- 2026-12-13: Cancelling the confirm screen deletes the uploaded file. Storage only allows deleting files in your own folder that no record points to.
- 2026-12-13: Line items are their own table, `record_line_items`, linked to a record (deleted with it). For now they're only editable on the receipt confirm screen. If saving the items fails, the new record is deleted again.
- 2026-12-14: Splitting a receipt: each line item has an asset dropdown ("Same asset as above" by default). Items on 2+ assets save one record per asset, each with its items, their subtotal and the same `receipt_path`. Tax isn't split. Mileage is saved only when exactly one vehicle is involved. If any part fails, every record from that save is deleted again.
- 2026-12-14: Reminders (`reminders` table) store `every_months` and/or `every_km` plus the worked-out `next_due_on` / `next_due_km`. km reminders only on vehicles (trigger). "Due soon" = due within 30 days or 1,000 km, or overdue. Mark done sets the next due date to today + months, and the next due km to the current mileage + km (or old due + km if mileage is unknown).
- 2026-12-14: Starter tasks are a fixed list of 12 Canadian seasonal tasks in `app.js`, each with yearly dates. You pick an asset per task; tasks an asset already has (same title) are skipped.
- 2026-12-14: Export is a page at `#export/<id>`, newest first. Print CSS hides everything except the history. The page title becomes the PDF's file name.
- 2026-12-14: Live at https://bekkele.github.io/grommet/ (GitHub Pages, from `main`, root folder; every push to main publishes). Supabase Site URL is the live address; Redirect URLs are the live address and `http://localhost:3000`.
- 2026-12-14: Google sign-in via Supabase (`signInWithOAuth`). Google Cloud project `grommet-517801`, client "Grommet web", in Testing mode (only listed test users can sign in). Shortcut: Google's screen says "continue to zwbnzadmjqpigpmuyxyk.supabase.co". Fix before the private beta, with Google's own sign-in button or a custom domain (with Supabase Pro). Backlog row to add at wrap-up: Shortcut deferred, v1.0 Public-ready.
- 2026-12-15: Receipt reading uses Gemini `thinkingConfig: { thinkingLevel: "low" }` (was taking 1–2 minutes on phones).
- 2026-12-16: Household roles (`sql/013_household_roles.sql`): each member is `admin` or `member`; the creator is admin. Admins can remove members, make another member admin and reset invite codes. Anyone can leave, but the last admin must hand over admin first. All done through database functions (`list_members`, `remove_member`, `make_admin`, `leave_household`, `reset_invites`), never direct writes.
- 2026-12-16: Design is "UI 14 · iOS system blue" from the design canvas (https://claude.ai/artifact/2ebBg7KtbUtqxXVD5KJn7C), documented in `design/README.md` and `design/components.html`. It replaced the first "Native" attempt. Shared styles start with `ui-`. Tabs: Home, Things, History, Reminders (bottom bar on phones, sidebar from 48rem). Household opens from the household button. UI 14 extras (Insights, Upkeep score, Spent this year, search, Grommy says card, plans/upgrade, pinned things) are backlog items, not built.
- 2026-12-16: On desktop (64rem+) an open thing shows beside the Things list. History is grouped by month. Record rows open with `<details>` to show line items and buttons.
- 2026-12-16: Welcome carousel shows after sign-in when an account hasn't seen it, remembered in Supabase `user_metadata.welcome_seen`. To announce a feature: add a slide with the next `data-version` and raise `WELCOME_VERSION` in `app.js`; people who've seen older slides get "What's new" with just the new ones.
- 2026-12-16: Google sign-in always shows the account picker (`prompt: "select_account"`).
- 2026-12-16: `styles.css` and `app.js` are loaded with `?v=N` in `index.html`. Raise N whenever either file changes, or phones may mix a new page with old styles (GitHub Pages caches files for 10 minutes).
- 2026-12-16: Reminders are edited in the same pop-up as adding. Adding asks "Last done"; editing shows "Next due" (date and km) directly, because last-done isn't stored. Clearing months or km also clears that due date or km.
- 2026-12-16: Record names: the AI returns a short `title` (≤ 40 characters, plain words) that fills "What was done". With no title, and for each part of a split receipt, the name is made from the items (joined if short, else "first item and N more"). Record names in lists stop after 2 lines.
- 2026-12-16: Line items have an optional `item_code` (part number, SKU, UPC or barcode, up to 100 characters) in `sql/014_line_item_codes.sql`. The AI keeps only the product name in `description`. Codes show in grey under the item name. Records saved before this keep codes inside their names.
- 2026-12-16: Edit record shows and saves line items (no asset dropdown: items can't move to another thing after saving). Saving adds the new items first, then removes the old ones, and takes the new ones out again if that fails. Unchanged items aren't touched. Changing items doesn't change "What was done" or Cost.
- 2026-12-16: Deploying the Edge Function needs `--yes` when run by Claude, only after you OK it. Claude's terminal can't push to GitHub: push from GitHub Desktop.
- 2026-12-16: Logo is the "App icon lockup": `grommy.svg` plus the Fredoka wordmark "gr◎mmet" (ring drawn inline). Icons: SVG plus PNG favicons (Safari ignores SVG), square `apple-touch-icon.png` and `manifest.webmanifest` with square 192/512 icons (phones round the corners).
