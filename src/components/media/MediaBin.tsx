import { useRef, useState } from 'react';
import { AudioLines, FileImage, FileVideo, FolderUp, Plus, RefreshCw } from 'lucide-react';
import { importMediaFiles } from '../../engines/media/probeMedia';
import { localProjectStorage } from '../../infrastructure/storage/indexedDb';
import { useStudioStore } from '../../state/useStudioStore';
import type { MediaAsset } from '../../types/project';

export function MediaBin() {
  const inputRef = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const [filter, setFilter] = useState<'all' | 'video' | 'audio' | 'image'>('all');
  const project = useStudioStore((state) => state.project);
  const addImportedAsset = useStudioStore((state) => state.addImportedAsset);
  const assets = project.media.filter((asset) => filter === 'all' || asset.mediaType === filter);

  async function handleImport(files: FileList | null) {
    if (!files?.length) return;
    setBusy(true); setMessage('Đang đọc metadata…');
    const result = await importMediaFiles(Array.from(files), project.frameRate);
    let count = 0; const errors = [...result.errors];
    for (const item of result.successful) {
      try { await localProjectStorage.saveMedia(item.asset, item.file); addImportedAsset(item.asset); count += 1; }
      catch (error) { errors.push(error instanceof Error ? error.message : `Không thể lưu ${item.file.name}`); }
    }
    setBusy(false); setMessage(errors.length ? `Đã import ${count}; lỗi ${errors.length}: ${errors[0]}` : `Đã import ${count} tệp vào project.`);
    if (inputRef.current) inputRef.current.value = '';
  }

  return <aside className="media-bin panel">
    <div className="panel-heading"><div><span className="eyebrow">LIBRARY</span><h2>Media</h2></div><button className="icon-button" onClick={() => inputRef.current?.click()} title="Import media"><Plus size={16} /></button></div>
    <input ref={inputRef} className="visually-hidden" type="file" multiple accept="video/*,audio/*,image/*" onChange={(event) => void handleImport(event.target.files)} />
    <button className="import-drop" onClick={() => inputRef.current?.click()} disabled={busy}><FolderUp size={21} /><b>{busy ? 'Đang import…' : 'Import media'}</b><span>Video · Audio · Image</span></button>
    <div className="media-filters">{(['all', 'video', 'audio', 'image'] as const).map((item) => <button key={item} className={filter === item ? 'selected' : ''} onClick={() => setFilter(item)}>{item === 'all' ? 'All' : item}</button>)}</div>
    <div className="asset-list">{assets.length ? assets.map((asset: MediaAsset) => <div key={asset.id} className="asset-row"><span className={`asset-icon ${asset.mediaType}`}>{asset.mediaType === 'video' ? <FileVideo size={17} /> : asset.mediaType === 'audio' ? <AudioLines size={17} /> : <FileImage size={17} />}</span><div className="asset-info"><b title={asset.fileName}>{asset.name}</b><small>{asset.mediaType.toUpperCase()} · {formatBytes(asset.sizeBytes)}{asset.durationFrames ? ` · ${formatDuration(asset.durationFrames, project.frameRate)}` : ''}</small></div><span className="asset-ready" title="Stored locally" /> </div>) : <div className="empty-library"><FolderUp size={24} /><span>{filter === 'all' ? 'Chưa có media nào' : `Chưa có ${filter} media`}</span><small>Import file để thêm vào project.</small></div>}</div>
    {message && <div className="inline-message" role="status">{message}</div>}
    <div className="panel-foot"><RefreshCw size={12} /> {project.media.length} local assets</div>
  </aside>;
}
function formatBytes(bytes: number) { if (bytes < 1024) return `${bytes} B`; if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`; return `${(bytes / (1024 * 1024)).toFixed(1)} MB`; }
function formatDuration(frames: number, fps: number) { const total = frames / fps; return `${Math.floor(total / 60)}:${String(Math.floor(total % 60)).padStart(2, '0')}`; }
