# Job Invaders

A retro arcade shooter where every job application is an alien and every week of your search is a wave. It ends with something useful: a list of who to follow up with.

It opens with invented sample data. Load your own tracker to play your real search.

## Play

Open `index.html` in a browser. There is nothing to install or build.

| Action | Keyboard | Phone |
|---|---|---|
| Move | Arrow keys, or A and D | Drag |
| Shoot | Space | Automatic while you drag |
| Pause | P | Pause button |
| See the last job you hit | C | Tap the bar under the screen |

## Use your own tracker

Export a CSV with one application per row.

| Column | Needed | Notes |
|---|---|---|
| Company | Yes | |
| Role | Yes | "Job title" and "Position" also work |
| Date Applied | Yes | `2026-10-05`, `05/10/2026` or `5 Oct 2026`. Vague dates go into an "Early days" wave |
| Status | Yes | See below |
| Platform | No | |
| Location | No | |

`sample.csv` shows the format.

| Status contains | Becomes |
|---|---|
| Awaiting, applied, sent | Waiting, or overdue after 14 days |
| Acknowledged, received, under review | Acknowledged, with a shield |
| Not selected, rejected, withdrawn | Closed, drops bombs |
| Interview, shortlisted, assessment | Interview boss |
| Offer, accepted | Offer mothership |

## Privacy

Your file is read in your browser and never uploaded. Columns not listed above are ignored. The share card shows totals only. The page loads its two fonts from Google Fonts and keeps only your best score in the browser.

`.gitignore` blocks every CSV except `sample.csv`, so you don't commit your own tracker by accident.

## Put it online with GitHub Pages

1. Push these files to a GitHub repository.
2. Open Settings, then Pages.
3. Choose "Deploy from a branch", then `main` and `/ (root)`.

## Files

- `index.html`, `style.css`: the page
- `game.js`: the game and its screens
- `data.js`: reads the CSV and builds the waves
- `data.test.js`: tests for `data.js`, run with `node data.test.js`

## Licence

MIT
