import type { ClipGraphic, ClipText } from '../commands/projectCommands';
import type { ClipRole } from '../../types/project';
import { GENERIC, pickCopy } from './copy';
import { effect, graphic, key, rotate, textStyle, TRACKS, uid, type TextPart } from './layers';
import { measureTextBlock } from '../../engines/composition/textLayout';
import type { DirectorPlan, PlanStep } from './plan';
import { lengthScale, STACK_ORDER, stackPositions, type StackItem, type StackKind } from './stack';
import { createMatcher, detectAspect, detectDuration, extractQuotes, findColor, SIZES, withoutQuotes } from './text';
import { detectStyle, detectTopicTheme, ROTATION, THEMES } from './themes';

interface Scene { kicker?: string; headline: string; subtitle?: string; button?: string; align: 'center' | 'left'; start: number; length: number; }

/** Quoted text in the prompt, sorted into the part it was asked for. */
function quotedParts(prompt: string) {
  const input = prompt.normalize('NFC');
  const parts: { headlines: string[]; kicker?: string; subtitle?: string; button?: string } = { headlines: [] };
  for (const quote of extractQuotes(input)) {
    const before = createMatcher(input.slice(Math.max(0, quote.index - 22), quote.index));
    if (before.has('nút|button|cta|kêu gọi')) parts.button = quote.value;
    else if (before.has('phụ đề|mô tả|subtitle|slogan|dòng phụ')) parts.subtitle = quote.value;
    else if (before.has('nhãn|kicker')) parts.kicker = quote.value;
    else parts.headlines.push(quote.value);
  }
  return parts;
}

