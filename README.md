# TasteShelf — Personalized Book & Audiobook Taste Graph (PWA)

**TasteShelf** is a multi-user Progressive Web App (PWA) that turns your favorite movies, TV shows, anime, and books into a living, cross-media reading & listening list—synced across your phone and laptop.

Live app: **https://mybookapp-kappa.vercel.app**

---

## Key Features

### Discovery & Taste Engine
- **Play It Safe ↔ Surprise Me Dial:** Dynamically re-ranks your unread books from high-confidence comfort-zone hits (**Safe Bets**) to adjacent leaps (**A Little Different**) and bold genre stretches (**Surprise Me**).
- **Books, Audiobooks, or Both:** Choose your preferred format during setup (or switch anytime in **Account & Settings**). Labels and telemetry adapt automatically—showing narrators & listening lengths for audiobooks, page counts for print/Kindle, or both.
- **Style Filters & Series Guardrail:** Filter by *Fast-Paced*, *Twisty & Social*, or *Small Cast*, and toggle **Book 1 & Standalones Only** so you never accidentally pick up Book 3 of a series.
- **Real Book Covers & 30-Second Narrator Previews:** Automatically fetches high-res cover art and free audiobook narrator audio samples via `/api/media` (Apple iTunes Search API + Open Library fallback, cached at the Vercel edge) so you can **Play Sample** right on any card.

### My Taste & AI Companion
- **Your Taste in Plain English (Taste Mirror):** A crisp 2-sentence AI portrait reflecting the hidden through-line connecting your favorite movies, shows, and books—cached to your profile and refreshable as your taste evolves.
- **Interactive Cross-Media Taste Map:** Visualizes how your top movies, TV shows, anime, and books connect to your Currently Listening/Reading titles and top picks, with tap-to-decipher explanations and adjustable weight sliders.
- **Dynamic Custom Taste Themes:** New users complete a 30-second setup (format + 2–6 favorite movies/shows/books + optional dislikes), and Gemini (`gemini-3.5-flash-lite`) generates custom taste themes and 8 tailored starter picks in any genre.
- **Find 4 New Books & Paste-to-Import:** Powered by `/api/ai` with a built-in **10 AI actions/day per user** guardrail stored in Neon Postgres.

### Library, Reviews & Libby Integration
- **1-Tap Reaction Chips & Live Taste Shift:** Finish & rate any book with quick chips (*Couldn't stop*, *Incredible narrator*, *Smart twists*, *Slow start*, etc.) that actively refine your taste weights and immediately show how your #1 pick shifted.
- **Memory-Jogger Summaries:** Every card and review modal displays a spoiler-free 2-sentence plot refresher, with one-tap **Fill Missing Summaries** for newly imported titles.
- **Libby Integration:** One-tap **Find in Libby** search links on book cards, plus **Import from Libby (CSV or JSON)** in Settings for both Libby Tags and Timeline exports.
- **Separate Work & Nonfiction Shelf:** Keeps practical/reference reads neatly separated from leisure fiction.

### Sharing & Friend Recommendations
- **Rich Share Cards (Android RCS, iMessage, WhatsApp):** Tap **Recommend** on any book to generate a short `/s/:id` link with dynamic Open Graph metadata (`og:title`, `og:description`, and custom `og-card.png` artwork) via `/api/share`.
- **In-App "From Friends" Inbox:** Send recommendations directly to a friend's email (even before they create an account) with a personal note, track *Waiting / Saved / Passed* status, and save incoming recs to your shelf in one tap.

### Accounts, Sync & PWA
- **Email & Password Accounts:** Backed by Neon Serverless Postgres (`foliofreq_users`, `foliofreq_sessions`, `foliofreq_profiles`, `foliofreq_ai_usage`, `tasteshelf_recs`) with `scrypt` password hashing and HttpOnly session cookies.
- **Installable PWA:** Custom PNG Home Screen icons (`180x180`, `192x192`, `512x512`), mobile bottom navigation, offline service worker, and JSON backup export/import.

---

## Tech Stack
- **Frontend:** React 19, TypeScript, Vite 6, Tailwind CSS v4, Lucide Icons
- **Backend (Vercel Serverless Functions):**
  - `api/auth.ts` — Email/password signup, login, logout, session check
  - `api/state.ts` — Per-user cloud library auto-sync & legacy passphrase migration
  - `api/ai.ts` — Gemini (`gemini-3.5-flash-lite`) proxy with 10/day per-user Neon rate limiting
  - `api/recs.ts` — Friend recommendations inbox & short share-link storage
  - `api/share.ts` — Dynamic Open Graph HTML cards for `/s/:id` links
  - `api/media.ts` — Edge-cached book cover & audiobook preview lookup (iTunes + Open Library)
- **Database:** Neon Serverless Postgres (`@neondatabase/serverless`)

---

## Environment Variables (Vercel)
- `DATABASE_URL` — Neon Postgres connection string
- `GEMINI_API_KEY` — Google AI Studio API key

## Local Development
```bash
npm install
npm run dev
```

## Production Build
```bash
npm run build
npm run preview
```
