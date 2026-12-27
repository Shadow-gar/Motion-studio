import type { ProjectCommand } from '../commands/projectCommands';
import type { ProjectDocument } from '../../types/project';

export interface PlanStep { command: ProjectCommand; reason: string; }
export interface DirectorPlan {
  summary: { name: string; durationSeconds: number; frameRate: number; aspect: string; style: string };
  decks: string[];
  steps: PlanStep[];
  warnings: string[];
}
/** Swap in an LLM-backed adapter later; keys stay on the server side. */
export interface DirectorAdapter { plan(prompt: string, project: ProjectDocument): Promise<DirectorPlan>; }

const COLORS: [RegExp, string][] = [
  [/cyan|xanh lơ/, '#22e6ff'], [/xanh lá|green/, '#4dff88'], [/xanh dương|blue/, '#3b82f6'], [/đỏ|red/, '#ff4d5e'],
  [/vàng|yellow|gold/, '#ffd23f'], [/hồng|pink/, '#ff4fd8'], [/tím|purple/, '#a855f7'], [/trắng|white/, '#ffffff'],
];
const uid = () => crypto.randomUUID();
const key = (frame: number, value: number) => ({ id: uid(), frame, value, interpolation: 'ease-out' as const });
const findColor = (text: string) => COLORS.find(([pattern]) => pattern.test(text))?.[1];

function revise(text: string, project: ProjectDocument): DirectorPlan | undefined {
  const sequence = project.sequences.find((item) => item.id === project.activeSequenceId);
  const clips = sequence?.tracks.filter((track) => !track.locked).flatMap((track) => track.clips).filter((clip) => clip.text) ?? [];
  if (!sequence || !clips.length || !/đổi|chỉnh|tăng|giảm|change|make|faster|bigger/.test(text)) return undefined;
  const steps: PlanStep[] = [];
  const color = findColor(text);
  for (const clip of clips) {
    if (color && clip.text) steps.push({ command: { type: 'clip.update', clipId: clip.id, patch: { text: { ...clip.text, color } } }, reason: `Đổi màu chữ sang ${color}.` });
    if (/to hơn|lớn hơn|bigger/.test(text) && clip.text) steps.push({ command: { type: 'clip.update', clipId: clip.id, patch: { text: { ...clip.text, color: color ?? clip.text.color, fontSize: clip.text.fontSize * 1.25 } } }, reason: 'Tăng cỡ chữ 25%.' });
    if (/(tăng tốc|nhanh|faster).*zoom|zoom.*(nhanh|faster)/.test(text) && clip.keyframes.scale.length) {
      const keyframes = clip.keyframes.scale.map((point) => ({ ...point, frame: Math.round(point.frame / 1.5) }));
      steps.push({ command: { type: 'clip.set-keyframes', clipId: clip.id, property: 'scale', keyframes }, reason: 'Zoom nhanh hơn 1,5 lần.' });
    }
  }
  return {
    summary: { name: project.name, durationSeconds: sequence.durationFrames / sequence.frameRate, frameRate: sequence.frameRate, aspect: `${sequence.width}×${sequence.height}`, style: 'Chỉnh sửa' },
    decks: ['03 Kinetic Type', '04 Motion'], steps,
    warnings: steps.length ? [] : ['Chưa hiểu yêu cầu chỉnh sửa. Hỗ trợ: màu chữ, chữ to hơn, zoom nhanh hơn.'],
  };
}

function create(prompt: string, text: string, project: ProjectDocument): DirectorPlan {
  const seconds = Math.min(120, Math.max(3, Number(/(\d+)\s*(giây|s\b|sec)/.exec(text)?.[1] ?? 15)));
  const frameRate = 30;
  const total = seconds * frameRate;
  const vertical = /dọc|9:16|tiktok|reels|shorts|vertical/.test(text);
  const [width, height] = vertical ? [1080, 1920] : [1920, 1080];
  const cyber = /cyber|neon/.test(text);
  const style = cyber ? 'Cyberpunk neon' : 'Tối giản';
  const quoted = /["“]([^"”]+)["”]/.exec(prompt)?.[1];
  const title = quoted ?? (cyber ? 'NEON CITY' : 'MOTION STUDIO');
  const name = `${style} ${seconds}s`;
  const clipId = uid();
  const half = Math.min(frameRate, Math.floor(total / 3));
  const steps: PlanStep[] = [
    { command: { type: 'project.rename', name }, reason: 'Đặt tên theo phong cách và thời lượng.' },
    { command: { type: 'project.setup', sequenceName: 'AI Sequence', durationFrames: total, frameRate, width, height }, reason: `Khung ${vertical ? '9:16' : '16:9'}, ${seconds} giây.` },
    { command: { type: 'timeline.add-text-clip', clipId, trackName: 'AI Titles', startFrame: 0, durationFrames: total, text: { content: title, fontFamily: 'Inter, sans-serif', fontSize: vertical ? 110 : 140, color: findColor(text) ?? (cyber ? '#22e6ff' : '#ffffff'), align: 'center', fontWeight: 800 } }, reason: 'Tạo tiêu đề chính.' },
    { command: { type: 'clip.set-keyframes', clipId, property: 'opacity', keyframes: [key(0, 0), key(half, 1)] }, reason: 'Chữ hiện dần.' },
  ];
  if (/trái|left|bay|fly/.test(text)) steps.push({ command: { type: 'clip.set-keyframes', clipId, property: 'x', keyframes: [key(0, -320), key(half, 0)] }, reason: 'Chữ bay vào từ bên trái.' });
  if (/zoom|phóng/.test(text)) steps.push({ command: { type: 'clip.set-keyframes', clipId, property: 'scale', keyframes: [key(0, 1), key(total - 1, 1.18)] }, reason: 'Zoom nhẹ suốt video.' });
  if (cyber) steps.push({ command: { type: 'clip.set-effect', clipId, effect: { id: uid(), type: 'glow', enabled: true, parameters: { intensity: 0.8 } } }, reason: 'Phát sáng kiểu neon.' });
  // A new video replaces the titles from the previous AI run (Undo restores them).
  const old = project.sequences.find((item) => item.id === project.activeSequenceId)?.tracks.find((track) => track.name === 'AI Titles' && !track.locked)?.clips ?? [];
  steps.splice(2, 0, ...old.map((clip): PlanStep => ({ command: { type: 'timeline.delete-clip', clipId: clip.id }, reason: 'Thay tiêu đề AI cũ.' })));
  steps.push({ command: { type: 'timeline.set-playhead', frame: half }, reason: 'Đưa con trỏ tới lúc chữ hiện rõ.' });
  const warnings = /nhạc|music|audio/.test(text) ? ['Chưa thêm nhạc: hãy nhập file âm thanh vào Media Bin.'] : [];
  return { summary: { name, durationSeconds: seconds, frameRate, aspect: vertical ? '9:16' : '16:9', style }, decks: ['02 Video Editor', '03 Kinetic Type', '04 Motion', ...(cyber ? ['06 Effects / Color'] : [])], steps, warnings };
}

export const localDirector: DirectorAdapter = {
  async plan(prompt, project) {
    const text = prompt.trim().toLowerCase();
    if (!text) throw new Error('Hãy nhập mô tả video.');
    return revise(text, project) ?? create(prompt, text, project);
  },
};
