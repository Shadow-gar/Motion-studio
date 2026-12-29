import { useEffect, useRef, useState } from 'react';
import { Clapperboard, Film, Maximize, Pause, Play, RotateCcw } from 'lucide-react';
import { getActiveSequence } from '../../core/project/createProject';
import { renderFrame } from '../../engines/composition/renderFrame';
import { localProjectStorage } from '../../infrastructure/storage/indexedDb';
import { useStudioStore } from '../../state/useStudioStore';
import { useCompositionFonts } from './CompositionCanvas';

type MediaElement = HTMLVideoElement | HTMLAudioElement | HTMLImageElement;

/** Program monitor: composites every layer at the playhead on a canvas and runs the sequence clock. */
export function PreviewMonitor() {
  const project = useStudioStore((state) => state.project);
  const setPlayheadFrame = useStudioStore((state) => state.setPlayheadFrame);
  const playRequest = useStudioStore((state) => state.playRequest);
  const consumePlayRequest = useStudioStore((state) => state.consumePlayRequest);
  const sequence = getActiveSequence(project);
  const playhead = sequence.playheadFrame;
  const lastFrame = Math.max(0, sequence.durationFrames - 1);
  const [isPlaying, setIsPlaying] = useState(false);
  const [size, setSize] = useState({ width: 0, height: 0 });
  const [mediaVersion, setMediaVersion] = useState(0);
  const [loadError, setLoadError] = useState('');
  const panelRef = useRef<HTMLElement>(null);
  const stageRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const pool = useRef(new Map<string, MediaElement>());
  const fonts = useCompositionFonts(sequence);

  const mediaClips = sequence.tracks.flatMap((track) => track.clips.flatMap((clip) => {
    if (clip.text || clip.graphic) return [];
    const asset = project.media.find((item) => item.id === clip.mediaId);
    return asset ? [{ clip, track, asset }] : [];
  }));
  const mediaKey = mediaClips.map((item) => `${item.clip.id}:${item.asset.id}`).join('|');
  const hasClips = sequence.tracks.some((track) => track.clips.length > 0);

  useEffect(() => {
    let cancelled = false;
    const urls: string[] = [];
    const elements = new Map<string, MediaElement>();
    pool.current = elements;
    setLoadError('');
    const redraw = () => { if (!cancelled) setMediaVersion((value) => value + 1); };
    for (const { clip, asset } of mediaClips) {
      void localProjectStorage.getMediaBlob(asset.id).then((blob) => {
        if (cancelled) return;
        if (!blob) throw new Error('Không tìm thấy dữ liệu media trong bộ nhớ cục bộ.');
        const url = URL.createObjectURL(blob);
        urls.push(url);
        if (asset.mediaType === 'image') {
          const image = new Image();
          image.onload = redraw; image.src = url;
          elements.set(clip.id, image);
        } else {
          const element = document.createElement(asset.mediaType);
          element.preload = 'auto'; element.onloadeddata = redraw; element.onseeked = redraw; element.src = url;
          if (element instanceof HTMLVideoElement) element.playsInline = true;
          elements.set(clip.id, element);
        }
        redraw();
      }).catch((error: unknown) => { if (!cancelled) setLoadError(error instanceof Error ? error.message : 'Không thể tải media.'); });
    }
    return () => {
      cancelled = true;
      elements.forEach((element) => { if (element instanceof HTMLMediaElement) { element.pause(); element.removeAttribute('src'); element.load(); } });
      urls.forEach((url) => URL.revokeObjectURL(url));
    };
  }, [mediaKey]);

  // Imported footage and audio follow the sequence clock.
  useEffect(() => {
    for (const { clip, track } of mediaClips) {
      const element = pool.current.get(clip.id);
      if (!(element instanceof HTMLMediaElement)) continue;
      const local = playhead - clip.startFrame;
      if (!track.visible || local < 0 || local >= clip.durationFrames) { element.pause(); continue; }
      const target = (clip.sourceInFrame + local * clip.playbackRate) / sequence.frameRate;
      element.muted = track.muted || clip.muted;
      element.volume = Math.max(0, Math.min(1, clip.volume));
      element.playbackRate = clip.playbackRate || 1;
      if (Math.abs(element.currentTime - target) > (isPlaying ? 0.35 : 0.04)) element.currentTime = target;
      if (!isPlaying) element.pause();
      else if (element.paused) void element.play().catch(() => undefined);
    }
  }, [sequence, isPlaying, mediaVersion]);

  useEffect(() => {
    const stage = stageRef.current;
    if (!stage) return;
    const fit = () => {
      const style = getComputedStyle(stage);
      const availableWidth = stage.clientWidth - parseFloat(style.paddingLeft) - parseFloat(style.paddingRight);
      const availableHeight = stage.clientHeight - parseFloat(style.paddingTop) - parseFloat(style.paddingBottom);
      const ratio = sequence.width / sequence.height;
      const width = Math.max(0, Math.min(availableWidth, availableHeight * ratio));
      setSize({ width, height: width / ratio });
    };
    fit();
    const observer = new ResizeObserver(fit);
    observer.observe(stage);
    return () => observer.disconnect();
  }, [sequence.width, sequence.height]);

  useEffect(() => {
    const canvas = canvasRef.current;
    const context = canvas?.getContext('2d');
    if (!canvas || !context || !size.width) return;
    const density = Math.min(2, window.devicePixelRatio || 1);
    const width = Math.max(1, Math.round(size.width * density));
    const height = Math.max(1, Math.round(size.height * density));
    if (canvas.width !== width || canvas.height !== height) { canvas.width = width; canvas.height = height; }
    renderFrame(context, sequence, playhead, {
      scale: width / sequence.width,
      media: (clip) => {
        const element = pool.current.get(clip.id);
        return element instanceof HTMLVideoElement || element instanceof HTMLImageElement ? element : undefined;
      },
    });
  }, [sequence, size, mediaVersion, fonts]);

  useEffect(() => {
    if (!isPlaying) return;
    const fps = sequence.frameRate;
    const readHead = () => getActiveSequence(useStudioStore.getState().project).playheadFrame;
    let raf = 0;
    let origin = performance.now();
    let from = readHead() >= lastFrame ? 0 : readHead();
    let written = -1;
    const tick = (now: number) => {
      const current = readHead();
      // The user scrubbed while playing: continue from the new position.
      if (written >= 0 && current !== written) { from = current; origin = now; }
      const head = from + Math.max(0, Math.floor((now - origin) * fps / 1000));
      if (head >= lastFrame) { setPlayheadFrame(lastFrame); setIsPlaying(false); return; }
      if (head !== current) setPlayheadFrame(head);
      written = head;
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [isPlaying, sequence.frameRate, lastFrame, setPlayheadFrame]);

  useEffect(() => { setIsPlaying(false); }, [project.id]);
  // "Mở video" in the chat asks the monitor to play from the start.
  useEffect(() => {
    if (playRequest !== project.id) return;
    consumePlayRequest();
    setPlayheadFrame(0);
    setIsPlaying(true);
    panelRef.current?.scrollIntoView({ block: 'nearest' });
  }, [playRequest, project.id, consumePlayRequest, setPlayheadFrame]);

  function toggleFullscreen() {
    if (document.fullscreenElement) void document.exitFullscreen();
    else void stageRef.current?.requestFullscreen?.();
  }

  return <section className="preview-panel panel" ref={panelRef}>
    <div className="panel-heading"><div><span className="eyebrow">PROGRAM MONITOR</span><h2>Preview</h2></div><span className="monitor-format">{sequence.width} × {sequence.height} · {sequence.frameRate} FPS</span></div>
    <div className="preview-stage program-stage" ref={stageRef}>
      {hasClips && <canvas ref={canvasRef} className="program-canvas" style={{ width: size.width, height: size.height }} onClick={() => setIsPlaying((value) => !value)} aria-label={`Khung hình video ${project.name}`} />}
      {!hasClips && <div className="preview-empty"><div className="preview-logo"><Clapperboard size={28} /></div><b>MOTION STUDIO</b><span>Import media, hoặc mô tả video ở Deck 07 AI Scene để bắt đầu.</span></div>}
      {loadError && <div className="preview-empty error"><Film size={25} /><b>Không tải được media</b><span>{loadError}</span></div>}
    </div>
    <div className="preview-controls program-controls">
      <div className="transport-controls">
        <button type="button" className="transport-button" onClick={() => { setIsPlaying(false); setPlayheadFrame(0); }} title="Về đầu" aria-label="Về đầu"><RotateCcw size={13} /></button>
        <button type="button" className="transport-button primary" onClick={() => setIsPlaying((value) => !value)} title={isPlaying ? 'Tạm dừng' : 'Phát'}>{isPlaying ? <Pause size={13} /> : <Play size={13} />}<span>{isPlaying ? 'PAUSE' : 'PLAY'}</span></button>
      </div>
      <input type="range" className="scrubber" min={0} max={lastFrame} value={Math.min(playhead, lastFrame)} onChange={(event) => setPlayheadFrame(Number(event.target.value))} aria-label="Thanh tua" />
      <span className="preview-timecode">{formatClock(playhead, sequence.frameRate)} / {formatClock(sequence.durationFrames, sequence.frameRate)}</span>
      <button type="button" className="transport-button" onClick={toggleFullscreen} title="Toàn màn hình" aria-label="Toàn màn hình"><Maximize size={13} /></button>
    </div>
  </section>;
}

function formatClock(frame: number, fps: number) {
  const seconds = Math.floor(frame / fps);
  return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`;
}
