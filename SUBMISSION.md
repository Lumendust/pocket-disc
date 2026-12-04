# Submission notes (draft)

Fill in the two URLs before submitting.
- Live demo: https://pocket-disc-self.vercel.app/
- Repository: https://github.com/Lumendust/pocket-disc

## Category
Resurrection

## One-liner
Make a small digital disc from your songs and your voice, edit its table of contents, and give it away as one file. Everything runs in your browser.

## Text for the project page

### Inspiration
MiniDisc was a small disc you recorded, edited and handed to a friend. It had limited room, so you chose what went on it. Streaming removed that: space is unlimited and nobody makes a disc for someone any more. Pocket Disc brings back the act of making one.

### What it does
- A disc holds 80 minutes. Audio that does not fit is refused.
- Add songs or voice files, or record your voice. Recording stops by itself when the disc is full.
- Edit the table of contents: move, rename, erase, divide at the playhead, combine. Editing never changes the audio; only the list that points into it.
- Design the disc (name, colour, pattern) and watch it slide into an animated player with an LCD.
- Save the disc as one `.pdisc` file. The other person inserts it in the same app and hears your songs and your voice message.
- Audio stays in the browser. There is no server.

### How we built it with Kiro
- **Steering** (`.kiro/steering/`): product rules (real capacity, TOC-only edits, privacy, no Sony marks, only original or CC0 audio), tech conventions (pure disc model, validate files, escape user text), and design language. Kiro read these on every task.
- **Specs** (`.kiro/specs/disc-toc/`): requirements, a design with correctness properties (divide then combine returns the original track, edits never mutate their input), and a task list. The unit tests follow those properties.
- **Hooks** (`.kiro/hooks/`): `test-on-save` runs `npm test` after a save to the disc model, file format or a test file; `asset-license-check` asks the agent to check that each new asset has a license entry in `ASSETS.md`.
- Kiro also drove a browser smoke test (`scripts/smoke.mjs`) that plays audio, divides, combines, saves, ejects, re-inserts and reloads.

### Challenges
- Divide and combine without touching audio: a track is a list of segments pointing into sources, so cutting is just splitting a segment.
- Gapless playback of multi-segment tracks: segments are scheduled back to back on the Web Audio clock.
- A disc file is untrusted input, so the loader checks every field and size.

### What's next
Recording modes (SP / LP2 / LP4) that re-encode so capacity changes with quality, offline install (PWA), printable sleeve, drag-and-drop ordering.

### Built with
TypeScript, Vite, Web Audio API, IndexedDB, MediaRecorder. Sample music is synthesized by our own code. No third-party audio.

## Demo video script (target 2:30, hard limit 3:00)

Record at 1080p, browser only. Use the sample disc, your own voice, and no commercial music.

| Time | Show | Say |
| --- | --- | --- |
| 0:00 | Title, then the empty player | "MiniDisc let you make a disc for someone. Streaming doesn't. Pocket Disc brings that back." |
| 0:15 | Click Load sample disc; disc slides in | "A disc holds 80 minutes. These three tracks are synthesized by our own code." |
| 0:30 | Play; LCD, spinning disc | "Real player: track, position, time left." |
| 0:45 | Pause mid-track, click ✂ | "Editing is like the original: divide at the playhead. The audio is untouched, only the table of contents changes." |
| 1:05 | Combine, rename, move, erase | "Move, rename, combine, erase. The bar shows what is left." |
| 1:25 | Record voice for ~8 seconds: "This one is for you." | "Add your own voice. It stops by itself when the disc is full." |
| 1:50 | Change colour and pattern | "Design the disc." |
| 2:00 | Save disc file, eject, insert the file | "One file. Send it to a friend; they insert it and hear it." |
| 2:15 | Show `.kiro` folder in the repo: steering, specs, hooks | "Built with Kiro: steering for the rules, a spec with correctness properties, hooks for tests and asset licenses." |
| 2:40 | Title card with the URL | "Pocket Disc. Make a disc for someone." |

## Checklist before submitting
- [ ] Repo is public, MIT license visible, `.kiro/` present and not in `.gitignore`
- [x] Live URL opens and the sample disc plays on a clean browser profile
- [x] Microphone recording works on the live URL (needs HTTPS; tested with a fake microphone, please also try your real one)
- [ ] Video under 3:00, uploaded to YouTube or Vimeo, public
- [ ] No commercial music or Sony logos in the video
- [ ] Category set to Resurrection
