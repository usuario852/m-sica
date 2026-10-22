import type { WrappedCard } from './wrappedCard';
import { getWrappedCardLayout } from './wrappedLayout';

const WIDTH = 1080;
const HEIGHT = 1920;
const safeAccent = (value?: string) => /^#[0-9a-fA-F]{6}$/.test(value || '') ? value! : '#e8a8bc';

export function wrapCanvasText(ctx: CanvasRenderingContext2D, text: string, maxWidth: number, maxLines: number): string[] {
  const source = String(text ?? '').replace(/[\r\n\t]+/g, ' ').trim();
  if (!source || maxLines <= 0 || maxWidth <= 0) return [];
  const words = source.split(/\s+/);
  const result: string[] = [];
  let line = '';
  const pushLongWord = (word: string) => {
    let fragment = '';
    for (const char of word) {
      const candidate = fragment + char;
      if (fragment && ctx.measureText(candidate).width > maxWidth) {
        result.push(fragment);
        fragment = char;
      } else fragment = candidate;
    }
    return fragment;
  };
  for (const word of words) {
    if (ctx.measureText(word).width > maxWidth) {
      if (line) { result.push(line); line = ''; }
      line = pushLongWord(word);
      continue;
    }
    const candidate = line ? `${line} ${word}` : word;
    if (ctx.measureText(candidate).width > maxWidth && line) {
      result.push(line);
      line = word;
    } else line = candidate;
  }
  if (line) result.push(line);
  if (result.length <= maxLines) return result;
  const limited = result.slice(0, maxLines);
  let tail = limited[maxLines - 1];
  while (tail && ctx.measureText(`${tail}…`).width > maxWidth) tail = tail.slice(0, -1);
  limited[maxLines - 1] = `${tail}…`;
  return limited;
}

async function loadCover(url?: string | null): Promise<HTMLImageElement | null> {
  if (!url) return null;
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    const parsed = new URL(url, window.location.href);
    if (parsed.protocol !== 'https:' && parsed.origin !== window.location.origin) return null;
    const image = new Image();
    image.crossOrigin = 'anonymous';
    image.referrerPolicy = 'no-referrer';
    image.decoding = 'async';
    const loaded = new Promise<HTMLImageElement>((resolve, reject) => {
      image.onload = () => resolve(image);
      image.onerror = () => reject(new Error('cover unavailable'));
    });
    image.src = parsed.href;
    const result = await Promise.race([
      loaded,
      new Promise<never>((_, reject) => { timer = setTimeout(() => reject(new Error('cover timeout')), 4500); }),
    ]);
    if (!result.naturalWidth || !result.naturalHeight) return null;
    // Avoid decoding pathological covers that can exhaust memory on mobile devices.
    if (result.naturalWidth * result.naturalHeight > 20_000_000) return null;
    return result;
  } catch {
    return null;
  } finally {
    if (timer !== undefined) clearTimeout(timer);
  }
}

function drawCoverFallback(ctx: CanvasRenderingContext2D, top: number, size: number, accent: string): void {
  ctx.strokeStyle = accent;
  ctx.lineWidth = 3;
  ctx.strokeRect((WIDTH - size) / 2, top, size, size);
  ctx.beginPath();
  ctx.arc(WIDTH / 2, top + size / 2, size * .31, 0, Math.PI * 2);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(WIDTH / 2, top + size / 2, size * .045, 0, Math.PI * 2);
  ctx.fillStyle = accent;
  ctx.fill();
}

/** Draws locally; cross-origin covers without CORS are omitted rather than tainting the canvas. */
export async function wrappedCardPng(card: WrappedCard, format: 'story' | 'square' = 'story'): Promise<Blob> {
  const height = format === 'square' ? WIDTH : HEIGHT;
  const canvas = document.createElement('canvas');
  canvas.width = WIDTH;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Canvas no disponible');
  const accent = safeAccent(card.accent);
  ctx.fillStyle = '#141219';
  ctx.fillRect(0, 0, WIDTH, height);
  const gradient = ctx.createRadialGradient(920, 220, 40, 900, 280, 950);
  gradient.addColorStop(0, `${accent}66`);
  gradient.addColorStop(1, '#14121900');
  ctx.fillStyle = gradient;
  ctx.fillRect(0, 0, WIDTH, height);

  try { await document.fonts.load('700 80px "Schibsted Grotesk"'); } catch { /* use fallback */ }
  const font = '"Schibsted Grotesk", system-ui, sans-serif';
  ctx.fillStyle = accent;
  ctx.fillRect(76, 84, 12, 72);
  ctx.fillStyle = '#ffffff';
  ctx.font = `700 46px ${font}`;
  ctx.fillText('MÚSICA', 110, 138);
  ctx.fillStyle = accent;
  ctx.font = `700 27px ${font}`;
  const layout = getWrappedCardLayout(format, 1);
  ctx.fillText(card.kicker.toUpperCase().slice(0, 58), 78, layout.kickerY, 920);

  const cover = await loadCover(card.cover);
  const coverTop = layout.coverTop;
  const coverSize = layout.coverSize;
  if (cover) {
    try {
      const scale = Math.max(coverSize / cover.naturalWidth, coverSize / cover.naturalHeight);
      const sw = coverSize / scale, sh = coverSize / scale;
      const sx = (cover.naturalWidth - sw) / 2, sy = (cover.naturalHeight - sh) / 2;
      ctx.drawImage(cover, sx, sy, sw, sh, (WIDTH - coverSize) / 2, coverTop, coverSize, coverSize);
    } catch {
      drawCoverFallback(ctx, coverTop, coverSize, accent);
    }
  } else {
    drawCoverFallback(ctx, coverTop, coverSize, accent);
  }

  const isStory = format === 'story';
  ctx.fillStyle = '#ffffff';
  ctx.font = `700 ${layout.headingFontSize}px ${font}`;
  const headingLines = wrapCanvasText(ctx, card.heading, 920, isStory ? 3 : 2);
  const actualLayout = getWrappedCardLayout(format, headingLines.length);
  headingLines.forEach((line, index) => ctx.fillText(line, 78, actualLayout.headingTop + index * actualLayout.headingLineHeight));
  ctx.fillStyle = '#e5e0e6';
  ctx.font = `400 ${actualLayout.detailFontSize}px ${font}`;
  wrapCanvasText(ctx, card.detail, 920, actualLayout.maxDetailLines).forEach((line, index) => ctx.fillText(line, 78, actualLayout.detailTop + index * actualLayout.detailLineHeight));
  ctx.fillStyle = accent;
  ctx.font = `700 33px ${font}`;
  ctx.fillText(`WRAPPED ${card.year}`, 78, height - 110);
  ctx.fillStyle = '#aaa5ad';
  ctx.font = `400 25px ${font}`;
  ctx.fillText('Una historia de nuestro club musical', 78, height - 62);
  const blob = await new Promise<Blob | null>(resolve => canvas.toBlob(resolve, 'image/png'));
  if (!blob) throw new Error('No se pudo generar PNG');
  return blob;
}

export function downloadBlob(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  link.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 3000);
}
