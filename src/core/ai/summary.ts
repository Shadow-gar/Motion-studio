import { getActiveSequence } from '../project/createProject';
import type { ProjectDocument } from '../../types/project';
import { isThemeId, THEMES } from './themes';

/** Facts about one project, read straight from its timeline. Shared by the chat cards and answers. */
export function summarizeProject(project: ProjectDocument) {
  const sequence = getActiveSequence(project);
  const tracks = sequence.tracks.filter((track) => track.clips.length);
  const clips = tracks.flatMap((track) => track.clips);
  const themeId = project.ai?.theme;
  const headlines = clips
    .filter((clip) => clip.text && (clip.ai?.role ?? 'headline') === 'headline')
    .sort((a, b) => a.startFrame - b.startFrame)
    .map((clip) => clip.text?.content ?? '');
  return {
    seconds: Math.round((sequence.durationFrames / sequence.frameRate) * 10) / 10,
    aspect: sequence.width === sequence.height ? 'vuông 1:1' : sequence.width > sequence.height ? 'ngang 16:9' : 'dọc 9:16',
    theme: isThemeId(themeId) ? THEMES[themeId].name : undefined,
    scenes: clips.filter((clip) => clip.ai?.role === 'background').length,
    headlines: [...new Set(headlines)],
    tracks: tracks.length,
    clips: clips.length,
    keyframes: clips.reduce((sum, clip) => sum + Object.values(clip.keyframes).reduce((n, list) => n + list.length, 0), 0),
    effects: clips.reduce((sum, clip) => sum + clip.effects.length, 0),
  };
}
