import type { ClipGraphic, ClipPatch, ClipText, ProjectCommand } from '../commands/projectCommands';
import { getActiveSequence } from '../project/createProject';
import { luminance, mix } from '../../engines/composition/drawGraphic';
import type { ClipRole, GraphicKind, ProjectDocument, TimelineClip } from '../../types/project';
import { effect, graphic, key, rotate, textStyle, TRACKS, uid } from './layers';
import type { DirectorPlan, PlanStep } from './plan';
import { lengthScale, STACK_ORDER, stackPositions, type StackItem } from './stack';
import { createMatcher, detectAspect, detectDuration, extractQuotes, findColor, SIZES, withoutQuotes } from './text';
import { detectStyle, isThemeId, THEMES, type ThemeId } from './themes';

const PROPERTIES = ['opacity', 'x', 'y', 'scale', 'rotation'] as const;
const ROLE_NAMES = { headline: 'tiêu đề', subtitle: 'phụ đề', cta: 'nút', kicker: 'nhãn' } as const;
type TextRole = keyof typeof ROLE_NAMES;
const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);
const escapePattern = (value: string) => value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

export const EDIT_EXAMPLES = 'Ví dụ: sửa tiêu đề thành "…" · đổi màu chữ sang vàng · chữ to hơn · zoom nhanh hơn · video dài 20 giây · đổi sang dọc · đổi phong cách tối giản · bỏ phụ đề · thêm pháo giấy · sửa cảnh 2 màu đỏ';

/**
 * Edits an existing video. Changes are made on a draft of the timeline first and then
 * turned into the smallest set of commands, so manual tweaks elsewhere are kept.
 */
