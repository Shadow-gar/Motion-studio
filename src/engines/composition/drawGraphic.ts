import type { Graphic } from '../../types/project';

/** Everything a procedural layer needs to draw itself. `scale` converts sequence pixels to canvas pixels. */
export interface GraphicEnv { frame: number; duration: number; width: number; height: number; scale: number; }

export const clamp01 = (value: number) => Math.max(0, Math.min(1, value));
export const easeOutExpo = (t: number) => (t >= 1 ? 1 : 1 - 2 ** (-10 * t));
const easeInOut = (t: number) => (t < 0.5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2);
const mod = (value: number, size: number) => ((value % size) + size) % size;

/** Small seeded generator: the same project always renders the same picture. */
export function random(seed: number) {
  let state = seed >>> 0 || 1;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function parseHex(color: string): [number, number, number] | undefined {
  const hex = /^#([0-9a-f]{3}|[0-9a-f]{6})$/i.exec(color)?.[1];
  if (!hex) return undefined;
  const value = parseInt(hex.length === 3 ? [...hex].map((c) => c + c).join('') : hex, 16);
  return [(value >> 16) & 255, (value >> 8) & 255, value & 255];
}
export function rgba(color: string, alpha: number) {
  const rgb = parseHex(color);
  return rgb ? `rgba(${rgb[0]}, ${rgb[1]}, ${rgb[2]}, ${clamp01(alpha)})` : color;
}
export function mix(from: string, to: string, amount: number) {
  const a = parseHex(from); const b = parseHex(to);
  if (!a || !b) return from;
  return `#${a.map((value, i) => Math.round(value + (b[i] - value) * amount).toString(16).padStart(2, '0')).join('')}`;
}
export function luminance(color: string) {
  const rgb = parseHex(color);
  return rgb ? (0.2126 * rgb[0] + 0.7152 * rgb[1] + 0.0722 * rgb[2]) / 255 : 1;
}

export function roundedRect(ctx: CanvasRenderingContext2D, x: number, y: number, width: number, height: number, radius: number) {
  const r = Math.max(0, Math.min(radius, width / 2, height / 2));
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + width, y, x + width, y + height, r);
  ctx.arcTo(x + width, y + height, x, y + height, r);
  ctx.arcTo(x, y + height, x, y, r);
  ctx.arcTo(x, y, x + width, y, r);
  ctx.closePath();
}

let noise: HTMLCanvasElement | undefined;
function noiseTile(): HTMLCanvasElement {
  if (noise) return noise;
  const tile = document.createElement('canvas');
  tile.width = tile.height = 160;
  const context = tile.getContext('2d');
  if (context) {
    const image = context.createImageData(160, 160);
    const next = random(7);
    for (let i = 0; i < image.data.length; i += 4) {
      const value = Math.floor(next() * 255);
      image.data[i] = image.data[i + 1] = image.data[i + 2] = value;
      image.data[i + 3] = 255;
    }
    context.putImageData(image, 0, 0);
  }
  noise = tile;
  return tile;
}

/** Edge darkening, optional scanlines and film grain. */
export function drawFinish(ctx: CanvasRenderingContext2D, env: GraphicEnv, amount: number, scanlines: boolean) {
  const { width: W, height: H, frame, scale } = env;
  const radius = Math.hypot(W, H) / 2;
  const vignette = ctx.createRadialGradient(W / 2, H / 2, radius * 0.42, W / 2, H / 2, radius);
  vignette.addColorStop(0, 'rgba(0,0,0,0)');
  vignette.addColorStop(1, `rgba(0,0,0,${0.72 * amount})`);
  ctx.fillStyle = vignette;
  ctx.fillRect(0, 0, W, H);
  if (scanlines) {
    const spacing = Math.max(8, 4 / scale);
    ctx.fillStyle = 'rgba(0,0,0,0.14)';
    for (let y = 0; y < H; y += spacing) ctx.fillRect(0, y, W, spacing * 0.4);
  }
  const pattern = ctx.createPattern(noiseTile(), 'repeat');
  if (pattern) {
    pattern.setTransform(new DOMMatrix().translate((frame * 61) % 160, (frame * 37) % 160).scale(2));
    ctx.save();
    ctx.globalAlpha *= 0.075 * amount;
    ctx.fillStyle = pattern;
    ctx.fillRect(0, 0, W, H);
    ctx.restore();
  }
}

