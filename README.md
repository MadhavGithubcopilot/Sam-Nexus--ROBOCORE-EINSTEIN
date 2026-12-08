# SAM NEXUS — ROBOCORE EINSTEIN

**MADE BY ROBOCORE EINSTEIN · FOUNDER MADHAV**

SAM NEXUS is a full-stack voice-first, multimodal AI assistant platform built with React, TypeScript, Tailwind CSS, Express, WebSockets, Firebase Authentication + Cloud Firestore, and the Google GenAI SDK (`@google/genai`).

---

## Core Features

1. **Voice-First Assistant & Live Audio Streaming**:
   - Real-time bidirectional voice streaming via WebSocket (`/ws/live`) backed by `gemini-4-live` (16 kHz PCM capture, 24 kHz PCM gapless playback, live transcripts, barge-in interruption).
   - Push-to-transcribe speech input (`gemini-3.5-transcribe`) and neural WAV speech synthesis (`gemini-3.8-flash-lite-tts`).
2. **Multimodal Understanding**:
   - Attach images (`PNG`, `JPEG`, `WEBP`), `PDF` documents, and text/code files directly in chat for analysis by `gemini-4-hydrogen`.
3. **Persistent User-Controlled Memory Vault**:
   - Create, edit, pause/enable, search, and delete persistent memories categorized as `preference`, `project`, `fact`, or `constraint`.
4. **AI Creator Studio**:
   - Synthesize specialist AI assistants from natural-language descriptions, customize their system prompts and voices, and store them per user in Firestore.
5. **Multi-Agent Orchestrator**:
   - Run multi-stage collaboration across 2–5 specialist agents: coordinator decomposition, parallel specialist execution, and executive synthesis.
6. **AI Application Builder**:
   - Generate multi-file software projects, browse source files, export bundles, and run **Explain**, **Test**, and **Debug** inspections with one-click file patching.
7. **Account & Data Isolation**:
   - Google Sign-In via Firebase Auth, server-side Firebase ID token verification on every `/api/*` and `/ws/live` endpoint, per-user rate limiting, and strict owner-only Firestore security rules (`firestore.rules`).

---

## Architecture

- `server.ts` — Express server + HTTP/WebSocket upgrade entry point + Vite dev middleware / production static serving on port `3000`.
- `server/aiClient.ts` — Server-only `@google/genai` clients (`ai`, `ttsAi`, `liveAi`) with exponential backoff retries and error mapping.
- `server/authMiddleware.ts` — Firebase Admin `verifyIdToken` middleware (`requireAuth`).
- `server/rateLimiters.ts` — Per-user / per-IP Express rate limiters.
- `server/routes/` — Modular API routers (`assistant.ts`, `studio.ts`, `orchestrator.ts`, `builder.ts`).
- `server/liveBridge.ts` — Authenticated WebSocket bridge to Gemini Live API.
- `src/` — Modular React SPA (`views/`, `components/`, `hooks/`, `lib/`, `shared/schemas.ts`).
- `firebase-blueprint.json` & `firestore.rules` — Schema blueprint and hardened Firestore security rules.

---

## Setup & Local Development

1. **Install dependencies**:
   ```bash
   npm install
   ```

2. **Configure environment variables**:
   Set `GEMINI_API_KEY` in your server environment (or Secrets panel in AI Studio). Never expose `GEMINI_API_KEY` to client-side code.

3. **Run in development** (Express + Vite + WebSocket server on port `3000`):
   ```bash
   npm run dev
   ```

4. **Typecheck, lint Firestore rules, and run tests**:
   ```bash
   npm run lint
   npx eslint firestore.rules
   npm test
   ```

5. **Production build & start**:
   ```bash
   npm run build
   npm start
   ```

---

## Honest Scope & Roadmap Notes

- **Implemented in this MVP**: Real-time bidirectional voice streaming, audio transcription, neural TTS, multimodal document/image reasoning, user-controlled persistent memory, custom specialist creation, multi-agent orchestration, multi-file code generation/debugging, per-user Firebase isolation, and API rate limiting.
- **External model dependencies**: Inference, speech synthesis, transcription, and live voice streaming run via server-side Gemini API endpoints.
- **Future stages**: Custom proprietary foundation model training, personalized voice-cloning fine-tuning, and sandboxed remote container execution for untrusted generated code require dedicated GPU training and isolated container infrastructure.
