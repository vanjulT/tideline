# 🌊 Tideline

**Your job search, one wave at a time.** · **Votre recherche d’emploi, une vague à la fois.**

Tideline is a full-stack job-search companion for France, India and seven more European countries. It pulls live job offers from several job sites, ranks them against your CV, tracks every application, reminds you to follow up, drafts cover letters in French or English, shows real salary data, syncs between your devices and emails you the best new jobs every morning.

Live: https://tideline.fr

## Features

- **Live jobs** from Adzuna, Jooble, employer career boards (SmartRecruiters), Arbeitnow, Jobicy and Himalayas, searched in **English and French at once** (“web developer” also finds “développeur web”), with no duplicates.
- **9 countries, up to 4 at once**: France, India, the UK, Germany, the Netherlands, Belgium, Switzerland, Spain and Italy, each with its own city (or the whole country). Uses Adzuna in each country, Jooble, employers' career boards checked per country (Bosch, Devoteam, Sixt, ServiceNow…) and Arbeitnow for Germany. Salaries show in each currency (k€, £, CHF, ₹ lakh) and are scored on each country's scale. Capped at 4 countries so the free API limits last.
- **Filters**: contract (permanent, fixed-term, freelance, internship, apprenticeship), experience (junior, mid-level, senior, guessed from the title), minimum salary and how recent the ad is.
- **Feed switches**: turn each job feed on or off. Its jobs are hidden straight away and it is skipped on the next refresh (and in the daily email).
- **Find the company**: each job shows the recruiter's name, email and phone when the ad gives them (France Travail), finds the company's website from its name (Clearbit's free company search, only kept when the names really match), and links to its careers and contact pages, the company and its recruiters on LinkedIn, and the map.
- **Upload your CV** (PDF, Word or text, read in the browser): Tideline finds your skills and job type, then **finds matching jobs**.
- **Tide score** (0–100): skills match, salary, remote work and freshness, weighted by what matters to you.
- **Pipeline board** with drag and drop, notes and undo.
- **Follow-ups**: automatic reminders and ready-to-send follow-up emails (FR/EN).
- **Cover letters**: drafts from your CV in 3 tones, as a French *lettre de motivation* or an English letter.
- **Progress**: applications per week, response rate, skills to learn next and **salary insights** (Adzuna data).
- **Accounts and cloud sync** (MongoDB): your jobs, CV and letters follow you between Mac and phone. If both changed, the changes are merged. You can delete your account and its data at any time.
- **Clean-up**: live jobs you never touched disappear after 3 weeks without showing up in a search, so the saved data never outgrows the browser or the account.
- **Daily email alert**: every morning, the best new jobs for your search, ranked by your CV and within your filters, with an unsubscribe link. Only sent to an address its owner has confirmed.
- **French / English interface**, **light and dark mode**.

## Tech

| Part | Tools |
|---|---|
| Front end | React 19, Vite, plain CSS (custom design, no UI kit), pdf.js |
| Back end | Vercel serverless functions (Node.js) in `api/` |
| Database | MongoDB Atlas (official `mongodb` driver) |
| Auth | Email + password, scrypt password hashing, HMAC-signed tokens (Node `crypto`, no extra package) |
| Email | Resend HTTP API, scheduled with a Vercel cron job |
| Job data | Adzuna, Jooble, SmartRecruiters, Arbeitnow, Jobicy, Himalayas APIs; France Travail's La Bonne Boîte for companies likely to hire |

## Project structure

```
api/
  jobs.js              GET  live jobs for a search
  salary.js            GET  salary spread for a job type and city
  company.js           GET  a company's website from its name
  companies.js         GET  companies likely to hire near a French city
  share.js             GET/POST short links to one job
  auth.js              POST sign up / sign in / delete account / forgot password / confirm an email
  data.js              GET/PUT your synced data (refuses to overwrite a newer save)
  unsubscribe.js       GET/POST the unsubscribe link of the daily email
  cron/daily-alert.js  morning email (called by Vercel cron)
  _lib/                shared server code: sources, db, auth, email
src/
  App.jsx              main state, actions, sync, language
  components/          one file per screen + small parts
  lib/                 scoring, skills, CV reading, translation, sync, merge, clean-up, storage
tests/                 automatic checks (npm test)
scripts/               French translation check
vercel.json            cron schedule (06:00 UTC = 07:00 in France in winter), security headers
```

## Run it locally

```bash
npm install
npm run dev          # the app, without the api/ functions
npx vercel dev       # the app and the api/ functions together
```

## Before you push

```bash
npm run check        # tests, French translations and build: all must pass
```

The server tests use their own empty database and never touch the real one. They are skipped if MongoDB is not installed.

## Environment variables (Vercel → Settings → Environment Variables)

| Name | What it is | Needed for |
|---|---|---|
| `ADZUNA_APP_ID`, `ADZUNA_APP_KEY` | developer.adzuna.com | Adzuna jobs, salaries |
| `JOOBLE_KEY` | jooble.org/api/about | Jooble jobs |
| `FT_CLIENT_ID`, `FT_CLIENT_SECRET` | francetravail.io (optional) | Companies likely to hire (La Bonne Boîte) |
| `MONGODB_URI` | MongoDB Atlas connection string | Accounts and sync |
| `AUTH_SECRET` | long random string (`openssl rand -hex 32`) | Login tokens |
| `RESEND_API_KEY` | resend.com | Daily email, forgot password |
| `CRON_SECRET` | long random string | Protects the daily email job |
| `SITE_URL` | `https://www.tideline.fr` | Links in the emails (unsubscribe, new password) |
| `ALERT_FROM` | optional, e.g. `Tideline <alerts@yourdomain.com>` | Sender, once you verify a domain on Resend |

Without your own domain, Resend only sends from `onboarding@resend.dev` to the email address of your Resend account — enough for personal use.
