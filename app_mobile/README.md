# projectIII Mobile (Android)

Minimal Android app (Kotlin + Jetpack Compose) for:
- Login/Register via HTTP API through ngrok
- After auth: main screen with 4-tab bottom navigation (Home/Auto/Camera/Profile) (placeholders)

## Backend prerequisite
Start backend (from repo root):
- `cd backend`
- `npm run start`

Backend will listen locally:
- HTTP: `http://localhost:5000`

Expose it with ngrok:
- Recommended: `ngrok http 5000`
- Then copy the HTTPS URL (e.g. `https://xxxx.ngrok-free.dev`) into `ServerConfig.BASE_URL`.

## Android Studio
Open folder: `app_mobile/`

### Configure ngrok URL
Set `ServerConfig.BASE_URL` in `app/src/main/java/com/projectIII/mobile/ServerConfig.kt`.

### API
HTTP endpoints (POST JSON):
- `/api/auth/register`
- `/api/auth/login`

Response:
- OK: `{ "ok": true, "user": { "id": "...", "email": "..." } }`
- Error: `{ "ok": false, "error": "..." }`
