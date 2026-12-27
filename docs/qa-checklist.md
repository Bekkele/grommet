# Grommet QA checklist

Run before each release, on:

- **Desktop:** Chrome or Safari, window at 1280 px wide, then narrowed to 768 px (tablet).
- **iPhone:** Safari (simulator or a real phone), portrait.

Use a test account, not your real household, for anything that deletes.
Each line is one check: **do this → you should see this**.
Mark ✅ pass, ❌ fail (write what happened in Results), or – (not run).

## 1. Sign in and first run

- [ ] Open the app signed out → sign-in screen, centred on desktop, with "How Grommet uses your information" link.
- [ ] Privacy link and footer "Privacy" → privacy page opens; "Back to Grommet" returns.
- [ ] Sign in with email and a wrong password → clear error, nothing else happens.
- [ ] Continue with Google → Google's account picker shows, then you land on Home.
- [ ] New account → welcome slides show once (Skip and Next work, dots move); refresh → they don't show again.
- [ ] Last welcome slide → Take a tour lights up each real button in turn (Back, Next, Skip tour and Escape work) and ends where it started; Not now skips it. Take the tour in the account ⋯ menu opens it again.
- [ ] Sign out → back to the sign-in screen.

## 2. Things

- [ ] Add a thing: "What are you adding?" offers vehicle, pet, person, something else; heading and Save button follow the choice.
- [ ] Each category saves with its own fields: vehicle (make/model suggestions, year, mileage), home (serial, warranty), electronics (serial, warranty), pet (species, born), hobby, person (born), other.
- [ ] Vehicle make "subaru" → tidied to "Subaru" on leaving the box; model suggestions follow the make.
- [ ] Things list shows each tile with its sticker and colour; search filters as you type (accents ignored).
- [ ] Open a thing → its page (`#asset/<id>`); Back, refresh and a bookmark all return to it.
- [ ] Desktop (64rem+): the open thing shows beside the list.
- [ ] ⋯ menu: Add manually, Edit, Export, Delete (Remove for pets and people); works with arrow keys, Escape closes and returns focus.
- [ ] Delete a thing → confirm says its records go too; it and its records disappear.

## 3. Records

- [ ] Add manually → record saves; shows on the thing's page and History (grouped by month).
- [ ] Vehicle record: Mileage and Location show; higher mileage raises the vehicle's mileage, lower doesn't lower it.
- [ ] Non-vehicle record: no Mileage or Location boxes.
- [ ] Pets and hobbies say "Add expense" / "Expenses".
- [ ] Open a record → line items, "Added by …" / "Scanned by …", Edit and Delete.
- [ ] Edit a record's line items → saved; Cost and "What was done" unchanged.
- [ ] Delete a record → gone; its receipt can no longer be opened.
- [ ] History search finds words in what was done, shop, location, line items, part numbers and notes.

## 4. Receipts

- [ ] Scan a clear receipt (photo) → "Reading it…", then the confirm screen with fields filled and no warning box.
- [ ] Scan a PDF receipt → same.
- [ ] Pick two or more photos → "Is this all one receipt?". Yes → one confirm screen with the items from every page, and View receipt shows all pages. No → one confirm screen each. Cancel → nothing is uploaded.
- [ ] Scan from a thing's page → that thing is preselected; from Home or Things → "Choose one".
- [ ] Scan something that isn't a receipt → "Nothing found on this receipt".
- [ ] A receipt with a missing date or a wrong total → note under Date or Cost, top box names them; editing the field clears its note.
- [ ] Line item Qty × Unit price fills in the item's total.
- [ ] Split a receipt across two things → one record per thing, each with its items.
- [ ] Cancel the confirm screen → "The uploaded receipt was removed."
- [ ] View receipt on a saved record → opens in a new tab.
- [ ] Free plan: after 10 scans in a month, the next scan says no scans left but still opens the confirm screen.
- [ ] CARFAX import (vehicle ⋯ menu, PDF) → checklist of visits, newest first; existing dates unticked; import adds them.

