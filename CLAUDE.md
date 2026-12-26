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

## Versions
The app's version shows at the bottom right of the footer (`.app-version` in `index.html`), as MAJOR.MINOR.PATCH.
- Started at 0.9.0. Raise it when it makes sense (an app change worth noting), in the same commit, and tell me the new number.
- Small fix or tweak (wording, styling, a bug in one place): last number, 0.9.0 → 0.9.1.
- New feature or a big fix: middle number, last back to 0, 0.9.1 → 0.10.0.
- Major release (e.g. going public as v1.0): first number, the others back to 0, 0.10.0 → 1.0.0.
- Commits that only change docs, notes or SQL tests don't change the version.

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
- 2026-12-13: The `read-receipt` Edge Function calls Gemini (model from the `GEMINI_MODEL` secret, default `gemini-3.8-flash`). The key is the `GEMINI_API_KEY` Supabase secret, never in code. `verify_jwt = false` in `supabase/config.toml` because the function checks sign-in itself. Deploy: `npx supabase functions deploy read-receipt --remote=zenbysgqefvgmrzfevpz --use-api`.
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
- 2026-12-17: Receipt reading retries once (after 2 s) if Gemini is busy (429), failing (5xx), unreachable, or not returning JSON. Each try stops after 40 s. The retry uses `GEMINI_FALLBACK_MODEL` (`gemini-3.5-flash-lite`), sent only the answer format. Every try is logged to `usage_log`.
- 2026-12-17: Money boxes show a "$" inside. Each line item box has its own visible title.
- 2026-12-17: Line items have `quantity` (default 1) and optional `unit_price` (`sql/015`); `cost` stays the line total, and typing Qty or Unit price fills it in.
- 2026-12-17: Export: logo on top, From/To range, records grouped by year with totals and "Total, all years", one row per line item (Qty, Unit price, Total).
- 2026-12-17: Deleting a record (or its thing) deletes its receipt file too; a split receipt stays until its last record is gone.
- 2026-12-17: SQL audit found `sql/006`, `010` and `015` never applied; all three were run. Check with a read-only query that each new SQL file really reached the live database. The database is in us-west-2 (moving to Canada is a backlog idea).
- 2026-12-17: The privacy page is kept in a git stash, on hold, not live.
- 2026-12-17: Date boxes sit in a `.date-input` wrapper whose `::after` draws the calendar icon (Safari ignores backgrounds on date inputs). Pop-ups with a date box focus their heading (`autofocus`) so phones don't open the calendar. "(optional)" sits at the far right of field titles.
- 2026-12-17: Home shows KPI cards: Spent (this year), Due soon (next 30 days), Overdue.
- 2026-12-17: Welcome slides: picture on a coloured tint, white sheet with title and text, Skip and Next, dots below.
- 2026-12-17: Admins rename the household with `rename_household` (`sql/016`, 1–40 characters). Invite codes have a Copy button.
- 2026-12-17: Thing tiles use sticker-style pictures drawn like Grommy (`TYPE_STICKERS`); line icons are 2.4 stroke; the selected tab's icon is filled.
- 2026-12-17: Search on History (what was done, shop, line items, part numbers, notes) and Things filters as you type; every word must match, accents ignored; results are announced to screen readers.
- 2026-12-17: Plans are per household: `free` or `pro`, with optional `pro_until` (`sql/017`). Grommet admins are listed in `app_admins` (RLS on, no policies) and use the `#admin` screen to give Pro, with or without an end date and a private note. The owner's household is Pro with no end date.
- 2026-12-17: Free plan: 10 receipt scans a month (Toronto time), counted as different receipt files in `usage_log`. The Edge Function enforces it before reading; re-reading the same receipt is free; if the check itself fails, the scan is allowed. The confirm screen still opens so people can type the details.
- 2026-12-17: `favicon.ico` (16/32/48) is listed first and the PNG icon last, so Safari shows the logo.
- 2026-12-17: Long line item names wrap (`min-width: 0`) so prices stay on screen. Stat values longer than 8 characters are a little smaller. On desktop, single screens are capped at 60rem.
- 2026-12-17: Thing types are vehicle, home, electronics, pet, hobby and other (`sql/018`). Pets have `species` and `born_on`; electronics have brand, model, `serial_number` and `warranty_until`. Hobbies and pets use "expense" wording (Add expense, Expenses); the rest say "record". Seasonal starter tasks are only offered for homes and other things. New types only when they need different fields or behaviour.
- 2026-12-17: Vehicle Make and Model use a `<datalist>` from `vehicle-models.js` (32 common makes in Canada): suggestions only, anything can be typed; a known make's capitals are tidied on leaving the box.
- 2026-12-17: A thing's page has one primary button (Add record or Add expense) and a ⋯ menu with Edit, Export and Delete. Members' Make admin and Remove are in the same kind of ⋯ menu. Menus follow the menu button keyboard pattern.
- 2026-12-17: People can set their own name (`sql/019`): a `profiles` table (RLS on, read your own row only, no direct writes), changed only with `set_my_name` (1–40 characters, empty clears). `list_members` returns names; members show by name with email underneath. The sidebar's household button shows your name (or email) on tablet and desktop.
- 2026-12-17: The plan shows as a tag (blue Pro, grey Free). Opened records say "Scanned by …" or "Added by …" (from `created_by`). Who last edited is not tracked.
- 2026-12-17: On tablet and desktop the sign-in is centred in the window and the Household screen is one column (up to 40rem).
- 2026-12-18: A thing's page has Scan a receipt (primary) and the ⋯ menu, whose first item is Add manually. The Things tab also has a Scan a receipt button under its title (no thing preselected, like Home). Scanning from a thing's page preselects that thing on the confirm screen (it can be changed). Scan progress shows under whichever Scan button was pressed.
- 2026-12-18: People see "thing", never "asset" (Add a thing, Save thing, "Which thing?", "Choose a thing"); the thing's type is called "Category". Code and database names still say asset.
- 2026-12-18: Medical things (`sql/020`): one per person, with a name and optional `born_on` (now allowed back to 1900 for every type). They use expense wording, a pink tile and a first-aid kit sticker.
- 2026-12-18: New sign-ups are an in-app notice for Grommet admins only (no email or push). `admin_list_signups()` (`sql/021`, admins only) returns the 50 newest accounts. Home shows "N new sign-ups" since you last opened admin, remembered in `user_metadata.signups_seen_at` (set to now the first time, so old accounts don't count). Opening admin lists them with a New tag and clears the notice.
- 2026-12-18: Households are set up on purpose (`sql/022`). Everyone still has a private space behind the scenes, but the app only calls it a household once `set_up_at` is set: by naming it (Create a household → Name your household) or when someone joins. Until then Household shows your name, "Just you", Create a household and "Have an invite code?"; Members show only with 2+ people. Old households with 2+ people or a custom name were marked set up.
- 2026-12-18: Joining a household brings your things along (things, records, line items, reminders). Receipt files stay in the old folder; `receipt_folders` (RLS on, no policies) records which household an old folder now belongs to, and the receipt rules accept those folders. Leaving still leaves the things behind.
- 2026-12-18: Invites: the code with Copy, Share (the phone's share menu, where the browser has one) and Email (opens your own email app). Both carry a link `#join/<code>` that fills in the code on Household. No emails are sent by Grommet.
- 2026-12-18: "You're on Pro" pop-up: shown once per person, the next time they open Grommet after their household gets Pro or a new end date. What they've seen is saved in `user_metadata.pro_seen` ("free", "pro:YYYY-MM-DD" or "pro:forever"); the first check only notes the current plan. It waits for the welcome slides to close. A centred card with Grommy and confetti (stopped for reduced motion). No database change.
- 2026-12-18: Add reminder fills Last done (and its km) from the newest record on that thing that matches the title, ignoring generic words (change, replace, service, check…), so "Oil change" finds "Synthetic oil 5W-30". It says which record it used, falls back to today and the current mileage, and stops filling a field once you edit it. A line shows "Next due … or at … km" as you type. Editing a reminder is unchanged.
- 2026-12-18: CARFAX import: "Import CARFAX report" in a vehicle's ⋯ menu (PDF only). `read-receipt` takes `kind: "carfax"` and returns `{ records: [{ date, mileage_km, shop, title, details }] }`, service work only (no ownership, accidents or listings); each try waits up to 70 s. A checklist shows every record, newest first, ticked unless you already have a record on that date; they're added in one insert with `details` as notes and the report as each record's receipt. Cancelling or finding nothing deletes the upload. Counts as one scan.
- 2026-12-18: Pets and people are talked about as living: the add pop-up asks "What are you adding?" (A vehicle, A pet, A person (their health and medical costs), Something else…) and its heading and button follow the choice ("Add a pet", "Save person", "Edit pet"). Pets and people get "Remove" (not Delete) and a "their" confirm. "Albie added." names what was added. A person's category label is "Person" (search still finds "medical"); editing asks "Who or what is this?". The record form asks "Who or what is it for?" with "Choose one", "Same as above" and "For" on line items.
- 2026-12-18: Vehicle records have an optional Location, the shop's city ("Boisbriand, QC", up to 100 characters, `sql/023`). Shown and saved on vehicle records only (like mileage), after the shop in lists, searchable, under the shop on the export. Receipt scans and CARFAX imports fill it in; CARFAX's shop is now just the business name.
- 2026-12-18: Vehicle Make and Model use the app's own accessible suggestion list (`setUpSuggestions`, a combobox with an arrow) instead of `<datalist>`, which didn't show on some phones.
- 2026-12-19: The receipt confirm screen warns when reading failed, scans are used up or nothing was found (a "Check these" box at the top), and flags likely misreads (no or future date, no total, items far off the total) under the field they're about, linked with `aria-describedby`. Changing a field clears its warning.
- 2026-12-19: The privacy page (`privacy.html`) is live, linked from sign-in and the footer. It replaces the stashed draft.
- 2026-12-19: `docs/qa-checklist.md` (about 70 checks in 10 sections) is run before each release, with results in its table. Headings the app focuses for screen readers show no focus outline; anything reachable with Tab keeps it.
- 2026-12-19: Delete account (`sql/024`, `delete_my_account()`): type DELETE to confirm. Alone, the household and everything in it go (the app deletes things, then receipt files, then the account); shared, only your account and name go and records say "a former member". The only admin must hand over first.
- 2026-12-19: On iPhone and iPad (`@supports (-webkit-touch-callout: none)`), date boxes show YYYY-MM-DD: Safari's own text is see-through and `.date-input::before` draws the wrapper's `data-date` (a grey "YYYY-MM-DD" when empty). `app.js` keeps `data-date` in step on input, change, form reset and when code sets `.value`. Other browsers are unchanged.
- 2026-12-19: Pets and people show their age after the birth date ("Born 2021-04-02 (5 years old)"), worked out in the browser from `born_on` and today (`ageText`): years from 1, months under a year, "Under a month old", nothing for a future date. Shown on their page and export. No database change.
- 2026-12-19: Home's KPI cards are links: Spent opens History; Due soon and Overdue open Reminders and move focus to that group (`focusAfterRoute`). The label is the link and stretches over the card. Overdue above 0 uses the Late badge colours. The Reminders group "Late" is now "Overdue", matching the card. On hover (mouse only) a card lifts 2px with a soft shadow and keeps its colour; reduced motion keeps only the shadow.
- 2026-12-19: Things, History and Reminders keep their title, description and (on Things and History) search box at the top while the list scrolls (`.screen-header`, `position: sticky`). A thin line shows once the page has scrolled (`body.scrolled`). On Things the search sits under the description, above the buttons, and the buttons scroll away.
- 2026-12-19: Things has Scan a receipt and Add a thing side by side, like Home (`.home-buttons`); the full-width Add a thing at the bottom is gone.
- 2026-12-19: Your account's options (Edit name, Sign out, Delete account) are in a ⋯ menu beside its heading, using the same menu pattern as a thing's page. "Signed in as" and "Your name" stay visible. Edit name shows only once the household is set up. Focus goes back to ⋯ when their pop-ups close.
- 2026-12-19: Google sign-in uses Google's own button (Google Identity Services, `renderButton`, pop-up) and Supabase `signInWithIdToken` with a hashed nonce, so Google's screen says "continue to Grommet" on localhost; the live site shows "bekkele.github.io" until a custom domain (backlog, v1.1). The old Google button stays as a backup after 6 s. `http://localhost` is an Authorized JavaScript origin.
- 2026-12-19: A record can be left out of spending totals (`exclude_from_totals`, `sql/025`): a checkbox on the record form, for big one-offs like buying the car. It still shows in history and on the export with "Not in totals"; Home's Spent, a thing's Spent and the export totals skip it.
- 2026-12-19: Delete account sits under a divider in the account ⋯ menu, away from Sign out.
- 2026-12-19: Pop-ups: Save and Cancel stay pinned to the bottom while the fields scroll; short pop-ups on desktop fit their contents. Clicking outside a pop-up closes it like Escape (a "cancel" event first, so an unsaved receipt is removed); the press must start outside too.
- 2026-12-19: On desktop, an open thing hides the Things list's Scan a receipt (it has its own).
- 2026-12-19: CARFAX records are marked `from_carfax` (`sql/026`, old imports found by several records on one thing sharing one PDF). They show a slate clipboard tile and a black-and-white "CARFAX" tag after the name (as tall as the name's text), and the import menu item has a clipboard icon.
- 2026-12-19: A thing's history shows its newest 5 records, then "Show all N records" (stays open for that thing until another is opened). An opened record shows 5 line items, then "Show all N items"; notes over 160 characters stop after 3 lines with Show more / Show less.
- 2026-12-19: A record's km shows in its grey line after the date ("2019-08-23 · 83,377 km · Shop"), not inside the opened record.
- 2026-12-19: Records show a service sticker (`SERVICE_STICKERS`, 22 of them: oil, tires, brakes, tooth, vaccine, filament, printer, wrench…) picked from their name, then line items, by `SERVICE_WORDS` (first match wins, specific before general). The tile keeps the thing's colour; no match keeps the thing's sticker; CARFAX keeps its clipboard. No database change.
- 2026-12-19: Notices are a toast that slides down from the top (`#toast`, driven by changes to `#assets-status`): green with a tick for success (hides after 5 s, not while hovered or focused), red with "!" for errors (stays until ×), blue with a spinner while a scan or CARFAX import is working (kept when changing page). Scan progress no longer shows under the Scan buttons.
- 2026-12-20: The "medical" type is shown as "Health & medical" (one per person; code and database still say medical). On History and Home, a health record shows the person's name in a pink tag after its name instead of in the grey line.
- 2026-12-20: Every tag uses `.ui-tag` (18px tall, 11px bold text, pill) plus a colour class: `ui-tag-carfax` (black and white), `ui-tag-person` (pink), `ui-tag-pro` (blue, also "New"); plain `ui-tag` is grey (Free). New tags never get their own size. Reminder due badges (`ui-badge-late/soon/later`) are status badges, not tags.
- 2026-12-20: On phones the top bar (logo and household button) is sticky; each page's frozen header sits under it (`--top-bar-height: 68px`). The scrolled line is under the bar on pages without a frozen header.
- 2026-12-20: Scan a receipt takes several files at once (`multiple`). They're scanned one at a time; each opens "Confirm receipt 2 of 5" with Save record, "Skip this one" and "Stop scanning" (hidden on the last). Files that can't be used are skipped; a toast summary counts saved, skipped and failed. Each receipt is one scan. One receipt in several photos is not supported.
- 2026-12-20: The app version shows at the bottom right of the footer (see Versions). Started at 0.9.0; 0.10.0 added installing.
- 2026-12-20: Grommet is installable (PWA): the manifest has `display: standalone`. Home shows a "Get the Grommet app" card where it can install: Chrome/Edge's own prompt (`beforeinstallprompt`), or on iPhone and iPad a pop-up with the Share → Add to Home Screen steps. Hidden when opened as an app or after "Not now" (`localStorage` `grommet-install-later`). Installed on iPhone, the app keeps its own sign-in. No offline mode or service worker.
- 2026-12-20: The welcome pictures animate with CSS inside the SVG files (receipt scanned, car rolls in, bell rings), loop every 4–5 s and are still with reduced motion. Picture links carry `?v=N`; raise it when they change.
- 2026-12-20: Logo files are in `design/logo/`: `grommet-logo.svg` (lockup, letters as shapes, no font needed), `grommet-logo.png` (2522 × 704, transparent) and the icon as `grommet-icon.svg` / `.png` (1024). For light backgrounds only.
- 2026-12-20: Pricing draft (not built, backlog v1.2): Free 10 scans a month; Pro $3.99/month or $34.99/year per household. A scan costs about 2¢ CAD; Supabase Pro about CA$35/month. Unlimited scans vs a 100-scan cap is still open (#34).
- 2026-12-20: The app lives at https://app.getgrommet.ca (domain getgrommet.ca at Porkbun). DNS: `app` CNAME → `bekkele.github.io`, plus GitHub's `_github-pages-challenge-bekkele` TXT record (getgrommet.ca is a verified domain on the Bekkele GitHub account). The repo's `CNAME` file holds the custom domain (GitHub made it; don't delete it). Enforce HTTPS is on, and the old bekkele.github.io/grommet address forwards to the new one. Supabase Site URL is https://app.getgrommet.ca/; Redirect URLs and Google's JavaScript origins keep the old address and localhost too. The bare getgrommet.ca is kept for the website. Porkbun's `*` wildcard parking record is still there (harmless; delete when convenient).
- 2026-12-20: Insights is a fifth tab (`#insights`), Pro only; Free households see a card about Pro. Spending by month, by thing, by kind, biggest costs, cost per km and by year, with a year picker that includes All years. No database change. Home's Spent card opens Insights on Pro, History on Free. Kinds are worked out from the record's words (same matching as the service stickers), not stored. Cost per km counts from the first record with a cost. A biggest cost opens that exact record on its thing's page.
- 2026-12-20: Scan accuracy (`sql/027`, `scan_checks`): on Save, the app compares the confirm screen with what the AI read and stores only kept/changed and counts, never the values. People can only add rows; `#admin` shows totals per model through `admin_scan_accuracy()`. Scans from before this can't be measured.
- 2026-12-20: Send feedback (`sql/028`, `feedback`): in the footer and the account ⋯ menu. The app adds version, page, browser, screen size and installed or not. People can only send, not read back; Grommet admins list it on `#admin` and mark it done, and Home shows how many are open.
- 2026-12-24: Welcome slides 4 and 5 are Insights and Send feedback (`WELCOME_VERSION` 2). A slide with `data-feature` is skipped for returning people who've already opened that feature, remembered as `used_insights` / `used_feedback` in `user_metadata` from 0.15.0 on (earlier visits weren't recorded). First-time people see every slide.
- 2026-12-24: Small business is a thing type (`business`, `sql/029`): name, optional `gst_number` and `year_end_month` (1–12), expense wording, a brown tile and a shop sticker. For simple expense tracking, not bookkeeping (no invoices or income; GST paid isn't stored separately yet). `BUSINESS_WORDS` (advertising, fees and insurance, software, travel, supplies) pick stickers and Insights kinds for businesses only, before the general words. Planned next: an "Only me" setting to hide a thing from the household, rather than separate accounts.
- 2026-12-24: "Only me" (`sql/030`, `assets.private_to`): the person who added a thing can hide it, with its records, line items, reminders and receipts, from the rest of the household. "Who can see this?" shows on the thing form once the household is set up. Restrictive RLS on top of the household rules; records and reminders follow their thing. `receipt_access(path)` decides who can open or delete a receipt file. Leaving or being removed takes hidden things along (`take_private_things`); deleting your account deletes them. A receipt split between a hidden and a shared thing can be opened by the household (the confirm screen says so). A receipt no record uses yet (between upload and Save) isn't hidden by the database, though the app never shows it.
- 2026-12-24: Tax paid on business expenses (`sql/031`, `gst_paid` and `qst_paid` on records): two optional boxes shown and saved for small businesses only, part of the cost, not added to it. The scanner reads the printed tax lines (`gst_hst`, `qst`, `pst`), never works them out; PST is only used to check that items + tax match the total, and a mismatch shows under Cost. On a split receipt the business's share is estimated from its items' share of the prices and can be changed; a split record's cost is still its items before tax. A business's page totals tax by fiscal year (from `year_end_month`); the export totals it by calendar year (use From/To for a fiscal year). Expenses left out of spending totals still count in the tax totals.
- 2026-12-24: Sign-in screen redesigned from Bekkele's mock-up, in Grommet's own colours: from 60rem, a blue-tinted panel (pitch, Grommy picture, Receipts / Reminders / Spending / Sharing) beside the form; below that, just the logo and the form. The picture's parts float gently (CSS, still with reduced motion). One form does both jobs: "Create an account" switches it to sign-up (`setAuthMode`), so the main button always does what it says. The logo stays the App icon lockup; Outfit (600) is used for the sign-in headlines only. Google's own button can't be restyled or wider than 400px, so the form is 25rem wide; it's redrawn when the width changes.
- 2026-12-24: The sign-in screen opens on "Create your account." unless someone has signed in on that device before (`localStorage` `grommet-signed-in-before`, set on every sign-in); then it's "Welcome back." Below 60rem, a line under the logo says "Everything you look after, sorted."
- 2026-12-24: Dropdowns are real `<select>`s with our own arrow (15px from the edge). On computers the open list is styled with CSS (`appearance: base-select`) to match the Make and Model list; phones, and browsers without support, keep their own list. No custom-built dropdown.
- 2026-12-24: The website getgrommet.ca is built in Dynova (dynova.digital, project "Grommet"), not in this repo. Save keeps a draft; Publish puts it live. Its buttons say "Try Grommet" and open https://app.getgrommet.ca. Card pictures are 420 × 220 SVGs: a line icon on a soft tint (Small business is brown). When the app gains or loses a feature, check the website still tells the truth. The Google description ("Project: Grommet") has no field in Dynova; ask their support.
- 2026-12-26: Every new category gets a welcome slide for returning people: add it to `NEW_CATEGORIES` in `app.js` with the next version and raise `WELCOME_VERSION`. Its sticker shows on its own tile colour. Up to 3 unseen categories get a slide each; more than 3 share one slide, side by side. Brand-new people don't get these slides: their slide 2 ("Every thing in one place") shows every category except Other, filled from `TYPE_LABELS`, so new ones appear there by themselves. Small business is the first (`WELCOME_VERSION` 3).
- 2026-12-26: Invite codes from a link wait in `localStorage` (`grommet-invite`, 7 days) until they're filled in, so they survive confirming a new account's email in a new tab. Codes from a link never join anyone by themselves.
- 2026-12-26: Cleaning a furnace, duct, chimney, drain or gutter counts as heating, plumbing or yard on stickers and Insights, not "Washing and cleaning".
- 2026-12-26: Admin's Recent sign-ups shows each person's last sign-in and last seen (`sql/032`, `admin_list_signups`, admins only). People stay signed in, so last seen is the useful one: the latest of signing in, their session renewing, adding a record or scanning. It's approximate, and the privacy page says admins can see it.
- 2026-12-26: The website's "Shared by the household" picture is the app's sign-in picture as one self-contained animated SVG (`design/website/shared-by-the-household.svg`, Grommy and the motion inside it). If the sign-in picture changes, make this file again and upload it in Dynova. It's published.
- 2026-12-26: Full app checks run in a separate copy of the app with a pretend database, never against real records. The copy isn't in the repo.
- 2026-12-26: The database moved to Canada: Supabase project `grommet` (`zenbysgqefvgmrzfevpz`, ca-central-1), still on the free plan. The old one (`maintenance-tracker`, `zwbnzadmjqpigpmuyxyk`, Oregon) is kept as a backup, to be paused once the switch is live, until Bekkele says to delete it. `rivetclients` was paused to make room (the free plan allows two active projects), then deleted the same day at Bekkele's request.
- 2026-12-26: New Supabase projects don't open new tables to the app by themselves. Every SQL file that adds a table must `grant` what the app needs (see `sql/033_api_permissions.sql`), as well as RLS.
- 2026-12-26: "Proudly Canadian" badge (`ui-tag ui-tag-canada`, white with a red maple leaf) in the footer and on the privacy page. It stands for data stored in Canada, so remove it if the database ever leaves.
