import type { Sequence, TimelineClip } from '../../types/project';
import { clamp01, drawFinish, drawGraphic, easeOutExpo, luminance, mix, roundedRect } from './drawGraphic';
import { resolveCompositeLayers, type CompositeLayer } from './resolveCompositeLayers';
import { fitText } from './textLayout';

export type PictureSource = HTMLVideoElement | HTMLImageElement;
export interface RenderOptions {
  /** Canvas pixels per sequence pixel. */
  scale: number;
  /** Decoded picture for an imported video or image clip. */
  media?: (clip: TimelineClip) => PictureSource | undefined;
}

type ClipText = NonNullable<TimelineClip['text']>;
type Effects = Map<string, TimelineClip['effects'][number]>;
interface TextEnv { frame: number; width: number; height: number; scale: number; effects: Effects; }

/** Draws one composited sequence frame: every visible layer, bottom to top. Shared by preview and thumbnails. */
export function renderFrame(ctx: CanvasRenderingContext2D, sequence: Sequence, frame: number, options: RenderOptions) {
  ctx.setTransform(options.scale, 0, 0, options.scale, 0, 0);
  ctx.globalAlpha = 1;
  ctx.filter = 'none';
  ctx.fillStyle = '#05050a';
  ctx.fillRect(0, 0, sequence.width, sequence.height);
  for (const layer of resolveCompositeLayers(sequence, frame)) {
    if (layer.track.kind !== 'audio') drawLayer(ctx, layer, sequence, options);
  }
}

function drawLayer(ctx: CanvasRenderingContext2D, layer: CompositeLayer, sequence: Sequence, { scale, media }: RenderOptions) {
  const { clip, visual, localFrame, opacity } = layer;
  if (opacity <= 0.001) return;
  const { width: W, height: H } = sequence;
  const effects: Effects = new Map(clip.effects.filter((effect) => effect.enabled).map((effect) => [effect.type, effect]));
  const env = { frame: localFrame, duration: clip.durationFrames, width: W, height: H, scale };

  ctx.save();
  ctx.globalAlpha = opacity;
  ctx.translate(W / 2 + visual.x, H / 2 + visual.y);
  ctx.rotate((visual.rotation * Math.PI) / 180);
  ctx.scale(visual.scale, visual.scale);
  ctx.translate(-W / 2, -H / 2);
  const filter = layerFilter(clip, effects, localFrame, scale);
  if (filter) ctx.filter = filter;
  if (clip.graphic) drawGraphic(ctx, clip.graphic, env);
  else if (clip.text) drawText(ctx, clip.text, { ...env, effects });
  else {
    const source = media?.(clip);
    if (source) drawContain(ctx, source, W, H);
  }
  ctx.restore();

  const vignette = effects.has('vignette');
  if (vignette || effects.has('film-grain')) {
    ctx.save();
    ctx.globalAlpha = opacity;
    drawFinish(ctx, env, vignette ? 0.9 : 0.5, false);
    ctx.restore();
  }
}

function layerFilter(clip: TimelineClip, effects: Effects, frame: number, scale: number) {
  const filters: string[] = [];
  let blur = effects.has('blur') ? 8 : 0;
  const blurIn = effects.get('blur-in');
  if (blurIn) blur += 30 * (1 - clamp01(frame / Number(blurIn.parameters.frames ?? 18)));
  if (blur * scale > 0.3) filters.push(`blur(${(blur * scale).toFixed(2)}px)`);
  if (effects.has('monochrome')) filters.push('grayscale(1)');
  if (effects.has('sepia')) filters.push('sepia(1)');
  if (!clip.text && (effects.has('glow') || effects.has('chromatic-aberration'))) filters.push('brightness(1.15) saturate(1.3)');
  return filters.join(' ');
}

function drawContain(ctx: CanvasRenderingContext2D, source: PictureSource, W: number, H: number) {
  const width = source instanceof HTMLVideoElement ? source.videoWidth : source.naturalWidth;
  const height = source instanceof HTMLVideoElement ? source.videoHeight : source.naturalHeight;
  if (!width || !height) return;
  const ratio = Math.min(W / width, H / height);
  ctx.drawImage(source, (W - width * ratio) / 2, (H - height * ratio) / 2, width * ratio, height * ratio);
}

