import { create } from 'zustand';
import { detectIntent, localDirector, type DirectorPlan, type Intent } from '../core/ai/aiDirector';
import { applyProjectCommand } from '../core/commands/projectCommands';
import { createAiProject, isBlankProject } from '../core/project/createProject';
import { loadVideoFonts } from '../engines/composition/textLayout';
import type { ProjectDocument } from '../types/project';
import { useAiStore, type AiReplyRef } from './useAiStore';
import { useProjectLibrary } from './useProjectLibrary';
import { useStudioStore } from './useStudioStore';

export interface AiJob {
  intent: Intent;
  prompt: string;
  stages: string[];
  /** 0 to 1. */
  progress: number;
}
interface AiJobState {
  job: AiJob | null;
  submit: (prompt: string, replyTo?: AiReplyRef) => Promise<void>;
  cancel: () => void;
}

const CHAT_DECK = 'deck-07-ai-scene';
let controller: AbortController | undefined;

const abortError = () => new DOMException('Đã hủy.', 'AbortError');

/** A pause that reports progress and can be cancelled. */
function wait(ms: number, signal: AbortSignal, onProgress?: (progress: number) => void) {
  return new Promise<void>((resolve, reject) => {
    if (signal.aborted) { reject(abortError()); return; }
    const started = Date.now();
    const stop = () => { window.clearInterval(timer); signal.removeEventListener('abort', onAbort); };
    const onAbort = () => { stop(); reject(abortError()); };
    const timer = window.setInterval(() => {
      const progress = Math.min(1, (Date.now() - started) / ms);
      onProgress?.(progress);
      if (progress >= 1) { stop(); resolve(); }
    }, 80);
    signal.addEventListener('abort', onAbort);
  });
}

/** "Sửa …" means the replied-to project, else the one made or changed last, else the open one. */
export function resolveTarget(projects: ProjectDocument[], replyId: string | undefined, focusId: string | null, openId: string): ProjectDocument | undefined {
  const find = (id: string | null) => projects.find((project) => project.id === id);
  return replyId ? find(replyId) : find(focusId) ?? find(openId);
}

const commandsOf = (plan: DirectorPlan) => plan.steps.map((step) => step.command);
const stepsOf = (plan: DirectorPlan) => plan.steps.map((step) => `${step.command.type}: ${step.reason}`);
const logOf = (plan: DirectorPlan, projectId: string) => plan.steps.flatMap(({ command, reason, log }) => ('clipId' in command ? [{ projectId, clipId: command.clipId, text: reason, main: Boolean(log) }] : []));
const applyPlan = (project: ProjectDocument, plan: DirectorPlan) => commandsOf(plan).reduce((current, command) => applyProjectCommand(current, command).project, project);

