import { useState } from 'react';
import { getActiveSequence } from '../../core/project/createProject';
import { useAiStore } from '../../state/useAiStore';
import { useStudioStore } from '../../state/useStudioStore';

export function AiEditLog() {
  const { project, selectedClipId, setActiveDeck, undo, redo, canUndo, canRedo } = useStudioStore();
  const log = useAiStore((state) => state.log);
  // Starts closed on phones so the monitor keeps its room.
  const [startOpen] = useState(() => window.matchMedia('(min-width: 761px)').matches);
  const clips = getActiveSequence(project).tracks.flatMap((track) => track.clips);
  const ids = new Set(clips.map((clip) => clip.id));
  const entries = log.filter((entry) => entry.projectId === project.id && ids.has(entry.clipId));
  if (!entries.length) return null;
  const clip = clips.find((item) => item.id === selectedClipId && entries.some((entry) => entry.clipId === item.id));
  const shown = clip ? entries.filter((entry) => entry.clipId === clip.id) : entries.filter((entry) => entry.main !== false);
  return <details className="ai-log" open={startOpen}>
    <summary>✦ AI Edit Log {clip ? `· ${clip.name}` : `· ${shown.length} thay đổi`}</summary>
    {clip && <p>
      {clip.text && <>Chữ “{clip.text.content}” · màu <i style={{ background: clip.text.color }} /> {clip.text.color}<br /></>}
      {clip.graphic && <>Lớp đồ họa: {clip.graphic.kind} · màu {clip.graphic.colors.map((color, index) => <i key={index} style={{ background: color }} />)}<br /></>}
      Vị trí {clip.transform.x}, {clip.transform.y} · tỉ lệ {clip.transform.scaleX} · xoay {clip.transform.rotation}° · âm lượng {Math.round(clip.volume * 100)}%<br />
      Keyframe: {Object.entries(clip.keyframes).filter(([, list]) => list.length).map(([name, list]) => `${name} (${list.length})`).join(', ') || 'không'} · Effect: {clip.effects.filter((effect) => effect.enabled).map((effect) => effect.type).join(', ') || 'không'}
    </p>}
    <ul>{shown.map((entry, index) => <li key={index}>{entry.text}</li>)}</ul>
    <div><button onClick={() => setActiveDeck('deck-07-ai-scene')}>Quay lại Chat</button><button disabled={!canUndo} onClick={undo}>Undo</button><button disabled={!canRedo} onClick={redo}>Redo</button></div>
  </details>;
}
