# UPTICK — Your life. Your progress. Your evolution.

A premium personal-growth dashboard prototype built around one continuous progress timeline.

## Run locally

Requirements: Node.js 20+ and npm.

```bash
npm install
npm --prefix client install
npm --prefix server install
npm run dev
```

Open **http://localhost:5179**. The API runs on **http://localhost:8090** and exposes `GET /api/health` and `POST /api/journal/analyse`.

## What's implemented

- Responsive Figma-inspired dashboard with light/dark themes.
- Continuous interactive growth graph with 1W / 1M / 6M / 1Y controls.
- Daily journal check-in and lightweight activity categorisation.
- Browser-persisted journal entries that append to the same graph.
- Goals with editable progress, analytics view, milestones/stats, and optional Growth Garden.
- Express API with health check, journal analysis endpoint, CORS, request-size validation and rate limiting.

## Current prototype boundaries

The graph begins with clearly illustrative starter data so the dashboard is not empty. New entries are stored in this browser's localStorage. The current demo analyser uses transparent keyword rules; it is not yet Gemini-powered. Authentication, MongoDB persistence, full historical score recalculation, and the Python analytics service are planned next steps and are not represented as complete. Do not use this prototype for sensitive journal content.

## Environment

Copy `server/.env.example` to `server/.env` if you want to connect MongoDB. Never put private API keys in the React client. The app runs in demo mode without MongoDB credentials.
