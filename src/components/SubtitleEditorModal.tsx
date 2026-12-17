import React, { useEffect, useRef, useState } from 'react';
import {
  Cpu,
  Download,
  Loader2,
  Merge,
  Pause,
  Play,
  Plus,
  Scissors,
  Trash2,
  X,
} from 'lucide-react';
import type { RecordingClip, SubtitleCue, SubtitleStyle } from '../types/studio';
import { formatMsPrecise, triggerBlobDownload } from '../utils/formatters';
import {
  SUBTITLE_LANGUAGES,
  transcribeClipWithBrowserWhisper,
} from '../utils/speechTranscriber';
import { drawSubtitleOnCanvas, generateSrtContent } from '../utils/subtitleRenderer';
import { SubtitleStyleControls } from './SubtitleStyleControls';

interface SubtitleEditorModalProps {
  clip: RecordingClip | null;
  defaultLang: string;
  onClose: () => void;
  onUpdateClipSubtitles: (clipId: string, cues: SubtitleCue[]) => void;
  onUpdateClipStyle: (
    clipId: string,
    updater: (prev: SubtitleStyle) => SubtitleStyle
  ) => void;
  onToggleBurnOnExport: (clipId: string, burn: boolean) => void;
}

export const SubtitleEditorModal: React.FC<SubtitleEditorModalProps> = ({
  clip,
  defaultLang,
  onClose,
  onUpdateClipSubtitles,
  onUpdateClipStyle,
  onToggleBurnOnExport,
}) => {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const overlayCanvasRef = useRef<HTMLCanvasElement | null>(null);

  const [rightTab, setRightTab] = useState<'cues' | 'style'>('cues');
  const [isPlaying, setIsPlaying] = useState(false);
  const [currentMs, setCurrentMs] = useState(0);
  const [durationMs, setDurationMs] = useState(0);
  const [whisperLang, setWhisperLang] = useState(defaultLang);
  const [isTranscribing, setIsTranscribing] = useState(false);
  const [whisperStatus, setWhisperStatus] = useState<string | null>(null);
  const [whisperError, setWhisperError] = useState<string | null>(null);
  const [draggingPos, setDraggingPos] = useState(false);

  useEffect(() => {
    if (!clip) return;
    setDurationMs(clip.durationMs || 1000);
    setCurrentMs(0);
    setIsPlaying(false);
    setWhisperError(null);
    setWhisperStatus(null);
  }, [clip?.id]);

  // Real-time 60fps overlay renderer synced with video currentTime
  useEffect(() => {
    if (!clip) return;
    let rafId = 0;

    const renderOverlay = () => {
      const video = videoRef.current;
      const canvas = overlayCanvasRef.current;
      if (video && canvas) {
        const w = clip.width || 1280;
        const h = clip.height || 720;
        if (canvas.width !== w) canvas.width = w;
        if (canvas.height !== h) canvas.height = h;

        const nowMs = video.currentTime * 1000;
        setCurrentMs(nowMs);

        const ctx = canvas.getContext('2d');
        if (ctx) {
          ctx.clearRect(0, 0, w, h);
          const fallbackPreview =
            rightTab === 'style' && clip.subtitles.length === 0
              ? 'Vista previa de tus subtítulos'
              : null;
          drawSubtitleOnCanvas(
            ctx,
            w,
            h,
            clip.subtitles,
            nowMs,
            clip.subtitleStyle,
            fallbackPreview
          );
        }
      }
      rafId = window.requestAnimationFrame(renderOverlay);
    };

    rafId = window.requestAnimationFrame(renderOverlay);
    return () => window.cancelAnimationFrame(rafId);
  }, [clip, rightTab]);

  if (!clip) return null;

  const sortedCues = [...clip.subtitles].sort((a, b) => a.startMs - b.startMs);

  const togglePlay = () => {
    const v = videoRef.current;
    if (!v) return;
    if (v.paused) {
      void v.play().catch(() => undefined);
    } else {
      v.pause();
    }
  };

  const seekToMs = (ms: number) => {
    const v = videoRef.current;
    if (!v) return;
    const clamped = Math.max(0, Math.min(ms, durationMs));
    v.currentTime = clamped / 1000;
    setCurrentMs(clamped);
  };

  const updateCue = (id: string, patch: Partial<SubtitleCue>) => {
    const next = clip.subtitles.map((c) => (c.id === id ? { ...c, ...patch } : c));
    onUpdateClipSubtitles(clip.id, next);
  };

  const deleteCue = (id: string) => {
    onUpdateClipSubtitles(
      clip.id,
      clip.subtitles.filter((c) => c.id !== id)
    );
  };

  const addCueAtPlayhead = () => {
    const start = Math.round(currentMs);
    const end = Math.min(Math.max(start + 2200, start + 800), Math.max(durationMs, start + 2200));
    const newCue: SubtitleCue = {
      id: crypto.randomUUID(),
      startMs: start,
      endMs: end,
      text: 'Nuevo subtítulo',
    };
    onUpdateClipSubtitles(clip.id, [...clip.subtitles, newCue]);
  };

  const splitCue = (cue: SubtitleCue) => {
    const words = cue.text.trim().split(/\s+/).filter(Boolean);
    if (words.length < 2) return;
    const midWord = Math.ceil(words.length / 2);
    const midMs = Math.round((cue.startMs + cue.endMs) / 2);
    const first: SubtitleCue = {
      id: cue.id,
      startMs: cue.startMs,
      endMs: Math.max(cue.startMs + 300, midMs),
      text: words.slice(0, midWord).join(' '),
    };
    const second: SubtitleCue = {
      id: crypto.randomUUID(),
      startMs: Math.max(cue.startMs + 300, midMs),
      endMs: Math.max(midMs + 400, cue.endMs),
      text: words.slice(midWord).join(' '),
    };
    const next = clip.subtitles.flatMap((c) => (c.id === cue.id ? [first, second] : [c]));
    onUpdateClipSubtitles(clip.id, next);
  };

  const mergeWithNext = (cue: SubtitleCue, nextCue: SubtitleCue) => {
    const merged: SubtitleCue = {
      id: cue.id,
      startMs: Math.min(cue.startMs, nextCue.startMs),
      endMs: Math.max(cue.endMs, nextCue.endMs),
      text: `${cue.text.trim()} ${nextCue.text.trim()}`.trim(),
    };
    const next = clip.subtitles
      .filter((c) => c.id !== nextCue.id)
      .map((c) => (c.id === cue.id ? merged : c));
    onUpdateClipSubtitles(clip.id, next);
  };

  const handleRunBrowserWhisper = async () => {
    setWhisperError(null);
    setIsTranscribing(true);
    try {
      const cues = await transcribeClipWithBrowserWhisper(
        clip.blob,
        whisperLang,
        (msg) => setWhisperStatus(msg)
      );
      if (cues.length === 0) {
        setWhisperError('No se detectó voz audible en el audio de esta grabación.');
      } else {
        onUpdateClipSubtitles(clip.id, cues);
        onToggleBurnOnExport(clip.id, true);
      }
    } catch (err) {
      setWhisperError(
        err instanceof Error
          ? err.message
          : 'No se pudo ejecutar Whisper local en este navegador.'
      );
    } finally {
      setIsTranscribing(false);
      setWhisperStatus(null);
    }
  };

  const handleOverlayPointer = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!draggingPos && e.type === 'pointermove') return;
    const canvas = overlayCanvasRef.current;
    if (!canvas) return;
    const rect = canvas.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return;
    const nx = Math.min(0.92, Math.max(0.08, (e.clientX - rect.left) / rect.width));
    const ny = Math.min(0.94, Math.max(0.08, (e.clientY - rect.top) / rect.height));
    onUpdateClipStyle(clip.id, (prev) => ({
      ...prev,
      positionPreset: 'custom',
      x: nx,
      y: ny,
    }));
  };

  const handleDownloadSrt = () => {
    const content = generateSrtContent(sortedCues);
    const blob = new Blob([content], { type: 'text/plain;charset=utf-8' });
    const safeName =
      clip.name
        .trim()
        .toLowerCase()
        .replace(/[^a-z0-9-_]+/gi, '-') || 'subtitulos';
    triggerBlobDownload(blob, `${safeName}.srt`);
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-xs">
      <div className="w-full max-w-6xl h-[90vh] bg-[#12151C] border border-white/[0.1] rounded-xl flex flex-col overflow-hidden shadow-2xl">
        {/* Header */}
        <div className="flex items-center justify-between gap-4 px-5 py-3.5 border-b border-white/[0.08] shrink-0">
          <div className="flex items-center gap-3 min-w-0">
            <h2 className="font-display text-base font-semibold text-white truncate">
              Editor de subtítulos · {clip.name}
            </h2>
            <span className="text-xs font-mono tabular-nums text-slate-400 whitespace-nowrap">
              {sortedCues.length} {sortedCues.length === 1 ? 'bloque' : 'bloques'}
            </span>
          </div>

          <div className="flex items-center gap-3 shrink-0">
            <label className="inline-flex items-center gap-2 text-xs text-slate-200 cursor-pointer select-none">
              <input
                type="checkbox"
                checked={clip.burnSubtitlesOnExport}
                onChange={(e) => onToggleBurnOnExport(clip.id, e.target.checked)}
                className="rounded border-white/20 bg-[#0B0D11] text-blue-600 focus:ring-blue-500"
              />
              <span>Incrustar al exportar</span>
            </label>

            <button
              type="button"
              onClick={onClose}
              className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-semibold text-white bg-blue-600 hover:bg-blue-500 rounded-lg transition-colors"
            >
              <span>Listo</span>
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>

        {/* Body */}
        <div className="flex-1 min-h-0 flex flex-col lg:flex-row overflow-hidden">
          {/* Left: Video + Live Subtitle Canvas Preview */}
          <div className="flex-1 min-w-0 p-4 flex flex-col gap-3 bg-[#090B10]">
            <div className="relative flex-1 min-h-0 flex items-center justify-center rounded-lg overflow-hidden bg-black border border-white/[0.08]">
              <div
                className="relative max-w-full max-h-full"
                style={{
                  aspectRatio: `${clip.width} / ${clip.height}`,
                  width: clip.width >= clip.height ? '100%' : 'auto',
                  height: clip.width < clip.height ? '100%' : 'auto',
                }}
              >
                <video
                  ref={videoRef}
                  src={clip.url}
                  playsInline
                  onPlay={() => setIsPlaying(true)}
                  onPause={() => setIsPlaying(false)}
                  onEnded={() => setIsPlaying(false)}
                  onLoadedMetadata={(e) => {
                    const vd = e.currentTarget.duration;
                    if (Number.isFinite(vd) && vd > 0) {
                      setDurationMs(vd * 1000);
                    }
                  }}
                  className="w-full h-full object-contain"
                />

                <canvas
                  ref={overlayCanvasRef}
                  title="Arrastra para mover la posición de los subtítulos"
                  onPointerDown={(e) => {
                    e.currentTarget.setPointerCapture(e.pointerId);
                    setDraggingPos(true);
                    handleOverlayPointer(e);
                  }}
                  onPointerMove={handleOverlayPointer}
                  onPointerUp={(e) => {
                    if (e.currentTarget.hasPointerCapture(e.pointerId)) {
                      e.currentTarget.releasePointerCapture(e.pointerId);
                    }
                    setDraggingPos(false);
                  }}
                  className="absolute inset-0 w-full h-full cursor-move touch-none"
                />
              </div>
            </div>

            {/* Scrubber Transport */}
            <div className="flex items-center gap-3 px-3 py-2.5 bg-[#12151C] border border-white/[0.08] rounded-lg">
              <button
                type="button"
                onClick={togglePlay}
                className="p-2 text-white bg-blue-600 hover:bg-blue-500 rounded-lg transition-colors shrink-0"
              >
                {isPlaying ? (
                  <Pause className="w-4 h-4 fill-current" />
                ) : (
                  <Play className="w-4 h-4 fill-current" />
                )}
              </button>

              <span className="font-mono text-xs tabular-nums text-slate-300 w-14 text-right shrink-0">
                {formatMsPrecise(currentMs)}
              </span>

              <input
                type="range"
                min={0}
                max={Math.max(100, durationMs)}
                step={20}
                value={Math.min(currentMs, durationMs)}
                onChange={(e) => seekToMs(Number(e.target.value))}
                className="studio-range flex-1"
              />

              <span className="font-mono text-xs tabular-nums text-slate-500 w-14 shrink-0">
                {formatMsPrecise(durationMs)}
              </span>
            </div>
          </div>

          {/* Right: Cues List or Style Customizer */}
          <div className="w-full lg:w-[420px] shrink-0 border-t lg:border-t-0 lg:border-l border-white/[0.08] flex flex-col min-h-0 bg-[#12151C]">
            <div className="p-2.5 border-b border-white/[0.08] shrink-0">
              <div className="grid grid-cols-2 gap-1 p-1 bg-[#0B0D11] rounded-lg">
                <button
                  type="button"
                  onClick={() => setRightTab('cues')}
                  className={`py-1.5 text-xs font-medium rounded-md transition-colors ${
                    rightTab === 'cues'
                      ? 'bg-[#1D222D] text-white'
                      : 'text-slate-400 hover:text-slate-200'
                  }`}
                >
                  Texto y tiempos ({sortedCues.length})
                </button>
                <button
                  type="button"
                  onClick={() => setRightTab('style')}
                  className={`py-1.5 text-xs font-medium rounded-md transition-colors ${
                    rightTab === 'style'
                      ? 'bg-[#1D222D] text-white'
                      : 'text-slate-400 hover:text-slate-200'
                  }`}
                >
                  Estilo y efectos
                </button>
              </div>
            </div>

            {rightTab === 'cues' ? (
              <div className="flex-1 min-h-0 flex flex-col">
                {/* Whisper Local & Actions Bar */}
                <div className="p-3 border-b border-white/[0.08] space-y-2.5 shrink-0 bg-[#0F1218]">
                  <div className="flex items-center gap-2">
                    <select
                      aria-label="Idioma de transcripción"
                      value={whisperLang}
                      onChange={(e) => setWhisperLang(e.target.value)}
                      className="flex-1 px-2.5 py-1.5 text-xs text-slate-200 bg-[#0B0D11] border border-white/[0.1] rounded-lg focus:outline-none focus:border-blue-500"
                    >
                      {SUBTITLE_LANGUAGES.map((l) => (
                        <option key={l.code} value={l.code}>
                          {l.label}
                        </option>
                      ))}
                    </select>

                    <button
                      type="button"
                      disabled={isTranscribing}
                      onClick={() => void handleRunBrowserWhisper()}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-white bg-white/[0.08] hover:bg-white/[0.14] disabled:opacity-50 border border-white/[0.1] rounded-lg transition-colors whitespace-nowrap"
                    >
                      {isTranscribing ? (
                        <>
                          <Loader2 className="w-3.5 h-3.5 animate-spin" />
                          <span>Procesando...</span>
                        </>
                      ) : (
                        <>
                          <Cpu className="w-3.5 h-3.5 text-blue-400" />
                          <span>Whisper local</span>
                        </>
                      )}
                    </button>
                  </div>

                  {whisperStatus && (
                    <p className="text-[11px] text-blue-300 leading-relaxed">{whisperStatus}</p>
                  )}
                  {whisperError && (
                    <p className="text-[11px] text-rose-400 leading-relaxed">{whisperError}</p>
                  )}

                  <div className="flex items-center justify-between gap-2">
                    <button
                      type="button"
                      onClick={addCueAtPlayhead}
                      className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium text-slate-200 bg-white/[0.06] hover:bg-white/[0.1] rounded-md transition-colors whitespace-nowrap"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      <span>Añadir en {formatMsPrecise(currentMs)}</span>
                    </button>

                    {sortedCues.length > 0 && (
                      <button
                        type="button"
                        onClick={handleDownloadSrt}
                        className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium text-slate-300 hover:text-white bg-white/[0.04] hover:bg-white/[0.08] rounded-md transition-colors whitespace-nowrap"
                      >
                        <Download className="w-3.5 h-3.5" />
                        <span>.SRT</span>
                      </button>
                    )}
                  </div>
                </div>

                {/* Cue List */}
                <div className="flex-1 overflow-y-auto p-3 space-y-2.5">
                  {sortedCues.length === 0 ? (
                    <div className="py-10 text-center space-y-2 px-4">
                      <p className="text-xs font-medium text-slate-300">
                        Sin subtítulos en este clip
                      </p>
                      <p className="text-[11px] text-slate-500 leading-relaxed">
                        Usa «Whisper local» para transcribir automáticamente el audio en tu navegador (sin API) o añade bloques manualmente.
                      </p>
                    </div>
                  ) : (
                    sortedCues.map((cue, idx) => {
                      const isActive = currentMs >= cue.startMs && currentMs <= cue.endMs;
                      const nextCue = sortedCues[idx + 1];
                      return (
                        <div
                          key={cue.id}
                          className={`p-2.5 rounded-lg border space-y-2 transition-colors ${
                            isActive
                              ? 'bg-blue-600/12 border-blue-500/45'
                              : 'bg-[#0B0D11] border-white/[0.08]'
                          }`}
                        >
                          <div className="flex items-center justify-between gap-2">
                            <div className="flex items-center gap-1.5 text-[11px] font-mono tabular-nums">
                              <button
                                type="button"
                                onClick={() => seekToMs(cue.startMs)}
                                title="Ir a este momento"
                                className="px-1.5 py-0.5 rounded bg-white/[0.06] hover:bg-white/[0.12] text-slate-200"
                              >
                                {formatMsPrecise(cue.startMs)}
                              </button>
                              <span className="text-slate-500">→</span>
                              <span className="text-slate-400">
                                {formatMsPrecise(cue.endMs)}
                              </span>
                            </div>

                            <div className="flex items-center gap-1">
                              <button
                                type="button"
                                title="Dividir en dos"
                                onClick={() => splitCue(cue)}
                                className="p-1 text-slate-400 hover:text-white rounded transition-colors"
                              >
                                <Scissors className="w-3.5 h-3.5" />
                              </button>
                              {nextCue && (
                                <button
                                  type="button"
                                  title="Unir con el siguiente"
                                  onClick={() => mergeWithNext(cue, nextCue)}
                                  className="p-1 text-slate-400 hover:text-white rounded transition-colors"
                                >
                                  <Merge className="w-3.5 h-3.5" />
                                </button>
                              )}
                              <button
                                type="button"
                                title="Eliminar bloque"
                                onClick={() => deleteCue(cue.id)}
                                className="p-1 text-slate-400 hover:text-rose-400 rounded transition-colors"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          </div>

                          <textarea
                            rows={2}
                            value={cue.text}
                            onChange={(e) => updateCue(cue.id, { text: e.target.value })}
                            className="w-full px-2.5 py-1.5 text-xs text-white bg-[#12151C] border border-white/[0.1] rounded-md focus:outline-none focus:border-blue-500 resize-none"
                          />

                          <div className="grid grid-cols-2 gap-2 text-[11px]">
                            <label className="flex items-center justify-between gap-1.5 text-slate-400">
                              <span>Inicio (s)</span>
                              <input
                                type="number"
                                step={0.1}
                                min={0}
                                value={Number((cue.startMs / 1000).toFixed(1))}
                                onChange={(e) => {
                                  const nextStart = Math.max(
                                    0,
                                    Math.round(Number(e.target.value) * 1000)
                                  );
                                  updateCue(cue.id, {
                                    startMs: Math.min(nextStart, cue.endMs - 200),
                                  });
                                }}
                                className="w-16 px-1.5 py-0.5 text-right font-mono text-slate-200 bg-[#12151C] border border-white/[0.1] rounded"
                              />
                            </label>
                            <label className="flex items-center justify-between gap-1.5 text-slate-400">
                              <span>Fin (s)</span>
                              <input
                                type="number"
                                step={0.1}
                                min={0.2}
                                value={Number((cue.endMs / 1000).toFixed(1))}
                                onChange={(e) => {
                                  const nextEnd = Math.max(
                                    cue.startMs + 200,
                                    Math.round(Number(e.target.value) * 1000)
                                  );
                                  updateCue(cue.id, { endMs: nextEnd });
                                }}
                                className="w-16 px-1.5 py-0.5 text-right font-mono text-slate-200 bg-[#12151C] border border-white/[0.1] rounded"
                              />
                            </label>
                          </div>
                        </div>
                      );
                    })
                  )}
                </div>
              </div>
            ) : (
              <div className="flex-1 overflow-y-auto p-4">
                <SubtitleStyleControls
                  style={clip.subtitleStyle}
                  onChangeStyle={(updater) => onUpdateClipStyle(clip.id, updater)}
                />
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
