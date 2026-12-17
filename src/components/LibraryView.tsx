import React, { useState } from 'react';
import {
  ArrowLeft,
  Captions,
  Clock,
  Download,
  Film,
  Loader2,
  Search,
  Trash2,
} from 'lucide-react';
import type { ExportFormat, RecordingClip } from '../types/studio';
import {
  estimateConversionTimeText,
  EXPORT_FORMATS,
  formatBytes,
  formatTimecode,
  getNativeExtensionFromMime,
} from '../utils/formatters';

interface LibraryViewProps {
  clips: RecordingClip[];
  onRenameClip: (id: string, name: string) => void;
  onDeleteClip: (id: string) => void;
  onOpenSubtitleEditor: (clipId: string) => void;
  onExportClipWithFormat: (clip: RecordingClip, format: ExportFormat) => void;
  exportingClipId: string | null;
  onBackToStudio: () => void;
}

export const LibraryView: React.FC<LibraryViewProps> = ({
  clips,
  onRenameClip,
  onDeleteClip,
  onOpenSubtitleEditor,
  onExportClipWithFormat,
  exportingClipId,
  onBackToStudio,
}) => {
  const [query, setQuery] = useState('');
  const [rowFormats, setRowFormats] = useState<Record<string, ExportFormat>>({});

  const filtered = clips.filter((c) =>
    c.name.toLowerCase().includes(query.trim().toLowerCase())
  );

  const isStaticHost =
    typeof window !== 'undefined' && window.location.hostname.endsWith('.github.io');

  if (clips.length === 0) {
    return (
      <div className="flex-1 flex flex-col items-center justify-center p-8 text-center">
        <div className="max-w-md space-y-4">
          <Film className="w-10 h-10 text-slate-600 mx-auto" />
          <h2 className="font-display text-lg font-semibold text-white">
            Tu biblioteca de grabaciones está vacía
          </h2>
          <p className="text-sm text-slate-400">
            Todas las grabaciones que realices durante esta sesión se guardarán aquí para que puedas revisarlas, renombrarlas y exportarlas al formato que necesites.
          </p>
          <button
            type="button"
            onClick={onBackToStudio}
            className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold text-white bg-blue-600 hover:bg-blue-500 rounded-lg transition-colors"
          >
            <ArrowLeft className="w-4 h-4" />
            <span>Volver al estudio</span>
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="flex-1 overflow-y-auto p-6">
      <div className="max-w-6xl mx-auto space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h1 className="font-display text-xl font-semibold text-white">
              Grabaciones de la sesión
            </h1>
            <p className="text-xs text-slate-400 mt-0.5 font-mono tabular-nums">
              {clips.length} {clips.length === 1 ? 'clip disponible' : 'clips disponibles'}
            </p>
          </div>

          <div className="relative w-64">
            <Search className="w-4 h-4 text-slate-500 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Buscar grabación..."
              className="w-full pl-9 pr-3 py-2 text-xs text-white bg-[#12151C] border border-white/[0.1] rounded-lg focus:outline-none focus:border-blue-500"
            />
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
          {filtered.map((clip) => {
            const nativeExt = getNativeExtensionFromMime(clip.mimeType);
            const fmt = rowFormats[clip.id] ?? 'native';
            const isExportingThis = exportingClipId === clip.id;
            const willBurnSubtitles =
              clip.burnSubtitlesOnExport &&
              clip.subtitles.length > 0 &&
              clip.subtitleStyle.enabled;
            const estimatedWait =
              fmt !== 'native' || willBurnSubtitles
                ? estimateConversionTimeText(clip, fmt, 'high', isStaticHost, willBurnSubtitles)
                : null;

            return (
              <div
                key={clip.id}
                className="bg-[#12151C] border border-white/[0.08] rounded-xl overflow-hidden flex flex-col"
              >
                <div className="bg-black aspect-video border-b border-white/[0.06]">
                  <video
                    src={clip.url}
                    controls
                    playsInline
                    className="w-full h-full object-contain"
                  />
                </div>

                <div className="p-4 space-y-3 flex-1 flex flex-col justify-between">
                  <div className="space-y-1.5">
                    <input
                      type="text"
                      value={clip.name}
                      onChange={(e) => onRenameClip(clip.id, e.target.value)}
                      aria-label="Nombre de grabación"
                      className="w-full text-sm font-semibold text-white bg-transparent border-b border-transparent hover:border-white/15 focus:border-blue-500 focus:outline-none pb-0.5"
                    />
                    <div className="flex items-center gap-2 text-xs text-slate-400 font-mono tabular-nums">
                      <span>
                        {clip.width}×{clip.height}
                      </span>
                      <span aria-hidden="true">·</span>
                      <span>{formatTimecode(clip.durationMs)}</span>
                      <span aria-hidden="true">·</span>
                      <span>{formatBytes(clip.blob.size)}</span>
                    </div>
                  </div>

                  <div className="space-y-2 pt-2 border-t border-white/[0.06]">
                    <div className="flex items-center justify-between gap-2">
                      <button
                        type="button"
                        onClick={() => onOpenSubtitleEditor(clip.id)}
                        className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-[11px] font-medium text-slate-200 bg-white/[0.05] hover:bg-white/[0.1] border border-white/[0.08] rounded-md transition-colors whitespace-nowrap"
                      >
                        <Captions className="w-3.5 h-3.5 text-blue-400" />
                        <span>Subtítulos ({clip.subtitles.length})</span>
                      </button>

                      {willBurnSubtitles && (
                        <span className="text-[10px] text-emerald-300 font-medium">
                          Se incrustan al exportar
                        </span>
                      )}
                    </div>

                    <div className="flex items-center gap-2">
                      <select
                        aria-label="Formato de exportación"
                        value={fmt}
                        onChange={(e) =>
                          setRowFormats((prev) => ({
                            ...prev,
                            [clip.id]: e.target.value as ExportFormat,
                          }))
                        }
                        className="px-2.5 py-2 text-xs font-medium text-slate-200 bg-[#0B0D11] border border-white/[0.1] rounded-lg focus:outline-none focus:border-blue-500"
                      >
                        <option value="native">Original (.{nativeExt})</option>
                        {EXPORT_FORMATS.map((f) => (
                          <option key={f.id} value={f.id}>
                            {f.label}
                          </option>
                        ))}
                      </select>

                      <button
                        type="button"
                        disabled={isExportingThis}
                        onClick={() => onExportClipWithFormat(clip, fmt)}
                        className="flex-1 inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-semibold text-white bg-blue-600 hover:bg-blue-500 disabled:bg-slate-800 rounded-lg transition-colors whitespace-nowrap"
                      >
                        {isExportingThis ? (
                          <>
                            <Loader2 className="w-3.5 h-3.5 animate-spin" />
                            <span>Procesando...</span>
                          </>
                        ) : (
                          <>
                            <Download className="w-3.5 h-3.5" />
                            <span>
                              {fmt === 'native'
                                ? willBurnSubtitles
                                  ? 'Incrustar'
                                  : 'Descargar'
                                : 'Convertir'}
                            </span>
                          </>
                        )}
                      </button>

                      <button
                        type="button"
                        onClick={() => onDeleteClip(clip.id)}
                        title="Eliminar grabación"
                        className="p-2 text-slate-400 hover:text-rose-400 hover:bg-rose-500/10 rounded-lg transition-colors"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>

                    {estimatedWait && (
                      <div className="flex items-center gap-1.5 text-[11px] text-amber-200/90">
                        <Clock className="w-3 h-3 text-amber-400 shrink-0" />
                        <span>
                          {willBurnSubtitles && fmt === 'native'
                            ? `Incrustar subtítulos · Estimado: ${estimatedWait}`
                            : `Requiere procesamiento · Estimado: ${estimatedWait}`}
                        </span>
                      </div>
                    )}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
};
