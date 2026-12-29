import { useMemo, type MouseEvent } from 'react';
import { AudioLines, Scissors, Trash2, Undo2, Redo2, Video, Type, Layers3, Eye, EyeOff, Volume2, VolumeX, Lock, Unlock } from 'lucide-react';
import { getActiveSequence } from '../../core/project/createProject';
import { useStudioStore } from '../../state/useStudioStore';
import type { TimelineClip } from '../../types/project';

const PX_PER_FRAME = 1.8;

export function TimelineEditor() {
  const project = useStudioStore((state) => state.project);
  const sequence = getActiveSequence(project);
  const selectedClipId = useStudioStore((state) => state.selectedClipId);
  const selectClip = useStudioStore((state) => state.selectClip);
  const setPlayheadFrame = useStudioStore((state) => state.setPlayheadFrame);
  const addTimelineTrack = useStudioStore((state) => state.addTimelineTrack);
  const updateTrack = useStudioStore((state) => state.updateTrack);
  const splitSelectedClip = useStudioStore((state) => state.splitSelectedClip);
  const deleteSelectedClip = useStudioStore((state) => state.deleteSelectedClip);
  const undo = useStudioStore((state) => state.undo); const redo = useStudioStore((state) => state.redo);
  const canUndo = useStudioStore((state) => state.canUndo); const canRedo = useStudioStore((state) => state.canRedo);
  const selected = sequence.tracks.flatMap((track) => track.clips.map((clip) => ({ clip, track }))).find((item) => item.clip.id === selectedClipId);
  const widthFrames = Math.max(sequence.durationFrames, 900);
  const contentWidth = widthFrames * PX_PER_FRAME;
  const ticks = useMemo(() => Array.from({ length: Math.ceil(widthFrames / sequence.frameRate) + 1 }, (_, index) => index), [widthFrames, sequence.frameRate]);
  const splitEnabled = Boolean(selected && sequence.playheadFrame > selected.clip.startFrame && sequence.playheadFrame < selected.clip.startFrame + selected.clip.durationFrames);

  /** Selects a clip and brings the monitor onto it, so what was tapped is on screen. */
  function pickClip(clip: TimelineClip, trackId: string) {
    selectClip(clip.id, trackId);
    const local = sequence.playheadFrame - clip.startFrame;
    if (local < 0 || local >= clip.durationFrames) setPlayheadFrame(clip.startFrame + Math.min(30, Math.floor(clip.durationFrames / 2)));
  }

  function seekFromEvent(event: MouseEvent<HTMLDivElement>) {
    if ((event.target as HTMLElement).closest('.timeline-clip')) return;
    const rect = event.currentTarget.getBoundingClientRect();
    setPlayheadFrame(Math.round((event.clientX - rect.left) / PX_PER_FRAME));
  }

  return <section className="timeline-panel panel">
    <div className="timeline-toolbar">
      <div className="timeline-title"><span className="eyebrow">EDIT SEQUENCE</span><h2>Timeline</h2></div>
      <div className="timeline-actions">
        <button className="tool-button" onClick={undo} disabled={!canUndo} title="Undo"><Undo2 size={15} /></button>
        <button className="tool-button" onClick={redo} disabled={!canRedo} title="Redo"><Redo2 size={15} /></button>
        <span className="tool-divider" />
        <button className="tool-button" onClick={() => addTimelineTrack('video')} title="Add video track"><Video size={15} /><span>Video</span></button>
        <button className="tool-button" onClick={() => addTimelineTrack('audio')} title="Add audio track"><AudioLines size={15} /><span>Audio</span></button>
        <button className="tool-button" onClick={() => addTimelineTrack('text')} title="Add text track"><Type size={15} /><span>Text</span></button>
        <span className="tool-divider" />
        <button className="tool-button" onClick={splitSelectedClip} disabled={!splitEnabled} title="Split clip at playhead"><Scissors size={15} /><span>Split</span></button>
        <button className="tool-button danger" onClick={deleteSelectedClip} disabled={!selected} title="Delete selected clip"><Trash2 size={15} /></button>
      </div>
    </div>
    <div className="timeline-scroll">
      <div className="timeline-ruler-row"><div className="track-label ruler-label"><Layers3 size={13} /> TRACKS</div><div className="timeline-content ruler-content" style={{ width: contentWidth }} onClick={seekFromEvent}>
        {ticks.map((second) => <div className="ruler-tick" key={second} style={{ left: second * sequence.frameRate * PX_PER_FRAME }}><i /><span>{formatRuler(second)}</span></div>)}
        <div className="playhead-line" style={{ left: sequence.playheadFrame * PX_PER_FRAME }} />
      </div></div>
      {sequence.tracks.map((track) => <div className="track-row" key={track.id}><div className={`track-label ${track.locked ? 'track-locked' : ''} ${track.muted ? 'track-muted' : ''}`}><div className="track-label-meta"><b>{track.name}</b><small>{track.kind.toUpperCase()}</small></div><div className="track-controls"><button title={track.visible ? 'Hide track' : 'Show track'} aria-label={track.visible ? 'Hide track' : 'Show track'} onClick={() => updateTrack(track.id, { visible: !track.visible })}>{track.visible ? <Eye size={11}/> : <EyeOff size={11}/>}</button><button title={track.muted ? 'Unmute track' : 'Mute track'} aria-label={track.muted ? 'Unmute track' : 'Mute track'} onClick={() => updateTrack(track.id, { muted: !track.muted })}>{track.muted ? <VolumeX size={11}/> : <Volume2 size={11}/>}</button><button title={track.locked ? 'Unlock track' : 'Lock track'} aria-label={track.locked ? 'Unlock track' : 'Lock track'} onClick={() => updateTrack(track.id, { locked: !track.locked })}>{track.locked ? <Lock size={11}/> : <Unlock size={11}/>}</button></div></div><div className={`timeline-content track-content ${track.kind} ${!track.visible ? 'track-hidden' : ''} ${track.muted ? 'track-muted-content' : ''}`} style={{ width: contentWidth }} onClick={seekFromEvent}>
        {track.clips.map((clip) => <button key={clip.id} className={`timeline-clip ${track.kind} ${clip.graphic ? 'graphic' : ''} ${selectedClipId === clip.id ? 'selected' : ''}`} style={{ left: clip.startFrame * PX_PER_FRAME, width: Math.max(26, clip.durationFrames * PX_PER_FRAME) }} onClick={(event) => { event.stopPropagation(); if (!track.locked) pickClip(clip, track.id); }} disabled={track.locked} title={`${clip.name} · ${clip.durationFrames} frames`}><span className="clip-thumb" /><span className="clip-name">{clip.name}</span><small>{formatFrames(clip.durationFrames, sequence.frameRate)}</small></button>)}
        <div className="playhead-line" style={{ left: sequence.playheadFrame * PX_PER_FRAME }} />
      </div></div>)}
      {sequence.tracks.length === 0 && <div className="timeline-empty">Add a track to start arranging your media.</div>}
    </div>
    <div className="timeline-foot"><span>{sequence.name}</span><span>{sequence.frameRate} FPS</span><span>{sequence.tracks.length} TRACKS</span><span>{sequence.tracks.reduce((sum, track) => sum + track.clips.length, 0)} CLIPS</span><span className="timeline-foot-spacer" /><b>{formatFrames(sequence.playheadFrame, sequence.frameRate)}</b></div>
  </section>;
}
function formatRuler(seconds: number) { return `${String(Math.floor(seconds / 60)).padStart(2, '0')}:${String(seconds % 60).padStart(2, '0')}`; }
function formatFrames(frames: number, fps: number) { const seconds = frames / fps; return `${Math.floor(seconds / 60)}:${String(Math.floor(seconds % 60)).padStart(2, '0')}:${String(frames % fps).padStart(2, '0')}`; }
