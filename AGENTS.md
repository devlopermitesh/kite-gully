# Gully Kite visual direction

Before implementing or changing UI, read [`assets/README.md`](assets/README.md) and inspect the relevant screen PNG in `assets/images/`. Treat those images as the visual source of truth for this game's style.

## Agent prompt

> Build Gully Kite as a bright, playful portrait mobile kite-flying game set above a lively Indian neighborhood. Match the supplied screens in `assets/images/`: painterly storybook backgrounds, expressive characters, blue open skies and colorful kites, paired with clean, rounded white panels and bold pill-shaped controls. Use deep ink/navy outlines and text, orange as the primary action color, teal as the secondary action color, and generous contrast. For kite and firki selection screens, inspect `kite-selection-sheet.jpeg` and `firki-selection-sheet.jpeg` for the available illustrated designs and their bold dark outlines. Keep screens friendly and legible at phone size. Use the typography guidance and palette in `assets/README.md`; the PNGs do not expose a confirmed font family, so treat the suggested fonts as a close implementation match. Reuse supplied images as references and reuse individual illustrations where they fit; do not place an entire screen capture or selection sheet behind live UI. Preserve the existing app structure and interactions while matching the relevant screen.


# Kite Gully: Agent Guide

This file tells an AI coding agent what to build and how to work in this repository.

## 1. Product
- Portrait Android kite-fighting game for players aged 8–17, themed on Uttarayan / Makar Sankranti.
- Friends play online in teams using a numeric room code. Offline bot practice is also available.
- Art: bright blue sky, anime-cartoon gully rooftops, a boy in a red hoodie holding a charkhi.

## 2. Scope
**MVP 1:** Splash, Profile setup, Tutorial, Home, Parent permission, Create/Join room, Lobby, Match, Result, My Patang, Settings. Modes: bot practice, 1v1, then 2v2.

**MVP 2 (do not build yet):** Loot Run, a solo endless runner where a cut player catches a kite and returns to the match.

**Later:** 4v4, same-Wi-Fi play, leaderboard.

## 3. Stack
| Area | Choice |
|---|---|
| Game | Phaser + TypeScript (Vite) |
| Android | Capacitor |
| Server | Node.js + TypeScript + Socket.IO |
| Storage | Server memory for rooms; no database in MVP 1 |

## 4. Structure
```
client/   Phaser scenes, UI, assets, android/
server/   rooms, match loop, socket events
shared/   types, constants, movement and pech rules
```

## 5. Game rules
- **Hold:** the kite moves in the direction of its nose.
- **Release:** the kite rotates and slowly sinks. The left seat turns clockwise and the right seat anticlockwise, so the two sides are exact mirror images. Each phone flips the view to show its own player on the left.
- **Pech:** happens when two strings cross, never when kites touch. Hold/release timing decides the cut.
- **DOR:** string strength. It wears down in a pech, mends slowly outside one, and at 0 the kite is cut. A fresh pull bites hard then fades; a real pause restores it.
- A higher score gives a small string-strength bonus, but a skilled lower-score player must still be able to win. *(1% per cut, 4% at most.)*
- 2v2: four seats, two per team, in `SEATS`. Teammates' strings never tangle. Bots can fill empty seats in a 2v2 lobby, and a friend who joins takes a bot's seat.
- Round length: 3 minutes. A cut player respawns after 3 seconds. The team with more cuts wins.

## 6. Architecture
- The server is authoritative. Clients send only `{ hold: boolean }`.
- Server simulates at 20 Hz or higher and sends state snapshots at 20 Hz.
- Clients interpolate other kites and predict their own.
- Fixed world size of 1000 × 1600, scaled to each screen.
- On disconnect, wait 10 seconds, then replace the player with a bot.
- Events: `createRoom`, `joinRoom`, `ready`, `matchStart`, `input`, `state`, `matchEnd`, plus `emote` (a number from the preset list), `room` (lobby updates), `takeSeat`, `setBot`, `rejoinRoom` and `leaveRoom`. Types are in `shared/src/protocol.ts`.

## 7. Child safety (mandatory)
- No free text or voice chat; preset emotes only.
- No random matchmaking or public room list.
- No real names, phone numbers, photos or social login. Nicknames are generated.
- No ads, shop or in-app purchases.
- Online play requires parent permission. The verification method and privacy policy need legal review before launch; do not treat a checkbox or email alone as verified consent.

## 8. Sprints
| Sprint | Goal | Done when |
|---|---|---|
| 1 | Project setup, one kite flying | Hold/release works on a real Android phone |
| 2 | Pech and bot | A full offline round can be played |
| 3 | Online 1v1 | Two phones on different networks finish a match |
| 4 | UI screens and tutorial | All MVP 1 screens are connected |
| 5 | 2v2, polish, testing | Stable on a budget phone |

## 9. Working rules
- Work on one sprint at a time. State a short plan before coding.
- TypeScript strict mode. Keep game rules in `shared/`, never duplicated.
- Validate every socket input on the server.
- Draw strings in code; kite and firki art are transparent PNGs.
- Use only original art and audio.
- After each task, run type check and build, then report what changed and how to test it.
- Ask before adding a dependency or changing a game rule.

## 10. Commands
- `npm run dev`: run in a browser. `npm run dev:server`: run the game server on port 3001 beside it. `npm test`, `npm run typecheck`, `npm run build`: checks.
- `npm run android:apk`: build the debug APK. Needs `JAVA_HOME` set to a full JDK 21, such as Android Studio's `/opt/android-studio/jbr`.
- `npm start`: run the server in production. Set `PORT`, and `TRUST_PROXY=1` behind a proxy that sets `X-Real-IP`.
- Hosting: Railway project `kite-gully`, service `game-server`, Singapore. Deploy with `railway up --service game-server`. Keep it at one replica, because rooms live in memory, and expect a deploy to end running matches.
- `VITE_SERVER_URL=https://...`: set when building to turn on online play. Without it, release builds hide it. Leave it unset in public builds: the Ask a Parent screen is only a simple gate, not verified consent, and still needs legal review.
- Phaser 4 skills are in `.claude/skills/`. Read `phaser4-core` before writing Phaser code; many Phaser 3 APIs are gone.
