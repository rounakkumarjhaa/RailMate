# RailMate: Microservices Architecture Blueprint

```
                        ┌──────────────────────────────────────────────┐
                        │           RailMate Web & PWA Client          │
                        │   React 18 • Vite 6 • Tailwind CSS • PWA SW  │
                        │   Port: 3000 | IndexedDB Offline Cache       │
                        └──────────────────────┬───────────────────────┘
                                               │
                                   HTTP Proxy /api/*
                                               │
                                               ▼
                        ┌──────────────────────────────────────────────┐
                        │             RailMate API Gateway             │
                        │   Port: 5050 | Express Reverse Proxy         │
                        │   - Rate Limiting & Security Headers         │
                        │   - Request ID Propagation & JSON Logging    │
                        │   - Upstream Timeouts & Health Aggregation   │
                        └──┬──────┬──────┬──────┬──────┬──────┬────┬───┘
                           │      │      │      │      │      │    │
    ┌──────────────────────┘      │      │      │      │      │    └───────────────────────┐
    ▼                             ▼      ▼      ▼      ▼      ▼                            ▼
┌────────────────┐  ┌──────────────┐ ┌───────────┐ ┌────────┐ ┌──────────┐ ┌──────────────┐ ┌──────────────┐
│ Auth Service   │  │ Railway Svc  │ │ Booking   │ │ Food   │ │ Dest.    │ │ Journey Svc  │ │ Voice AI Svc │
│ Port 5001      │  │ Port 5002    │ │ Port 5003 │ │ 5004   │ │ 5005     │ │ Port 5006    │ │ Port 5007    │
│ - scrypt KDF   │  │ - 9k+ Stns   │ │ - WL Calc │ │ - Menu │ │ - Places │ │ - Share Link │ │ - Intent NLU │
│ - HMAC Tokens  │  │ - Live/Demo  │ │ - Test UPI│ │ - 404s │ │ - Amen.  │ │ - SOS Info   │ │ - Optional   │
│ - OTP + CRUD   │  │   Labels     │ │ - Cancel  │ │ - Hist │ │ - Curated│ │ - Persistence│ │   LLM Keys   │
│ [auth.sqlite]  │  │[railway.db]  │ │[booking]  │ │[food]  │ │ [static] │ │ [saved JSON] │ │ [env-gated]  │
└────────────────┘  └──────────────┘ └───────────┘ └────────┘ └──────────┘ └──────────────┘ └──────────────┘
```

---

## Shared Backend Infrastructure (`services/shared/`)

| Module | Responsibility |
| --- | --- |
| `config.js` | Zero-dependency `.env` loader, CORS origin parser, centralized service port registry |
| `logger.js` | Structured JSON logger with configurable `LOG_LEVEL` and HTTP request logging middleware |
| `errors.js` | `AppError` class, JSON parse guard, standardized `404` and error-handling middleware |
| `response.js` | Consistent `sendSuccess`, `sendError`, and `buildHealthPayload` response helpers |
| `validate.js` | Pure validators for email, Indian mobile numbers, PNR, train numbers, station codes, ISO dates |
| `rateLimit.js` | Sliding-window in-memory rate limiter with standard `X-RateLimit-*` and `Retry-After` headers |
| `security.js` | `X-Request-Id`, security headers (`nosniff`, `DENY`, `Referrer-Policy`), CORS allow-list |
| `auth.js` | Salted `scrypt` password hashing, legacy SHA-256 auto-migration, HMAC-SHA256 signed tokens |

---

## Service Registry & Data Transparency

| Service | Port | Persistence | Live vs Demo / Fallback Policy |
| --- | --- | --- | --- |
| API Gateway | `5050` | In-memory | Real upstream health checks with latency; never fakes `UP` |
| Auth Service | `5001` | `auth.sqlite` | Real salted `scrypt` + signed tokens; `devOtp` disabled in production |
| Railway Service | `5002` | `railway.sqlite` + JSON | Marks every response with `isLiveData` and explicit `dataSource` |
| Booking Service | `5003` | `booking.sqlite` | Safe test-mode UPI checkout (`testMode: true`); transparent heuristic WL formula |
| Food Service | `5004` | `food.sqlite` | Real `404` for unknown order IDs; curated station partner menus |
| Destination Service | `5005` | Static + optional Google Places | Reports `curated` vs `google-places-live` source honestly |
| Journey Service | `5006` | In-memory + JSON persistence | Simulated telemetry explicitly labeled; real India emergency helplines (`139`, `112`, `182`) |
| Voice AI Service | `5007` | Optional OpenAI / Gemini / Sarvam | Reports exact engine used (`Direct Route Engine` when no API key is set) |

---

## Offline & PWA Strategy

1. **IndexedDB (`offlineStorage.js`)**: Stores PNR lookups, confirmed test e-tickets, train schedules, saved journeys, travel checklists, and notifications.
2. **Lazy Station Catalog**: Client fetches `/stations.json` on demand and caches it in memory instead of bundling 1 MB into the initial JS chunk.
3. **Service Worker (`public/sw.js`)**: Caches the app shell and static assets for offline resilience inside low-connectivity rail corridors.