export function drawGraphic(ctx: CanvasRenderingContext2D, graphic: Graphic, env: GraphicEnv) {
  const { frame, duration, width: W, height: H, scale } = env;
  const { colors, amount } = graphic;
  const unit = Math.min(W, H);
  const cx = (W * graphic.x) / 100;
  const cy = (H * graphic.y) / 100;
  const color = (index: number) => colors[index % colors.length];
  const next = random(graphic.seed);

  switch (graphic.kind) {
    case 'gradient': {
      const angle = (((graphic.seed * 47) % 360) + frame * 0.2) * (Math.PI / 180);
      const radius = Math.hypot(W, H) / 2;
      const dx = Math.cos(angle) * radius; const dy = Math.sin(angle) * radius;
      const fill = ctx.createLinearGradient(W / 2 - dx, H / 2 - dy, W / 2 + dx, H / 2 + dy);
      colors.forEach((stop, i) => fill.addColorStop(colors.length === 1 ? 0 : i / (colors.length - 1), stop));
      ctx.fillStyle = fill;
      ctx.fillRect(-W * 0.15, -H * 0.15, W * 1.3, H * 1.3);
      break;
    }
    case 'orbs': {
      for (let i = 0; i < 5; i += 1) {
        const phase = next() * Math.PI * 2; const bx = next(); const by = next(); const radius = unit * (0.3 + next() * 0.34);
        const x = bx * W + Math.sin(frame / 70 + phase) * unit * 0.1;
        const y = by * H + Math.cos(frame / 85 + phase) * unit * 0.1;
        const glow = ctx.createRadialGradient(x, y, 0, x, y, radius);
        glow.addColorStop(0, rgba(color(i), amount * 0.62));
        glow.addColorStop(1, rgba(color(i), 0));
        ctx.fillStyle = glow;
        ctx.fillRect(x - radius, y - radius, radius * 2, radius * 2);
      }
      break;
    }
    case 'grid': {
      const horizon = (H * graphic.y) / 100;
      const line = color(0); const sun = colors.length > 1 ? colors[1] : line;
      const radius = unit * 0.16;
      const disc = ctx.createLinearGradient(0, horizon - radius, 0, horizon);
      disc.addColorStop(0, rgba(sun, amount * 0.6));
      disc.addColorStop(1, rgba(line, amount * 0.3));
      ctx.fillStyle = disc;
      // The sun is drawn as stripes so it reads as a synthwave horizon.
      for (let y = 0; y < radius; y += radius / 9) {
        const top = horizon - radius + y; const half = Math.sqrt(Math.max(0, radius * radius - (radius - y) ** 2));
        ctx.fillRect(W / 2 - half, top, half * 2, (radius / 9) * (1 - (y / radius) * 0.55));
      }
      ctx.lineWidth = 2.5;
      ctx.strokeStyle = rgba(line, amount * 0.5);
      ctx.beginPath();
      for (let k = -16; k <= 16; k += 1) { ctx.moveTo(W / 2 + k * W * 0.012, horizon); ctx.lineTo(W / 2 + k * W * 0.15, H * 1.05); }
      ctx.stroke();
      for (let i = 0; i < 12; i += 1) {
        const t = (i + mod(frame * 0.045, 1)) / 12;
        const y = horizon + (H - horizon) * t * t;
        ctx.strokeStyle = rgba(line, amount * t);
        ctx.beginPath(); ctx.moveTo(-W * 0.1, y); ctx.lineTo(W * 1.1, y); ctx.stroke();
      }
      ctx.shadowColor = line; ctx.shadowBlur = 28 * scale;
      ctx.fillStyle = rgba(line, 0.9);
      ctx.fillRect(-W * 0.1, horizon - 2, W * 1.2, 4);
      break;
    }
    case 'particles': {
      const count = Math.round(30 + amount * 70);
      for (let i = 0; i < count; i += 1) {
        const px = next() * W; const py = next() * H; const speed = 0.4 + next() * 1.6; const size = 1.5 + next() * 4.5; const phase = next() * 6.28;
        ctx.fillStyle = rgba(color(i), (0.25 + 0.65 * Math.abs(Math.sin(frame / 20 + phase))) * amount);
        ctx.beginPath();
        ctx.arc(px + Math.sin(frame / 45 + phase) * 24, mod(py - frame * speed, H), size, 0, Math.PI * 2);
        ctx.fill();
      }
      break;
    }
    case 'rays': {
      const reach = Math.hypot(W, H);
      const step = (Math.PI * 2) / 28; const spin = frame * 0.004;
      ctx.fillStyle = rgba(color(0), amount * 0.2);
      for (let i = 0; i < 28; i += 2) {
        ctx.beginPath(); ctx.moveTo(cx, cy); ctx.arc(cx, cy, reach, i * step + spin, (i + 1) * step + spin); ctx.closePath(); ctx.fill();
      }
      const core = ctx.createRadialGradient(cx, cy, 0, cx, cy, unit * 0.6);
      core.addColorStop(0, rgba(color(1), amount * 0.55));
      core.addColorStop(1, rgba(color(1), 0));
      ctx.fillStyle = core;
      ctx.fillRect(0, 0, W, H);
      break;
    }
    case 'waves': {
      for (let layer = 0; layer < 3; layer += 1) {
        ctx.beginPath(); ctx.moveTo(-40, H * 1.15);
        for (let x = -40; x <= W + 80; x += 40) ctx.lineTo(x, cy + layer * H * 0.055 + Math.sin(x / (170 + layer * 40) + frame / (28 + layer * 6) + layer * 2) * H * 0.022);
        ctx.lineTo(W + 80, H * 1.15); ctx.closePath();
        ctx.fillStyle = rgba(color(layer), amount * (0.22 + layer * 0.14));
        ctx.fill();
      }
      break;
    }
    case 'confetti': {
      const count = Math.round(30 + amount * 60);
      for (let i = 0; i < count; i += 1) {
        const px = next() * W; const py = next() * H * 1.15; const speed = 2 + next() * 4.5; const phase = next() * 6.28; const size = unit * (0.008 + next() * 0.01); const spin = next() - 0.5;
        const x = px + Math.sin(frame / 22 + phase) * 36; const y = mod(py + frame * speed, H * 1.15) - H * 0.07;
        // Pieces passing behind the titles fade, so the words stay easy to read.
        const behindText = Math.hypot((x - W / 2) / (W * 0.4), (y - H / 2) / (H * 0.24)) < 1;
        ctx.save();
        ctx.translate(x, y);
        ctx.rotate(frame * spin * 0.18 + phase);
        ctx.globalAlpha *= behindText ? 0.16 : 1;
        ctx.fillStyle = color(i);
        ctx.fillRect(-size / 2, -size, size, size * 2 * (0.25 + 0.75 * Math.abs(Math.cos(frame / 9 + phase))));
        ctx.restore();
      }
      break;
    }
    case 'line': {
      const grow = easeOutExpo(clamp01(frame / 22)) * clamp01((duration - frame) / 8);
      const width = ((W * graphic.w) / 100) * grow; const height = Math.max(4, (H * graphic.h) / 100);
      if (width < 1) break;
      const fill = ctx.createLinearGradient(cx - width / 2, 0, cx + width / 2, 0);
      colors.forEach((stop, i) => fill.addColorStop(colors.length === 1 ? 0 : i / (colors.length - 1), stop));
      ctx.shadowColor = color(0); ctx.shadowBlur = 18 * scale;
      ctx.fillStyle = fill;
      roundedRect(ctx, cx - width / 2, cy - height / 2, width, height, height / 2);
      ctx.fill();
      break;
    }
    case 'frame': {
      const inset = unit * 0.045; const width = W - inset * 2; const height = H - inset * 2;
      const perimeter = 2 * (width + height);
      ctx.strokeStyle = rgba(color(0), amount); ctx.lineWidth = 3;
      ctx.setLineDash([perimeter * easeInOut(clamp01(frame / 45)) + 0.01, perimeter]);
      ctx.strokeRect(inset, inset, width, height);
      ctx.strokeStyle = rgba(color(0), amount * 0.45); ctx.lineWidth = 1.5;
      ctx.strokeRect(inset + 14, inset + 14, width - 28, height - 28);
      ctx.setLineDash([]);
      break;
    }
    case 'ring': {
      const radius = (unit * graphic.w) / 200;
      const open = easeOutExpo(clamp01(frame / 30));
      ctx.lineCap = 'round';
      ctx.lineWidth = Math.max(3, radius * 0.022); ctx.strokeStyle = rgba(color(0), amount);
      ctx.beginPath(); ctx.arc(cx, cy, radius * (0.8 + 0.2 * open), frame * 0.012, frame * 0.012 + Math.PI * 1.55 * open); ctx.stroke();
      ctx.setLineDash([radius * 0.02, radius * 0.09]); ctx.strokeStyle = rgba(color(1), amount * 0.8);
      ctx.beginPath(); ctx.arc(cx, cy, radius * 1.13 * (0.6 + 0.4 * open), -frame * 0.01, -frame * 0.01 + Math.PI * 2); ctx.stroke();
      ctx.setLineDash([]);
      break;
    }
    case 'wipe': {
      // A slanted band crosses the frame and fully covers it halfway, hiding the scene cut.
      const t = easeInOut(clamp01((frame + 0.5) / duration));
      const skew = H * 0.35; const band = W * 1.5 + skew;
      const left = -band - skew + (W + band + skew * 2) * t;
      const slant = (x: number, size: number, fill: string) => {
        ctx.fillStyle = fill;
        ctx.beginPath(); ctx.moveTo(x + skew / 2, -H * 0.05); ctx.lineTo(x + size + skew / 2, -H * 0.05); ctx.lineTo(x + size - skew / 2, H * 1.05); ctx.lineTo(x - skew / 2, H * 1.05); ctx.closePath(); ctx.fill();
      };
      slant(left - W * 0.14, band, color(1));
      slant(left, band, color(0));
      break;
    }
    case 'flash': {
      ctx.fillStyle = rgba(color(0), amount * (1 - clamp01(frame / duration)));
      ctx.fillRect(-W * 0.1, -H * 0.1, W * 1.2, H * 1.2);
      break;
    }
    case 'finish': drawFinish(ctx, env, amount, colors.length > 1); break;
  }
}
