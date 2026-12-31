# SMARTCARE — Free Deployment Guide

Deploy the entire app (frontend + backend + database) for **$0** using:

| Piece | Free service | Why |
|---|---|---|
| App (frontend + API, one service) | **Render** free web service | Hosts the React build AND the Express API on one URL — no CORS/config split needed |
| Database | **Neon** free PostgreSQL | Serverless Postgres, always-free tier (no expiry), works with `PGSSL=true` |

> Render free tier sleeps after ~15 min idle (cold start ~30–60 s on first visit) and has 750 free instance-hours/month — plenty for demos and projects.

---

## Step 1 — Push code to GitHub

```bash
cd smartcare
git init
git add .
git commit -m "SMARTCARE full-stack app"
git branch -M main
git remote add origin https://github.com/YOUR_USERNAME/smartcare.git
git push -u origin main
```

Make sure `.env` is **not** committed (it's already in `.gitignore`).

## Step 2 — Create a free Neon PostgreSQL database

1. Go to **https://neon.tech** → sign up (GitHub login works)
2. **Create a project** → name it `smartcare`, region closest to you
3. Copy the **connection string** — it looks like:
   ```
   postgresql://user:password@ep-xxx.ap-southeast-1.aws.neon.tech/smartcare?sslmode=require
   ```

## Step 3 — Deploy on Render (one click via blueprint)

This repo includes a `render.yaml` blueprint that configures everything automatically.

1. Go to **https://render.com** → sign up → **New → Blueprint**
2. Connect your GitHub repo (`smartcare`)
3. Render reads `render.yaml` and asks for the secrets:
   - `DATABASE_URL` → paste your **Neon connection string**
   - `CLIENT_URL` → leave for now, you'll set it after first deploy (or use `https://smartcare.onrender.com` pattern)
4. Click **Apply** — Render will:
   - Build the React app (`client/` → `dist/`)
   - Install server dependencies
   - Run `db:init` + `db:seed` (pre-deploy) to create the 32 tables and demo data
   - Start the Express server, which also serves the React app

First deploy takes ~5–10 minutes.

### Manual setup (if not using the blueprint)

**New → Web Service** → connect repo, then set:

| Setting | Value |
|---|---|
| Runtime | Node |
| Build Command | `cd client && npm install && npm run build && cd ../server && npm install --omit=dev` |
| Pre-Deploy Command | `cd server && npm run db:init && npm run db:seed` |
| Start Command | `cd server && node src/index.js` |
| Health Check Path | `/api/health` |

**Environment variables:**

| Key | Value |
|---|---|
| `DATABASE_URL` | Neon connection string |
| `PGSSL` | `true` (required for Neon's self-signed cert) |
| `JWT_SECRET` | any long random string |
| `CLIENT_URL` | `https://YOUR-SERVICE.onrender.com` (set after first deploy) |
| `NODE_ENV` | `production` |
| `PORT` | *(leave unset — Render provides it)* |

## Step 4 — Verify

- App: `https://YOUR-SERVICE.onrender.com`
- API health: `https://YOUR-SERVICE.onrender.com/api/health` → `{"status":"ok",...}`
- Login with a demo account, e.g. `patient@smartcare.com` / `Patient@123`

---

## How it works in production

- Vite builds `client/` → `client/dist/` (static files)
- Express serves `client/dist/` and falls back to `index.html` for client-side routes (`/login`, `/dashboard/patient`, …)
- `/api/*` and `/uploads/*` stay on the API — same origin, so **no CORS issues**
- `DATABASE_URL` + `PGSSL=true` connects to Neon; schema + seed run automatically on deploy

## Optional environment variables

Add these in Render → Environment if you want real integrations:

| Variable | Effect |
|---|---|
| `OPENAI_API_KEY`, `OPENAI_MODEL` | GPT-powered AI assistant (rule-based fallback otherwise) |
| `WHATSAPP_TOKEN`, `WHATSAPP_PHONE_ID`, `WHATSAPP_API_VERSION` | Real WhatsApp Cloud API delivery (simulated otherwise) |

## Free-tier alternatives

| Service | Notes |
|---|---|
| **Koyeb** | Free web service, similar setup; use same build/start commands |
| **Railway** | ~$5 trial credit, then paid — not truly free ongoing |
| **Vercel + Netlify + Neon** | Split deploy: frontend on Vercel/Netlify, API on Render/Koyeb — requires setting `VITE_API_URL` and enabling CORS; the single-service Render path above is simpler |
| **Supabase** | Free Postgres alternative to Neon — use its connection string with `PGSSL=true` |

## Troubleshooting

| Problem | Fix |
|---|---|
| Deploy fails at build | Check Render logs; ensure `client/package-lock.json` exists (`npm install` in `client/` locally once) |
| `relation does not exist` | Pre-deploy command didn't run — check logs, or run `cd server && DATABASE_URL=... npm run setup` manually |
| Login works but pages 404 | `CLIENT_URL` env var mismatch doesn't matter (same-origin); check that `client/dist` was built — look for `dist/index.html` in build logs |
| App sleeps | Render free tier idles — first visit after idle takes ~30–60 s |
| Report PDFs vanish after redeploy | `server/uploads/` is ephemeral on Render — fine for demo; use cloud storage (S3/Cloudinary) for production |
