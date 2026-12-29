import type { ProjectCommand } from '../commands/projectCommands';
import type { ProjectDocument } from '../../types/project';

export type Intent = 'create' | 'edit' | 'answer';
export interface PlanStep {
  command: ProjectCommand;
  reason: string;
  /** Also listed in the editor's AI Edit Log. */
  log?: boolean;
}
export interface DirectorPlan {
  intent: Intent;
  summary: { name: string; durationSeconds: number; frameRate: number; aspect: string; style: string };
  decks: string[];
  steps: PlanStep[];
  warnings: string[];
  /** What the assistant says in the chat. */
  reply: string;
  scenes: number;
}
export interface DirectorContext {
  intent: Intent;
  /** Sequence number for a new project, so every video can be told apart. */
  number?: number;
  /** All saved projects, used to answer questions. */
  projects?: ProjectDocument[];
}
/** Swap in an LLM-backed adapter later; keys stay on the server side. */
export interface DirectorAdapter { plan(prompt: string, project: ProjectDocument, context: DirectorContext): Promise<DirectorPlan>; }
