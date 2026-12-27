import { create } from 'zustand';

export interface AiLogEntry { projectId: string; clipId: string; text: string; }
export interface AiMessage { role: 'user' | 'ai'; text: string; steps?: string[]; }
interface AiState {
  messages: AiMessage[];
  log: AiLogEntry[];
  add: (messages: AiMessage[], log: AiLogEntry[]) => void;
}

const KEY = 'motion-studio-ai';
function load(): Pick<AiState, 'messages' | 'log'> {
  try {
    const saved = JSON.parse(localStorage.getItem(KEY) ?? '') as Pick<AiState, 'messages' | 'log'>;
    if (Array.isArray(saved.messages) && Array.isArray(saved.log)) return saved;
  } catch { /* no saved chat yet */ }
  return { messages: [], log: [] };
}

export const useAiStore = create<AiState>((set, get) => ({
  ...load(),
  add: (messages, log) => {
    const next = { messages: [...get().messages, ...messages].slice(-60), log: [...get().log, ...log].slice(-300) };
    set(next);
    try { localStorage.setItem(KEY, JSON.stringify(next)); } catch { /* memory only */ }
  },
}));
