# Grommet UI: "UI 14 · iOS system blue"

The target look for the app. The mockups live on the Grommet design canvas
(https://claude.ai/artifact/2ebBg7KtbUtqxXVD5KJn7C), on three pages:

- **UI 14 · iOS system blue**: 12 phone screens (390 × 844): Home, Insights, History,
  Add receipt, Things, Item detail, Scanning, Review, Reminders, Settings, Onboarding, Saved.
- **UI 14 · iOS system blue · Tablet**: Home, Things + detail, History, Review receipt, Reminders (1194 × 834).
- **UI 14 · iOS system blue · Desktop**: the same five screens at 1440 × 900.

They are references, not code to copy. Build the real screens with the app's own
data and logic, matching this look. `components.html` shows every style piece on one page.

Mockup features the app doesn't have yet (Insights, Upkeep score, Spent this year,
search, the "Grommy says" card, plans and upgrades, pinned things) are left out
for now and tracked in the backlog.

## Design tokens

| Token | Value | Use |
| --- | --- | --- |
| --color-accent | #0A66D6 | System blue: primary buttons, links, active tab |
| --color-accent-pressed | #084FA6 | Pressed or hover state of blue |
| --color-bg | #F2F2F7 | Page background (grouped) |
| --color-surface | #FFFFFF | Cards, grouped lists, sidebar |
| --color-bar | rgba(249,249,249,0.96) | Phone tab bar |
| --color-text | #000000 | Main text |
| --color-text-secondary | #6C6C70 | Secondary text, inactive tabs |
| --color-separator | #E5E5EA | Dividers inside lists |
| --color-border | #D1D1D6 | Tab bar and sidebar edges |
| --color-tile-blue | #0A66D6 | Icon tile: vehicles |
| --color-tile-green | #34A06A | Icon tile: home systems and appliances |
| --color-tile-orange | #FF9500 | Icon tile: other things |
| --color-brand | #E4574A | Grommy logo tile |
| --color-badge-late-bg / -text | #FBD9D4 / #8E2416 | Late badge |
| --color-badge-soon-bg / -text | #FBE6B5 / #5E3B00 | Due soon badge |
| --color-badge-later-bg / -text | #ECE7DF / #46413B | Later badge |
| --font | Inter, then system sans-serif | All text |
| --radius-card | 12px | Cards, grouped lists, big buttons |
| --radius-nav | 10px | Sidebar links |
| --radius-tile | 8px | Icon tiles |
| --radius-pill | 999px | Badges |

Type: 34px page title (800), 28px stat or tablet title (800), 18px section title (800),
16px thing name (800), 15px list title (700), 14px body, 13px secondary (labels 700),
12px small, 11px tab labels (800 active, 600 inactive).

One change from the mockups: inactive tab labels use #6C6C70, not #8A8A8E,
because #8A8A8E on the tab bar is only about 3.3:1, below the 4.5:1 that small text needs.

## Layout patterns

- **Phone (under 768px):** bottom tab bar with Home, Things, History, Reminders.
  The household button in the header opens Household.
- **Tablet and desktop (768px and up):** a white 260px sidebar on the left: logo, the four tabs
  (active one filled blue with white text), and the household at the bottom. Content in a
  max-width column; Home's sections sit in two columns.
- **Grouped lists:** white 12px-rounded box, rows split by a 1px #E5E5EA line,
  each row = 40px coloured icon tile (white icon) + title/subtitle + pill badge or chevron.
- **Your things:** cards in a 2-column grid: 36px tile, name (16/800), "N records".
- **Primary action:** full-width 54px blue button, 17px bold, icon + text centred.
- Touch targets at least 44px tall.
