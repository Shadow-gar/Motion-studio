import { useEffect, useState } from 'react';
import { Check, CloudOff, HardDrive, Save } from 'lucide-react';
import { useStudioStore } from '../../state/useStudioStore';

export function TopBar() {
  const { project, renameProject, saveState, lastSavedAt } = useStudioStore();
  const [name, setName] = useState(project.name);
  useEffect(() => setName(project.name), [project.name]);
  const status = saveState === 'saved' ? 'Đã lưu cục bộ' : saveState === 'saving' ? 'Đang lưu…' : saveState === 'error' ? 'Lỗi lưu' : 'Chỉ lưu trên thiết bị';
  return <header className="topbar">
    <div className="brand"><span className="brand-mark">A</span><div><strong>ASTRA</strong><small>MOTION STUDIO <b>7.0</b></small></div></div>
    <div className="topbar-divider" />
    <label className="project-name-wrap"><span>PROJECT</span><input aria-label="Tên project" value={name} onChange={(event) => setName(event.target.value)} onBlur={() => renameProject(name)} onKeyDown={(event) => { if (event.key === 'Enter') event.currentTarget.blur(); }} /></label>
    <div className={`local-status ${saveState}`} title={lastSavedAt ? `Lưu lần cuối ${new Date(lastSavedAt).toLocaleTimeString()}` : status}>
      {saveState === 'error' ? <CloudOff size={14} /> : saveState === 'saved' ? <Check size={14} /> : saveState === 'saving' ? <Save size={14} /> : <HardDrive size={14} />}
      <span>{status}</span>
    </div>
  </header>;
}
