# The Last Village
Cinematic party Werewolf for 5–10 players. Host a room on the shared display, scan the QR to join from mobile browsers, ready up, and start. No player sign-in. The TV only sees public state. Use Solo Test Lab to play with 5–10 simulated players and preview placeholder cinematics.

## Local
`npm start` serves the local LAN server (localhost uses the local backend without changing web/config.js). `npm test` runs the engine/protocol tests. Keep the server process alive during a LAN match. `tests/browser.py` uses Playwright Chromium for a browser rehearsal; set executable path appropriately.

## Live
GitHub Pages serves web/ files. The Supabase edge function is the authoritative backend. Configure `web/config.js` with function URL and **publishable** key only; never put a service role key or database password in the browser. The SQL schema revokes all access to private room rows from anon/authenticated roles; the edge function uses service role internally and validates unguessable seat tokens. Gateway verification stays enabled. Rooms expire after 24 hours; periodically purge expired rows from the owner-only SQL editor. No real names or account credentials are required. Use nicknames.

## Cinematics
Replace matching `web/media/*.mp4` and JPG posters. Scene timing in SCENES (engine.mjs) must match backend version; retain existing result overlays and a poster fallback. Clips currently silent H.264 960x540 placeholder motion with rising moon/sun, village silhouette and simple camera push.

## Rules
5–6 players: 1 wolf, 1 seer, 1 healer. 7 players: 2 wolves, 1 seer, 1 healer. 8: add Witch. 9–10: also add Minion. All remaining roles are villagers. New room API calls must set rulesVersion: 2; existing rooms and legacy clients keep the original deck. The healer may protect self against the wolf attack; a tied wolf target produces no attack. For 8–10, every night splits 2/3 hunt (rounding to align the timer), 1/3 potion decisions, even when the Witch is dead or out of potions. Only the living Witch sees the locked hunt victim. One single-use rescue potion (may save self, consumed even if healer protected the victim) and one single-use poison potion (another living player, bypasses healer); deaths resolve simultaneously and duplicates count once. Minion knows the true wolves, wolves do not know the Minion; seer sees Minion as non-wolf. Minion votes but cannot hunt. Daytime vote excludes self, first tie triggers a runoff, second tie means no banishment. Eliminated players spectate; roles revealed on elimination and at game end. Village wins with no living wolves; wolves + minion win at numerical parity if at least one true wolf remains. Host can pause, extend or move past phases without seeing private actions.
