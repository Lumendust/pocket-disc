---
inclusion: always
---

# Visual design

- Dark UI, translucent smoky-plastic player body, a teal-green LCD. Original shapes and artwork only.
- The LCD shows: track number, title (scrolls when long), position / length, remaining disc time, state.
- The disc art is generated SVG (`src/label.ts`): metallic disc, coloured label, one of three patterns. User text must be escaped.
- Insert and eject animate the disc sliding in and out of the slot. The disc spins while playing. Respect `prefers-reduced-motion`.
- Everything reachable by keyboard; icon buttons have `aria-label`. Space toggles play.
