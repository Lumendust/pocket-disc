import { type Disc, formatTime, usedSec } from './toc';

const esc = (s: string) =>
  s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!);

let uid = 0;

/** Original disc artwork as an SVG string (viewBox 200x200). All user text is escaped. */
export function discSvg(disc: Disc): string {
  const id = `d${++uid}`;
  const { hue, pattern } = disc.label;
  const c1 = `hsl(${hue} 75% 58%)`;
  const c2 = `hsl(${(hue + 50) % 360} 70% 32%)`;
  const title = disc.title;
  const fs = Math.max(8, Math.min(14, 150 / Math.max(1, Array.from(title).length * 0.62)));
  let deco = '';
  if (pattern === 'rings') {
    for (let r = 28; r < 80; r += 8) deco += `<circle cx="100" cy="100" r="${r}" fill="none" stroke="#fff" stroke-opacity=".16" stroke-width="2"/>`;
  } else if (pattern === 'rays') {
    for (let a = 0; a < 360; a += 15) {
      const rad = (a * Math.PI) / 180;
      deco += `<path d="M100 100 L${100 + 80 * Math.cos(rad)} ${100 + 80 * Math.sin(rad)} L${100 + 80 * Math.cos(rad + 0.13)} ${100 + 80 * Math.sin(rad + 0.13)}Z" fill="#fff" fill-opacity=".14"/>`;
    }
  } else {
    for (let y = 30; y < 180; y += 14) {
      for (let x = 30; x < 180; x += 14) deco += `<circle cx="${x}" cy="${y}" r="2.2" fill="#fff" fill-opacity=".2"/>`;
    }
  }
  const info = `${disc.tracks.length} TRK · ${formatTime(usedSec(disc))}`;
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 200 200" role="img" aria-label="Disc: ${esc(title)}">
<defs>
<linearGradient id="${id}p" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#e9ecf4"/><stop offset=".5" stop-color="#a7adbd"/><stop offset="1" stop-color="#dfe3ee"/></linearGradient>
<linearGradient id="${id}l" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="${c1}"/><stop offset="1" stop-color="${c2}"/></linearGradient>
<clipPath id="${id}c"><circle cx="100" cy="100" r="76"/></clipPath>
<path id="${id}a" d="M 46 100 A 54 54 0 0 1 154 100"/>
</defs>
<circle cx="100" cy="100" r="98" fill="url(#${id}p)"/>
<circle cx="100" cy="100" r="88" fill="none" stroke="#fff" stroke-opacity=".5"/>
<circle cx="100" cy="100" r="76" fill="url(#${id}l)"/>
<g clip-path="url(#${id}c)">${deco}</g>
<text font-family="ui-monospace,Consolas,monospace" font-weight="700" font-size="${fs.toFixed(1)}" fill="#fff" text-anchor="middle" letter-spacing=".5"><textPath href="#${id}a" startOffset="50%">${esc(title)}</textPath></text>
<text x="100" y="146" font-family="ui-monospace,Consolas,monospace" font-size="7.5" fill="#fff" fill-opacity=".85" text-anchor="middle" letter-spacing="1">${esc(info)}</text>
<circle cx="100" cy="100" r="22" fill="url(#${id}p)"/>
<circle cx="100" cy="100" r="11" fill="#14121a"/>
</svg>`;
}
