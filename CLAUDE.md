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

Don't update Notion after every step. Do it all at once when I say "wrap up" (or before I clear or end the session). First add any decisions we made to the end of `docs/decisions.md` (see Decisions), then use the Notion tools to:

1. **Backlog & Roadmap** (https://app.notion.com/p/434188e9e83d81409016d672a24a71eb): set the matching item to In progress or Done (Done only once its "Check it works" list passed), and add a dated note with the commit. Add new rows for unplanned work or open bugs.
2. **Shortcuts**: if we skip or simplify a feature, add a backlog row with "Shortcut deferred" ticked, a Release and "Add when". Also add it to the shortcuts table on Back Burner Features (https://app.notion.com/p/434188e9e83d8152bbabf39a6f0df54c) and the roadmap table on Future Iteration & Test Plan (https://app.notion.com/p/434188e9e83d81de976de6d7648bd0db).
3. **Tests**: record test results (accuracy %, SUS score, bugs found) in the matching Test item's Notes.
4. **UX Engineer Learning Notes** (https://app.notion.com/p/434188e9e83d81c8b6ccce44d2580fee): add each "New concept" to the Learning log table (Date | Concept | What I learned | Where it came up). Skip concepts already on the page.
5. **Project page**: when the GitHub repo exists, fill in the "GitHub repo:" line.
6. When every item in a release is Done, mark that version shipped on the roadmap and move the next release's items to Up next.
7. **Token Usage** (https://app.notion.com/p/434188e9e83d817db010ceab18e6f520): at the end of each session, run `npx ccusage@latest daily --json`, and add or update one row for today with Source "Claude Code (build)", Date, Input, Output and Cache tokens (use 0 if none), Est. cost (USD), Model, and the backlog items worked on. Never log more than one Claude Code row per day; update today's row instead. If ccusage won't run, log what /cost or /usage shows.
8. **Vibe Coding Build Guide** (https://app.notion.com/p/434188e9e83d8197a1c9e0d0da44d7ad): in the Progress checklist, tick each step whose "Check it works" list passed and is committed.
9. **Gemini usage**: read `usage_log` (read-only), total it by day (America/Toronto), and add or update one Token Usage row for each day with scans since the last wrap-up, including the last day already logged. Source "Gemini (app)", Entry "YYYY-MM-DD receipt scans", Date, Input, Output (answer plus thinking tokens), Cache tokens (0 if none), Model and Est. cost (USD). Price each model separately at Google's rate for that date (https://ai.google.dev/gemini-api/docs/pricing; the main model doubles on 2027-01-01). In Notes, say whether it was billed (paid plan since the evening of 2026-12-26) or a free-plan estimate. Never more than one Gemini row per day. Never put the `service_role` key in the repo.

Only add or update. Never delete Notion content. Tell me in one line what you updated. If the Notion tools aren't connected, list the updates for me instead.

## Working rules
The ones that matter on most changes. The full reasons are in `docs/decisions.md`.

**Running and publishing**
- Test locally with `npx serve -l 3000 .` at `http://localhost:3000`.
- Every push to `main` publishes to the live app, https://app.getgrommet.ca. Claude's terminal can't push: I push from GitHub Desktop.
- Raise `?v=N` in `index.html` whenever `styles.css` or `app.js` changes. Welcome picture links have their own `?v=N`.
- Don't delete `CNAME`; it holds the custom domain.
- Run `docs/qa-checklist.md` before each release. Full app checks use a separate copy with a pretend database, never real records.

**Database** (Supabase project `grommet`, `zenbysgqefvgmrzfevpz`, in Canada)
- Changes go in numbered files, `sql/NNN_name.sql`, that I run once by hand in the SQL Editor. Check with a read-only query that each one reached the live database.
- Each table change needs a matching `sql/NNN_name_test.sql` RLS test. A new table also needs `grant`s (see `sql/033_api_permissions.sql`).
- Households, roles, names and plans change only through database functions, never direct writes.
- "Only me" things must stay hidden from the rest of the household, with their records, reminders and receipts.

**Receipt scanning**
- Nothing from a receipt saves until Save on the confirm screen.
- The Gemini key is a Supabase secret, never in code. Every Gemini call is logged to `usage_log`.
- Deploy only after I OK it: `npx supabase functions deploy read-receipt --remote=zenbysgqefvgmrzfevpz --use-api --yes`.

**Wording and design**
- People see "thing" and "Category", never "asset". Code and the database still say asset.
- Pets and people are talked about as living: "Remove", not "Delete".
- Follow `design/README.md` and `design/components.html`. Shared styles start with `ui-`; every tag uses `.ui-tag`.
- Animations stay still with reduced motion.

**When a feature changes**
- New category: add it to `NEW_CATEGORIES` and raise `WELCOME_VERSION`.
- Button or tab renamed or removed: update its step in `TOUR_STEPS`.
- Feature added or removed: check that the website (built in Dynova, not this repo) and `privacy.html` still tell the truth.

## Decisions
`docs/decisions.md` is the full dated log. You don't need to ask before reading it.
- Before changing how an existing feature works, search it for that feature. Read only the matching entries, not the whole file.
- If two entries disagree, the newer one wins.
- Add new decisions at the end, as `- YYYY-MM-DD: …`. Add to Working rules above only if it applies to most changes, and keep this file short.
