import type { TimelineClip } from '../../types/project';

type ClipText = NonNullable<TimelineClip['text']>;

export function applyFont(ctx: CanvasRenderingContext2D, text: ClipText, size: number) {
  ctx.font = `${text.fontWeight} ${size}px ${text.fontFamily}`;
  (ctx as CanvasRenderingContext2D & { letterSpacing: string }).letterSpacing = `${(text.letterSpacing ?? 0) * size}px`;
}

function greedyWrap(ctx: CanvasRenderingContext2D, content: string, maxWidth: number) {
  const lines: string[] = [];
  for (const paragraph of content.split('\n')) {
    let line = '';
    for (const word of paragraph.split(/\s+/).filter(Boolean)) {
      const candidate = line ? `${line} ${word}` : word;
      if (line && ctx.measureText(candidate).width > maxWidth) { lines.push(line); line = word; }
      else line = candidate;
    }
    if (line) lines.push(line);
  }
  return lines.length ? lines : [''];
}

/** Wraps into the fewest lines, then evens them out so no line is left with a single short word. */
function balancedWrap(ctx: CanvasRenderingContext2D, content: string, maxWidth: number) {
  let best = greedyWrap(ctx, content, maxWidth);
  if (best.length < 2) return best;
  for (let width = maxWidth * 0.95; width > maxWidth * 0.5; width -= maxWidth * 0.05) {
    const candidate = greedyWrap(ctx, content, width);
    if (candidate.length > best.length) break;
    best = candidate;
  }
  return best;
}

/** The lines and final size a text clip is drawn with. Leaves the font set on the context. */
export function fitText(ctx: CanvasRenderingContext2D, text: ClipText, frameWidth: number) {
  const content = (text.uppercase ? text.content.toLocaleUpperCase('vi') : text.content).normalize('NFC');
  const maxWidth = frameWidth * (text.maxWidth ?? 0.86);
  let size = text.fontSize;
  let lines: string[] = [];
  for (let attempt = 0; attempt < 16; attempt += 1) {
    applyFont(ctx, text, size);
    lines = balancedWrap(ctx, content, maxWidth);
    if (lines.length <= 3 && lines.every((line) => ctx.measureText(line).width <= maxWidth)) break;
    size *= 0.9;
  }
  return { content, lines, size, maxWidth };
}

/** Layout is measured on a canvas, so the video fonts have to be loaded first. */
export async function loadVideoFonts(sample: string): Promise<void> {
  if (typeof document === 'undefined' || !document.fonts) return;
  const faces = ['400 48px "Be Vietnam Pro"', '600 48px "Be Vietnam Pro"', '800 48px "Be Vietnam Pro"', '400 48px Anton', '700 48px "Playfair Display"', '700 48px "Chakra Petch"'];
  const text = `Tiếng Việt ĂÂĐÊÔƠƯ ỆỬỮ abc ABC 0123 ${sample} ${sample.toLocaleUpperCase('vi')}`;
  await Promise.allSettled(faces.map((face) => document.fonts.load(face, text)));
}

let scratch: CanvasRenderingContext2D | null | undefined;

/** Line count and size of a text clip before it is drawn, used to stack titles without overlap. */
export function measureTextBlock(text: ClipText, frameWidth: number): { lines: number; size: number } {
  if (scratch === undefined) scratch = typeof document === 'undefined' ? null : document.createElement('canvas').getContext('2d');
  if (scratch) {
    const fit = fitText(scratch, text, frameWidth);
    return { lines: fit.lines.length, size: fit.size };
  }
  // Outside a browser there is nothing to measure with, so estimate from an average glyph width.
  const width = [...text.content].length * text.fontSize * (text.uppercase ? 0.68 : 0.58);
  return { lines: Math.max(1, Math.min(3, Math.ceil(width / (frameWidth * (text.maxWidth ?? 0.86))))), size: text.fontSize };
}
