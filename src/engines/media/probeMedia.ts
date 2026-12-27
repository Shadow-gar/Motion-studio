import type { MediaAsset, MediaType } from '../../types/project';

const MIME_BY_EXTENSION: Record<string, string> = {
  mp4: 'video/mp4', m4v: 'video/mp4', mov: 'video/quicktime', webm: 'video/webm', mkv: 'video/x-matroska', avi: 'video/x-msvideo',
  mp3: 'audio/mpeg', wav: 'audio/wav', m4a: 'audio/mp4', aac: 'audio/aac', ogg: 'audio/ogg', oga: 'audio/ogg', flac: 'audio/flac', opus: 'audio/opus',
  jpg: 'image/jpeg', jpeg: 'image/jpeg', png: 'image/png', gif: 'image/gif', webp: 'image/webp', avif: 'image/avif', bmp: 'image/bmp', svg: 'image/svg+xml',
};
function detectMimeType(file: File) {
  if (file.type) return file.type;
  const extension = file.name.split('.').pop()?.toLowerCase() ?? '';
  return MIME_BY_EXTENSION[extension] ?? '';
}
function classifyFile(file: File, mimeType: string): MediaType {
  if (mimeType.startsWith('video/')) return 'video';
  if (mimeType.startsWith('audio/')) return 'audio';
  if (mimeType.startsWith('image/')) return 'image';
  throw new Error(`Unsupported media type: ${mimeType || 'unknown'} (${file.name})`);
}

function probeImage(file: File): Promise<{ width: number; height: number }> {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file); const image = new Image();
    image.onload = () => { URL.revokeObjectURL(url); resolve({ width: image.naturalWidth, height: image.naturalHeight }); };
    image.onerror = () => { URL.revokeObjectURL(url); reject(new Error(`Could not read image metadata: ${file.name}`)); };
    image.src = url;
  });
}

function probeAudioOrVideo(file: File, mediaType: 'audio' | 'video'): Promise<{ durationSeconds: number; width?: number; height?: number }> {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file); const media = document.createElement(mediaType);
    media.preload = 'metadata';
    const cleanup = () => { media.removeAttribute('src'); media.load(); URL.revokeObjectURL(url); };
    media.onloadedmetadata = () => {
      const result = { durationSeconds: Number.isFinite(media.duration) ? media.duration : 0,
        ...(mediaType === 'video' ? { width: (media as HTMLVideoElement).videoWidth, height: (media as HTMLVideoElement).videoHeight } : {}) };
      cleanup(); resolve(result);
    };
    media.onerror = () => { cleanup(); reject(new Error(`Could not read media metadata: ${file.name}`)); };
    media.src = url;
  });
}

export async function probeMediaFile(file: File, frameRate: number): Promise<MediaAsset> {
  const mimeType = detectMimeType(file); const mediaType = classifyFile(file, mimeType); const id = crypto.randomUUID(); const createdAt = new Date().toISOString();
  let metadata: { durationSeconds?: number; width?: number; height?: number } = {};
  if (mediaType === 'image') metadata = await probeImage(file);
  else metadata = await probeAudioOrVideo(file, mediaType);
  return {
    id, name: file.name.replace(/\.[^.]+$/, '') || file.name, fileName: file.name,
    mimeType: mimeType || 'application/octet-stream', mediaType, sizeBytes: file.size,
    ...(metadata.durationSeconds !== undefined ? { durationFrames: Math.max(1, Math.round(metadata.durationSeconds * frameRate)) } : {}),
    ...(metadata.width ? { width: metadata.width } : {}), ...(metadata.height ? { height: metadata.height } : {}),
    createdAt,
  };
}

export async function importMediaFiles(files: File[], frameRate: number) {
  const successful: Array<{ asset: MediaAsset; file: File }> = []; const errors: string[] = [];
  for (const file of files) {
    try { successful.push({ asset: await probeMediaFile(file, frameRate), file }); }
    catch (error) { errors.push(error instanceof Error ? error.message : `Import failed: ${file.name}`); }
  }
  return { successful, errors };
}
