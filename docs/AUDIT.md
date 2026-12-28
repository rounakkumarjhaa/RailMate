# RailMate — Comprehensive Repository Audit

**Audit Date:** 2026-12-29  
**Repository:** `https://github.com/rounakkumarjhaa/RailMate`  
**Branch:** `main`  
**Verified Starting Commit:** `6b00b69`  
**Verified Starting Commit Count:** `9` (note: differs from the requested estimate of 111; 40 meaningful commits bring this repository to **49 commits**)

---

## 1. Architecture Overview

RailMate is a Node.js ES modules microservices application paired with a React 18 + Vite 6 + Tailwind CSS 3 client:

| Service | Port | Storage | Responsibility |
| --- | --- | --- | --- |
| API Gateway | `5050` | In-memory | Reverse proxy under `/api/*` and aggregated `/api/health` |
| Auth Service | `5001` | `auth.sqlite` | User registration, login, OTP, profile, saved passengers |
| Railway Service | `5002` | `railway.sqlite` + JSON | Station/train search, live train status, PNR status |
| Booking Service | `5003` | `booking.sqlite` | WL confirmation predictor, bookings, UPI test checkout |
| Food Service | `5004` | `food.sqlite` | Station restaurants, menu, in-seat orders |
| Destination Service | `5005` | Static JS + optional Google Places | Curated destinations, nearby places, station amenities |
| Journey Service | `5006` | In-memory | Journey sharing links, telemetry, emergency SOS |
| Voice AI Service | `5007` | Optional OpenAI/Gemini/Sarvam | Indic NLP intent resolution and route Q&A |
| Client | `3000` | IndexedDB / localStorage | React SPA with offline caching and audio engine |

---

## 2. Critical Findings

### Security & Authentication
- **Weak password hashing:** `auth-service` used unsalted SHA-256 instead of salted `scrypt`.
- **Unsigned tokens:** Returned `token_${userId}_${Date.now()}` with no signature, verification, or expiry.
- **Password bypass:** `POST /login` skipped password checking when `password` was omitted.
- **Hardcoded OTP bypass:** `POST /verify-otp` accepted `123456` for any phone number and exposed `devOtp` unconditionally.
- **Missing authorization:** `GET /profile/:id`, `POST /passengers`, and `GET /user-bookings/:userId` had no auth checks.
- **Missing hardening:** No rate limiting, security headers, request size caps, structured error middleware, or `.env.example`.

### Data Honesty & Transparency
- `railway-service` synthesized fallback running data labeled as `"Official IR GPS Live Telemetry"`.
- `booking-service` used a static decorative SVG QR graphic and labeled simulated test payments as bank-verified tickets.
- `booking-service` probability predictor presented heuristic formulas as `"90-day historical trends"`.
- `food-service` returned a fabricated `"OUT_FOR_DELIVERY_AT_PLATFORM"` object for unknown order IDs instead of HTTP `404`.
- `destination-service` labeled mock station amenities as Google Places API responses without disclosing curated mode.
- `MicroservicesStatusModal` treated missing service status as `UP` and hardcoded `3 ms` latency.
- `PnrStatusChecker` displayed a hardcoded barcode string (`2849102941`) for every PNR.

### Bugs & Dead Code
- Unused `ws` dependency in root `package.json`.
- Unused duplicate `trains.json` copies (932 KB each) in `client/src/data/` and `client/public/`.
- Static `import stations.json` in `stationService.js` inflated the main JS bundle to **1.44 MB**.
- `VoiceAssistantModal`: Quick-command click in `CHAT_CONSOLE` read stale React state; `ESC` key hint had no listener.
- `UpiPaymentModal`: Did not disable checkout when countdown timer reached `00:00`.
- `AuthModal`: Unused `newPass*` state variables with no UI to add/remove saved passengers.
- `FoodOrderingSystem` and `TicketBookingPortal`: Used blocking `alert()` dialogs and hardcoded sample context.

### Testing & CI/CD
- Only manual live-server scripts (`test-e2e.js`, `test-services.js`, etc.) existed.
- No unit tests, no frontend component tests, and no GitHub Actions CI workflow.
