import { useEffect, useRef, useState } from 'react';
import { renderFrame } from '../../engines/composition/renderFrame';
import type { Sequence } from '../../types/project';

/** Canvas does not wait for web fonts, so load the ones the sequence uses and redraw when they arrive. */
export function useCompositionFonts(sequence: Sequence): number {
  const [version, setVersion] = useState(0);
  const requests = sequence.tracks.flatMap((track) => track.clips.flatMap((clip) => (clip.text ? [[`${clip.text.fontWeight} 48px ${clip.text.fontFamily}`, `${clip.text.content} ${clip.text.content.toLocaleUpperCase('vi')}`] as const] : [])));
  const key = requests.map(([font, content]) => `${font}|${content}`).join('~');
  useEffect(() => {
    let alive = true;
    if (!requests.length || !document.fonts) return;
    void Promise.allSettled(requests.map(([font, content]) => document.fonts.load(font, content))).then(() => { if (alive) setVersion((value) => value + 1); });
    return () => { alive = false; };
  }, [key]);
  return version;
}

/** A still frame used as a project's poster in the chat and the project list. */
export function CompositionThumbnail({ sequence, frame }: { sequence: Sequence; frame: number }) {
  const ref = useRef<HTMLCanvasElement>(null);
  const fonts = useCompositionFonts(sequence);
  useEffect(() => {
    const canvas = ref.current;
    const context = canvas?.getContext('2d');
    if (!canvas || !context) return;
    const scale = 480 / Math.max(sequence.width, sequence.height);
    canvas.width = Math.round(sequence.width * scale);
    canvas.height = Math.round(sequence.height * scale);
    renderFrame(context, sequence, frame, { scale });
  }, [sequence, frame, fonts]);
  return <canvas ref={ref} className="thumb-canvas" />;
}
