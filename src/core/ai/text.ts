/** Small Vietnamese-aware helpers for reading a chat message. */
export const stripMarks = (value: string) => value.normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/đ/g, 'd').replace(/Đ/g, 'D');

export interface Matcher {
  text: string;
  has: (source: string) => boolean;
  starts: (source: string) => boolean;
  whole: (source: string) => boolean;
}

export function createMatcher(input: string): Matcher {
  const text = input.normalize('NFC').toLowerCase().trim();
  // Typed without tone marks ("sua chu"): compare against unmarked patterns.
  const plain = stripMarks(text) === text;
  const build = (source: string) => (plain ? stripMarks(source) : source);
  return {
    text,
    has: (source) => new RegExp(`(?<![\\p{L}\\p{N}])(?:${build(source)})(?![\\p{L}\\p{N}])`, 'u').test(text),
    starts: (source) => new RegExp(`^(?:${build(source)})(?![\\p{L}\\p{N}])`, 'u').test(text),
    whole: (source) => new RegExp(`^(?:${build(source)})[\\s!.,~:)]*$`, 'u').test(text),
  };
}

const QUOTED = /["“«]([^"“”«»]+)["”»]/g;
export const withoutQuotes = (input: string) => input.replace(QUOTED, ' … ');
export function extractQuotes(input: string) {
  return [...input.normalize('NFC').matchAll(QUOTED)].map((match) => ({ value: match[1].trim(), index: match.index })).filter((quote) => quote.value);
}

/** "15 giây", "10s", "1 phút" → seconds, kept within 3–120. */
export function detectDuration(input: string): number | undefined {
  const match = /(\d+(?:[.,]\d+)?)\s*(giây|giay|seconds?|secs?|s|phút|phut|minutes?|min)(?![\p{L}\p{N}])/iu.exec(input.normalize('NFC'));
  if (!match) return undefined;
  const value = Number(match[1].replace(',', '.'));
  const seconds = /^(ph|min)/i.test(match[2]) ? value * 60 : value;
  return Math.min(120, Math.max(3, Math.round(seconds)));
}

export type Aspect = '16:9' | '9:16' | '1:1';
export const SIZES: Record<Aspect, [number, number]> = { '16:9': [1920, 1080], '9:16': [1080, 1920], '1:1': [1080, 1080] };
export function detectAspect(input: string): Aspect | undefined {
  const m = createMatcher(input);
  if (m.has('9:16|dọc|tiktok|tik tok|reels|reel|shorts|story|vertical|portrait')) return '9:16';
  if (m.has('1:1|vuông|square')) return '1:1';
  if (m.has('16:9|ngang|youtube|landscape|horizontal')) return '16:9';
  return undefined;
}

export interface NamedColor { hex: string; name: string; }
// `standalone` words are unambiguous; `prefixed` ones only count after "màu", "chữ", "sang"…
const COLORS: (NamedColor & { standalone?: string; prefixed?: string })[] = [
  { hex: '#4dff88', name: 'xanh lá', standalone: 'xanh lá|green', prefixed: 'lục' },
  { hex: '#22e6ff', name: 'cyan', standalone: 'cyan|xanh lơ|xanh ngọc' },
  { hex: '#3b82f6', name: 'xanh dương', standalone: 'xanh dương|xanh nước biển|xanh biển|blue', prefixed: 'xanh' },
  { hex: '#d4af37', name: 'vàng kim', standalone: 'vàng kim|vàng đồng|gold' },
  { hex: '#ff4d5e', name: 'đỏ', standalone: 'red', prefixed: 'đỏ' },
  { hex: '#ffd23f', name: 'vàng', standalone: 'yellow', prefixed: 'vàng' },
  { hex: '#ff8a1f', name: 'cam', standalone: 'orange', prefixed: 'cam' },
  { hex: '#ff4fd8', name: 'hồng', standalone: 'pink|magenta', prefixed: 'hồng' },
  { hex: '#a855f7', name: 'tím', standalone: 'purple|violet', prefixed: 'tím' },
  { hex: '#ffffff', name: 'trắng', standalone: 'white', prefixed: 'trắng' },
  { hex: '#111114', name: 'đen', standalone: 'black', prefixed: 'đen' },
  { hex: '#a9744f', name: 'nâu', standalone: 'brown', prefixed: 'nâu' },
  { hex: '#9aa3ad', name: 'xám', standalone: 'gray|grey', prefixed: 'xám|ghi' },
];
export function findColor(input: string): NamedColor | undefined {
  const hex = /#[0-9a-f]{6}(?![0-9a-f])/i.exec(input)?.[0];
  if (hex) return { hex: hex.toLowerCase(), name: hex };
  const m = createMatcher(input);
  const found = COLORS.find((color) => (color.standalone && m.has(color.standalone)) || (color.prefixed && m.has(`(?:màu|chữ|tone|tông|nền|sang|thành|color|neon|ánh|đạo|nhấn|nút|đề|tô)\\s+(?:${color.prefixed})`)));
  return found ? { hex: found.hex, name: found.name } : undefined;
}
