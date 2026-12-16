# PredictEdge — Smart Predictive Maintenance Platform

A modern, bilingual (English LTR / Arabic RTL), Dark & Light themed full-stack web application for industrial IoT & ESP32 predictive maintenance monitoring.

## Features
- **Brand Identity & Custom Logo:** Always-visible PredictEdge logo in the top header with instant image upload/replacement and reset support.
- **Dark & Light Mode:** Default dark industrial slate/navy theme (`#0B1120` / `#111827` with cyan `#06B6D4` accents) and soft light theme (`#F8FAFC` / `#FFFFFF`), synced across Header and Sidebar.
- **Bilingual (EN / AR):** Instant switching between English (LTR) and Arabic (RTL), dynamically flipping layout alignment, sidebar placement, and all UI labels.
- **Landing & Auth Page:** Animated ambient grid, interactive cursor spotlight glow, localized typewriter hero (`Welcome to PredictEdge` / `مرحباً بك في PredictEdge`), Sign Up with optional profile picture preview, and Log In with email or phone.
- **Factories Home Page:** Create, rename/edit, and delete factories with live machine health summaries.
- **Machines Monitoring Dashboard:** Link ESP32 machines with realistic telemetry, toggle live telemetry streaming, inline-rename machines, and inspect color-coordinated `Safe` / `Danger` badges for Temperature (°C), Vibration (mm/s), and Current (A).
- **Database-free Auth:** Express API with a single hardcoded demo account (`server/auth.js`) and stateless signed session tokens — no SQLite, no local `.db` file, works identically on localhost and Vercel.
- **Supabase Telemetry Backend:** Historical charts and live machine summaries are read directly from `public.machine_events` in Supabase (no local persistence).

## Running Locally
```bash
cd d:\PredictEdge
npm install
npm run dev
```
Then open `http://localhost:3000`.

### Demo Account
- **Email:** `demo@predictedge.io`
- **Password:** `Predict123!`
