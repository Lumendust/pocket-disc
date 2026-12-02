# Pocket Disc

Make a small digital disc from your songs and your voice, design it, and give it away as one file. Everything runs in your browser. Your audio is never uploaded.

Category: Kiroween, Resurrection. It revives the idea behind MiniDisc: a disc with limited room that you fill, edit and hand to someone. Pocket Disc is an original project, inspired by MiniDisc and not affiliated with Sony.

## Try it

Live demo: https://pocket-disc-self.vercel.app/

Run it locally:

```
npm install
npm run dev
```

Open the printed local address (Chrome or Edge recommended). Press "Load sample disc" to start without any files of your own.

## What it does

- A disc holds 80:00. Audio that does not fit is refused.
- Add songs or voice files, or record your voice. Recording stops by itself when the disc is full.
- Edit the table of contents: move, rename, erase, divide at the playhead, combine. Audio data is never touched.
- Design the disc: name, colour, pattern. Download the label as SVG.
- Insert and eject with an animated player. LCD shows track, position and remaining time.
- The inserted disc is autosaved in this browser and restored on reload.
- Save the disc as a `.pdisc` file. Anyone can insert it into Pocket Disc.

## Develop

```
npm test         # unit tests for the TOC model and the file format
npm run build    # typecheck and production build
```

## How Kiro was used

See `.kiro/`:
- `specs/disc-toc`: requirements, design with correctness properties, tasks.
- `steering/`: product rules (capacity, TOC-only edits, privacy, legal constraints), tech conventions, design language.
- `hooks/`: run tests when the model or file format changes; check every new asset has a license entry.

## Audio and licensing

Sample tracks are synthesized by code at runtime. See `ASSETS.md`. Do not use commercial music in demos.

License: MIT.
