# Caffe ☕

A hybrid coffee-shop recommender with a trust/transparency layer. Caffe gives you ranked, *explained* recommendations for coffee shops near you — and works from your very first session, before it has any history to learn from, by solving the recommender cold-start ("quickstart") problem.

Cross-platform (iOS + Android) from a single React Native + Expo codebase, with a Node/Express + PostgreSQL backend.

## What makes it different

- **Quickstart cold-start:** a brand-new user is ranked by their onboarding preferences (content-based matching) blended with a Bayesian-adjusted quality prior and distance decay. As you interact, collaborative filtering fades in. The weight on collaborative signal scales with how much the app knows about you.
- **Transparency layer:** every recommendation shows *why* it was surfaced and how confident the system is — not a black box.
- **Location-aware:** ranking centers on your live device location, within a configurable radius (default 15 miles).

## Tech stack

| Layer     | Choice |
|-----------|--------|
| Mobile    | React Native + Expo (managed), TypeScript |
| Backend   | Node.js + Express, TypeScript |
| Database  | PostgreSQL |
| Auth      | JWT (access + refresh), argon2 password hashing |
| Location  | expo-location (foreground only) |

## Repository layout

```
caffe/
├── AGENTS.md      # full build spec — the source of truth
├── RUNBOOK.md     # how to build it phase by phase
├── CLAUDE.md      # auto-loaded pointer for Claude Code
├── mobile/        # Expo app (iOS + Android)
└── server/        # Express API + recommender + PostgreSQL
```

## Getting started

> Full setup and prerequisites are in `RUNBOOK.md` §0.

```bash
# Backend
cd server
cp .env.example .env        # then fill in DB connection + Google Places key
npm install
npm run migrate && npm run seed
npm run dev

# Mobile (separate terminal)
cd mobile
npx expo install expo-location expo-secure-store
npx expo start              # press i for iOS, a for Android
```

## Security

Security requirements are treated as build gates, not polish — see `AGENTS.md` §8. Secrets live only in `.env` (gitignored); the Google Places key is proxied server-side and never ships in the mobile bundle; user coordinates are treated as sensitive PII.

## Status

Prototype → code, in progress. Built with the help of Claude Fable 5 following `AGENTS.md`.
