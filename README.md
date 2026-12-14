# LearnForge — AI-Powered Notes-to-Audio Learning System (Frontend)

Frontend only. All data comes from `src/mock/data.js` through the mock API layer in
`src/api/learnforge.js`. No backend, AI, OCR, TTS or database is implemented yet.

## Run

```bash
npm install
npm run dev
```

Open http://localhost:5173

## Sign in

Any valid-looking email and a password of 6+ characters works (validation is client-side only).

## Connecting a backend later

Only `src/api/learnforge.js` needs to change. Replace each mocked function body with a real
`fetch()` call. Components never import mock data directly.
