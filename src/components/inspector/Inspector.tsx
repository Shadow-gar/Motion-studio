import { SlidersHorizontal, Film, Clock3, Layers3 } from 'lucide-react';
import { getActiveSequence } from '../../core/project/createProject';
import { useStudioStore } from '../../state/useStudioStore';

export function Inspector() {
  const project = useStudioStore((state) => state.project); const selectedClipId = useStudioStore((state) => state.selectedClipId);
  const sequence = getActiveSequence(project);
  const selected = sequence.tracks.flatMap((track) => track.clips.map((clip) => ({ clip, track }))).find((item) => item.clip.id === selectedClipId);
  const asset = project.media.find((item) => item.id === selected?.clip.mediaId);
  return <aside className="inspector panel"><div className="panel-heading"><div><span className="eyebrow">PROPERTIES</span><h2>Inspector</h2></div><SlidersHorizontal size={16} className="muted-icon" /></div>
    {selected ? <div className="inspector-content"><div className="inspector-selected"><Film size={17} /><div><b>{selected.clip.name}</b><small>{selected.track.name} · {selected.clip.text ? 'TEXT' : selected.clip.graphic ? 'GRAPHIC' : asset?.mediaType.toUpperCase() ?? 'MEDIA'}</small></div></div>
      <div className="property-group"><span className="property-label">TIMING</span><div className="property-row"><span>Start</span><b>{selected.clip.startFrame} fr</b></div><div className="property-row"><span>Duration</span><b>{selected.clip.durationFrames} fr</b></div><div className="property-row"><span>Source In</span><b>{selected.clip.sourceInFrame} fr</b></div><div className="property-row"><span>Source Out</span><b>{selected.clip.sourceOutFrame} fr</b></div></div>
      <div className="property-group"><span className="property-label">TRANSFORM</span><div className="property-row"><span>Position X</span><b>{selected.clip.transform.x}</b></div><div className="property-row"><span>Position Y</span><b>{selected.clip.transform.y}</b></div><div className="property-row"><span>Scale</span><b>{Math.round(selected.clip.transform.scaleX * 100)}%</b></div><div className="property-row"><span>Rotation</span><b>{selected.clip.transform.rotation}°</b></div><div className="property-row"><span>Opacity</span><b>{Math.round(selected.clip.opacity * 100)}%</b></div></div>
      <div className="property-group"><span className="property-label">MEDIA INFO</span><div className="property-row"><span>Dimensions</span><b>{asset?.width && asset?.height ? `${asset.width} × ${asset.height}` : '—'}</b></div><div className="property-row"><span>File size</span><b>{asset ? `${(asset.sizeBytes / 1048576).toFixed(1)} MB` : '—'}</b></div><div className="property-row"><span>Playback</span><b>{selected.clip.playbackRate.toFixed(2)}×</b></div></div>
    </div> : <div className="inspector-empty"><Layers3 size={24} /><b>No selection</b><span>Chọn clip trên timeline để xem thông số.</span></div>}
    <div className="inspector-foot"><Clock3 size={12} /> FRAME-BASED WORKFLOW</div>
  </aside>;
}
