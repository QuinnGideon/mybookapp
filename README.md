# TasteShelf — Personalized Book & Audiobook Taste Graph (PWA)

A multi-user Progressive Web App that turns your favorite movies, TV shows, and books into personalized book and audiobook picks—complete with a **Play It Safe ↔ Surprise Me** discovery dial, cross-media taste connections, Libby CSV/JSON import, and automatic Neon Postgres sync across devices.

## Features
- **Listening Deck:** Tactile Exploit ↔ Explore fader, Listening Gear filters (*Relentless Pace*, *Psychological / Social*, *Small Cast*), and a **Standalone / Book 1** guardrail.
- **Signal-Chain Attribution:** Select any recommended audiobook to illuminate the exact movies, shows, anime, and 5★ listens pulling it into your queue, complete with proportional Liner-Notes DNA strips.
- **Interactive Taste Graph:** Cross-media node map, live Taste DNA bars, and an Influence Signal Mixer to re-weight any anchor in real time.
- **Library & Reviews:** Separate Leisure Audio and Work / Kindle shelves, status tracking (*Listening*, *Queued*, *Unread Rec*, *Finished*, *Passed*), and inline ratings/margin notes.
- **Optional Gemini AI:** Add a Gemini API key in Settings (stored only in your browser) to discover 4 fresh picks at your current Exploit/Explore dial setting or paste future chats to auto-import books & influences.
- **PWA Ready:** Installable on iOS & Android home screens with offline caching and JSON backup export/import.

## Run Locally
```bash
npm install
npm run dev
```

## Build for Production
```bash
npm run build
npm run preview
```
