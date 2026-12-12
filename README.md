# CRM — Lead Management System

A beginner-friendly Customer Relationship Management (CRM) web application for managing B2B and B2C leads, product groups, and safe single-owner lead fetching.

## Project Structure

- `frontend/` — React + TypeScript + Vite + Tailwind CSS
- `backend/` — Node.js + Express + TypeScript + Prisma + PostgreSQL

## Getting Started (Phase 1)

### Backend
```bash
cd backend
cp .env.example .env
npm install
npm run dev
```
Health check: `http://localhost:5000/api/health`

### Database configuration

The backend uses one backend-only `DATABASE_URL` for Prisma runtime queries and PostgreSQL-backed sessions. For Neon, set it to the pooled connection string; never put database credentials in frontend variables or commit them. The migration command derives Neon's direct hostname from that pooled URL in memory for Prisma migrations, so no separate direct or local source URL needs to be stored.

Apply checked-in migrations with `npm run prisma:migrate:deploy` only after the migration history has been reconciled with the existing database. The checked-in migrations must be sufficient to create a fresh database before deploying to a new Neon project. Do not use a database reset command against an existing database.

There are no checked-in default users or sample leads. The one-time `npm run seed` command now provisions an administrator only when `BOOTSTRAP_ADMIN_NAME`, `BOOTSTRAP_ADMIN_EMAIL`, `BOOTSTRAP_ADMIN_PASSWORD` (12 or more characters), and `BOOTSTRAP_ADMIN_CONFIRM=YES` are explicitly supplied. It refuses to modify an existing administrator. Supply these values through a temporary local environment or deployment secret store, and remove them after bootstrap.

### Frontend
```bash
cd frontend
cp .env.example .env
npm install
npm run dev
```
App URL: `http://localhost:5173`
