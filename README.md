# Grievo

Voice-first grievance preparation assistant for India's gig and unorganised workers. A worker speaks (Wispr Flow dictation) or types an account in Tamil, Hindi, English or mixed. Grievo separates issues, asks for missing facts, confirms numbers, builds an evidence checklist, suggests routes from `pathways.json`, and produces a draft the worker corrects by voice and saves as PDF. It gives no legal advice and submits nothing.

## Run
```
docker compose up --build
```
Open http://localhost:3000. No keys needed: without `LLM_API_KEY` it runs in demo mode (keyword engine, both demo accounts work). To use an LLM, copy `.env.example` to `.env`, add a key, and run again.

Without Docker: `npm install && npm start`.

## Notes
- Wispr Flow is a dictation tool, not an API. Grievo just provides focused text fields it can type into.
- Route data in `pathways.json` is marked "pending - verify before use". Verify each source before real use.
- Export uses the browser's Save as PDF (print) dialog.
