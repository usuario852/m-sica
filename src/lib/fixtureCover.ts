/** Portadas SVG generadas para los álbumes FICTICIOS de demostración. No representan ninguna obra real. */
export function fixtureCoverSvg(seed: string): string {
  let h = 2166136261;
  for (const c of seed) h = Math.imul(h ^ c.charCodeAt(0), 16777619);
  const rnd = () => ((h = Math.imul(h ^ (h >>> 15), 2246822507) ^ Math.imul(h ^ (h >>> 13), 3266489909)), ((h >>> 0) % 10000) / 10000);
  const hue = Math.floor(rnd() * 360);
  const c1 = `hsl(${hue} 80% 52%)`, c2 = `hsl(${(hue + 150) % 360} 75% 28%)`, c3 = `hsl(${(hue + 40) % 360} 90% 70%)`;
  const shapes = Array.from({ length: 5 }, () => {
    const t = Math.floor(rnd() * 3), x = rnd() * 600, y = rnd() * 600, s = 80 + rnd() * 240;
    const fill = rnd() > 0.5 ? c3 : c1;
    return t === 0 ? `<circle cx="${x}" cy="${y}" r="${s / 2}" fill="${fill}" opacity=".75"/>` : t === 1 ? `<rect x="${x - s / 2}" y="${y - s / 2}" width="${s}" height="${s * 0.5}" fill="${fill}" opacity=".7" transform="rotate(${Math.floor(rnd() * 90)} ${x} ${y})"/>` : `<polygon points="${x},${y - s / 2} ${x + s / 2},${y + s / 2} ${x - s / 2},${y + s / 2}" fill="${fill}" opacity=".7"/>`;
  }).join("");
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 600 600"><defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="${c2}"/><stop offset="1" stop-color="${c1}"/></linearGradient></defs><rect width="600" height="600" fill="url(#g)"/>${shapes}</svg>`;
}