export const useAiJobStore = create<AiJobState>((set) => {
  /** Every description becomes its own, numbered project. */
  async function createVideo(prompt: string, projects: ProjectDocument[], signal: AbortSignal) {
    const number = Math.max(useAiStore.getState().projectCount, ...projects.map((project) => project.ai?.number ?? 0)) + 1;
    const blank = createAiProject(`AI #${number}`);
    await loadVideoFonts(prompt);
    const plan = await localDirector.plan(prompt, blank, { intent: 'create', number });
    const stages = [
      'Phân tích mô tả',
      plan.scenes > 1 ? `Viết kịch bản ${plan.scenes} cảnh` : 'Viết kịch bản',
      `Chọn phong cách ${plan.summary.style}`,
      'Dàn nền, chữ và hiệu ứng',
      plan.scenes > 1 ? 'Thêm chuyển cảnh' : 'Thêm chuyển động',
      'Hoàn thiện khung hình',
    ];
    await wait(5500 + 900 * plan.scenes, signal, (progress) => set({ job: { intent: 'create', prompt, stages, progress } }));

    const deck = useStudioStore.getState().project.activeDeckId;
    const library = useProjectLibrary.getState();
    if (deck === CHAT_DECK) {
      await library.openDocument(blank, deck);
      useStudioStore.getState().runCommands(commandsOf(plan));
      await library.store(useStudioStore.getState().project);
    } else {
      // The user moved on while waiting: leave what is on screen alone.
      useStudioStore.getState().stashHistory(blank.id, blank);
      await library.store({ ...applyPlan(blank, plan), activeDeckId: 'deck-02-video' });
    }
    const ai = useAiStore.getState();
    ai.addLog(logOf(plan, blank.id));
    ai.setProjectCount(number);
    ai.setFocus(blank.id);
    ai.addMessage({ role: 'ai', text: plan.reply, steps: stepsOf(plan), projectId: blank.id, card: true });
  }

  /** Changes one existing project, only when asked to. */
  async function editVideo(prompt: string, targetId: string | undefined, signal: AbortSignal) {
    const library = useProjectLibrary.getState();
    const reply = (text: string, projectId?: string) => { useAiStore.getState().addMessage({ role: 'ai', text, projectId }); };
    const found = targetId ? await library.load(targetId) : undefined;
    if (!found || isBlankProject(found)) {
      await wait(500, signal);
      reply(targetId ? 'Dự án đó không còn nữa nên mình chưa sửa gì.' : 'Chưa có video nào để sửa. Hãy mô tả video muốn tạo trước nhé.');
      return;
    }
    await loadVideoFonts(prompt);
    const draft = await localDirector.plan(prompt, found, { intent: 'edit' });
    if (!draft.steps.length) {
      await wait(700, signal);
      reply(draft.reply, found.id);
      return;
    }
    const stages = [`Đọc lại “${found.name}”`, 'Chỉnh đúng phần được yêu cầu', 'Dựng lại khung hình'];
    await wait(2800, signal, (progress) => set({ job: { intent: 'edit', prompt, stages, progress } }));

    // Plan again on the latest version: it may have been edited by hand during the wait.
    const latest = await library.load(found.id);
    if (!latest) { reply('Dự án đó vừa bị xóa nên mình chưa sửa gì.'); return; }
    const plan = await localDirector.plan(prompt, latest, { intent: 'edit' });
    const studio = useStudioStore.getState();
    const deck = studio.project.activeDeckId;
    if (deck === CHAT_DECK || studio.project.id === latest.id) {
      if (deck === CHAT_DECK) await library.openDocument(latest, deck);
      useStudioStore.getState().runCommands(commandsOf(plan));
      await library.store(useStudioStore.getState().project);
    } else {
      studio.stashHistory(latest.id, latest);
      await library.store(applyPlan(latest, plan));
    }
    const ai = useAiStore.getState();
    ai.addLog(logOf(plan, latest.id));
    ai.setFocus(latest.id);
    ai.addMessage({ role: 'ai', text: plan.reply, steps: stepsOf(plan), projectId: latest.id, card: true });
  }

  return {
    job: null,
    cancel: () => controller?.abort(),
    submit: async (prompt, replyTo) => {
      const text = prompt.trim();
      if (!text || controller) return;
      const run = new AbortController();
      controller = run;
      set({ job: { intent: 'answer', prompt: text, stages: [], progress: 0 } });
      try {
        const focusId = useAiStore.getState().focusProjectId;
        useAiStore.getState().addMessage({ role: 'user', text, replyTo });
        await useProjectLibrary.getState().refresh();
        const { projects } = useProjectLibrary.getState();
        const target = resolveTarget(projects, replyTo?.projectId, focusId, useStudioStore.getState().project.id);
        const intent = detectIntent(text, { replying: Boolean(replyTo?.projectId), hasProject: Boolean(target) });
        set({ job: { intent, prompt: text, stages: [], progress: 0 } });
        if (intent === 'create') await createVideo(text, projects, run.signal);
        else if (intent === 'edit') await editVideo(text, replyTo?.projectId ?? target?.id, run.signal);
        else {
          const plan = await localDirector.plan(text, target ?? useStudioStore.getState().project, { intent, projects });
          await wait(700, run.signal);
          useAiStore.getState().addMessage({ role: 'ai', text: plan.reply, projectId: replyTo?.projectId });
        }
      } catch (error) {
        const cancelled = error instanceof DOMException && error.name === 'AbortError';
        useAiStore.getState().addMessage({ role: 'ai', text: cancelled ? 'Đã hủy, chưa có gì thay đổi.' : `Không thực hiện được: ${error instanceof Error ? error.message : 'lỗi không rõ.'}` });
      } finally {
        controller = undefined;
        set({ job: null });
      }
    },
  };
});
