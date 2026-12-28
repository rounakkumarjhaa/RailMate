# RailMate Data Pipeline

To keep the client bundle small and avoid duplicate JSON assets in the repository:

| Asset | Canonical Location | Consumer |
| --- | --- | --- |
| Stations (9,000+) | `services/railway-service/stations.json` | Railway Service (`node:sqlite` seed + search API) |
| Stations (lazy client copy) | `client/public/stations.json` | Browser lazy `fetch('/stations.json')` in `stationService.js` |
| Trains catalog (2,850+) | `services/railway-service/trains.json` | Railway Service autocomplete and timetable API |

Removed redundant unused copies:
- `client/src/data/stations.json` (1.0 MB, previously bundled directly into the main JS chunk)
- `client/src/data/trains.json` (932 KB, unused)
- `client/public/trains.json` (932 KB, unused)

Main Vite JS bundle shrank from **1,436 kB** to **~203 kB** after switching `stationService.js` to lazy fetching and vendor chunk splitting.
