# IBanking Internship Radar

A simple black-and-white web app that helps a student find and track investment banking internship applications.

## What it does

- Upload a PDF/text resume or paste resume text.
- Scrape configurable public internship/job sources for open-signal banking internship roles.
- Rank recommendations against detected resume signals such as finance, technical, leadership, major, and graduation-year keywords.
- Generate an application timeline for each role:
  - tailor resume
  - network
  - apply
  - prep
  - follow up
- Save recommendations to a local application tracker with status, next action, due date, and notes.

The app ships with two public internship-board sources and curated investment banking program links. Curated links are marked for verification because student program pages can change or close without warning.

## Run locally

```bash
npm install
npm start
```

Open <http://localhost:3000>.

For development with restart-on-change:

```bash
npm run dev
```

## Add more scrape sources

Paste extra public careers/job-board URLs into the app, or set:

```bash
JOB_SOURCE_URLS="https://example.com/jobs,https://example.com/students" npm start
```

Sources work best when they expose role names and application links in HTML or Markdown tables.

## Test

```bash
npm test
```

## Data

Tracker entries are stored locally in `data/applications.json`. That file is ignored by git so personal application data is not committed.
