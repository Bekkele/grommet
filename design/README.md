# Grommet UI: "Native" style (iOS grouped, system blue)

These three mockups are the target look for the app. They are static references
(390 × 844, iPhone size), not code to copy in. Build the real screens with the
app's existing data and logic, matching this look.

- `home.html`: Home (greeting, "Scan a receipt" button, Coming up, Your things, tab bar)
- `asset.html`: one asset's page (details, timeline)
- `receipt.html`: review a scanned receipt before saving

## Design tokens

| Token | Value | Use |
| --- | --- | --- |
| --color-accent | #0A64D6 | System blue: primary buttons, links, active tab |
| --color-accent-pressed | #0A4A9E | Pressed or hover state of blue |
| --color-accent-soft | #E5F0FD | Light blue backgrounds |
| --color-bg | #F2F2F7 | Page background (grouped) |
| --color-surface | #FFFFFF | Cards and grouped lists |
| --color-bar | #F9F9FB | Tab bar background |
| --color-text | #000000 | Main text |
| --color-text-secondary | #5F5F66 | Secondary text |
| --color-text-tertiary | #6B6B72 | Inactive tab icons and labels |
| --color-separator | #E1E1E6 | Dividers and borders |
| --color-danger | #C4271B | Overdue and errors |
| --color-danger-soft | #FDE7E5 | Overdue badge background |
| --font | Inter, then system sans-serif | All text |
| --radius-card | 12px | Cards, grouped lists, big buttons |
| --radius-icon | 10px | Icon tiles |
| --radius-badge | 6px | Status badges |
| --radius-pill | 999px | Pills |

Type sizes: 30px page title (700), 18–22px section titles (700), 15px list titles (600),
14px body, 13px secondary, 12px small, 11px tab labels. Titles use letter-spacing -0.02em.

## Layout patterns

- Grouped lists: white rounded card on the grey page, rows separated by a 1px divider,
  each row = 36px icon tile + title/subtitle + chevron.
- Status badges: small rounded label, red for late, grey for upcoming.
- Bottom tab bar on phones: Home, Things, Log, Household. Blue for the active tab.
- Touch targets at least 44px tall.
