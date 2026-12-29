import { create } from 'zustand';

export interface AiLogEntry {
  projectId: string;
  clipId: string;
  text: string;
  /** False for detail lines that only show once that clip is selected. */
  main?: boolean;
}
export interface AiReplyRef { messageId: string; excerpt: string; projectId?: string; }
export interface AiMessage {
  id: string;
  role: 'user' | 'ai';
  text: string;
  createdAt: string;
  steps?: string[];
  /** The project this message is about; replying to it targets that project. */
  projectId?: string;
  /** Show the project's card (a video was made or changed). */
  card?: boolean;
  replyTo?: AiReplyRef;
}
interface Saved {
  messages: AiMessage[];
  log: AiLogEntry[];
  /** The project a follow-up such as "sửa …" refers to. */
  focusProjectId: string | null;
  /** How many videos were ever made, so numbers are never reused. */
  projectCount: number;
}
interface AiState extends Saved {
  addMessage: (message: Omit<AiMessage, 'id' | 'createdAt'>) => AiMessage;
  addLog: (entries: AiLogEntry[]) => void;
  setFocus: (projectId: string | null) => void;
  setProjectCount: (count: number) => void;
  forgetProject: (projectId: string) => void;
}

const KEY = 'motion-studio-ai';
const MAX_MESSAGES = 80;
const MAX_LOG = 2000;

function load(): Saved {
  try {
    const saved = JSON.parse(localStorage.getItem(KEY) ?? '') as Partial<Saved>;
    if (Array.isArray(saved.messages) && Array.isArray(saved.log)) {
      return {
        // Chats saved by the previous version have no id or time.
        messages: saved.messages.map((message) => ({ ...message, id: message.id ?? crypto.randomUUID(), createdAt: message.createdAt ?? '' })),
        log: saved.log,
        focusProjectId: saved.focusProjectId ?? null,
        projectCount: saved.projectCount ?? 0,
      };
    }
  } catch { /* no saved chat yet */ }
  return { messages: [], log: [], focusProjectId: null, projectCount: 0 };
}

export const useAiStore = create<AiState>((set, get) => {
  const save = (patch: Partial<Saved>) => {
    set(patch);
    const { messages, log, focusProjectId, projectCount } = get();
    try { localStorage.setItem(KEY, JSON.stringify({ messages, log, focusProjectId, projectCount })); } catch { /* memory only */ }
  };
  return {
    ...load(),
    addMessage: (message) => {
      const full: AiMessage = { ...message, id: crypto.randomUUID(), createdAt: new Date().toISOString() };
      save({ messages: [...get().messages, full].slice(-MAX_MESSAGES) });
      return full;
    },
    addLog: (entries) => save({ log: [...get().log, ...entries].slice(-MAX_LOG) }),
    setFocus: (focusProjectId) => save({ focusProjectId }),
    setProjectCount: (projectCount) => save({ projectCount }),
    forgetProject: (projectId) => save({ log: get().log.filter((entry) => entry.projectId !== projectId), focusProjectId: get().focusProjectId === projectId ? null : get().focusProjectId }),
  };
});