## 5. Reminders

- [ ] Add reminder (months and/or km) → Last done fills from a matching record; "Next due …" line updates as you type.
- [ ] km reminder only offered on vehicles.
- [ ] Due soon (30 days / 1,000 km) and Overdue show on Home and Reminders; KPI cards match.
- [ ] Mark done → next due moves forward.
- [ ] Edit reminder → shows Next due directly; clearing months clears the date.
- [ ] Starter tasks → only for homes and other things; ones the thing already has are skipped.

## 6. Household

- [ ] Not set up: shows your name, "Just you", Create a household and "Have an invite code?".
- [ ] Add or change your name → shows in Household and (tablet/desktop) under the household button.
- [ ] Create a household → name it; invite code with Copy, Share (phone) and Email.
- [ ] Open an invite link `#join/<code>` in another account → code is filled in; joining brings that person's things along.
- [ ] Admin ⋯ menu on a member: Make admin, Remove. The last admin can't leave until they hand over admin.
- [ ] Rename the household (admin only).
- [ ] Plan tag shows Free (grey) or Pro (blue).

## 7. Export

- [ ] Export a thing → logo, From/To range, records by year with totals, one row per line item.
- [ ] Print (or Save as PDF) → only the history prints; the file name is the page title.

## 8. Admin (Grommet admins only)

- [ ] Home shows "N new sign-ups"; opening admin lists them with New and clears the notice.
- [ ] Give a household Pro (with and without an end date) → that household sees "You're on Pro" once.

## 9. Accessibility and layout (every screen)

- [ ] Everything works with the keyboard alone: Tab order makes sense, focus is always visible, pop-ups trap focus and Escape closes them.
- [ ] Every form field has a visible label.
- [ ] Phone (375 px) and 320 px: nothing scrolls sideways; long item names wrap with prices still on screen.
- [ ] Date boxes show the calendar icon and don't pop the calendar open when a pop-up opens.
- [ ] Bottom tab bar on phones; sidebar from tablet up.
- [ ] Reduced motion on → no confetti or sliding.

## 10. Security spot checks

- [ ] Signed in as household A, open a thing link from household B → not found.
- [ ] A receipt link more than 60 seconds old → no longer opens.
- [ ] No secret keys in `app.js` (only the `sb_publishable_` key).

## Results

| Date | Device and browser | Passed | Failed | Notes |
|---|---|---|---|---|
| 2026-12-19 | Live site, built-in browser (Chromium), 703 px, then 320 px | Read-only checks in 2, 3, 5, 6, 7, 9 and 10 (things search, thing page and refresh, ⋯ menus by keyboard, Remove for people, record details and "Scanned by", Add record fields, History search incl. part numbers and accents, Reminders and Last done fill-in, Household, Export, no sideways scroll at 320 px, visible focus, only the publishable key in app.js) | 2 | 1) Home says "Hi B." from the Google account name instead of your Grommet name ("Bekkele"). 2) On phones the export table scrolls in its own box, which keyboard users can't focus (Safari never focuses it). Not run: anything that saves, deletes, scans, joins or prints; sign-in; iPhone Safari (Xcode not installed). Fixed the same day: 1 and 2. |
| 2026-12-19 | Live site, Safari on iPhone 18 Pro simulator | Sign-in screen centred with privacy link; Home, Things, thing page, ⋯ menu by tap, Add record (calendar doesn't pop open, Mileage and Location shown, Cancel), record details with long items wrapping and prices on screen, History search, export table swipes sideways, Household, Reminders | 3 | 3) Safari draws the blue focus outline around the page heading after tapping a tab, opening a pop-up or a link (the app moves focus to the heading for screen readers). 4) Date boxes show "Dec 19, 2026" (the phone's own date format), not YYYY-MM-DD; empty From/To boxes on Export show only the calendar icon. 5) The export table's title ("…by year, newest first") is cut off and scrolls with the table. Also still seen: "Hi B." (fix not live yet). |