function drawText(ctx: CanvasRenderingContext2D, text: ClipText, env: TextEnv) {
  const { width: W, height: H, effects, frame } = env;
  const { content, lines, size, maxWidth } = fitText(ctx, text, W);
  const lineHeight = size * 1.22;
  const anchor = text.align === 'left' ? (W - maxWidth) / 2 : text.align === 'right' ? (W + maxWidth) / 2 : W / 2;
  const top = H / 2 - (lineHeight * lines.length) / 2;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  const rows = lines.map((line, i) => {
    const width = ctx.measureText(line).width;
    const left = text.align === 'left' ? anchor : text.align === 'right' ? anchor - width : anchor - width / 2;
    return { line, width, left, y: top + lineHeight * (i + 0.5) };
  });
  const blockLeft = Math.min(...rows.map((row) => row.left));
  const blockWidth = Math.max(...rows.map((row) => row.width));
  const reveal = effects.get('text-reveal');
  const stagger = Number(reveal?.parameters.stagger ?? 3);
  const span = Math.max(1, Number(reveal?.parameters.duration ?? 16));

  if (text.style === 'pill') {
    const padX = size * 0.9; const padY = size * 0.45; const height = lineHeight * rows.length + padY * 2;
    ctx.save();
    ctx.shadowColor = 'rgba(0,0,0,0.3)'; ctx.shadowBlur = size * 0.6 * env.scale; ctx.shadowOffsetY = size * 0.18 * env.scale;
    ctx.fillStyle = text.color2 ?? '#9d8bff';
    roundedRect(ctx, blockLeft - padX, top - padY, blockWidth + padX * 2, height, height / 2);
    ctx.fill();
    ctx.restore();
  }

  let fill: string | CanvasGradient = text.color;
  if (text.style === 'gradient') {
    fill = ctx.createLinearGradient(blockLeft, 0, blockLeft + blockWidth, 0);
    fill.addColorStop(0, text.color);
    fill.addColorStop(0.55, text.color2 ?? mix(text.color, '#ffffff', 0.5));
    fill.addColorStop(1, text.color);
  }

  // Words reveal one by one; a single short word reveals letter by letter.
  const words = content.split(/\s+/).filter(Boolean);
  const byLetter = words.length === 1 && [...content].length <= 14;
  let index = 0;
  for (const row of rows) {
    const units: { value: string; offset: number }[] = [];
    if (!reveal) units.push({ value: row.line, offset: 0 });
    else {
      let prefix = '';
      for (const piece of byLetter ? [...row.line] : row.line.split(/(\s+)/)) {
        if (piece.trim()) units.push({ value: piece, offset: ctx.measureText(prefix).width });
        prefix += piece;
      }
    }
    for (const unit of units) {
      const progress = reveal ? clamp01((frame - index * stagger) / span) : 1;
      index += 1;
      if (progress <= 0) continue;
      ctx.save();
      ctx.globalAlpha *= clamp01(progress * 1.6);
      paintText(ctx, unit.value, row.left + unit.offset, row.y + (1 - easeOutExpo(progress)) * size * 0.55, text, size, fill, env);
      ctx.restore();
    }
  }
}

function paintText(ctx: CanvasRenderingContext2D, value: string, x: number, y: number, text: ClipText, size: number, fill: string | CanvasGradient, { scale, effects }: TextEnv) {
  if (effects.has('chromatic-aberration')) {
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    ctx.globalAlpha *= 0.7;
    ctx.fillStyle = '#ff005c'; ctx.fillText(value, x - size * 0.035, y);
    ctx.fillStyle = '#00e5ff'; ctx.fillText(value, x + size * 0.035, y);
    ctx.restore();
  }
  // A dark drop shadow lifts light text off busy backgrounds; dark text stays flat.
  if (luminance(text.color) > 0.45 && text.style !== 'pill') {
    ctx.shadowColor = 'rgba(0,0,0,0.42)'; ctx.shadowBlur = size * 0.22 * scale; ctx.shadowOffsetY = size * 0.04 * scale;
  }
  if (effects.has('glow') && text.style !== 'neon') { ctx.shadowColor = text.color; ctx.shadowBlur = size * 0.4 * scale; ctx.shadowOffsetY = 0; }
  switch (text.style) {
    case 'neon':
      ctx.shadowColor = text.color; ctx.shadowOffsetY = 0;
      ctx.fillStyle = text.color;
      ctx.shadowBlur = size * 0.6 * scale; ctx.fillText(value, x, y);
      ctx.shadowBlur = size * 0.2 * scale; ctx.fillText(value, x, y);
      ctx.shadowBlur = 0; ctx.fillStyle = mix(text.color, '#ffffff', 0.6); ctx.fillText(value, x, y);
      break;
    case 'outline':
      ctx.strokeStyle = text.color; ctx.lineWidth = Math.max(2, size * 0.03); ctx.lineJoin = 'round';
      ctx.strokeText(value, x, y);
      break;
    case 'pop':
      ctx.fillStyle = text.color2 ?? '#1a0b2e';
      ctx.fillText(value, x + size * 0.065, y + size * 0.065);
      ctx.shadowColor = 'transparent';
      ctx.fillStyle = text.color; ctx.fillText(value, x, y);
      break;
    default:
      ctx.fillStyle = fill;
      ctx.fillText(value, x, y);
  }
}
