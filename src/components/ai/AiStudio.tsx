import { useEffect, useRef, useState } from 'react';
import { ArrowLeft, Check, FolderOpen, LoaderCircle, Reply, Send, Sparkles, X } from 'lucide-react';
import { detectIntent } from '../../core/ai/aiDirector';
import { getActiveSequence } from '../../core/project/createProject';
import { resolveTarget, useAiJobStore, type AiJob } from '../../state/useAiJobStore';
import { useAiStore, type AiMessage, type AiReplyRef } from '../../state/useAiStore';
import { useProjectLibrary } from '../../state/useProjectLibrary';
import { useStudioStore } from '../../state/useStudioStore';
import type { ProjectDocument } from '../../types/project';
import { ProjectCard } from './ProjectCard';

const PRESETS = [
  'Tạo intro 15 giây phong cách cyberpunk, chữ neon bay từ trái vào, zoom nhẹ',
  'Video dọc 10 giây cho TikTok, chữ "SALE HÔM NAY" màu vàng, zoom nhẹ',
  'Video 15 giây quảng cáo quán cà phê Mộc',
  'Đổi chữ sang màu cyan và tăng tốc độ zoom',
  'Bạn làm được gì?',
];

const excerptOf = (text: string) => (text.length > 70 ? `${text.slice(0, 69).trim()}…` : text);

/** Opens a project in the video editor, selects its title and plays it. */
async function openVideo(projectId: string) {
  if (!(await useProjectLibrary.getState().open(projectId, 'deck-02-video'))) return;
  const studio = useStudioStore.getState();
  const tracks = getActiveSequence(studio.project).tracks;
  const track = tracks.find((item) => item.clips.some((clip) => clip.ai?.role === 'headline')) ?? tracks.find((item) => item.clips.some((clip) => clip.text));
  const clip = track?.clips.find((item) => item.ai?.role === 'headline') ?? track?.clips.find((item) => item.text);
  if (clip) studio.selectClip(clip.id, track?.id);
  studio.requestPlayback(projectId);
  useAiStore.getState().setFocus(projectId);
}

async function removeProject(project: ProjectDocument) {
  if (!window.confirm(`Xóa dự án “${project.name}”? Không hoàn tác được.`)) return;
  await useProjectLibrary.getState().remove(project.id);
  useAiStore.getState().forgetProject(project.id);
}

export function AiStudio() {
  const messages = useAiStore((state) => state.messages);
  const focusProjectId = useAiStore((state) => state.focusProjectId);
  const job = useAiJobStore((state) => state.job);
  const submit = useAiJobStore((state) => state.submit);
  const projects = useProjectLibrary((state) => state.projects);
  const refresh = useProjectLibrary((state) => state.refresh);
  const openId = useStudioStore((state) => state.project.id);
  const [prompt, setPrompt] = useState('');
  const [replyTo, setReplyTo] = useState<AiReplyRef>();
  const [showProjects, setShowProjects] = useState(false);
  const threadRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLTextAreaElement>(null);

  useEffect(() => { void refresh(); }, [refresh, messages.length]);
  // Keep the newest message and the progress of the current job in view.
  useEffect(() => {
    const thread = threadRef.current;
    if (thread && !showProjects) thread.scrollTop = thread.scrollHeight;
  }, [messages.length, job?.intent, job?.stages.length, projects.length, showProjects]);

  const replyProject = projects.find((project) => project.id === replyTo?.projectId);
  const target = resolveTarget(projects, replyTo?.projectId, focusProjectId, openId);
  const intent = prompt.trim() ? detectIntent(prompt, { replying: Boolean(replyTo?.projectId), hasProject: Boolean(target) }) : undefined;
  const hint = intent === 'create' ? '＋ Sẽ tạo một dự án mới'
    : intent === 'edit' ? (target ? `✎ Sẽ sửa “${target.name}”` : '✎ Chưa có video nào để sửa')
      : intent === 'answer' ? '💬 Sẽ trả lời câu hỏi, không đổi video' : '';

  function send(value: string) {
    if (!value.trim() || job) return;
    void submit(value, replyTo);
    setPrompt('');
    setReplyTo(undefined);
    setShowProjects(false);
  }

  function reply(ref: AiReplyRef) {
    setReplyTo(ref);
    setShowProjects(false);
    inputRef.current?.focus();
  }

  const replyToProject = (messageId: string) => (project: ProjectDocument) => reply({ messageId, excerpt: project.name, projectId: project.id });

  return <section className="ai-studio" aria-label="Chat với AI">
    <header className="ai-head">
      <div><b><Sparkles size={15} /> AI Studio</b><small>Mỗi mô tả là một dự án riêng</small></div>
      <button type="button" onClick={() => setShowProjects((value) => !value)}>{showProjects ? <><ArrowLeft size={15} /> Chat</> : <><FolderOpen size={15} /> Dự án ({projects.length})</>}</button>
    </header>

    {showProjects ? <div className="ai-library">
      {!projects.length && <p className="ai-empty">Chưa có dự án nào. Mô tả video đầu tiên của bạn ở ô bên dưới.</p>}
      {projects.map((project) => <ProjectCard key={project.id} projectId={project.id} onOpen={(id) => void openVideo(id)} onReply={replyToProject(project.id)} onDelete={(item) => void removeProject(item)} />)}
    </div> : <div className="ai-thread" ref={threadRef} aria-live="polite">
      {!messages.length && !job && <p className="ai-empty">Mô tả video bạn muốn: chủ đề, thời lượng, khung dọc hay ngang, phong cách, chữ trong ngoặc kép.<br />AI sẽ dựng thành một dự án mới để bạn mở và chỉnh tiếp.</p>}
      {messages.map((message, index) => <Message key={message.id} message={message} next={messages[index + 1]} onReply={reply} onReplyProject={replyToProject(message.id)} />)}
      {job && <JobCard job={job} />}
    </div>}

    <div className="ai-presets">{PRESETS.map((preset) => <button type="button" key={preset} disabled={Boolean(job)} onClick={() => send(preset)}>{preset}</button>)}</div>
    {replyTo && <div className="ai-replying">
      <Reply size={14} />
      <span><b>Đang trả lời{replyProject ? ` · ${replyProject.name}` : ''}</b><small>{replyTo.excerpt}</small></span>
      <button type="button" onClick={() => setReplyTo(undefined)} aria-label="Bỏ trả lời"><X size={14} /></button>
    </div>}
    <div className="ai-input">
      <textarea ref={inputRef} rows={2} value={prompt} aria-label="Mô tả video hoặc câu hỏi" placeholder={replyTo ? 'Bạn muốn sửa gì?' : 'Mô tả video, “sửa …” hoặc đặt câu hỏi…'} onChange={(event) => setPrompt(event.target.value)} onKeyDown={(event) => { if (event.key === 'Enter' && !event.shiftKey && !event.nativeEvent.isComposing) { event.preventDefault(); send(prompt); } }} />
      <button type="button" className="ai-primary" disabled={Boolean(job) || !prompt.trim()} onClick={() => send(prompt)}><Send size={15} /> Gửi</button>
    </div>
    <p className="ai-hint">{hint}</p>
  </section>;
}

