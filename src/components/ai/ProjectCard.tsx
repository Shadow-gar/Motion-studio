import { Play, Reply, Trash2 } from 'lucide-react';
import { summarizeProject } from '../../core/ai/summary';
import { getActiveSequence } from '../../core/project/createProject';
import { useProjectLibrary } from '../../state/useProjectLibrary';
import { useStudioStore } from '../../state/useStudioStore';
import type { ProjectDocument } from '../../types/project';
import { CompositionThumbnail } from '../preview/CompositionCanvas';

interface ProjectCardProps {
  projectId: string;
  onOpen: (projectId: string) => void;
  onReply: (project: ProjectDocument) => void;
  onDelete: (project: ProjectDocument) => void;
}

/** One project, always shown with its own poster, number and name so videos can be told apart. */
export function ProjectCard({ projectId, onOpen, onReply, onDelete }: ProjectCardProps) {
  const open = useStudioStore((state) => state.project);
  const saved = useProjectLibrary((state) => state.projects.find((project) => project.id === projectId));
  const loaded = useProjectLibrary((state) => state.loaded);
  const project = open.id === projectId ? open : saved;
  if (!project) return <div className="ai-card missing">{loaded ? 'Dự án này đã bị xóa hoặc đang trống.' : 'Đang tải dự án…'}</div>;

  const info = summarizeProject(project);
  const sequence = getActiveSequence(project);
  const poster = Math.min(sequence.durationFrames - 1, project.ai?.posterFrame ?? sequence.frameRate * 2);
  return <article className="ai-card">
    <button type="button" className="ai-card-poster" onClick={() => onOpen(project.id)} aria-label={`Mở video ${project.name}`}>
      <CompositionThumbnail sequence={sequence} frame={poster} />
      <span><Play size={12} /> {info.seconds}s</span>
    </button>
    <div className="ai-card-body">
      <b>{project.name}</b>
      <small>{[info.theme, info.aspect, info.scenes ? `${info.scenes} cảnh` : ''].filter(Boolean).join(' · ')}</small>
      <small>{info.tracks} track · {info.clips} clip · {info.keyframes} keyframe · {info.effects} effect</small>
      <div className="ai-card-actions">
        <button type="button" className="ai-primary" onClick={() => onOpen(project.id)}><Play size={15} /> Mở video</button>
        <button type="button" onClick={() => onReply(project)}><Reply size={15} /> Trả lời</button>
        <button type="button" className="ai-icon" onClick={() => onDelete(project)} aria-label={`Xóa dự án ${project.name}`} title="Xóa dự án"><Trash2 size={15} /></button>
      </div>
    </div>
  </article>;
}
