# FolioFreq — Design & Architecture Spec

## Overview
**FolioFreq** is a personal, audiobook-first Taste Graph and review Progressive Web App (PWA) blending the editorial clarity of *Folio & Tape* with the tactile precision and signal-chain transparency of *Frequency*.

## Core Aesthetic ("Folio & Frequency")
- **Surfaces:** Warm paper-cream (`#F5F0E6`), crisp ivory cards (`#FBF8F1`), soft parchment panels (`#EDE6D8`), espresso ink (`#1C1814`).
- **Accents:** Burnt terracotta/signal orange (`#C2410C`), forest pine (`#2F5D50`), antique ochre (`#B4833E`).
- **Typography:** Classic editorial serif for book titles & masthead, clean geometric sans for prose, monospace for audio telemetry (`13h 04m`, `STANDALONE`, `BOOK 1`, `96% MATCH`, `EXPLOIT 78%`).

## Core Features
1. **Listening Deck (Home):**
   - Tactile **Exploit ↔ Explore** slider (defaults to 22% Explore / 78% Exploit).
   - **Gear Filter:** *All*, *Relentless Pace*, *Psychological / Social*, *Small Cast*.
   - **Series Guardrail:** Toggle to show *Standalone & Book 1 only* (prevents mid-series library pickups).
   - **Signal-Chain Pairing:** Selecting a recommendation highlights the exact Movies, TV Shows, Anime, and Finished Listens pulling it in, with proportional DNA bar and one-line explanations.
2. **Taste Graph View:**
   - Interactive SVG cross-media taste web (Audiobooks, TV, Movies, Anime, Dislikes) with adjustable influence weights and recurring DNA trait clusters.
3. **Library & Reviews:**
   - Status views: *Listening*, *Unread Queue*, *Finished & Reviewed*, *Skipped*, plus a separate *Work / Kindle Shelf*.
   - Inline rating, format tagging (`Audiobook` vs `Kindle`), and personal review/margin notes.
4. **Add Influence + Optional Gemini AI:**
   - Local-first persistence (`localStorage` + JSON export/import backup).
   - Optional Gemini API key (`gemini-2.5-flash`) for generating fresh Exploit/Explore audiobook picks and pasting future LLM chats to auto-extract books & influences.
5. **PWA Support:**
   - Web app manifest, mobile bottom navigation bar, offline service worker, and installable home-screen icon.
