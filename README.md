# 🌊 Tideline

**Your job search, one wave at a time.**

Tideline is a personal job-search companion that runs fully in your browser. It ranks job offers against your CV, tracks every application on a board, reminds you to follow up, writes cover-letter drafts and shows your progress. No account, no server: your data stays on your device.

## Features

- **Discover**: new jobs sorted by a *tide score* (0–100). Use the sliders in "What matters to me" to change what counts most: skills match, salary, remote work, how recent the post is.
- **Skills match**: paste your CV once. Each job shows which skills you have (teal) and which you are missing (coral).
- **Pipeline board**: drag cards between Saved → Applied → Interview → Offer → Closed. Add notes to each card.
- **Follow-ups**: marking a job "Applied" sets a reminder 7 days later, and an interview sets a thank-you reminder 2 days later. A ready-to-copy follow-up email comes with each reminder.
- **Cover letters**: makes a first draft from your CV and the job ad, in 3 tones (warm, formal, short). Edit it, then copy it.
- **Progress**: applications per week, response rate, where your jobs are, and the **skills to learn next** (the skills that come up most in the jobs you look at).
- **Undo** after every move, plus **backup / restore** as a JSON file.

## Tech

- React 19 + Vite
- Plain CSS (no UI library)
- `localStorage` for saving data
- Hand-made SVG chart and score rings

## Run it

```bash
npm install
npm run dev
```

Then open the link Vite shows (usually http://localhost:5173).

## Project structure

```
src/
  App.jsx              main state and actions (move, add, delete, undo)
  App.css              all styles
  components/          one file per screen + small parts
  lib/skills.js        skill dictionary + CV/job matching
  lib/scoring.js       the tide score
  lib/dates.js         date helpers
  lib/storage.js       save / load / backup
  data/sampleData.js   made-up sample jobs to try the app
```

## Ideas for later

- Import jobs from the France Travail API
- AI cover letters with a local Ollama model
- Calendar export (.ics) for interviews
