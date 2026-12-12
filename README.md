# Grommet

A household maintenance tracker for cars, homes and other things you own. Upload a receipt, AI drafts the record, and you confirm it. One receipt can be split across several assets.

Built for Canadian households: prices in CAD, distances in km, dates as YYYY-MM-DD.

## Status

Early development. Features are added one at a time.

## Tech stack

- Plain HTML, CSS and JavaScript (no framework)
- [Supabase](https://supabase.com) for sign-in, database and file storage
- A Supabase Edge Function that calls Gemini Flash to read receipts
- Hosted on GitHub Pages

## Run it locally

No build step. Open `index.html` in a browser, or serve the folder:

```bash
npx serve .
```

## Files

| File | What it does |
| --- | --- |
| `index.html` | Page structure |
| `styles.css` | Look and layout (mobile-first) |
| `app.js` | App behaviour |
| `CLAUDE.md` | Project brief for Claude Code |

## Security

Every database table uses row-level security so each household only sees its own data. No secret keys live in this repo.
