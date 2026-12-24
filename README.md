# Job Invaders

A retro arcade shooter where every job application is an alien and every week of your search is a wave. It ends with something useful: a list of who to follow up with.

**[Play it in your browser](https://joshua5689.github.io/job-invaders/)**

![Job Invaders being played: rows of pixel aliens above a small ship, beside a follow-up list](screenshot.jpg)

It opens with invented sample data. Load your own tracker to play your real search.

## Contents

- [What you get](#what-you-get)
- [Play](#play)
- [Who you're shooting](#who-youre-shooting)
- [Power-ups](#power-ups)
- [Use your own tracker](#use-your-own-tracker)
- [Privacy](#privacy)
- [Run your own copy](#run-your-own-copy)
- [Files](#files)
- [Change the game](#change-the-game)
- [Contributing](#contributing)
- [Licence](#licence)

## What you get

- A follow-up list of applications with no reply for 14 days or more, with a message to copy for each
- Your reply rate, interviews, best platform and longest weekly streak
- Badges for effort, such as 50 applications or 10 rejections survived
- A share card that shows totals and no company names
- A searchable table of every application, for people who would rather not play

## Play

[Play online](https://joshua5689.github.io/job-invaders/), or download the files and open `index.html`. There is nothing to install or build.

| Action | Keyboard | Phone |
|---|---|---|
| Move | Arrow keys, or A and D | Drag |
| Shoot | Space | Automatic while you drag |
| Pause | P | Pause button |
| See the last job you hit | C | Tap the bar under the screen |

Sound is off until you turn it on. Calm mode slows the game and removes the shaking and drifting stars. It starts on if your device asks for reduced motion.

## Who you're shooting

| Alien | Application | What it does | Points |
|---|---|---|---|
| Grey | Waiting, under 14 days | Stays in formation | 10 |
| Orange | Overdue, 14 days or more | Dives at you, then joins your follow-up list | 30 |
| Blue | Acknowledged | Has a shield, so it takes two hits | 20 |
| Red | Not selected or withdrawn | Drops bombs and leaves a 15-point XP coin | 25 |
| Gold boss | Shortlisted or interviewing | Takes several hits and drops a power-up | 200 |
| Green mothership | Offer | The one you came for | 1,000 |

You have three lives. Losing them ends the round and never changes your data. Quiet weeks are merged into one wave, and weeks with more than 40 applications are split.

## Power-ups

Each lasts 12 seconds.

- **Referral:** double shot
- **Tailored CV:** shots pass through aliens
- **Coffee:** slows everyone else

## Use your own tracker

In Google Sheets, open the tab with your applications and choose File, Download, Comma-separated values. Then press "Load your CSV" in the game.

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

## Run your own copy

1. Fork this repository.
2. Open Settings, then Pages.
3. Choose "Deploy from a branch", then `main` and `/ (root)`.

## Files

- `index.html`, `style.css`: the page
- `game.js`: the game and its screens
- `data.js`: reads the CSV and builds the waves
- `data.test.js`: tests for `data.js`, run with `node data.test.js`
- `sample.csv`: an example tracker with invented companies

## Change the game

- **Days before a job is overdue:** `CHASE_AFTER` in `data.js`
- **Wave sizes:** `MIN_WAVE` and `MAX_WAVE` in `data.js`
- **Column names and status words:** `COLUMNS` and `groupStatus` in `data.js`
- **Alien shapes and colours:** `SPRITES` in `game.js`, drawn as text
- **Power-ups:** `POWERS` in `game.js`

## Contributing

Ideas and fixes are welcome as issues or pull requests. Please run `node data.test.js` first if you change `data.js`, and use invented data in examples and screenshots.

## Licence

[MIT](LICENSE)
