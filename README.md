# SMARTCARE — AI-Powered Smart Hospital Management System

**SMARTCARE** is a full-stack hospital management platform that connects patients, doctors, nurses, lab technicians, blood donors and administrators through one centralized system — enabling online appointments, AI-based waiting-time prediction, video consultations, lab test booking with WhatsApp report delivery, pharmacy orders, nurse services, blood donation and emergency reporting.

Built with **React + Tailwind CSS**, **Node.js + Express**, **PostgreSQL**, **JWT authentication** and optional **OpenAI** and **WhatsApp Cloud API** integrations.

---

## Table of Contents

- [Project Overview](#project-overview)
- [Key Features](#key-features)
- [User Roles](#user-roles)
- [Tech Stack](#tech-stack)
- [Architecture](#architecture)
- [Quick Start](#quick-start)
- [Demo Accounts](#demo-accounts)
- [Using Your Own PostgreSQL](#using-your-own-postgresql)
- [Environment Variables](#environment-variables)
- [API Overview](#api-overview)
- [Database Schema](#database-schema)
- [Security](#security)
- [Project Structure](#project-structure)
- [Testing](#testing)
- [Limitations & Production Notes](#limitations--production-notes)

---

## Project Overview

SMARTCARE digitizes and connects every stakeholder in a hospital — patients, doctors, nurses, laboratory technicians, blood donors and administrators — through one platform.

It simplifies hospital services, reduces patient waiting time, improves accessibility for differently-abled people, digitizes medical records, simplifies blood donation, provides online consultations and improves hospital operations using AI and automation.

SMARTCARE simplifies hospital operations and improves patient experience by:

- **Digitizing healthcare workflows** — appointments, consultations, lab tests, prescriptions, pharmacy orders, nurse visits and blood donation in one place
- **Reducing waiting times** — an AI-based queue prediction engine estimates wait times from historical consultation data and live queue state
- **Improving accessibility** — wheelchair booking workflow, video consultations for remote/disabled patients, and a multilingual AI assistant (English, Hindi, Kannada, Telugu)
- **Securing sensitive data** — JWT authentication, bcrypt hashing, role-based access control, audit logging, consent management and tokenized, time-limited report links
- **Automating communication** — WhatsApp notifications for appointment confirmations, sample collection updates and lab report delivery

## Key Features

| Module | What it does |
|---|---|
| 👨‍⚕️ Appointments | Doctor directory, availability-based slot booking, double-booking prevention (DB constraint), cancel/reschedule, hospital & video visits |
| ⏱️ AI Wait-Time Prediction | Moving-average ML model over historical consult durations + live queue status per doctor |
| ♿ Wheelchair Booking | Fleet WC-001–WC-012, advance reservation during booking, staff approval & assignment, mobility notes |
| 🎥 Telemedicine | WebRTC video rooms, consultation notes, digital prescriptions, medical history access |
| 💊 Pharmacy | Medicine catalog, stock & expiry tracking, cart orders, prescription-required enforcement, low-stock alerts |
| 💉 Nurse Services | Injection/vaccination/IV-drip bookings, hospital & home visits, prescription URL, accept/reject workflow |
| 🩸 Blood Donation | Donor profiles, eligibility verification, 84-day interval rule, blood-bank inventory, urgent requests, reward points & digital certificates |
| 🚨 Emergency Reporting | Separate public accident-report module with staff review workflow (does not dispatch ambulances) |
| 🧪 Lab Workflow | Test booking → sample collection (tracking ID) → results entry → PDF report → verification → publish → WhatsApp secure link → online doctor consult |
| 🤖 AI Assistant | Floating chat widget + full page, department suggestions, symptom guidance, emergency redirection, EN/HI/KN/TE |
| 🔐 Auth & Security | JWT + bcrypt, 6 role-based dashboards, forgot/reset password, audit logs, rate limiting |
| 📊 Admin Analytics | Hospital-wide stats, charts (Recharts), user management, revenue & inventory overview |
| 🎨 UI/UX | Fully responsive (mobile/tablet/desktop), floating-label forms, premium healthcare theme |

## User Roles

| Role | Dashboard capabilities |
|---|---|
| **Patient** | Book appointments & lab tests, video consults, pharmacy orders, nurse bookings, wheelchair requests, prescriptions, reports, donation history |
| **Doctor** | Daily schedule, availability management, queue monitoring, consultation notes, digital prescriptions, lab report review |
| **Nurse** | Assigned bookings, accept/reject, availability, service status updates |
| **Lab Technician** | Today's bookings, sample collection & tracking, results entry, PDF generation, report verification & publishing |
| **Blood Donor** | Donation records, eligibility, nearby centres, blood requests, rewards & certificates |
| **Administrator** | All analytics, user management, inventory (medicines, blood bank, wheelchairs), accident reports, WhatsApp stats |

## Tech Stack

| Layer | Technology |
|---|---|
| Frontend | React 18, Vite, Tailwind CSS, React Router v6, Recharts |
| Backend | Node.js (ESM), Express.js, REST APIs |
| Database | PostgreSQL 16/17 — embedded Postgres for zero-install dev, or any external PG via `DATABASE_URL` |
| Auth | JWT (`jsonwebtoken`) + bcrypt (`bcryptjs`), role-based access control middleware |
| AI | OpenAI API (optional) + built-in multilingual rule-based assistant fallback |
| ML | Waiting-time prediction service (moving average over historical consultation durations) |
| Notifications | WhatsApp Business Cloud API (simulated mode without credentials) |
| Reports | PDFKit-generated lab report PDFs served via secure tokenized links |
| Video | WebRTC 1:1 mesh (browser-native) |
| Security | Helmet, CORS, express-rate-limit, input validation, audit logging |

## Architecture

```
React SPA (Vite + Tailwind)  ──REST/JSON──▶  Express API  ──▶  PostgreSQL
       :5173                        :5000              :55432 (embedded dev)
```

- **`server/`** — Express REST API with 15 route modules, middleware (JWT auth, RBAC, validation, audit logging, rate limiting), and services (waiting-time predictor, WhatsApp client, PDFKit reports, AI assistant)
- **`client/`** — React SPA with public pages, feature pages, 6 role dashboards, secure report viewer and video room; reusable UI components and pure-CSS floating-label form fields
- **`server/schema.sql`** — normalized 32-table schema with primary keys, foreign keys, constraints, defaults and indexes

## Quick Start

### Prerequisites

- Node.js 18+ (developed on Node 24)
- No PostgreSQL install needed — the dev runner uses embedded Postgres

```bash
# 1. Backend — starts embedded PostgreSQL automatically (no install needed)
cd server
npm install
npm run dev          # API on http://localhost:5000 + embedded Postgres on :55432

# 2. Frontend (new terminal)
cd client
npm install
npm run dev          # App on http://localhost:5173
```

Open **http://localhost:5173**

> The backend `npm run dev` uses `node --watch` — it restarts automatically on file changes and reuses an already-running embedded Postgres instance.

## Demo Accounts

| Role | Email | Password |
|---|---|---|
| Patient | patient@smartcare.com | Patient@123 |
| Doctor | dr.patel@smartcare.com | Doc@123 |
| Nurse | nurse.meera@smartcare.com | Nurse@123 |
| Lab Tech | lab.tech@smartcare.com | Lab@123 |
| Admin | admin@smartcare.com | Admin@123 |
| Blood Donor | donor@smartcare.com | Donor@123 |

> Passwords are case-sensitive. Use the **Forgot password?** link on the login page to test the reset flow — in dev mode the reset link is displayed on-screen (and logged to the server console) since no email service is configured.

## Using Your Own PostgreSQL

```bash
# server/.env
DATABASE_URL=postgresql://user:pass@localhost:5432/smartcare
PGSSL=false   # set "true" for hosted DBs (Supabase/Neon)

cd server
npm run db:init    # create schema (32 tables)
npm run db:seed    # load demo data
npm start          # production mode
```

## Environment Variables

Copy `server/.env.example` to `server/.env`. Key optional integrations:

| Variable | Purpose |
|---|---|
| `OPENAI_API_KEY` / `OPENAI_MODEL` | Enables GPT-powered assistant (falls back to built-in multilingual assistant) |
| `WHATSAPP_TOKEN` / `WHATSAPP_PHONE_ID` / `WHATSAPP_API_VERSION` | Enables real WhatsApp Cloud API delivery (otherwise simulated; delivery status still tracked) |
| `JWT_SECRET` / `JWT_EXPIRES_IN` | Auth token signing & expiry |
| `DATABASE_URL` / `PGSSL` | External PostgreSQL connection |
| `CLIENT_URL` | Frontend origin for CORS and report links |
| `PORT` | API port (default 5000) |

## API Overview

Base: `/api` — modular route files in `server/src/routes/`:

`auth` · `doctors` · `appointments` · `queue` · `wheelchair` · `consults` · `prescriptions` · `pharmacy` · `nurse` · `blood` · `accidents` · `lab` · `assistant` · `admin` · `notifications`

**Public endpoints** (no auth):

```
GET  /api/health
GET  /api/doctors
GET  /api/lab/tests
GET  /api/pharmacy/medicines
GET  /api/nurse/nurses
GET  /api/blood/inventory
POST /api/public/accidents
GET  /api/public/reports/:token        # secure lab report viewer
GET  /api/public/accidents/contacts    # emergency contact info
POST /api/auth/register | /login | /forgot-password | /reset-password
```

## Database Schema

32 normalized tables in `server/schema.sql`, including:

- **Core**: `users`, `patients`, `doctors`, `nurses`, `lab_technicians`
- **Appointments**: `appointments`, `doctor_availability`, `waiting_queue`
- **Accessibility**: `wheelchair_bookings`, `video_consultations`
- **Pharmacy**: `medicines`, `medicine_orders`, `medicine_order_items`
- **Nursing**: `nurse_bookings`
- **Blood**: `blood_donors`, `blood_donations`, `blood_inventory`, `blood_requests`, `donation_rewards`
- **Emergency**: `accident_reports`
- **Laboratory**: `lab_tests`, `lab_test_bookings`, `lab_booking_tests`, `lab_samples`, `lab_results`, `lab_reports`, `lab_report_approvals`
- **System**: `whatsapp_notifications`, `prescriptions`, `medical_records`, `notifications`, `audit_logs`

All tables use UUID primary keys, foreign-key constraints, `created_at`/`updated_at` timestamps and performance indexes. A `doctor_directory` view powers the public doctor listing.

## Security

- JWT authentication with configurable expiry; bcrypt password hashing
- Role-based access control on every protected endpoint
- Rate limiting (auth endpoints stricter), Helmet security headers, CORS restricted to `CLIENT_URL`
- Input validation and parameterized queries throughout (no SQL injection)
- Password reset via signed, purpose-scoped, 1-hour tokens
- Patient consent flags for sharing lab reports with doctors
- Lab reports served only via time-limited tokenized links — never public URLs
- `audit_logs` table records sensitive actions
- Secrets via environment variables only — `.env` is git-ignored

## Project Structure

```
smartcare/
├── server/
│   ├── schema.sql              # 32-table PostgreSQL schema
│   ├── scripts/
│   │   ├── dev.js              # embedded-Postgres dev runner (--watch)
│   │   ├── initDb.js           # schema initializer
│   │   └── seed.js             # idempotent demo-data seeder
│   └── src/
│       ├── routes/             # 15 REST API modules
│       ├── services/           # waiting-time ML, WhatsApp, PDF, AI assistant, notify
│       ├── middleware/         # JWT auth, RBAC, audit, error handling, helpers
│       └── index.js            # Express app entry
└── client/
    └── src/
        ├── pages/              # landing, auth, feature pages, 6 dashboards, report viewer, video room
        ├── components/         # layout, AI chat widget, UI primitives
        ├── context/            # AuthContext
        └── index.css           # Tailwind + floating-label component styles
```

## Testing

```bash
# API smoke tests (examples)
curl http://localhost:5000/api/health
curl http://localhost:5000/api/doctors
curl -X POST http://localhost:5000/api/auth/login \
  -H "Content-Type: application/json" \
  -d '{"email":"patient@smartcare.com","password":"Patient@123"}'
```

Verified end-to-end flows: appointment booking (incl. 409 double-booking rejection), queue check-in → wait estimate → call-next, full lab pipeline (booking → sample → results → PDF → approve → publish → WhatsApp → secure link → consult), accident reporting, admin analytics, and auth (register/login/forgot/reset password).

## Limitations & Production Notes

- **Video calls** use WebRTC 1:1 mesh without a signalling server — fine for demos; use LiveKit/Janus for production scale
- **WhatsApp** runs in simulated mode until `WHATSAPP_TOKEN`/`WHATSAPP_PHONE_ID` are configured; message status is still tracked in `whatsapp_notifications`
- **AI assistant** uses a built-in multilingual rule-based engine until `OPENAI_API_KEY` is set
- **Password reset links** are shown on-screen in dev mode; wire to email/WhatsApp for production
- Sample data is clearly separated demo data — not real patient records
- Lab report PDFs are stored under `server/uploads/reports/`; patient access is via time-limited tokenized links
- For production: use external PostgreSQL via `DATABASE_URL`, set strong `JWT_SECRET`, enable `PGSSL` for hosted DBs, and serve the client build behind HTTPS
