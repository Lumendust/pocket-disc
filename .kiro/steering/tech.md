---
inclusion: always
---

# Tech and code conventions

- Stack: Vite, TypeScript (strict), plain DOM, Web Audio API. No UI framework, no backend.
- Commands: `npm run dev`, `npm test` (vitest), `npm run build` (typecheck + build).
- Keep the disc model pure. `src/toc.ts` holds the TOC data model and edit operations as pure functions that return a new `Disc`. It must not import DOM or audio code.
- `src/pdisc.ts` is the file format. Validate every field on unpack; never trust a file.
- All user-provided text (track titles, disc name, file names) is written with `textContent` or escaped in SVG. Never put it in `innerHTML` unescaped.
- Any change to `toc.ts` or `pdisc.ts` needs a matching test in the `*.test.ts` next to it.
- Playback: tracks may have several segments; schedule them gapless on the Web Audio clock (`src/player.ts`).
