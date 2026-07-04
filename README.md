# Word Sorting Factory

A mobile-first web game for high-repetition SAT vocabulary practice. Words drop
down a conveyor belt and you swipe them left, right, or down into the correct
bin before they hit the floor.

- **Levels 1-3:** sort by connotation (Positive / Neutral / Negative)
- **Levels 4-6:** sort by part of speech (Noun / Verb / Adjective)
- 3 fuses (lives), combo multiplier scoring, and a per-level progress bar
- After every sort, a toast reveals the word's definition so you actually learn it
- **Mastery Binder:** words get mastered after 3 correct sorts across sessions,
  grouped into three collectible sets (Bright / Sinister / Steady)
- Adaptive difficulty: words you miss get queued to reappear more often
- Progress is saved locally in the browser (no account needed)

## Controls

- **Mobile:** swipe left / right / down
- **Desktop:** arrow keys

## Development

```bash
npm install
npm run dev      # start local dev server
npm run build    # type-check + production build
npm run lint     # oxlint
```

Built with React, TypeScript, and Vite. The falling-word conveyor is rendered
on a single `<canvas>`; React handles the menu, HUD, and mastery binder screens.