export function reviseVideo(prompt: string, project: ProjectDocument): DirectorPlan {
  const input = prompt.normalize('NFC').trim();
  const bare = withoutQuotes(input);
  const m = createMatcher(bare);
  const quotes = extractQuotes(input).map((quote) => quote.value);
  const sequence = getActiveSequence(project);
  const draft = structuredClone(sequence);
  const fps = draft.frameRate;
  let themeId = project.ai?.theme;
  let poster = project.ai?.posterFrame ?? Math.min(draft.durationFrames - 1, fps * 2);
  const theme = () => THEMES[isThemeId(themeId) ? themeId : 'neon'];

  const removed = new Set<string>();
  const notes = new Map<string, string>();
  const additions: PlanStep[] = [];
  const changes: string[] = [];
  const warnings: string[] = [];

  const clips = () => draft.tracks.filter((track) => !track.locked).flatMap((track) => track.clips).filter((clip) => !removed.has(clip.id));
  const note = (clip: TimelineClip, text: string) => { notes.set(clip.id, notes.has(clip.id) ? `${notes.get(clip.id)} ${text}` : text); };

  // --- Which scene and which text is meant ---
  const backgrounds = draft.tracks.flatMap((track) => track.clips).filter((clip) => clip.ai?.role === 'background').sort((a, b) => a.startFrame - b.startFrame);
  const sceneAt = (frame: number) => backgrounds.find((clip) => frame >= clip.startFrame && frame < clip.startFrame + clip.durationFrames)?.ai?.scene ?? 0;
  const numbered = /(?<!\p{L})(?:cảnh|canh|scene)\s*(?:số\s*)?(\d+)/u.exec(m.text)?.[1];
  let scope: number | undefined;
  if (numbered) scope = Number(numbered) - 1;
  else if (m.has('cảnh đầu|đoạn đầu|mở đầu')) scope = 0;
  else if (m.has('cảnh cuối|đoạn cuối|cảnh kết|đoạn kết')) scope = Math.max(0, backgrounds.length - 1);
  else if (m.has('cảnh này|đoạn này')) scope = sceneAt(draft.playheadFrame);
  if (scope !== undefined && backgrounds.length && (scope < 0 || scope >= backgrounds.length)) {
    return result([], `“${project.name}” chỉ có ${backgrounds.length} cảnh nên mình chưa sửa gì.`);
  }
  const role: TextRole | undefined = m.has('tiêu đề|title|headline|tựa đề|chữ chính') ? 'headline'
    : m.has('phụ đề|mô tả|subtitle|dòng phụ|chữ phụ|slogan') ? 'subtitle'
      : m.has('nút|cta|button|kêu gọi') ? 'cta'
        : m.has('nhãn|kicker|dòng trên') ? 'kicker' : undefined;
  const inScope = (clip: TimelineClip) => scope === undefined || clip.ai?.scene === scope;
  const roleOf = (clip: TimelineClip) => clip.ai?.role ?? 'headline';
  const texts = (wanted?: ClipRole) => clips().filter((clip) => clip.text && inScope(clip) && (!wanted || roleOf(clip) === wanted));
  const hasKind = (kind: GraphicKind) => clips().some((clip) => clip.graphic?.kind === kind);

  const addGraphic = (trackName: string, trackKind: 'video' | 'effect', clipRole: ClipRole, scene: number, start: number, length: number, name: string, value: ClipGraphic, reason: string) => {
    additions.push({ command: { type: 'timeline.add-graphic-clip', clipId: uid(), trackName, trackKind, startFrame: Math.max(0, start), durationFrames: Math.max(1, length), name, graphic: value, meta: { role: clipRole, scene } }, reason, log: true });
  };
  const patchText = (clip: TimelineClip, patch: Partial<ClipText>, reason: string) => {
    if (!clip.text) return;
    clip.text = { ...clip.text, ...patch };
    note(clip, reason);
  };

  const removes = m.has('xóa|xoá|bỏ|gỡ|tắt|remove|delete');
  const adds = m.has('thêm|chèn|add');

  // --- Remove layers or effects ---
  if (removes) {
    const drop = (match: (clip: TimelineClip) => boolean, label: string) => {
      const hits = clips().filter((clip) => inScope(clip) && match(clip));
      if (!hits.length) return;
      for (const clip of hits) { removed.add(clip.id); note(clip, `Xóa ${label}.`); }
      changes.push(`xóa ${label}`);
    };
    if (quotes.length) drop((clip) => quotes.some((quote) => clip.text?.content.toLowerCase().includes(quote.toLowerCase()) ?? false), `chữ “${quotes[0]}”`);
    else {
      if (role) drop((clip) => Boolean(clip.text) && roleOf(clip) === role, ROLE_NAMES[role]);
      const layers: [string, (clip: TimelineClip) => boolean, string][] = [
        ['chuyển cảnh|transition', (clip) => clip.ai?.role === 'transition', 'chuyển cảnh'],
        ['hạt(?!\\s+phim)|particles|bụi', (clip) => clip.graphic?.kind === 'particles', 'hạt sáng'],
        ['pháo giấy|confetti', (clip) => clip.graphic?.kind === 'confetti', 'pháo giấy'],
        ['lưới|grid', (clip) => clip.graphic?.kind === 'grid', 'lưới nền'],
        ['tia sáng|tia|rays', (clip) => clip.graphic?.kind === 'rays', 'tia sáng'],
        ['sóng|waves', (clip) => clip.graphic?.kind === 'waves', 'sóng'],
        ['đốm sáng|đốm|orbs', (clip) => clip.graphic?.kind === 'orbs', 'đốm sáng'],
        ['khung viền|viền khung|khung|frame', (clip) => clip.graphic?.kind === 'frame', 'khung viền'],
        ['vòng tròn|vòng|ring', (clip) => clip.graphic?.kind === 'ring', 'vòng tròn'],
        ['đường kẻ|đường nhấn|gạch chân|gạch|line', (clip) => clip.graphic?.kind === 'line', 'đường nhấn'],
        ['viền tối|vignette|grain|nhiễu|hạt phim|sọc|scanline', (clip) => clip.graphic?.kind === 'finish', 'viền tối và hạt phim'],
      ];
      for (const [pattern, match, label] of layers) if (m.has(pattern)) drop(match, label);
      if (m.has('glow|phát sáng')) {
        const lit = texts(role).filter((clip) => clip.text?.style === 'neon' || clip.effects.some((item) => item.type === 'glow'));
        for (const clip of lit) {
          clip.effects = clip.effects.filter((item) => item.type !== 'glow');
          patchText(clip, clip.text?.style === 'neon' ? { style: 'plain' } : {}, 'Tắt phát sáng.');
        }
        if (lit.length) changes.push('tắt phát sáng');
      }
      if (m.has('zoom|phóng to')) {
        const zooming = texts(role).filter((clip) => clip.keyframes.scale.length);
        for (const clip of zooming) { clip.keyframes.scale = []; note(clip, 'Bỏ zoom.'); }
        if (zooming.length) changes.push('bỏ zoom');
      }
      if (!changes.length && m.has('hiệu ứng|effect')) {
        drop((clip) => ['atmosphere', 'transition', 'finish', 'decor'].includes(clip.ai?.role ?? ''), 'các hiệu ứng nền');
        for (const clip of texts()) if (clip.effects.length) { clip.effects = []; note(clip, 'Bỏ hiệu ứng chữ.'); }
      }
    }
  }

  // --- New style ---
  const style = detectStyle(bare);
  if (style && style !== themeId && !removes && (!adds || m.has('phong cách|style|theme'))) restyle(style);

  // --- Length and frame shape ---
  if (!adds) {
    const current = draft.durationFrames / fps;
    const seconds = detectDuration(bare);
    let target: number | undefined;
    if (seconds !== undefined && m.has('thời lượng|video|clip|kéo dài|rút|dài|ngắn|còn|thành|lên|xuống|tổng')) target = seconds;
    else if (seconds === undefined && m.has('dài hơn|longer|kéo dài')) target = Math.min(120, Math.round(current * 1.5));
    else if (seconds === undefined && m.has('ngắn hơn|shorter|rút ngắn')) target = Math.max(3, Math.round(current / 1.5));
    if (target !== undefined && target * fps !== draft.durationFrames) retime(Math.round(target * fps));
    const aspect = detectAspect(bare);
    if (aspect) {
      const [width, height] = SIZES[aspect];
      if (width !== draft.width || height !== draft.height) resize(width, height, aspect);
    }
  }

  // --- Add layers or effects ---
  if (adds) {
    const scene = scope ?? sceneAt(draft.playheadFrame);
    const background = backgrounds.find((clip) => clip.ai?.scene === scene);
    const start = background?.startFrame ?? 0;
    const length = background?.durationFrames ?? draft.durationFrames;
    const wording = quotes.length ? quotes[quotes.length - 1] : role === 'cta' ? 'Tìm hiểu thêm' : undefined;
    if (wording) {
      const part: TextRole = role ?? 'subtitle';
      const clipId = uid();
      const color = findColor(bare);
      const portrait = draft.height > draft.width;
      const text: ClipText = { ...textStyle(theme(), part), content: wording, fontSize: Math.round(Math.min(draft.width, draft.height) * (part === 'headline' ? 0.12 : 0.05)), align: 'center', maxWidth: portrait ? 0.86 : 0.76 };
      if (color) Object.assign(text, part === 'cta' ? { color2: color.hex } : { color: color.hex });
      const y = Math.round(draft.height * (part === 'kicker' ? -0.3 : part === 'headline' ? 0.24 : 0.33));
      additions.push({ command: { type: 'timeline.add-text-clip', clipId, trackName: `${TRACKS[part]} +`, startFrame: start, durationFrames: length, text, transform: { x: 0, y, scaleX: 1, scaleY: 1, rotation: 0 }, meta: { role: part, scene } }, reason: `Thêm ${ROLE_NAMES[part]} “${wording}”.`, log: true });
      additions.push({ command: { type: 'clip.set-keyframes', clipId, property: 'opacity', keyframes: [key(0, 0), key(14, 1)] }, reason: 'Chữ mới hiện dần.' });
      changes.push(`thêm ${ROLE_NAMES[part]} “${wording}”`);
    }
    if (m.has('glow|phát sáng|neon')) {
      const targets = texts(role ?? 'headline');
      for (const clip of targets) { clip.effects = [...clip.effects.filter((item) => item.type !== 'glow'), effect('glow')]; note(clip, 'Thêm phát sáng.'); }
      if (targets.length) changes.push('thêm phát sáng');
    }
    const atmospheres: [string, GraphicKind, string][] = [['hạt(?!\\s+phim)|particles|tuyết|snow', 'particles', 'hạt sáng'], ['pháo giấy|confetti', 'confetti', 'pháo giấy']];
    for (const [pattern, kind, label] of atmospheres) {
      if (!m.has(pattern)) continue;
      if (hasKind(kind)) { warnings.push(`Video đã có ${label} rồi.`); continue; }
      addGraphic(`${TRACKS.atmosphere} +`, 'video', 'atmosphere', 0, 0, draft.durationFrames, label, graphic(kind, m.has('tuyết|snow') ? ['#ffffff'] : [theme().accent, theme().accent2], { amount: 0.7, seed: 5 }), `Thêm ${label}.`);
      changes.push(`thêm ${label}`);
    }
    if (m.has('viền tối|vignette|grain|nhiễu|hạt phim')) {
      if (hasKind('finish')) warnings.push('Video đã có viền tối và hạt phim rồi.');
      else {
      addGraphic(TRACKS.finish, 'effect', 'finish', 0, 0, draft.durationFrames, 'Viền tối + hạt phim', graphic('finish', ['#000000'], { amount: 0.7 }), 'Thêm viền tối và hạt phim.');
      changes.push('thêm viền tối và hạt phim');
      }
    }
    if (m.has('chuyển cảnh|transition')) {
      if (backgrounds.length < 2) warnings.push('Video chỉ có một cảnh nên không cần chuyển cảnh.');
      else if (clips().some((clip) => clip.ai?.role === 'transition')) warnings.push('Video đã có chuyển cảnh rồi.');
      else {
        for (const next of backgrounds.slice(1)) addGraphic(TRACKS.transition, 'effect', 'transition', next.ai?.scene ?? 0, next.startFrame - 9, 18, 'Quét chuyển cảnh', graphic('wipe', [theme().accent, theme().accent2], { amount: 1 }), 'Thêm chuyển cảnh.');
        changes.push('thêm chuyển cảnh');
      }
    }
    if (m.has('zoom|phóng')) {
      const targets = texts(role ?? 'headline');
      for (const clip of targets) { clip.keyframes.scale = [key(0, 1), key(clip.durationFrames - 1, 1.18, 'linear')]; note(clip, 'Thêm zoom.'); }
      if (targets.length) changes.push('thêm zoom');
    }
  }

  // --- Wording ---
  if (!adds && !removes) {
    if (quotes.length >= 2 && m.has('thành|sang|bằng')) {
      const [from, to] = quotes;
      const hits = texts().filter((clip) => clip.text?.content.toLowerCase().includes(from.toLowerCase()));
      for (const clip of hits) swap(clip, (clip.text?.content ?? '').replace(new RegExp(escapePattern(from), 'giu'), to));
      if (hits.length) changes.push(`“${from}” → “${to}”`);
      else warnings.push(`Không tìm thấy chữ “${from}”.`);
    } else if (quotes.length) replaceRole(role ?? 'headline', quotes[quotes.length - 1]);
    else if (role && m.has('đổi|sửa|thay|viết|chỉnh|change|replace') && !m.has('màu') && !findColor(bare)) {
      const value = /(?:thành|thanh|sang|là|:)\s+(.+)$/iu.exec(input)?.[1].trim();
      if (value && !/^(?:phong cách|dọc|ngang|vuông|to|nhỏ|nhanh|chậm|\d)(?!\p{L})/iu.test(value) && !detectStyle(value)) replaceRole(role, value);
    }
  }

  // --- Colour ---
  const color = findColor(bare);
  if (color && !removes && !(adds && (quotes.length || role === 'cta'))) {
    const soft = mix(color.hex, '#ffffff', 0.45);
    const reason = `Đổi màu sang ${color.name}.`;
    if (m.has('nền|background')) {
      const dark = [mix(color.hex, '#05050a', 0.78), mix(color.hex, '#05050a', 0.45), mix(color.hex, '#05050a', 0.85)];
      for (const clip of clips().filter((item) => inScope(item) && item.ai?.role === 'background')) {
        if (clip.graphic) { clip.graphic = { ...clip.graphic, colors: rotate(dark, clip.ai?.scene ?? 0) }; note(clip, reason); }
      }
      // Dark titles would vanish on a darkened background.
      for (const clip of texts()) if (roleOf(clip) !== 'cta' && luminance(clip.text?.color ?? '#ffffff') < 0.4) patchText(clip, { color: '#ffffff' }, 'Đổi chữ sang trắng cho dễ đọc.');
      changes.push(`nền màu ${color.name}`);
    } else if (m.has('chủ đạo|màu nhấn|điểm nhấn|accent|tông|tone')) {
      for (const clip of clips().filter(inScope)) {
        if (clip.graphic && clip.ai?.role !== 'background' && clip.ai?.role !== 'finish') { clip.graphic = { ...clip.graphic, colors: [color.hex, soft] }; note(clip, reason); }
        else if (roleOf(clip) === 'cta') patchText(clip, { color2: color.hex, color: luminance(color.hex) > 0.55 ? '#111114' : '#ffffff' }, reason);
        else if (roleOf(clip) === 'headline' || roleOf(clip) === 'kicker') patchText(clip, { color: color.hex, ...(clip.text?.style === 'gradient' ? { color2: soft } : {}) }, reason);
      }
      changes.push(`màu chủ đạo ${color.name}`);
    } else if (role === 'cta') {
      for (const clip of texts('cta')) patchText(clip, { color2: color.hex, color: luminance(color.hex) > 0.55 ? '#111114' : '#ffffff' }, reason);
      changes.push(`màu nút ${color.name}`);
    } else {
      const targets = texts(role).filter((clip) => roleOf(clip) !== 'cta');
      for (const clip of targets) patchText(clip, { color: color.hex, ...(clip.text?.style === 'gradient' ? { color2: soft } : {}) }, reason);
      if (targets.length) changes.push(`${role ? ROLE_NAMES[role] : 'chữ'} màu ${color.name}`);
    }
  }

  // --- Size ---
  const bigger = m.has('to hơn|lớn hơn|bigger|larger|tăng cỡ|tăng kích thước|to lên');
  const smaller = m.has('nhỏ hơn|bé hơn|smaller|giảm cỡ|giảm kích thước|thu nhỏ|nhỏ lại|bé lại');
  if ((bigger || smaller) && !(adds && quotes.length)) {
    const targets = texts(role);
    for (const clip of targets) patchText(clip, { fontSize: Math.round((clip.text?.fontSize ?? 72) * (bigger ? 1.25 : 0.8)) }, bigger ? 'Tăng cỡ chữ 25%.' : 'Giảm cỡ chữ 20%.');
    if (targets.length) changes.push(`${role ? ROLE_NAMES[role] : 'chữ'} ${bigger ? 'to hơn' : 'nhỏ hơn'}`);
  }

  // --- Speed ---
  const faster = m.has('nhanh hơn|nhanh lên|faster|tăng tốc');
  const slower = m.has('chậm hơn|chậm lại|slower|giảm tốc|từ từ hơn');
  if (faster || slower) {
    if (m.has('zoom|phóng')) {
      const zooming = texts(role).filter((clip) => clip.keyframes.scale.length);
      for (const clip of zooming) {
        // Faster reaches the same zoom sooner; slower zooms less over the same time.
        clip.keyframes.scale = clip.keyframes.scale.map((point) => (faster ? { ...point, frame: Math.round(point.frame / 1.5) } : { ...point, value: 1 + (point.value - 1) / 1.5 }));
        note(clip, `Zoom ${faster ? 'nhanh' : 'chậm'} hơn 1,5 lần.`);
      }
      if (zooming.length) changes.push(`zoom ${faster ? 'nhanh' : 'chậm'} hơn 1,5 lần`);
    } else {
      const factor = faster ? 1 / 1.5 : 1.5;
      const animated = texts(role);
      for (const clip of animated) {
        for (const property of PROPERTIES) clip.keyframes[property] = clip.keyframes[property].map((point) => (point.frame <= 60 ? { ...point, frame: Math.min(clip.durationFrames - 1, Math.round(point.frame * factor)) } : point));
        clip.effects = clip.effects.map((item) => (item.type === 'text-reveal' ? { ...item, parameters: { ...item.parameters, stagger: Number(item.parameters.stagger ?? 3) * factor, duration: Math.round(Number(item.parameters.duration ?? 18) * factor) } } : item));
        note(clip, `Chuyển động ${faster ? 'nhanh' : 'chậm'} hơn.`);
      }
      if (animated.length) changes.push(`chuyển động ${faster ? 'nhanh' : 'chậm'} hơn`);
    }
  }

  // --- "Make it nicer" ---
  if (!changes.length && m.has('đẹp hơn|chuyên nghiệp hơn|xịn hơn|sinh động hơn|nổi bật hơn|đẹp lên')) {
    const added = new Set<string>();
    if (!hasKind('particles')) { addGraphic(`${TRACKS.atmosphere} +`, 'video', 'atmosphere', 0, 0, draft.durationFrames, 'Hạt sáng', graphic('particles', [theme().accent, theme().accent2], { amount: 0.6, seed: 9 }), 'Thêm hạt sáng.'); added.add('hạt sáng'); }
    if (!hasKind('finish')) { addGraphic(TRACKS.finish, 'effect', 'finish', 0, 0, draft.durationFrames, 'Viền tối + hạt phim', graphic('finish', ['#000000'], { amount: 0.6 }), 'Thêm viền tối điện ảnh.'); added.add('viền tối'); }
    for (const clip of texts('headline')) {
      if (!clip.effects.some((item) => item.type === 'text-reveal')) { clip.effects = [...clip.effects, effect('text-reveal', { stagger: 3, duration: 18 })]; note(clip, 'Chữ hiện từng từ.'); added.add('chữ hiện từng từ'); }
      if (!clip.keyframes.scale.length) { clip.keyframes.scale = [key(0, 1), key(clip.durationFrames - 1, 1.08, 'linear')]; note(clip, 'Đẩy máy chậm.'); added.add('đẩy máy chậm'); }
      if (clip.text?.style === 'plain' || !clip.text?.style) { patchText(clip, { style: 'gradient', color2: theme().accent }, 'Đổ màu chuyển sắc.'); added.add('chữ chuyển sắc'); }
    }
    if (added.size) changes.push(`làm video sinh động hơn (${[...added].join(', ')})`);
    else warnings.push('Video đã dùng đủ các hiệu ứng nổi bật; thử “đổi phong cách …” để làm mới.');
  }

  if (m.has('nhạc|music|âm thanh|audio|giọng đọc')) warnings.push('Mình chưa tự thêm nhạc hay giọng đọc: mở video, bấm Import media để đưa file âm thanh vào.');

  // --- Re-stack the titles of every scene whose words, size or frame changed ---
  const layoutOf = (clip: TimelineClip) => clip.text && JSON.stringify([clip.text.content, clip.text.fontSize, clip.text.maxWidth, clip.text.align, clip.text.fontFamily, clip.text.fontWeight, clip.text.uppercase, clip.text.letterSpacing]);
  const current = new Map(draft.tracks.flatMap((track) => track.clips).map((clip) => [clip.id, clip]));
  const resized = draft.width !== sequence.width || draft.height !== sequence.height;
  const restack = new Set<number>();
  for (const before of sequence.tracks.flatMap((track) => track.clips)) {
    const after = current.get(before.id);
    if (before.text && before.ai && (resized || removed.has(before.id) || !after || layoutOf(after) !== layoutOf(before))) restack.add(before.ai.scene);
  }
  for (const { command } of additions) if (command.type === 'timeline.add-text-clip' && command.meta) restack.add(command.meta.scene);
  for (const scene of restack) arrange(scene);

  // --- Draft → commands ---
  const originals = new Map(sequence.tracks.flatMap((track) => track.clips).map((clip) => [clip.id, clip]));
  const steps: PlanStep[] = [...removed].map((clipId) => ({ command: { type: 'timeline.delete-clip', clipId }, reason: notes.get(clipId) ?? 'Xóa lớp.' }));
  for (const clip of draft.tracks.flatMap((track) => track.clips)) {
    const before = originals.get(clip.id);
    if (!before || removed.has(clip.id)) continue;
    const reason = notes.get(clip.id) ?? 'Cập nhật.';
    const patch: ClipPatch = {
      ...(same(clip.name, before.name) ? {} : { name: clip.name }),
      ...(same(clip.text, before.text) ? {} : { text: clip.text }),
      ...(same(clip.graphic, before.graphic) ? {} : { graphic: clip.graphic }),
      ...(same(clip.effects, before.effects) ? {} : { effects: clip.effects }),
      ...(same(clip.transform, before.transform) ? {} : { transform: clip.transform }),
      ...(same(clip.startFrame, before.startFrame) ? {} : { startFrame: clip.startFrame }),
      ...(same(clip.durationFrames, before.durationFrames) ? {} : { durationFrames: clip.durationFrames, sourceOutFrame: clip.sourceOutFrame }),
    };
    let logged = Object.keys(patch).length > 0;
    if (logged) steps.push({ command: { type: 'clip.update', clipId: clip.id, patch }, reason, log: true });
    for (const property of PROPERTIES) {
      if (same(clip.keyframes[property], before.keyframes[property])) continue;
      steps.push({ command: { type: 'clip.set-keyframes', clipId: clip.id, property, keyframes: clip.keyframes[property] }, reason, log: !logged });
      logged = true;
    }
  }
  steps.push(...additions);
  if (draft.width !== sequence.width || draft.height !== sequence.height || draft.durationFrames !== sequence.durationFrames) {
    steps.push({ command: { type: 'project.setup', sequenceName: draft.name, durationFrames: draft.durationFrames, frameRate: fps, width: draft.width, height: draft.height }, reason: 'Cập nhật khung hình và thời lượng.' });
  }
  if (project.ai && (themeId !== project.ai.theme || poster !== project.ai.posterFrame)) {
    steps.push({ command: { type: 'project.set-ai', ai: { ...project.ai, theme: themeId ?? project.ai.theme, posterFrame: poster } }, reason: 'Ghi lại phong cách mới.' });
  }
  if (steps.length) {
    const sceneStart = scope === undefined ? undefined : backgrounds.find((clip) => clip.ai?.scene === scope)?.startFrame;
    steps.push({ command: { type: 'timeline.set-playhead', frame: sceneStart === undefined ? poster : Math.min(draft.durationFrames - 1, sceneStart + 45) }, reason: 'Đưa con trỏ tới chỗ vừa sửa.' });
  }

  return result(steps, steps.length
    ? [`Đã sửa “${project.name}”${scope === undefined ? '' : ` (cảnh ${scope + 1})`}: ${changes.join('; ')}.`, ...warnings, 'Bấm “Mở video” để xem. Chưa ưng thì bấm Undo trong trình Edit.'].join('\n')
    : [warnings.length ? `Mình chưa thay đổi gì trong “${project.name}”.` : `Mình chưa biết cần sửa gì trong “${project.name}” nên chưa thay đổi.`, ...(warnings.length ? warnings : [EDIT_EXAMPLES])].join('\n'));

  function result(planSteps: PlanStep[], reply: string): DirectorPlan {
    return {
      intent: 'edit',
      summary: { name: project.name, durationSeconds: draft.durationFrames / fps, frameRate: fps, aspect: `${draft.width}×${draft.height}`, style: theme().name },
      decks: ['03 Kinetic Type', '04 Motion'],
      steps: planSteps,
      warnings,
      scenes: backgrounds.length,
      reply,
    };
  }

  function swap(clip: TimelineClip, content: string) {
    // A much longer (or shorter) title gets a matching size.
    const size = clip.text && clip.ai?.role === 'headline' ? { fontSize: Math.round((clip.text.fontSize * lengthScale(content)) / lengthScale(clip.text.content)) } : {};
    patchText(clip, { content, ...size }, `Đổi chữ thành “${content}”.`);
    clip.name = content.slice(0, 28);
  }

  /** Recomputes the vertical positions of one scene, including texts that are about to be added. */
  function arrange(scene: number) {
    type TextCommand = Extract<ProjectCommand, { type: 'timeline.add-text-clip' }>;
    type Placed = { item: StackItem; clip?: TimelineClip; command?: TextCommand };
    const existing = draft.tracks.flatMap((track) => track.clips.map((clip) => ({ clip, locked: track.locked }))).filter(({ clip }) => clip.ai?.scene === scene && !removed.has(clip.id));
    const added = additions.flatMap(({ command }) => (command.type === 'timeline.add-text-clip' && command.meta?.scene === scene ? [command] : []));
    const placed = STACK_ORDER.flatMap((kind): (Placed & { locked?: boolean })[] => {
      if (kind === 'line') return existing.filter(({ clip }) => clip.graphic?.kind === 'line').slice(0, 1).map((found) => ({ item: { kind }, ...found }));
      return [
        ...existing.filter(({ clip }) => clip.text && clip.ai?.role === kind).map((found) => ({ item: { kind, text: found.clip.text }, ...found })),
        ...added.filter((command) => command.meta?.role === kind).map((command) => ({ item: { kind, text: command.text }, command })),
      ];
    });
    const positions = stackPositions(placed.map((entry) => entry.item), draft.width, draft.height);
    placed.forEach(({ clip, command, locked }, i) => {
      const y = positions[i];
      if (command) command.transform = { x: 0, scaleX: 1, scaleY: 1, rotation: 0, ...command.transform, y };
      else if (!clip || locked) return;
      else if (clip.graphic) {
        const top = 50 + (y / draft.height) * 100;
        if (Math.abs(top - clip.graphic.y) > 0.05) { clip.graphic = { ...clip.graphic, y: top }; note(clip, 'Căn lại bố cục.'); }
      } else if (y !== clip.transform.y) {
        const shift = y - clip.transform.y;
        clip.transform = { ...clip.transform, y };
        clip.keyframes.y = clip.keyframes.y.map((point) => ({ ...point, value: point.value + shift }));
        note(clip, 'Căn lại bố cục.');
      }
    });
  }

  function replaceRole(wanted: TextRole, content: string) {
    const candidates = texts(wanted).sort((a, b) => a.startFrame - b.startFrame);
    if (!candidates.length) { warnings.push(`Video chưa có ${ROLE_NAMES[wanted]}. Thử: thêm ${ROLE_NAMES[wanted]} "${content}".`); return; }
    // Without a scene number, change the first one and any repeat of the same words (e.g. the end card).
    const first = candidates[0].text?.content;
    const targets = wanted === 'cta' || scope !== undefined ? candidates : candidates.filter((clip) => clip.text?.content === first);
    for (const clip of targets) swap(clip, content);
    changes.push(`${ROLE_NAMES[wanted]} thành “${content}”`);
  }

  function restyle(id: ThemeId) {
    const next = THEMES[id];
    themeId = id;
    let layer = 0;
    for (const clip of clips()) {
      const meta = clip.ai;
      if (clip.graphic) {
        const colors = [next.accent, next.accent2];
        if (meta?.role === 'background') clip.graphic = { ...clip.graphic, colors: rotate(next.background, meta.scene) };
        else if (meta?.role === 'atmosphere') {
          const kind = next.atmosphere[layer];
          layer += 1;
          if (kind) clip.graphic = { ...clip.graphic, kind, colors, amount: next.atmosphereAmount, y: kind === 'grid' ? 75 : kind === 'waves' ? 80 : kind === 'rays' ? 48 : 50 };
          else removed.add(clip.id);
        } else if (meta?.role === 'transition') clip.graphic = { ...clip.graphic, kind: next.transition, colors, amount: next.transition === 'wipe' ? 1 : 0.55 };
        else if (meta?.role === 'finish') clip.graphic = { ...clip.graphic, colors: next.scanlines ? ['#000000', '#000000'] : ['#000000'], amount: next.finish };
        else if (clip.graphic.kind === 'frame' && !next.frame) removed.add(clip.id);
        else clip.graphic = { ...clip.graphic, colors };
      } else if (clip.text && (meta?.role === 'kicker' || meta?.role === 'headline' || meta?.role === 'subtitle' || meta?.role === 'cta')) {
        clip.text = { ...clip.text, ...textStyle(next, meta.role) };
        if (meta.role === 'headline') clip.effects = [...clip.effects.filter((item) => item.type !== 'chromatic-aberration' && item.type !== 'glow'), ...(id === 'neon' ? [effect('chromatic-aberration')] : [])];
      }
      note(clip, `Đổi sang phong cách ${next.name}.`);
    }
    for (let i = layer; i < next.atmosphere.length; i += 1) {
      addGraphic(`${TRACKS.atmosphere} ${i + 1}`, 'video', 'atmosphere', 0, 0, draft.durationFrames, 'Lớp không gian', graphic(next.atmosphere[i], [next.accent, next.accent2], { y: next.atmosphere[i] === 'waves' ? 80 : 50, amount: next.atmosphereAmount, seed: 17 + i }), 'Thêm lớp không gian của phong cách mới.');
    }
    if (next.frame && !hasKind('frame')) addGraphic(TRACKS.frame, 'video', 'decor', 0, 0, draft.durationFrames, 'Khung viền', graphic('frame', [next.accent], { amount: 0.8 }), 'Thêm khung viền.');
    changes.push(`phong cách ${next.name}`);
  }

  function retime(total: number) {
    const ratio = total / draft.durationFrames;
    for (const clip of clips()) {
      const old = clip.durationFrames;
      if (clip.ai?.role === 'transition') clip.startFrame = Math.max(0, Math.round((clip.startFrame + old / 2) * ratio - old / 2));
      else if (!clip.text && !clip.graphic) {
        // Footage keeps its own speed; it only moves and gets trimmed to fit.
        clip.startFrame = Math.min(Math.round(clip.startFrame * ratio), total - 1);
        clip.durationFrames = Math.max(1, Math.min(old, total - clip.startFrame));
        clip.sourceOutFrame = clip.sourceInFrame + Math.round(clip.durationFrames * clip.playbackRate);
      } else {
        const start = Math.round(clip.startFrame * ratio);
        const length = Math.max(1, Math.round((clip.startFrame + old) * ratio) - start);
        clip.startFrame = start; clip.durationFrames = length; clip.sourceOutFrame = length;
        // Entrances keep their timing, exits stick to the new end, the rest stretches.
        for (const property of PROPERTIES) {
          clip.keyframes[property] = clip.keyframes[property].map((point) => {
            const frame = point.frame >= old - 12 ? length - (old - point.frame) : point.frame <= 60 ? point.frame : Math.round((point.frame * length) / old);
            return { ...point, frame: Math.max(0, Math.min(length - 1, frame)) };
          });
        }
      }
      note(clip, `Chỉnh thời lượng thành ${total / fps} giây.`);
    }
    draft.durationFrames = total;
    poster = Math.min(total - 1, Math.round(poster * ratio));
    changes.push(`thời lượng ${total / fps} giây`);
  }

  function resize(width: number, height: number, label: string) {
    const oldWidth = draft.width; const oldHeight = draft.height;
    const portrait = height > width;
    const scale = portrait && oldWidth > oldHeight ? 0.92 : !portrait && oldHeight > oldWidth ? 1.08 : 1;
    for (const clip of clips()) {
      if (clip.text) {
        const narrow = clip.ai?.role === 'subtitle';
        clip.text = { ...clip.text, fontSize: Math.round(clip.text.fontSize * scale), align: portrait ? 'center' : clip.text.align, maxWidth: narrow ? (portrait ? 0.78 : 0.62) : portrait ? 0.86 : 0.76 };
      } else if (clip.graphic?.kind === 'line') {
        clip.graphic = { ...clip.graphic, x: 50, w: portrait ? 24 : 12, y: 50 + ((clip.graphic.y - 50) * oldHeight) / height };
      }
      if (clip.text) {
        clip.transform = { ...clip.transform, x: Math.round((clip.transform.x * width) / oldWidth) };
        clip.keyframes.x = clip.keyframes.x.map((point) => ({ ...point, value: (point.value * width) / oldWidth }));
      }
      note(clip, `Chuyển sang khung ${label}.`);
    }
    draft.width = width; draft.height = height;
    changes.push(`khung ${label}`);
  }
}
