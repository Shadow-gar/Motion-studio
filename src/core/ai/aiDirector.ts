import { composeVideo } from './composer';
import type { DirectorAdapter, DirectorPlan } from './plan';
import { answerQuestion } from './responder';
import { reviseVideo } from './reviser';

export { detectIntent } from './intent';
export type { DirectorAdapter, DirectorContext, DirectorPlan, Intent, PlanStep } from './plan';

/**
 * Deterministic director that runs in the browser. Swap this object for an LLM-backed
 * adapter later: every change still has to arrive as Project Commands.
 */
export const localDirector: DirectorAdapter = {
  async plan(prompt, project, context): Promise<DirectorPlan> {
    const text = prompt.trim();
    if (!text) throw new Error('Hãy nhập mô tả video.');
    if (context.intent === 'create') return composeVideo(text, context.number ?? 1);
    if (context.intent === 'edit') return reviseVideo(text, project);
    const { name, ai } = project;
    return {
      intent: 'answer',
      summary: { name, durationSeconds: project.durationFrames / project.frameRate, frameRate: project.frameRate, aspect: `${project.width}×${project.height}`, style: ai?.theme ?? '' },
      decks: [],
      steps: [],
      warnings: [],
      scenes: 0,
      reply: answerQuestion(text, project, context.projects ?? []),
    };
  },
};
