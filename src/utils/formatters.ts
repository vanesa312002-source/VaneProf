import type { ExportFormat } from '../types/studio';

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

export interface ExportFormatInfo {
  id: ExportFormat;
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
    id: 'webm',
    label: 'WebM',
    codecLabel: 'VP9 / Opus',
    description: 'Nativo de navegador, ligero y de descarga instantánea',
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