/** "quảng cáo quán cà phê Mộc 15 giây" → "Quán cà phê Mộc". */
function extractTopic(prompt: string): string | undefined {
  const input = prompt.normalize('NFC').replace(/["“«][^"“”«»]+["”»]/g, ' , ');
  const stop = '(?=\\s*(?:[,.;!?\\n(]|$)|\\s+(?:phong cách|tone|tông|màu|chữ|dọc|ngang|vuông|dài|thời lượng|trong|với|có|cho tiktok|tiktok|tik tok|reels|youtube|shorts|\\d+\\s*(?:giây|giay|s|phút)(?![\\p{L}])))';
  for (const lead of ['về', 'chủ đề', 'giới thiệu', 'quảng cáo', 'gioi thieu', 'quang cao', 'cho']) {
    const match = new RegExp(`(?<![\\p{L}\\p{N}])${lead}\\s+(.+?)${stop}`, 'iu').exec(input);
    const topic = match?.[1].trim().replace(/^(?:video|clip|intro|một|cái)\s+/iu, '');
    if (!topic || topic.length < 3) continue;
    if (/^(?:tôi|mình|em|anh|chị|tiktok|youtube|reels|facebook|instagram|video|một|\d)(?![\p{L}])/iu.test(topic)) continue;
    const short = topic.split(/\s+/).slice(0, 8).join(' ');
    return short[0].toLocaleUpperCase('vi') + short.slice(1);
  }
  return undefined;
}

const sceneCountFor = (seconds: number) => (seconds <= 6 ? 1 : seconds <= 11 ? 2 : seconds <= 24 ? 3 : seconds <= 45 ? 4 : 5);

/** Turns a description into the commands for a complete multi-scene video in a blank project. */
export function composeVideo(prompt: string, number: number): DirectorPlan {
  const input = prompt.normalize('NFC').trim();
  const bare = withoutQuotes(input);
  const m = createMatcher(bare);
  const seconds = detectDuration(bare) ?? 15;
  const aspect = detectAspect(bare) ?? '16:9';
  const [width, height] = SIZES[aspect];
  const frameRate = 30;
  const total = seconds * frameRate;
  const theme = THEMES[detectStyle(bare) ?? detectTopicTheme(input) ?? ROTATION[(number - 1) % ROTATION.length]];
  const chosen = findColor(bare);
  const quoted = quotedParts(input);
  const topic = extractTopic(input);
  const copy = pickCopy(input);
  // With no subject at all, keep the studio's own showcase titles.
  const main = quoted.headlines[0] ?? topic ?? (copy === GENERIC ? (theme.id === 'neon' ? 'Neon City' : 'Motion Studio') : copy.headline);

  // --- Script: hook, supporting points, call to action ---
  const count = quoted.headlines.length >= 2 ? Math.min(quoted.headlines.length, Math.floor(seconds / 2), 6) : sceneCountFor(seconds);
  const weights = Array.from({ length: count }, (_, i) => (i === 0 ? 1.25 : i === count - 1 ? 1.15 : 1));
  const weightSum = weights.reduce((sum, value) => sum + value, 0);
  const portrait = height > width;
  let cursor = 0;
  const scenes: Scene[] = weights.map((weight, i) => {
    const length = i === count - 1 ? total - cursor : Math.round((total * weight) / weightSum);
    const start = cursor;
    cursor += length;
    const last = i === count - 1;
    if (i === 0) return { start, length, align: 'center', kicker: quoted.kicker ?? copy.kicker, headline: main, subtitle: quoted.subtitle ?? copy.subtitle, button: count === 1 ? quoted.button ?? (copy.sells ? copy.button : undefined) : undefined };
    if (last) return { start, length, align: 'center', headline: quoted.headlines[i] ?? (quoted.headlines.length || topic ? main : copy.closing), subtitle: quoted.headlines.length || topic ? copy.closing : undefined, button: quoted.button ?? copy.button };
    const [headline, subtitle] = copy.points[(i - 1) % copy.points.length];
    return { start, length, align: !portrait && i % 2 === 1 ? 'left' : 'center', headline: quoted.headlines[i] ?? headline, subtitle: quoted.headlines[i] ? undefined : subtitle };
  });

  // --- Layout: one centred vertical stack per scene, in sequence pixels ---
  const unit = Math.min(width, height);
  const maxWidth = portrait ? 0.86 : width === height ? 0.84 : 0.76;
  const sizes = { kicker: Math.round(unit * 0.037), subtitle: Math.round(unit * 0.05), cta: Math.round(unit * 0.044) };
  function partsOf(scene: Scene) {
    const make = (part: TextPart, content: string, fontSize: number): ClipText => {
      const narrow = part === 'subtitle' && scene.align === 'center';
      const text: ClipText = { ...textStyle(theme, part), content, fontSize, align: scene.align, maxWidth: narrow ? (width > height ? 0.62 : 0.78) : maxWidth };
      return part === 'headline' && chosen ? { ...text, color: chosen.hex, color2: theme.accent2 } : text;
    };
    const base = Math.round(unit * (portrait ? 0.136 : width === height ? 0.128 : 0.158) * lengthScale(scene.headline) * (theme.id === 'promo' ? 1.12 : 1));
    let headline = make('headline', scene.headline, base);
    // A short title reads better on one line, so shrink it a little rather than wrap it.
    if ([...scene.headline].length <= 24) {
      const oneLine = [1, 0.92, 0.85, 0.78].map((factor) => make('headline', scene.headline, Math.round(base * factor))).find((text) => measureTextBlock(text, width).lines === 1);
      headline = oneLine ?? headline;
    }
    const texts: Partial<Record<TextPart, ClipText>> = { headline };
    if (scene.kicker) texts.kicker = make('kicker', scene.kicker, sizes.kicker);
    if (scene.subtitle) texts.subtitle = make('subtitle', scene.subtitle, sizes.subtitle);
    if (scene.button) texts.cta = make('cta', scene.button, sizes.cta);
    const items = STACK_ORDER.flatMap((kind): StackItem[] => (kind === 'line' ? [{ kind }] : texts[kind] ? [{ kind, text: texts[kind] }] : []));
    const positions = stackPositions(items, width, height);
    const at: Partial<Record<StackKind, number>> = {};
    items.forEach((item, i) => { at[item.kind] = positions[i]; });
    return { at, texts };
  }

  // --- Commands, collected per track so layers stack in the right order ---
  const buckets: Record<keyof typeof TRACKS | 'atmosphere2', PlanStep[]> = { background: [], atmosphere: [], atmosphere2: [], frame: [], ring: [], line: [], kicker: [], headline: [], subtitle: [], cta: [], transition: [], finish: [] };
  const shape = (bucket: keyof typeof buckets, trackName: string, trackKind: 'video' | 'effect', role: ClipRole, scene: number, start: number, length: number, name: string, value: ClipGraphic, reason: string) => {
    buckets[bucket].push({ command: { type: 'timeline.add-graphic-clip', clipId: uid(), trackName, trackKind, startFrame: start, durationFrames: length, name, graphic: value, meta: { role, scene } }, reason, log: true });
  };
  const label = (i: number) => (count > 1 ? `Cảnh ${i + 1}` : 'Video');

  scenes.forEach((scene, i) => {
    const { at, texts } = partsOf(scene);
    const last = i === count - 1;
    const leftEdge = (1 - maxWidth) / 2;
    shape('background', TRACKS.background, 'effect', 'background', i, scene.start, scene.length, `Nền ${label(i)}`, graphic('gradient', rotate(theme.background, i), { seed: number * 3 + i }), `${label(i)}: nền chuyển sắc ${theme.name}.`);

    const addText = (part: TextPart, delay: number) => {
      const text = texts[part];
      if (!text) return;
      const { content } = text;
      const clipId = uid();
      const start = scene.start + delay;
      const length = scene.length - delay;
      const y = at[part] ?? 0;
      const describe = { kicker: 'Nhãn', headline: 'Tiêu đề', subtitle: 'Phụ đề', cta: 'Nút kêu gọi' }[part];
      const steps = buckets[part];
      steps.push({ command: { type: 'timeline.add-text-clip', clipId, trackName: TRACKS[part], startFrame: start, durationFrames: length, text, transform: { x: 0, y, scaleX: 1, scaleY: 1, rotation: 0 }, meta: { role: part, scene: i } }, reason: `${label(i)}: ${describe.toLowerCase()} “${content}”.`, log: true });

      // Scenes fade out before the transition; the last one holds as the end card.
      const exit = last ? [] : [key(length - 9, 1, 'linear'), key(length - 1, 0, 'ease-in')];
      const animate = (property: 'opacity' | 'x' | 'y' | 'scale' | 'rotation', keyframes: ReturnType<typeof key>[], reason: string) => { steps.push({ command: { type: 'clip.set-keyframes', clipId, property, keyframes }, reason }); };
      if (part === 'headline') {
        steps.push({ command: { type: 'clip.set-effect', clipId, effect: effect('text-reveal', { stagger: 3, duration: 18 }) }, reason: 'Chữ hiện lần lượt từng từ.' });
        const zoom = m.has('zoom|phóng') ? 1.16 : 1.05;
        animate('scale', [key(0, 1), key(length - 1, zoom, 'linear')], 'Đẩy máy chậm (zoom nhẹ).');
        if (m.has('bay|trượt|từ trái|left|fly')) animate('x', [key(0, -width * 0.55), key(22, 0, 'ease-out-expo')], 'Chữ bay vào từ bên trái.');
        if (m.has('xoay|rotate')) animate('rotation', [key(0, -7), key(22, 0, 'ease-out-back')], 'Chữ xoay vào.');
        if (exit.length) animate('opacity', [key(0, 1, 'linear'), ...exit], 'Mờ dần trước khi chuyển cảnh.');
        if (theme.id === 'neon') steps.push({ command: { type: 'clip.set-effect', clipId, effect: effect('chromatic-aberration') }, reason: 'Viền lệch màu kiểu cyberpunk.' });
        else if (m.has('phát sáng|glow')) steps.push({ command: { type: 'clip.set-effect', clipId, effect: effect('glow') }, reason: 'Phát sáng tiêu đề.' });
      } else if (part === 'cta') {
        animate('scale', [key(0, 0.55), key(14, 1, 'ease-out-back'), ...(length > 60 ? [key(34, 1.05, 'ease-in-out'), key(54, 1, 'ease-in-out')] : [])], 'Nút nảy vào và nhấp nhẹ.');
        animate('opacity', [key(0, 0), key(8, 1)], 'Nút hiện ra.');
      } else {
        animate('opacity', [key(0, 0), key(14, 1), ...exit], `${describe} hiện dần.`);
        animate('y', [key(0, y + unit * 0.035), key(18, y, 'ease-out-expo')], `${describe} trượt lên.`);
      }
    };

    addText('kicker', 0);
    addText('headline', scene.kicker ? 4 : 0);
    addText('subtitle', 12);
    addText('cta', 18);

    const lineWidth = portrait ? 24 : 12;
    shape('line', TRACKS.line, 'video', 'decor', i, scene.start + 10, scene.length - 10, 'Đường nhấn', graphic('line', [theme.accent, theme.accent2], { x: scene.align === 'left' ? leftEdge * 100 + lineWidth / 2 : 50, y: 50 + ((at.line ?? 0) / height) * 100, w: lineWidth, h: 0.65, amount: 1 }), `${label(i)}: đường nhấn chạy ra.`);
    if (last && theme.ring) shape('ring', TRACKS.ring, 'video', 'decor', i, scene.start, scene.length, 'Vòng trang trí', graphic('ring', [theme.accent, theme.accent2], { w: 92, amount: 0.45 }), `${label(i)}: vòng tròn mở ra phía sau.`);
    if (i > 0) {
      const wipe = theme.transition === 'wipe';
      shape('transition', TRACKS.transition, 'effect', 'transition', i, scene.start - (wipe ? 9 : 1), wipe ? 18 : 12, wipe ? 'Quét chuyển cảnh' : 'Chớp chuyển cảnh', graphic(theme.transition, [theme.accent, theme.accent2], { amount: wipe ? 1 : 0.55 }), `Chuyển sang cảnh ${i + 1}: ${wipe ? 'quét màu' : 'chớp sáng'}.`);
    }
  });

  theme.atmosphere.forEach((kind, i) => {
    const y = kind === 'grid' ? 75 : kind === 'waves' ? 80 : kind === 'rays' ? 48 : 50;
    shape(i === 0 ? 'atmosphere' : 'atmosphere2', i === 0 ? TRACKS.atmosphere : `${TRACKS.atmosphere} ${i + 1}`, 'video', 'atmosphere', 0, 0, total, ATMOSPHERE_NAMES[kind] ?? kind, graphic(kind, [theme.accent, theme.accent2], { y, seed: number * 11 + i, amount: theme.atmosphereAmount }), `Lớp không gian: ${ATMOSPHERE_NAMES[kind] ?? kind}.`);
  });
  if (theme.frame) shape('frame', TRACKS.frame, 'video', 'decor', 0, 0, total, 'Khung viền', graphic('frame', [theme.accent], { amount: 0.8 }), 'Khung viền tinh tế.');
  shape('finish', TRACKS.finish, 'effect', 'finish', 0, 0, total, 'Viền tối + hạt phim', graphic('finish', theme.scanlines ? ['#000000', '#000000'] : ['#000000'], { amount: theme.finish }), 'Hoàn thiện: viền tối và hạt phim.');

  const title = main.length > 34 ? `${main.slice(0, 33).trim()}…` : main;
  const name = `#${number} ${title}`;
  const posterFrame = Math.max(0, Math.min(scenes[0].length - 14, Math.round(frameRate * 2.2)));
  const steps: PlanStep[] = [
    { command: { type: 'project.rename', name }, reason: 'Đặt tên dự án theo số thứ tự và tiêu đề.' },
    { command: { type: 'project.setup', sequenceName: 'AI Sequence', durationFrames: total, frameRate, width, height }, reason: `Khung ${aspect}, ${seconds} giây.` },
    ...Object.values(buckets).flat(),
    { command: { type: 'project.set-ai', ai: { number, prompt: input, theme: theme.id, posterFrame } }, reason: 'Ghi lại phong cách để chỉnh sửa về sau.' },
    { command: { type: 'timeline.set-playhead', frame: posterFrame }, reason: 'Đưa con trỏ tới khung đẹp nhất.' },
  ];

  const warnings: string[] = [];
  if (m.has('nhạc|music|âm thanh|audio|giọng đọc')) warnings.push('Mình chưa tự thêm nhạc hay giọng đọc: mở video, bấm Import media để đưa file âm thanh vào.');
  if (m.has('logo|hình ảnh|(?:chèn|thêm|kèm|có|dùng) (?:ảnh|hình)|ảnh của|footage')) warnings.push('Mình chưa tự chèn ảnh/logo: Import media trong trình Edit, ảnh sẽ nằm dưới lớp chữ.');
  if (!quoted.headlines.length) warnings.push(`Chữ trong video là chữ mẫu do mình viết. Đổi bằng: sửa tiêu đề thành "…"`);

  const orientation = aspect === '9:16' ? 'dọc 9:16' : aspect === '1:1' ? 'vuông 1:1' : 'ngang 16:9';
  return {
    intent: 'create',
    summary: { name, durationSeconds: seconds, frameRate, aspect, style: theme.name },
    decks: ['02 Video Editor', '03 Kinetic Type', '04 Motion', '06 Effects / Color'],
    steps,
    warnings,
    scenes: count,
    reply: [`Xong! Đã tạo dự án mới “${name}”: ${seconds} giây, ${orientation}, phong cách ${theme.name}, ${count} cảnh${chosen ? `, tiêu đề màu ${chosen.name}` : ''}.`, ...warnings, 'Bấm “Mở video” để xem. Muốn chỉnh, hãy nói “sửa …” hoặc bấm Trả lời.'].join('\n'),
  };
}

const ATMOSPHERE_NAMES: Partial<Record<ClipGraphic['kind'], string>> = { grid: 'Lưới phối cảnh', particles: 'Hạt sáng', orbs: 'Đốm sáng', rays: 'Tia sáng', waves: 'Sóng', confetti: 'Pháo giấy' };
