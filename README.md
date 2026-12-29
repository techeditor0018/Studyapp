# StudyDesk — CBSE AI Study Companion

All-in-one study companion tailored for CBSE Classes 9–12 (with Class 12 PCM focus). Built with React 19, TypeScript, Tailwind CSS v4, Express, Firebase Auth & Cloud Firestore, and the Google Gemini Interactions API.

## Key Modules
1. **Home Dashboard** — Real study metrics, revision alerts, today’s priorities, and quick launch cards.
2. **AI Teacher & Multimodal Doubt Solver** — 7 modes (`Explain`, `Step-by-Step`, `Board Answer`, `Deep Dive`, `Hints Only`, `Practice Qs`, `Teach-Back`), image/PDF/audio/video uploads, camera capture, voice recording, and side-by-side multi-AI comparison.
3. **Study Studio** — Generate short/detailed notes, formula sheets, important questions, MCQ banks, flashcards, summaries, mind maps, mock exams, and export PDFs via `jsPDF`.
4. **CBSE Paper Hunter** — Live Google Search grounding targeting `cbseacademic.nic.in` and `cbse.gov.in`, SSRF-safe backend PDF verification (`%PDF-` signature), SHA-256 duplicate detection, dual Cloud/Device storage separation, failed-download retry history, and bulk ZIP export.
5. **Exam Intelligence & AI Board Examiner** — Analyze actual uploaded/downloaded PDFs (separating historical frequency from AI recommendations) and grade answers with estimated marks breakdowns.
6. **Smart Planner** — Subject exam dates, weekly grid, break suggestions, and automatic missed-task rescheduling respecting daily capacity.
7. **Focus Center** — Pomodoro, countdown, stopwatch, custom sessions, distraction-free fullscreen mode, floating mini-timer, and subject-wise Recharts analytics.
8. **Exam Simulator** — Timed CBSE mock exams with question map, review flags, and automatic Mistake Notebook logging.
9. **Personal Study Library** — Upload, search, filter, preview PDFs/images, delete, and export ZIP archives.
10. **Progress, Syllabus Scanner, Mistake Notebook & Concept Lab** — Real trend charts, PDF/image syllabus extraction, SM-2 spaced repetition, forgetting alerts, and interactive Physics/Maths labs.
11. **Settings & AI Provider Manager** — Default server-side Gemini integration plus optional encrypted external providers (OpenAI, Anthropic Claude, or OpenAI-compatible endpoints), Multi-AI task routing, fallback toggle, Smart Memory editor, and Dark/Light themes.

## Architecture & Security
- **Backend (`server.ts`, `server/`)**: Express + Vite middleware (dev) and static serving (production). All AI calls and PDF downloads run server-side behind Firebase ID token verification and rate limiting.
- **Database (`firestore.rules`, `firebase-blueprint.json`)**: Strict user-owned collections under `/users/{userId}/...` enforcing verified email ownership, schema bounds, immutable `ownerId`/`createdAt`, and server timestamp checks.
- **Secrets**: `GEMINI_API_KEY` stays strictly in server `process.env`. Optional user-added external keys are encrypted with AES-256-GCM in server memory and never written to Firestore or the browser bundle.

## Local Setup
1. Install dependencies:
   ```bash
   npm install
   ```
2. Copy `.env.example` to `.env` and fill in `GEMINI_API_KEY`.
3. Confirm `firebase-applet-config.json` points to your Firebase project with Google Sign-In and Firestore enabled.
4. Run unit tests:
   ```bash
   npm test
   ```
5. Start development server:
   ```bash
   npm run dev
   ```
6. Production build & start:
   ```bash
   npm run build
   npm start
   ```

## Android APK Packaging (Capacitor)
1. Deploy the Express backend (`npm run build && npm start`) to a public HTTPS host (e.g., Cloud Run) and set `ALLOWED_ORIGINS=https://localhost,capacitor://localhost`.
2. Build the Android app pointing at your deployed backend:
   ```bash
   VITE_API_BASE_URL=https://your-backend.example.com npm run build
   npm install --no-save @capacitor/core @capacitor/cli @capacitor/android
   npx cap add android
   npx cap sync android
   ```
3. Or push to GitHub `main` with secret `VITE_API_BASE_URL` configured to trigger `.github/workflows/android-apk.yml` and download the generated APK artifact.

## Current Environment Notes
- Uploaded and Paper Hunter PDFs are stored inside `STORAGE_DIR` (defaults to `./data/library/<uid>/`) on the backend filesystem. For multi-instance horizontal scaling in production, attach a persistent volume or swap storage helpers in `server/paperHunter.ts` to Google Cloud Storage / Firebase Storage.
- User-added external AI provider keys live encrypted in server memory and clear upon restart; set permanent provider keys via server environment variables when self-hosting.
