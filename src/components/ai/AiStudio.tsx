import { useState } from 'react';
import { localDirector } from '../../core/ai/aiDirector';
import { getActiveSequence } from '../../core/project/createProject';
import { useAiStore } from '../../state/useAiStore';
import { useStudioStore } from '../../state/useStudioStore';

const PRESETS = [
  'Tạo intro 15 giây phong cách cyberpunk, chữ neon bay từ trái vào, zoom nhẹ',
  'Video dọc 10 giây cho TikTok, chữ "SALE HÔM NAY" màu vàng, zoom nhẹ',
  'Đổi chữ sang màu cyan và tăng tốc độ zoom',
];

export function AiStudio() {
  const project = useStudioStore((state) => state.project);
  const runCommands = useStudioStore((state) => state.runCommands);
  const setActiveDeck = useStudioStore((state) => state.setActiveDeck);
  const selectClip = useStudioStore((state) => state.selectClip);
  const { messages, add } = useAiStore();
  const [prompt, setPrompt] = useState('');
  const [busy, setBusy] = useState(false);
  const tracks = getActiveSequence(project).tracks;
  const clips = tracks.flatMap((track) => track.clips);
  const keyframes = clips.reduce((sum, clip) => sum + Object.values(clip.keyframes).reduce((n, list) => n + list.length, 0), 0);
  const effects = clips.reduce((sum, clip) => sum + clip.effects.length, 0);

  async function send(value: string) {
    const text = value.trim();
    if (!text || busy) return;
    setBusy(true);
    try {
      const current = useStudioStore.getState().project;
      const plan = await localDirector.plan(text, current);
      runCommands(plan.steps.map((step) => step.command));
      const log = plan.steps.flatMap(({ command, reason }) => ('clipId' in command ? [{ projectId: current.id, clipId: command.clipId, text: reason }] : []));
      const head = plan.steps.length ? `${plan.summary.name} · ${plan.summary.aspect} · ${plan.summary.frameRate} FPS · ${plan.summary.style}\nDeck đã dùng: ${plan.decks.join(', ')}` : 'Chưa có thay đổi nào.';
      add([{ role: 'user', text }, { role: 'ai', text: [head, ...plan.warnings].join('\n'), steps: plan.steps.map((step) => `${step.command.type}: ${step.reason}`) }], log);
      setPrompt('');
    } catch (error) {
      add([{ role: 'user', text }, { role: 'ai', text: error instanceof Error ? error.message : 'Không thực hiện được.' }], []);
    } finally {
      setBusy(false);
    }
  }

  function openInEditor() {
    const clip = clips.find((item) => item.text);
    setActiveDeck('deck-02-video');
    if (clip) selectClip(clip.id, tracks.find((track) => track.clips.includes(clip))?.id);
  }

  return <section className="ai-studio" aria-label="Chat với AI">
    <div className="ai-thread" aria-live="polite">
      {!messages.length && <p className="ai-empty">Mô tả video bạn muốn, AI sẽ dựng ngay trên timeline.</p>}
      {messages.map((message, index) => <div key={index} className={`ai-msg ${message.role}`}>{message.text}
        {Boolean(message.steps?.length) && <ol>{message.steps?.map((step, i) => <li key={i}>✓ {step}</li>)}</ol>}
      </div>)}
    </div>
    {clips.length > 0 && <div className="ai-result"><div><b>{project.name}</b><small>{tracks.length} track · {clips.length} clip · {keyframes} keyframe · {effects} effect</small></div><button onClick={openInEditor}>Mở trong trình chỉnh sửa</button></div>}
    <div className="ai-presets">{PRESETS.map((preset) => <button key={preset} disabled={busy} onClick={() => void send(preset)}>{preset}</button>)}</div>
    <div className="ai-input"><textarea rows={2} value={prompt} aria-label="Mô tả video" placeholder="Mô tả video…" onChange={(event) => setPrompt(event.target.value)} onKeyDown={(event) => { if (event.key === 'Enter' && !event.shiftKey) { event.preventDefault(); void send(prompt); } }} /><button disabled={busy || !prompt.trim()} onClick={() => void send(prompt)}>Gửi</button></div>
  </section>;
}
