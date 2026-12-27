import { useEffect, useMemo, useState } from 'react';
import { Activity, Command, HardDrive, Keyboard, Sparkles } from 'lucide-react';
import { DeckRail } from '../components/layout/DeckRail';
import { TopBar } from '../components/layout/TopBar';
import { MediaBin } from '../components/media/MediaBin';
import { PreviewMonitor } from '../components/preview/PreviewMonitor';
import { TimelineEditor } from '../components/timeline/TimelineEditor';
import { Inspector } from '../components/inspector/Inspector';
import { DeckWorkspace } from '../components/decks/DeckWorkspace';
import { AiStudio } from '../components/ai/AiStudio';
import { AiEditLog } from '../components/ai/AiEditLog';
import { DECKS } from '../decks/registry';
import { createEmptyProject } from '../core/project/createProject';
import { localProjectStorage } from '../infrastructure/storage/indexedDb';
import { validateProject } from '../types/project';
import { useStudioStore } from '../state/useStudioStore';

export function App() {
  const project = useStudioStore((state) => state.project);
  const hydrated = useStudioStore((state) => state.hydrated);
  const setHydrated = useStudioStore((state) => state.setHydrated);
  const replaceProject = useStudioStore((state) => state.replaceProject);
  const setSaveState = useStudioStore((state) => state.setSaveState);
  const undo = useStudioStore((state) => state.undo); const redo = useStudioStore((state) => state.redo);
  const deleteSelectedClip = useStudioStore((state) => state.deleteSelectedClip);
  const selectedClipId = useStudioStore((state) => state.selectedClipId);
  const [bootMessage, setBootMessage] = useState('Đang khởi tạo local project…');
  const activeDeck = useMemo(() => DECKS.find((deck) => deck.id === project.activeDeckId) ?? DECKS[0], [project.activeDeckId]);

  useEffect(() => {
    let alive = true;
    let saveTimer: ReturnType<typeof setTimeout> | undefined;
    let unsubscribe: (() => void) | undefined;
    void (async () => {
      try {
        const stored = await localProjectStorage.getLastProject();
        const initial = stored ? validateProject(stored) : createEmptyProject();
        if (!alive) return;
        replaceProject(initial);
        setBootMessage(stored ? 'Đã khôi phục project cục bộ.' : 'Project mới sẵn sàng.');
        if (!stored) await localProjectStorage.saveProject(initial);
        setSaveState('saved');
        unsubscribe = useStudioStore.subscribe((state, previous) => {
          if (!state.hydrated || state.project === previous.project) return;
          setSaveState('saving');
          if (saveTimer) clearTimeout(saveTimer);
          saveTimer = setTimeout(() => {
            const snapshot = useStudioStore.getState().project;
            void localProjectStorage.saveProject(snapshot).then(() => {
              const current = useStudioStore.getState().project;
              if (alive && current.updatedAt === snapshot.updatedAt) useStudioStore.getState().setSaveState('saved');
            }).catch((error: unknown) => {
              if (alive) useStudioStore.getState().setSaveState('error', error instanceof Error ? error.message : 'Không thể lưu project.');
            });
          }, initial.settings.autosaveIntervalMs);
        });
        setHydrated(true);
      } catch (error) {
        if (!alive) return;
        const fallback = createEmptyProject(); replaceProject(fallback); setHydrated(true);
        const message = error instanceof Error ? error.message : 'Local storage is unavailable.';
        setBootMessage(`Chế độ chỉ chạy trong bộ nhớ: ${message}`); setSaveState('local-only', message);
      }
    })();
    return () => { alive = false; if (saveTimer) clearTimeout(saveTimer); unsubscribe?.(); };
  }, [replaceProject, setHydrated, setSaveState]);

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      const target = event.target as HTMLElement | null;
      const isTyping = target?.matches('input, textarea, select, [contenteditable="true"]');
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 'z') { event.preventDefault(); if (event.shiftKey) redo(); else undo(); }
      else if (!isTyping && (event.key === 'Delete' || event.key === 'Backspace') && selectedClipId) { event.preventDefault(); deleteSelectedClip(); }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [undo, redo, deleteSelectedClip, selectedClipId]);

  return <main className="studio-shell">
    <TopBar />
    <DeckRail />
    <div className="editor-toolbar"><div className="active-deck-heading"><span className="deck-number">{activeDeck.number}</span><div><b>{activeDeck.name}</b><small>{activeDeck.subtitle}</small></div></div><div className="editor-tools"><span className="tool-chip"><Activity size={13} /> SHARED TIMELINE CORE</span><span className="tool-chip"><HardDrive size={13} /> LOCAL-FIRST</span><span className="tool-chip ai-chip"><Sparkles size={13} /> PROJECT COMMAND API</span></div></div>
    {project.activeDeckId === 'deck-07-ai-scene' ? <AiStudio /> : <>
    <div>
      <DeckWorkspace />
      {project.activeDeckId === 'deck-02-video' && <AiEditLog />}
    </div>
    <section className="editor-workspace">
      <MediaBin />
      <div className="center-workspace"><PreviewMonitor /><TimelineEditor /></div>
      <Inspector />
    </section>
    </>}
    <footer className="statusbar"><span className="boot-status">{hydrated ? <><i /> {bootMessage}</> : <><i className="busy" /> {bootMessage}</>}</span><span>{project.frameRate} FPS</span><span>{project.width} × {project.height}</span><span>SCHEMA {project.schemaVersion}</span><span className="status-spacer" /><span><Keyboard size={12} /> Ctrl+Z Undo · Delete Remove</span><span><Command size={12} /> MOTION STUDIO 7.0</span></footer>
  </main>;
}
