import type { GraphicKind } from '../../types/project';
import { createMatcher } from './text';

export type ThemeId = 'neon' | 'minimal' | 'luxury' | 'promo' | 'tech' | 'nature' | 'sunset' | 'festive';
export interface Theme {
  id: ThemeId;
  name: string;
  /** Background gradient stops. */
  background: [string, string, string];
  accent: string; accent2: string;
  title: string; muted: string; buttonText: string;
  font: string; weight: number; headlineStyle: 'plain' | 'neon' | 'gradient' | 'pop'; uppercase: boolean;
  atmosphere: GraphicKind[]; atmosphereAmount: number;
  transition: 'wipe' | 'flash';
  finish: number;
  scanlines?: boolean; frame?: boolean; ring?: boolean;
  /** Words that name this style outright, and words that merely suggest it by topic. */
  style: string; topic: string;
}

export const BODY_FONT = '"Be Vietnam Pro", system-ui, sans-serif';

export const THEMES: Record<ThemeId, Theme> = {
  neon: {
    id: 'neon', name: 'Cyberpunk neon', background: ['#07051a', '#1d0b3f', '#04192c'], accent: '#22e6ff', accent2: '#ff2bd6',
    title: '#22e6ff', muted: '#c9d4ff', buttonText: '#0a0620', font: '"Chakra Petch", "Be Vietnam Pro", sans-serif', weight: 700, headlineStyle: 'neon', uppercase: true,
    atmosphere: ['grid', 'particles'], atmosphereAmount: 0.75, transition: 'flash', finish: 0.8, scanlines: true,
    style: 'cyberpunk|cyber|neon', topic: 'game|gaming|esport|hacker|công nghệ tương lai',
  },
  minimal: {
    id: 'minimal', name: 'Tối giản', background: ['#f7f4ef', '#ebe5dc', '#f3efe8'], accent: '#ff5a36', accent2: '#ffb199',
    title: '#161618', muted: '#55524d', buttonText: '#ffffff', font: BODY_FONT, weight: 800, headlineStyle: 'plain', uppercase: false,
    atmosphere: ['orbs'], atmosphereAmount: 0.28, transition: 'wipe', finish: 0.12, ring: true,
    style: 'tối giản|minimal|minimalist|đơn giản|sạch sẽ', topic: 'portfolio|cv|hồ sơ',
  },
  luxury: {
    id: 'luxury', name: 'Sang trọng', background: ['#0b0a08', '#221c12', '#100d09'], accent: '#d4af37', accent2: '#fbeeb8',
    title: '#e9cd72', muted: '#d9d0b8', buttonText: '#161106', font: '"Playfair Display", Georgia, serif', weight: 700, headlineStyle: 'gradient', uppercase: false,
    atmosphere: ['particles'], atmosphereAmount: 0.45, transition: 'wipe', finish: 0.8, frame: true,
    style: 'sang trọng|luxury|cao cấp|đẳng cấp|quý phái|thanh lịch', topic: 'cưới|đám cưới|wedding|trang sức|bất động sản|căn hộ|nước hoa',
  },
  promo: {
    id: 'promo', name: 'Khuyến mãi', background: ['#ff2453', '#ff5a1f', '#ff9500'], accent: '#ffe600', accent2: '#2a0a3a',
    title: '#ffffff', muted: '#fff4e0', buttonText: '#2a0a3a', font: 'Anton, "Be Vietnam Pro", sans-serif', weight: 400, headlineStyle: 'pop', uppercase: true,
    atmosphere: ['rays', 'confetti'], atmosphereAmount: 0.6, transition: 'wipe', finish: 0.25,
    style: 'khuyến mãi|năng động|sôi động|bùng nổ', topic: 'sale|giảm giá|ưu đãi|xả kho|black friday|flash sale|deal|khai trương',
  },
  tech: {
    id: 'tech', name: 'Công nghệ', background: ['#04121f', '#0b3152', '#061a2e'], accent: '#2dd4bf', accent2: '#60a5fa',
    title: '#f2f8ff', muted: '#b9cde3', buttonText: '#04121f', font: BODY_FONT, weight: 800, headlineStyle: 'gradient', uppercase: false,
    atmosphere: ['orbs', 'particles'], atmosphereAmount: 0.55, transition: 'wipe', finish: 0.5, ring: true,
    style: 'công nghệ|tech|hiện đại|corporate|doanh nghiệp', topic: 'app|ứng dụng|phần mềm|website|startup|khóa học|lập trình|trí tuệ nhân tạo',
  },
  nature: {
    id: 'nature', name: 'Thiên nhiên', background: ['#0c2a1f', '#23664a', '#123b2b'], accent: '#d9f99d', accent2: '#fcd34d',
    title: '#f7fee7', muted: '#d5ead3', buttonText: '#0c2a1f', font: '"Playfair Display", Georgia, serif', weight: 700, headlineStyle: 'plain', uppercase: false,
    atmosphere: ['orbs', 'waves'], atmosphereAmount: 0.55, transition: 'wipe', finish: 0.45,
    style: 'thiên nhiên|nature|nhẹ nhàng|organic', topic: 'cây|rừng|hữu cơ|spa|yoga|trà|môi trường|nông sản',
  },
  sunset: {
    id: 'sunset', name: 'Hoàng hôn', background: ['#2a1458', '#b7457c', '#ff9567'], accent: '#ffe29a', accent2: '#ff7aa2',
    title: '#fffaf3', muted: '#fde9e1', buttonText: '#3a1548', font: BODY_FONT, weight: 800, headlineStyle: 'gradient', uppercase: false,
    atmosphere: ['orbs', 'waves'], atmosphereAmount: 0.5, transition: 'wipe', finish: 0.35, ring: true,
    style: 'hoàng hôn|sunset|ấm áp|lãng mạn|pastel', topic: 'du lịch|travel|tour|biển|cà phê|coffee|cafe|mùa hè|kỷ niệm|vlog',
  },
  festive: {
    id: 'festive', name: 'Lễ hội', background: ['#4d0710', '#a5101f', '#33040a'], accent: '#ffd166', accent2: '#fff1c1',
    title: '#ffdf8a', muted: '#ffe9d6', buttonText: '#4d0710', font: '"Playfair Display", Georgia, serif', weight: 700, headlineStyle: 'gradient', uppercase: false,
    atmosphere: ['particles', 'confetti'], atmosphereAmount: 0.5, transition: 'flash', finish: 0.55, frame: true,
    style: 'lễ hội|festive', topic: 'tết|năm mới|new year|giáng sinh|noel|christmas|sinh nhật|birthday|chúc mừng|trung thu',
  },
};

/** Order used when a prompt names no style, so consecutive projects still look different. */
export const ROTATION: ThemeId[] = ['neon', 'sunset', 'tech', 'luxury', 'promo', 'nature', 'minimal'];

export const isThemeId = (value: string | undefined): value is ThemeId => Boolean(value && value in THEMES);

export function detectStyle(input: string): ThemeId | undefined {
  const m = createMatcher(input);
  return Object.values(THEMES).find((theme) => m.has(theme.style))?.id;
}
export function detectTopicTheme(input: string): ThemeId | undefined {
  const m = createMatcher(input);
  // Sales and holidays win over the product being sold.
  const order: ThemeId[] = ['promo', 'festive', 'luxury', 'nature', 'tech', 'sunset', 'neon', 'minimal'];
  return order.find((id) => m.has(THEMES[id].topic));
}
