# RailMate — AI-Powered Indian Railway Travel Assistant

RailMate is a microservices-based Indian Railways travel assistant built with Node.js (ES Modules + `node:sqlite`), Express, React 18, Vite 6, and Tailwind CSS 3.

> **Transparency Notice:** RailMate clearly labels every response by source (`Live API Data`, `Offline Cached`, `Curated Dataset`, `Heuristic Estimate`, `Safe Test Mode`, or `Fallback`). It never fabricates real bank payments, official IRCTC reservations, CRIS PNR confirmations, or live emergency dispatches.

---

## Key Features

### Core Railway Experience
- **Live Train Tracker** — Searches across 2,850+ trains, shows station-by-station schedules with stop filtering, optional 30-second auto-refresh, save-journey support, and explicit live vs fallback data badges.
- **PNR Status Checker** — Queries ConfirmTkt endpoints with sample-preview disclosure for demo PNRs, dynamic PNR barcode rendering, recent lookup history, and offline caching.
- **Train Search & Booking Workflow (Safe Test Mode)** — Search across 9,000+ lazily loaded Indian Railway stations, compare classes/fares, validate passenger forms, simulate UPI checkout with session expiry, and download a clearly marked test receipt.
- **Waiting-List Confirmation Estimator** — Transparent rule-based heuristic exposing the exact formula, class/quota multipliers, and assumptions.
- **Seat Food Ordering (Curated Demo Menu)** — Browse station menus, apply demo coupon `RAILMATE50`, save test orders to SQLite, view recent orders, and receive real `404` responses for unknown order IDs.
- **Station Information & Amenities** — Explore zones, coordinates, standard facilities, featured stopping trains, and curated (or live Google Places) station lounges and services.
- **Destinations & Travel Checklists** — Curated rail destinations, nearby attractions, and offline-persisted bucket-list notes.

### Safety, AI, Offline & Personalization
- **Emergency Assistance Hub** — Official Indian Railways and national emergency numbers (`139`, `112`, `182`, `1091`, `108`, `1930`) with one-tap call/copy and direct disclaimer that RailMate does not automatically dispatch authorities.
- **Journey Sharing** — Creates shareable references and WhatsApp links with simulated telemetry clearly disclosed.
- **AI Voice & Chat Assistant** — Supports 7 Indic/English languages (`hi-IN`, `en-IN`, `ta-IN`, `te-IN`, `bn-IN`, `mr-IN`, `gu-IN`). Uses OpenAI/Gemini/Sarvam when API keys are set, otherwise transparently reports its local Direct Route Engine.
- **User Dashboard & Auth** — Salted `scrypt` password hashing, HMAC-SHA256 signed tokens, single-use OTP verification (no hardcoded bypass), profile name editing, saved co-passenger CRUD, saved journeys, offline test passes, and booking cancellation.
- **Offline PWA & Notifications** — IndexedDB v2 cache (`pnr_cache`, `tickets_cache`, `schedules_cache`, `checklist_cache`, `saved_journeys`, `notifications_cache`), web app manifest, service worker shell caching, and local Alerts & Reminders drawer.
- **Dark & Light Glassmorphism UI** — Responsive layout, reduced-motion support, keyboard `ESC` + backdrop dismissal, ARIA dialogs, skip-to-content link, toast notifications, skeletons, and error boundary.

---

## Microservices Architecture

| Service | Default Port | Storage | Key Endpoints |
| --- | --- | --- | --- |
| API Gateway | `5050` | In-memory | `/api/*` proxy, `/api/health` |
| Auth Service | `5001` | `auth.sqlite` | `/register`, `/login`, `/send-otp`, `/verify-otp`, `/me`, `/profile/:id`, `/passengers` |
| Railway Service | `5002` | `railway.sqlite` + JSON | `/stations`, `/stations/:code`, `/trains`, `/search-trains`, `/live-status/:num`, `/pnr/:pnr` |
| Booking Service | `5003` | `booking.sqlite` | `/predict-probability`, `/create-booking`, `/upi/verify-payment`, `/cancel/:id`, `/user-bookings/:userId` |
| Food Service | `5004` | `food.sqlite` | `/restaurants`, `/restaurant/:id`, `/order`, `/order/:orderId`, `/orders` |
| Destination Service | `5005` | Static + optional API | `/featured-destinations`, `/nearby-places`, `/places-to-visit`, `/google-places-search` |
| Journey Service | `5006` | In-memory | `/share-journey`, `/live/:token`, `/sos`, `/emergency-contacts` |
| Voice AI Service | `5007` | Optional LLM APIs | `/supported-languages`, `/process-query`, `/chat-assistant`, `/sarvam-stt` |

Shared backend utilities live in `services/shared/` (`config.js`, `logger.js`, `errors.js`, `response.js`, `validate.js`, `rateLimit.js`, `security.js`, `auth.js`). See [architecture.md](architecture.md) for the full diagram.

---

## Quick Start

### Prerequisites
- **Node.js** 22+ (uses built-in `node:sqlite` and `node:test`)
- **npm** 9+

### 1. Install Dependencies
```bash
npm install
npm --prefix client install
```

### 2. Configure Environment (Optional)
```bash
cp .env.example .env
```
Edit `.env` to set `RAILMATE_AUTH_SECRET`, `ALLOWED_ORIGINS`, or optional keys (`OPENAI_API_KEY`, `GEMINI_API_KEY`, `SARVAM_API_KEY`, `GOOGLE_PLACES_API_KEY`). **Never commit `.env`.**

### 3. Run Locally
```bash
# Terminal 1: Start all 7 microservices + API Gateway (with readiness check)
npm start

# Terminal 2: Start Vite frontend (http://localhost:3000)
npm run dev:client
```

### 4. Verify & Build
```bash
# Backend unit & API integration tests
npm test

# Client utility tests
npm --prefix client test

# Production client build
npm run build:client
```

---

## Security & Privacy Highlights
- Passwords hashed with salted `crypto.scryptSync` (legacy SHA-256 hashes auto-upgrade on login).
- Signed HMAC-SHA256 bearer tokens with expiration and timing-safe verification.
- OTPs stored hashed with attempt lockouts and single-use deletion; `devOtp` disabled when `NODE_ENV=production`.
- Protected `/me`, `/profile/:id`, and `/passengers` routes verify token ownership.
- API Gateway adds sliding-window rate limiting, `X-Request-Id` propagation, security headers (`X-Content-Type-Options`, `X-Frame-Options`, `Referrer-Policy`), CORS allow-list, payload limits, and upstream timeouts.

---

## Documentation
- [architecture.md](architecture.md) — Microservices diagram & shared modules
- [docs/AUDIT.md](docs/AUDIT.md) — Initial repository audit & findings
- [docs/ROADMAP.md](docs/ROADMAP.md) — 40-commit transformation plan
- [docs/DATA_PIPELINE.md](docs/DATA_PIPELINE.md) — Canonical datasets & bundle size optimization
- [docs/TRANSFORMATION_SUMMARY.md](docs/TRANSFORMATION_SUMMARY.md) — Verified summary of changes

---

## License
MIT License.