interface MessageProps {
  message: AiMessage;
  next?: AiMessage;
  onReply: (ref: AiReplyRef) => void;
  onReplyProject: (project: ProjectDocument) => void;
}

function Message({ message, next, onReply, onReplyProject }: MessageProps) {
  // Replying to your own request means the project its answer made.
  const projectId = message.projectId ?? (message.role === 'user' ? next?.projectId : undefined);
  return <div className={`ai-msg ${message.role}${message.card ? ' has-card' : ''}`}>
    {message.replyTo && <blockquote className="ai-quote">{message.replyTo.excerpt}</blockquote>}
    <div className="ai-text">{message.text}</div>
    {message.card && message.projectId && <ProjectCard projectId={message.projectId} onOpen={(id) => void openVideo(id)} onReply={onReplyProject} onDelete={(project) => void removeProject(project)} />}
    {Boolean(message.steps?.length) && <details className="ai-steps">
      <summary>{message.steps?.length} lệnh đã chạy</summary>
      <ol>{message.steps?.map((step, index) => <li key={index}>✓ {step}</li>)}</ol>
    </details>}
    <button type="button" className="ai-reply" onClick={() => onReply({ messageId: message.id, excerpt: excerptOf(message.text), projectId })}><Reply size={13} /> Trả lời</button>
  </div>;
}

function JobCard({ job }: { job: AiJob }) {
  const cancel = useAiJobStore((state) => state.cancel);
  if (!job.stages.length) return <div className="ai-msg ai" role="status"><span className="ai-typing">AI đang trả lời<i /><i /><i /></span></div>;
  const current = Math.min(job.stages.length - 1, Math.floor(job.progress * job.stages.length));
  const percent = Math.round(job.progress * 100);
  return <div className="ai-msg ai ai-job" role="status">
    <b>{job.intent === 'create' ? '✦ Đang tạo video…' : '✎ Đang chỉnh sửa video…'}</b>
    <div className="ai-shimmer" />
    <ul>{job.stages.map((stage, index) => <li key={stage} className={index < current ? 'done' : index === current ? 'active' : ''}>{index < current ? <Check size={13} /> : index === current ? <LoaderCircle size={13} /> : <i />}{stage}</li>)}</ul>
    <div className="ai-progress" role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={percent}><i style={{ width: `${percent}%` }} /></div>
    <div className="ai-job-foot"><span>{percent}%</span><button type="button" onClick={cancel}>Hủy</button></div>
  </div>;
}
