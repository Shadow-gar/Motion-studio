import { useEffect, useMemo, useRef, useState } from 'react';
import { Clapperboard, Film, Image as ImageIcon, Volume2, Play, Pause, RotateCcw } from 'lucide-react';
import { getActiveSequence } from '../../core/project/createProject';
import { localProjectStorage } from '../../infrastructure/storage/indexedDb';
import { useStudioStore } from '../../state/useStudioStore';
import { getClipVisualState } from '../../engines/motion/evaluateKeyframes';

export function PreviewMonitor() {
  const project = useStudioStore((state) => state.project);
  const selectedClipId = useStudioStore((state) => state.selectedClipId);
  const setPlayheadFrame = useStudioStore((state) => state.setPlayheadFrame);
  const sequence = getActiveSequence(project);
  const activeTrack = useMemo(() => {
    if (selectedClipId) {
      const selectedTrack = sequence.tracks.find((track) => track.clips.some((clip) => clip.id === selectedClipId));
      if (selectedTrack?.visible) return selectedTrack;
    }
    return sequence.tracks.find((track) => track.visible && track.clips.some((clip) => sequence.playheadFrame >= clip.startFrame && sequence.playheadFrame < clip.startFrame + clip.durationFrames));
  }, [sequence, selectedClipId]);
  const activeClip = useMemo(() => {
    if (!activeTrack) return undefined;
    return (selectedClipId ? activeTrack.clips.find((clip) => clip.id === selectedClipId) : undefined)
      ?? activeTrack.clips.find((clip) => sequence.playheadFrame >= clip.startFrame && sequence.playheadFrame < clip.startFrame + clip.durationFrames);
  }, [activeTrack, selectedClipId, sequence.playheadFrame]);
  const asset = project.media.find((item) => item.id === activeClip?.mediaId);
  const [mediaUrl, setMediaUrl] = useState<string | null>(null);
  const [loadError, setLoadError] = useState('');
  const [isPlaying, setIsPlaying] = useState(false);
  const mediaRef = useRef<HTMLMediaElement | null>(null);

  useEffect(() => {
    let cancelled = false; let objectUrl: string | undefined;
    setMediaUrl(null); setLoadError('');
    if (!asset || activeClip?.text) return;
    void localProjectStorage.getMediaBlob(asset.id).then((blob) => {
      if (!blob) throw new Error('Không tìm thấy dữ liệu media trong bộ nhớ cục bộ.');
      objectUrl = URL.createObjectURL(blob);
      if (!cancelled) setMediaUrl(objectUrl);
      else URL.revokeObjectURL(objectUrl);
    }).catch((error: unknown) => { if (!cancelled) setLoadError(error instanceof Error ? error.message : 'Không thể tải media.'); });
    return () => { cancelled = true; if (objectUrl) URL.revokeObjectURL(objectUrl); };
  }, [asset?.id, activeClip?.id]);

  const startFrame = activeClip?.startFrame ?? 0;
  const timelineOffset = activeClip ? Math.max(0, Math.min(activeClip.durationFrames, sequence.playheadFrame - startFrame)) : 0;
  const sourceFrame = (activeClip?.sourceInFrame ?? 0) + Math.round(timelineOffset * (activeClip?.playbackRate ?? 1));
  const expectedMediaTime = sourceFrame / sequence.frameRate;
  const seekToPlayhead = (element: HTMLMediaElement) => {
    if (!activeClip) return;
    element.playbackRate = activeClip.playbackRate || 1;
    element.muted = Boolean(activeTrack?.muted || activeClip.muted);
    element.volume = Math.max(0, Math.min(1, activeClip.volume));
    if (Math.abs(element.currentTime - expectedMediaTime) > 0.35) element.currentTime = expectedMediaTime;
  };
  useEffect(() => {
    if (mediaRef.current && activeClip) seekToPlayhead(mediaRef.current);
  }, [sequence.playheadFrame, activeClip?.id, activeTrack?.muted, activeClip?.muted, activeClip?.volume, mediaUrl]);
  const syncPlayheadFromMedia = (element: HTMLMediaElement) => {
    if (!activeClip) return;
    const sourceFrameNow = Math.round(element.currentTime * sequence.frameRate);
    const timelineFrame = Math.round((sourceFrameNow - activeClip.sourceInFrame) / (activeClip.playbackRate || 1));
    setPlayheadFrame(activeClip.startFrame + Math.max(0, Math.min(activeClip.durationFrames, timelineFrame)));
  };
  const ratio = sequence.width / sequence.height;
  const hasTimedMedia = Boolean(mediaUrl && (asset?.mediaType === 'video' || asset?.mediaType === 'audio'));
  const localFrame = activeClip ? Math.max(0, sequence.playheadFrame - activeClip.startFrame) : 0;
  const visual = activeClip ? getClipVisualState(activeClip, localFrame) : null;
  const effectFilter = activeClip?.effects.filter((effect) => effect.enabled).map((effect) => {
    switch (effect.type) {
      case 'blur': return 'blur(2px)';
      case 'glow': return 'brightness(1.18) saturate(1.18)';
      case 'monochrome': return 'grayscale(1)';
      case 'sepia': return 'sepia(1)';
      case 'vignette': return 'contrast(1.12)';
      case 'chromatic-aberration': return 'saturate(1.25)';
      default: return '';
    }
  }).filter(Boolean).join(' ') || 'none';

  useEffect(() => {
    if (!isPlaying || hasTimedMedia) return;
    let raf = 0; let previous = 0; let frameCarry = 0;
    const tick = (now: number) => {
      if (!previous) previous = now;
      frameCarry += Math.min(100, now - previous) * sequence.frameRate / 1000;
      previous = now;
      if (frameCarry >= 1) {
        const advance = Math.floor(frameCarry); frameCarry -= advance;
        const current = useStudioStore.getState().project.sequences.find((item) => item.id === useStudioStore.getState().project.activeSequenceId);
        const head = current?.playheadFrame ?? 0;
        if (head + advance >= sequence.durationFrames) { setPlayheadFrame(0); setIsPlaying(false); return; }
        setPlayheadFrame(head + advance);
      }
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [isPlaying, hasTimedMedia, sequence.frameRate, sequence.durationFrames, setPlayheadFrame]);
  useEffect(() => { setIsPlaying(false); }, [activeClip?.id]);
  useEffect(() => {
    const media = mediaRef.current;
    if (!media || !hasTimedMedia) return;
    if (isPlaying) void media.play().catch(() => setIsPlaying(false));
    else media.pause();
  }, [isPlaying, hasTimedMedia, mediaUrl, activeClip?.id]);

  return <section className="preview-panel panel">
    <div className="panel-heading"><div><span className="eyebrow">PROGRAM MONITOR</span><h2>Preview</h2></div><span className="monitor-format">{sequence.width} × {sequence.height} · {sequence.frameRate} FPS</span></div>
    <div className="preview-stage"><div className="preview-frame" style={{ aspectRatio: ratio }}>
      {mediaUrl && asset?.mediaType === 'video' && <video ref={(element) => { mediaRef.current = element; }} key={activeClip?.id} src={mediaUrl} controls={!isPlaying} playsInline style={{ opacity: visual?.opacity ?? 1, transform: `translate(${visual?.x ?? 0}px, ${visual?.y ?? 0}px) scale(${visual?.scale ?? 1}) rotate(${visual?.rotation ?? 0}deg)`, filter: effectFilter }} onLoadedMetadata={(event) => seekToPlayhead(event.currentTarget)} onTimeUpdate={(event) => syncPlayheadFromMedia(event.currentTarget)} onPlay={() => setIsPlaying(true)} onPause={() => setIsPlaying(false)} onEnded={() => { setIsPlaying(false); if (activeClip) setPlayheadFrame(activeClip.startFrame + activeClip.durationFrames); }} />}
      {mediaUrl && asset?.mediaType === 'audio' && <div className="audio-preview"><Volume2 size={42} /><b>{asset.name}</b><audio ref={(element) => { mediaRef.current = element; }} key={activeClip?.id} src={mediaUrl} controls onLoadedMetadata={(event) => seekToPlayhead(event.currentTarget)} onTimeUpdate={(event) => syncPlayheadFromMedia(event.currentTarget)} onPlay={() => setIsPlaying(true)} onPause={() => setIsPlaying(false)} onEnded={() => { setIsPlaying(false); if (activeClip) setPlayheadFrame(activeClip.startFrame + activeClip.durationFrames); }} /></div>}
      {mediaUrl && asset?.mediaType === 'image' && <img src={mediaUrl} alt={asset.name} style={{ opacity: visual?.opacity ?? 1, transform: `translate(${visual?.x ?? 0}px, ${visual?.y ?? 0}px) scale(${visual?.scale ?? 1}) rotate(${visual?.rotation ?? 0}deg)`, filter: effectFilter }} />}
      {activeClip?.text && <div className="preview-text-layer" style={{fontFamily:activeClip.text.fontFamily,fontSize:`${activeClip.text.fontSize/sequence.height*100}cqh`,color:activeClip.text.color,textAlign:activeClip.text.align,fontWeight:activeClip.text.fontWeight,opacity:visual?.opacity ?? activeClip.opacity,transform:`translate(${visual?.x ?? 0}px, ${visual?.y ?? 0}px) scale(${visual?.scale ?? 1}) rotate(${visual?.rotation ?? 0}deg)`,filter:effectFilter}}>{activeClip.text.content}</div>}
      {!mediaUrl && !loadError && !activeClip?.text && <div className="preview-empty"><div className="preview-logo"><Clapperboard size={28} /></div><b>{asset?.name ?? 'ASTRA MOTION STUDIO'}</b><span>{asset ? 'Đang tải media từ bộ nhớ cục bộ…' : 'Import media và thêm clip vào timeline để bắt đầu dựng.'}</span></div>}
      {loadError && <div className="preview-empty error"><Film size={25} /><b>Không tải được media</b><span>{loadError}</span></div>}
      <div className="preview-overlay"><span>REC · LOCAL PREVIEW</span><span>{formatTime(sequence.playheadFrame, sequence.frameRate)}</span></div>
    </div></div>
    <div className="preview-controls"><div className="preview-time"><ImageIcon size={13} /> <span>PLAYHEAD</span><b>{formatTime(sequence.playheadFrame, sequence.frameRate)}</b></div><div className="transport-controls"><button type="button" className="transport-button" onClick={() => { setPlayheadFrame(0); setIsPlaying(false); }} title="Về đầu"><RotateCcw size={13}/></button><button type="button" className="transport-button primary" onClick={() => setIsPlaying((value) => !value)} title={isPlaying ? 'Tạm dừng' : 'Phát'}>{isPlaying ? <Pause size={13}/> : <Play size={13}/>}<span>{isPlaying ? 'PAUSE' : 'PLAY'}</span></button></div><div className="preview-hint">Preview sử dụng media cục bộ · {activeClip ? activeClip.name : 'No clip selected'}</div></div>
  </section>;
}
function formatTime(frame: number, fps: number) { const seconds = frame / fps; const mm = Math.floor(seconds / 60); const ss = Math.floor(seconds % 60); const ff = Math.floor(frame % fps); return `${String(mm).padStart(2, '0')}:${String(ss).padStart(2, '0')}:${String(ff).padStart(2, '0')}`; }
