import type { ExportQuality, RecordingClip, TranscodeFormat } from '../types/studio';

export function formatTimecode(ms: number): string {
  const totalSec = Math.max(0, Math.floor(ms / 1000));
  const hrs = Math.floor(totalSec / 3600);
  const mins = Math.floor((totalSec % 3600) / 60);
  const secs = totalSec % 60;
  return [hrs, mins, secs].map((v) => String(v).padStart(2, '0')).join(':');
}

export function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  const kb = bytes / 1024;
  if (kb < 1024) return `${kb.toFixed(1)} KB`;
  const mb = kb / 1024;
  if (mb < 1024) return `${mb.toFixed(1)} MB`;
  return `${(mb / 1024).toFixed(2)} GB`;
}

export function getNativeExtensionFromMime(mimeType: string): 'webm' | 'mp4' {
  if (mimeType.toLowerCase().includes('mp4')) {
    return 'mp4';
  }
  return 'webm';
}

export interface ExportFormatInfo {
  id: TranscodeFormat;
  label: string;
  codecLabel: string;
  description: string;
}

export const EXPORT_FORMATS: ExportFormatInfo[] = [
  {
    id: 'mp4',
    label: 'MP4',
    codecLabel: 'H.264 / AAC',
    description: 'Compatibilidad universal para web, redes y editores',
  },
  {
    id: 'mov',
    label: 'MOV',
    codecLabel: 'QuickTime H.264',
    description: 'Ideal para macOS, Final Cut Pro y Premiere',
  },
  {
    id: 'mkv',
    label: 'MKV',
    codecLabel: 'Matroska H.264',
    description: 'Contenedor flexible de alta fidelidad',
  },
  {
    id: 'webm',
    label: 'WebM (VP9)',
    codecLabel: 'VP9 / Opus',
    description: 'Re-codificado en VP9 para menor peso en la web',
  },
  {
    id: 'avi',
    label: 'AVI',
    codecLabel: 'MPEG-4 / MP3',
    description: 'Formato clásico para reproductores heredados',
  },
  {
    id: 'gif',
    label: 'GIF',
    codecLabel: 'Animado sin audio',
    description: 'Clips cortos optimizados para documentación y chat',
  },
];

function formatDurationRange(minSec: number, maxSec: number): string {
  const formatOne = (s: number) => {
    const rounded = Math.max(1, Math.round(s));
    if (rounded < 60) return `${rounded} s`;
    const m = Math.floor(rounded / 60);
    const rem = rounded % 60;
    return rem > 0 ? `${m} min ${rem} s` : `${m} min`;
  };
  return `~${formatOne(minSec)} – ${formatOne(maxSec)}`;
}

export function formatMsPrecise(ms: number): string {
  const safe = Math.max(0, Math.round(ms));
  const mins = Math.floor(safe / 60000);
  const secs = Math.floor((safe % 60000) / 1000);
  const tenths = Math.floor((safe % 1000) / 100);
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}.${tenths}`;
}

export function estimateConversionTimeText(
  clip: RecordingClip,
  targetFormat: 'native' | TranscodeFormat,
  quality: ExportQuality,
  isStaticBrowserHost: boolean,
  willBurnSubtitles = false
): string {
  const durationSec = Math.max(2, clip.durationMs / 1000);
  const canFastWebCodecs =
    typeof window !== 'undefined' &&
    'VideoEncoder' in window &&
    'AudioEncoder' in window &&
    typeof HTMLVideoElement !== 'undefined' &&
    'requestVideoFrameCallback' in HTMLVideoElement.prototype;
  const burnSec = willBurnSubtitles
    ? canFastWebCodecs
      ? durationSec * 0.3 + 1.5
      : durationSec + 1.5
    : 0;

  if (targetFormat === 'native') {
    const minSec = Math.max(2, burnSec * 0.85);
    const maxSec = Math.max(minSec + 2, burnSec * 1.3);
    return formatDurationRange(minSec, maxSec);
  }

  const pixelFactor = Math.max(0.45, (clip.width * clip.height) / (1920 * 1080));
  const qualityFactor = quality === 'high' ? 1.2 : quality === 'medium' ? 1.0 : 0.8;

  let formatSpeedFactor = 1.0;
  if (targetFormat === 'webm') formatSpeedFactor = 1.6;
  else if (targetFormat === 'gif') formatSpeedFactor = 1.3;
  else if (targetFormat === 'avi') formatSpeedFactor = 0.85;

  // Browser WebAssembly FFmpeg is single-threaded (~3x-5x slower than native server CPU)
  const baseMultiplier = isStaticBrowserHost ? 2.8 : 0.45;
  const overheadSec = isStaticBrowserHost ? 4 : 1.5;

  const transcodeMid =
    overheadSec + durationSec * baseMultiplier * pixelFactor * qualityFactor * formatSpeedFactor;
  const totalMid = burnSec + transcodeMid;
  const minSec = Math.max(2, totalMid * 0.75);
  const maxSec = Math.max(minSec + 3, totalMid * 1.4);

  return formatDurationRange(minSec, maxSec);
}

export function triggerBlobDownload(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  window.setTimeout(() => URL.revokeObjectURL(url), 5000);
}
