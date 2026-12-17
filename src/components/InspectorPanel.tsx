import React, { useEffect, useRef } from 'react';
import {
  AppWindow,
  Camera,
  Captions,
  CheckCircle2,
  Circle,
  Clock,
  Cpu,
  Crop,
  Download,
  ExternalLink,
  FlipHorizontal2,
  FolderOpen,
  Hexagon,
  Loader2,
  Mic,
  Monitor,
  PenTool,
  PlaySquare,
  RefreshCw,
  Square,
  User,
  Volume2,
} from 'lucide-react';
import type {
  CameraAspect,
  CameraConfig,
  CaptureMode,
  ExportFormat,
  ExportQuality,
  MaskType,
  MediaDeviceOption,
  RecordingClip,
  SubtitleEngine,
  SubtitleStyle,
} from '../types/studio';
import {
  estimateConversionTimeText,
  EXPORT_FORMATS,
  formatBytes,
  formatTimecode,
  getNativeExtensionFromMime,
} from '../utils/formatters';
import { isWebSpeechSupported, SUBTITLE_LANGUAGES } from '../utils/speechTranscriber';
import { drawSubtitleOnCanvas } from '../utils/subtitleRenderer';
import { PolygonVertexEditor } from './PolygonVertexEditor';
import { SubtitleStyleControls } from './SubtitleStyleControls';

export type InspectorTab = 'sources' | 'mask' | 'subtitles' | 'export';

interface InspectorPanelProps {
  activeTab: InspectorTab;
  onSelectTab: (tab: InspectorTab) => void;
  captureMode: CaptureMode;
  onSelectCaptureMode: (mode: CaptureMode) => void;
  hasScreenStream: boolean;
  screenSourceKind: 'none' | 'display' | 'demo' | 'file';
  screenBlockedByIframe: boolean;
  onPickScreen: () => void;
  onEnableDemoScreen: () => void;
  onLoadMediaFile: (file: File) => void;
  onEditCrop: () => void;
  videoDevices: MediaDeviceOption[];
  audioDevices: MediaDeviceOption[];
  selectedCameraId: string;
  onSelectCameraId: (id: string) => void;
  selectedMicId: string;
  onSelectMicId: (id: string) => void;
  onRefreshDevices: () => void;
  hasCameraStream: boolean;
  isTestPatternCamera: boolean;
  onToggleCameraStream: () => void;
  onEnableTestPatternCamera: () => void;
  cameraError: string | null;
  micEnabled: boolean;
  onToggleMic: () => void;
  micVolume: number;
  onChangeMicVolume: (v: number) => void;
  micLevel: number;
  sysAudioEnabled: boolean;
  hasSystemAudioTrack: boolean;
  onToggleSysAudio: () => void;
  sysVolume: number;
  onChangeSysVolume: (v: number) => void;
  sysLevel: number;
  fps: number;
  onChangeFps: (fps: number) => void;
  captureBitrate: number;
  onChangeCaptureBitrate: (bps: number) => void;
  cameraConfig: CameraConfig;
  onChangeCameraConfig: (updater: (prev: CameraConfig) => CameraConfig) => void;
  clips: RecordingClip[];
  selectedClipId: string | null;
  onSelectClipId: (id: string) => void;
  onRenameClip: (id: string, name: string) => void;
  exportFormat: ExportFormat;
  onChangeExportFormat: (format: ExportFormat) => void;
  exportQuality: ExportQuality;
  onChangeExportQuality: (quality: ExportQuality) => void;
  isExporting: boolean;
  exportStatusText: string | null;
  exportError: string | null;
  onExportClip: (clip: RecordingClip) => void;
  subtitleStyle: SubtitleStyle;
  onChangeSubtitleStyle: (updater: (prev: SubtitleStyle) => SubtitleStyle) => void;
  subtitleEngine: SubtitleEngine;
  onChangeSubtitleEngine: (engine: SubtitleEngine) => void;
  subtitleLanguage: string;
  onChangeSubtitleLanguage: (lang: string) => void;
  onOpenSubtitleEditor: (clipId: string) => void;
  onToggleBurnSubtitlesOnExport: (clipId: string, burn: boolean) => void;
}

const BORDER_SWATCHES = ['#FFFFFF', '#3B82F6', '#E11D48', '#10B981', '#F59E0B', '#0F172A'];

const POLYGON_PRESETS = [
  { label: 'Triángulo', sides: 3, rotation: 0, starDepth: 0 },
  { label: 'Rombo', sides: 4, rotation: 0, starDepth: 0 },
  { label: 'Pentágono', sides: 5, rotation: 0, starDepth: 0 },
  { label: 'Hexágono', sides: 6, rotation: 0, starDepth: 0 },
  { label: 'Octágono', sides: 8, rotation: 22.5, starDepth: 0 },
  { label: 'Estrella 5', sides: 5, rotation: 0, starDepth: 0.5 },
  { label: 'Estrella 8', sides: 8, rotation: 0, starDepth: 0.42 },
];

export const InspectorPanel: React.FC<InspectorPanelProps> = ({
  activeTab,
  onSelectTab,
  captureMode,
  onSelectCaptureMode,
  hasScreenStream,
  screenSourceKind,
  screenBlockedByIframe,
  onPickScreen,
  onEnableDemoScreen,
  onLoadMediaFile,
  onEditCrop,
  videoDevices,
  audioDevices,
  selectedCameraId,
  onSelectCameraId,
  selectedMicId,
  onSelectMicId,
  onRefreshDevices,
  hasCameraStream,
  isTestPatternCamera,
  onToggleCameraStream,
  onEnableTestPatternCamera,
  cameraError,
  micEnabled,
  onToggleMic,
  micVolume,
  onChangeMicVolume,
  micLevel,
  sysAudioEnabled,
  hasSystemAudioTrack,
  onToggleSysAudio,
  sysVolume,
  onChangeSysVolume,
  sysLevel,
  fps,
  onChangeFps,
  captureBitrate,
  onChangeCaptureBitrate,
  cameraConfig,
  onChangeCameraConfig,
  clips,
  selectedClipId,
  onSelectClipId,
  onRenameClip,
  exportFormat,
  onChangeExportFormat,
  exportQuality,
  onChangeExportQuality,
  isExporting,
  exportStatusText,
  exportError,
  onExportClip,
  subtitleStyle,
  onChangeSubtitleStyle,
  subtitleEngine,
  onChangeSubtitleEngine,
  subtitleLanguage,
  onChangeSubtitleLanguage,
  onOpenSubtitleEditor,
  onToggleBurnSubtitlesOnExport,
}) => {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const previewVideoRef = useRef<HTMLVideoElement | null>(null);
  const previewCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const selectedClip = clips.find((c) => c.id === selectedClipId) ?? clips[0] ?? null;

  const webSpeechAvailable = isWebSpeechSupported();

  // Keep export preview canvas synced with selected clip subtitles & style
  useEffect(() => {
    if (activeTab !== 'export' || !selectedClip) return;
    let rafId = 0;

    const renderPreview = () => {
      const video = previewVideoRef.current;
      const canvas = previewCanvasRef.current;
      if (video && canvas) {
        const w = selectedClip.width || 1280;
        const h = selectedClip.height || 720;
        if (canvas.width !== w) canvas.width = w;
        if (canvas.height !== h) canvas.height = h;
        const ctx = canvas.getContext('2d');
        if (ctx) {
          ctx.clearRect(0, 0, w, h);
          if (selectedClip.burnSubtitlesOnExport && selectedClip.subtitleStyle.enabled) {
            drawSubtitleOnCanvas(
              ctx,
              w,
              h,
              selectedClip.subtitles,
              video.currentTime * 1000,
              selectedClip.subtitleStyle
            );
          }
        }
      }
      rafId = window.requestAnimationFrame(renderPreview);
    };

    rafId = window.requestAnimationFrame(renderPreview);
    return () => window.cancelAnimationFrame(rafId);
  }, [activeTab, selectedClip]);

  const snapCamera = (preset: 'tl' | 'tr' | 'center' | 'bl' | 'br') => {
    const margin = 0.03;
    const w = cameraConfig.widthRatio;
    const h =
      cameraConfig.maskType === 'circle' || cameraConfig.maskType === 'polygon'
        ? w * (16 / 9) // approximate visual centering; clamped safely in Stage/Compositor
        : w;
    onChangeCameraConfig((prev) => {
      if (preset === 'tl') return { ...prev, x: margin, y: margin };
      if (preset === 'tr') return { ...prev, x: 1 - w - margin, y: margin };
      if (preset === 'bl') return { ...prev, x: margin, y: Math.max(margin, 1 - h - margin) };
      if (preset === 'br') return { ...prev, x: 1 - w - margin, y: Math.max(margin, 1 - h - margin) };
      return { ...prev, x: Math.max(0, 0.5 - w / 2), y: Math.max(0, 0.5 - h / 2) };
    });
  };

  return (
    <aside className="w-full lg:w-[360px] shrink-0 bg-[#12151C] border border-white/[0.08] rounded-xl flex flex-col min-h-0 overflow-hidden">
      {/* Segmented Inspector Tabs */}
      <div className="p-2 border-b border-white/[0.08] shrink-0">
        <div className="grid grid-cols-4 gap-1 p-1 bg-[#0B0D11] rounded-lg">
          {(
            [
              { id: 'sources', label: 'Fuentes' },
              { id: 'mask', label: 'Cámara' },
              { id: 'subtitles', label: 'Subtítulos' },
              { id: 'export', label: clips.length > 0 ? `Exportar (${clips.length})` : 'Exportar' },
            ] as const
          ).map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => onSelectTab(tab.id)}
              className={`px-2 py-1.5 text-[11px] font-medium rounded-md transition-colors whitespace-nowrap truncate ${
                activeTab === tab.id
                  ? 'bg-[#1D222D] text-white'
                  : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>
      </div>

      {/* Scrollable Inspector Body */}
      <div className="flex-1 overflow-y-auto p-4 space-y-6">
        {activeTab === 'sources' && (
          <>
            {/* Capture Target Section */}
            <section className="space-y-3">
              <div className="flex items-center justify-between">
                <h3 className="text-xs font-semibold text-slate-200">Área de captura</h3>
                {captureMode === 'custom-area' && hasScreenStream && (
                  <button
                    type="button"
                    onClick={onEditCrop}
                    className="text-xs font-medium text-blue-400 hover:text-blue-300 transition-colors whitespace-nowrap"
                  >
                    Ajustar recorte
                  </button>
                )}
              </div>

              <div className="grid grid-cols-2 gap-2">
                {(
                  [
                    { id: 'monitor', label: 'Pantalla', icon: Monitor },
                    { id: 'window', label: 'Ventana', icon: AppWindow },
                    { id: 'custom-area', label: 'Área libre', icon: Crop },
                    { id: 'camera-only', label: 'Solo cámara', icon: User },
                  ] as const
                ).map((mode) => {
                  const Icon = mode.icon;
                  const active = captureMode === mode.id;
                  return (
                    <button
                      key={mode.id}
                      type="button"
                      onClick={() => onSelectCaptureMode(mode.id)}
                      className={`flex items-center gap-2 px-3 py-2.5 text-xs font-medium rounded-lg border transition-colors whitespace-nowrap ${
                        active
                          ? 'bg-blue-600/15 border-blue-500/50 text-white'
                          : 'bg-white/[0.03] border-white/[0.08] text-slate-300 hover:bg-white/[0.06]'
                      }`}
                    >
                      <Icon className={`w-4 h-4 shrink-0 ${active ? 'text-blue-400' : 'text-slate-400'}`} />
                      <span>{mode.label}</span>
                    </button>
                  );
                })}
              </div>

              <input
                ref={fileInputRef}
                type="file"
                accept="video/*,image/*"
                className="hidden"
                onChange={(e) => {
                  const file = e.target.files?.[0];
                  if (file) onLoadMediaFile(file);
                  e.target.value = '';
                }}
              />

              {captureMode !== 'camera-only' && (
                <div className="space-y-2">
                  <button
                    type="button"
                    onClick={onPickScreen}
                    className="w-full py-2 px-3 text-xs font-medium text-slate-200 bg-white/[0.05] hover:bg-white/[0.09] border border-white/[0.08] rounded-lg transition-colors whitespace-nowrap"
                  >
                    {hasScreenStream && screenSourceKind === 'display'
                      ? 'Seleccionar otra pantalla o ventana'
                      : 'Elegir pantalla o ventana'}
                  </button>

                  <div className="grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      onClick={onEnableDemoScreen}
                      className={`inline-flex items-center justify-center gap-1.5 py-1.5 px-2.5 text-xs font-medium rounded-lg border transition-colors whitespace-nowrap ${
                        screenSourceKind === 'demo'
                          ? 'bg-blue-600/15 border-blue-500/40 text-blue-300'
                          : 'bg-white/[0.03] border-white/[0.08] text-slate-300 hover:bg-white/[0.06]'
                      }`}
                    >
                      <PlaySquare className="w-3.5 h-3.5 shrink-0" />
                      <span>Escena demo</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => fileInputRef.current?.click()}
                      className={`inline-flex items-center justify-center gap-1.5 py-1.5 px-2.5 text-xs font-medium rounded-lg border transition-colors whitespace-nowrap ${
                        screenSourceKind === 'file'
                          ? 'bg-blue-600/15 border-blue-500/40 text-blue-300'
                          : 'bg-white/[0.03] border-white/[0.08] text-slate-300 hover:bg-white/[0.06]'
                      }`}
                    >
                      <FolderOpen className="w-3.5 h-3.5 shrink-0" />
                      <span>Video / Imagen</span>
                    </button>
                  </div>

                  {screenBlockedByIframe && (
                    <div className="p-2.5 rounded-lg bg-amber-950/40 border border-amber-500/25 space-y-2">
                      <p className="text-[11px] text-amber-200/90 leading-relaxed">
                        El iframe actual bloquea la captura nativa de pantalla. Abre en pestaña nueva para compartir cualquier ventana real:
                      </p>
                      <a
                        href={typeof window !== 'undefined' ? window.location.href : '#'}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="w-full inline-flex items-center justify-center gap-1.5 py-1.5 px-3 text-xs font-semibold text-white bg-blue-600 hover:bg-blue-500 rounded-md transition-colors whitespace-nowrap"
                      >
                        <ExternalLink className="w-3.5 h-3.5" />
                        <span>Abrir en nueva pestaña</span>
                      </a>
                    </div>
                  )}
                </div>
              )}
            </section>

            {/* Camera Source Section */}
            <section className="pt-5 border-t border-white/[0.08] space-y-3">
              <div className="flex items-center justify-between">
                <h3 className="text-xs font-semibold text-slate-200">Cámara</h3>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={onRefreshDevices}
                    title="Actualizar dispositivos detectados"
                    className="p-1 text-slate-400 hover:text-white rounded transition-colors"
                  >
                    <RefreshCw className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={onToggleCameraStream}
                    className={`px-2.5 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                      hasCameraStream
                        ? 'bg-emerald-500/15 text-emerald-300 hover:bg-emerald-500/25'
                        : 'bg-white/[0.06] text-slate-300 hover:bg-white/[0.12]'
                    }`}
                  >
                    {hasCameraStream ? 'Activa' : 'Activar'}
                  </button>
                </div>
              </div>

              <div className="space-y-2">
                <select
                  aria-label="Seleccionar fuente de cámara"
                  value={selectedCameraId}
                  onChange={(e) => onSelectCameraId(e.target.value)}
                  className="w-full px-3 py-2 text-xs text-slate-200 bg-[#0B0D11] border border-white/[0.1] rounded-lg focus:outline-none focus:border-blue-500"
                >
                  {videoDevices.length === 0 ? (
                    <option value="">Sin cámaras detectadas</option>
                  ) : (
                    videoDevices.map((d, idx) => (
                      <option key={d.deviceId || idx} value={d.deviceId}>
                        {d.label || `Cámara ${idx + 1}`}
                      </option>
                    ))
                  )}
                </select>

                <div className="flex items-center justify-between gap-2">
                  <button
                    type="button"
                    onClick={() =>
                      onChangeCameraConfig((prev) => ({ ...prev, mirror: !prev.mirror }))
                    }
                    className={`flex-1 inline-flex items-center justify-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg border transition-colors whitespace-nowrap ${
                      cameraConfig.mirror
                        ? 'bg-white/[0.08] border-white/15 text-white'
                        : 'bg-transparent border-white/[0.08] text-slate-400 hover:text-slate-200'
                    }`}
                  >
                    <FlipHorizontal2 className="w-3.5 h-3.5" />
                    <span>Espejo horizontal</span>
                  </button>

                  {(!hasCameraStream || isTestPatternCamera) && (
                    <button
                      type="button"
                      onClick={onEnableTestPatternCamera}
                      className={`px-3 py-1.5 text-xs font-medium rounded-lg border transition-colors whitespace-nowrap ${
                        isTestPatternCamera
                          ? 'bg-blue-600/20 border-blue-500/40 text-blue-300'
                          : 'bg-white/[0.04] border-white/[0.08] text-slate-300 hover:bg-white/[0.08]'
                      }`}
                    >
                      Señal de prueba
                    </button>
                  )}
                </div>

                {cameraError && (
                  <p className="text-xs text-amber-300/90 leading-relaxed">{cameraError}</p>
                )}
              </div>
            </section>

            {/* Microphone & System Audio Section */}
            <section className="pt-5 border-t border-white/[0.08] space-y-4">
              <h3 className="text-xs font-semibold text-slate-200">Mezclador de audio</h3>

              {/* Microphone */}
              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <span className="inline-flex items-center gap-1.5 text-xs text-slate-300">
                    <Mic className="w-3.5 h-3.5 text-slate-400" />
                    <span>Micrófono</span>
                  </span>
                  <button
                    type="button"
                    onClick={onToggleMic}
                    className={`px-2 py-0.5 text-xs font-medium rounded transition-colors ${
                      micEnabled
                        ? 'bg-emerald-500/15 text-emerald-300'
                        : 'bg-white/[0.06] text-slate-400'
                    }`}
                  >
                    {micEnabled ? 'Activo' : 'Silenciado'}
                  </button>
                </div>

                <select
                  aria-label="Seleccionar fuente de micrófono"
                  value={selectedMicId}
                  onChange={(e) => onSelectMicId(e.target.value)}
                  className="w-full px-3 py-2 text-xs text-slate-200 bg-[#0B0D11] border border-white/[0.1] rounded-lg focus:outline-none focus:border-blue-500"
                >
                  {audioDevices.length === 0 ? (
                    <option value="">Sin micrófonos detectados</option>
                  ) : (
                    audioDevices.map((d, idx) => (
                      <option key={d.deviceId || idx} value={d.deviceId}>
                        {d.label || `Micrófono ${idx + 1}`}
                      </option>
                    ))
                  )}
                </select>

                <div className="flex items-center gap-3">
                  <input
                    type="range"
                    min={0}
                    max={1.5}
                    step={0.05}
                    value={micVolume}
                    onChange={(e) => onChangeMicVolume(parseFloat(e.target.value))}
                    aria-label="Volumen del micrófono"
                    className="studio-range flex-1"
                  />
                  <span className="w-10 text-right font-mono text-xs tabular-nums text-slate-400">
                    {Math.round(micVolume * 100)}%
                  </span>
                </div>

                {/* Live Mic VU Meter */}
                <div className="h-1.5 w-full bg-[#0B0D11] rounded-full overflow-hidden">
                  <div
                    className="h-full bg-emerald-500 transition-[width] duration-75"
                    style={{ width: `${Math.round(micLevel * 100)}%` }}
                  />
                </div>
              </div>

              {/* System Audio */}
              <div className="space-y-2 pt-2">
                <div className="flex items-center justify-between">
                  <span className="inline-flex items-center gap-1.5 text-xs text-slate-300">
                    <Volume2 className="w-3.5 h-3.5 text-slate-400" />
                    <span>Audio del equipo</span>
                  </span>
                  <button
                    type="button"
                    disabled={!hasSystemAudioTrack}
                    onClick={onToggleSysAudio}
                    className={`px-2 py-0.5 text-xs font-medium rounded transition-colors disabled:opacity-45 ${
                      sysAudioEnabled && hasSystemAudioTrack
                        ? 'bg-emerald-500/15 text-emerald-300'
                        : 'bg-white/[0.06] text-slate-400'
                    }`}
                  >
                    {!hasSystemAudioTrack
                      ? 'No compartido'
                      : sysAudioEnabled
                        ? 'Activo'
                        : 'Silenciado'}
                  </button>
                </div>

                <div className="flex items-center gap-3">
                  <input
                    type="range"
                    min={0}
                    max={1.5}
                    step={0.05}
                    disabled={!hasSystemAudioTrack}
                    value={sysVolume}
                    onChange={(e) => onChangeSysVolume(parseFloat(e.target.value))}
                    aria-label="Volumen del audio del equipo"
                    className="studio-range flex-1 disabled:opacity-40"
                  />
                  <span className="w-10 text-right font-mono text-xs tabular-nums text-slate-400">
                    {Math.round(sysVolume * 100)}%
                  </span>
                </div>

                <div className="h-1.5 w-full bg-[#0B0D11] rounded-full overflow-hidden">
                  <div
                    className="h-full bg-blue-500 transition-[width] duration-75"
                    style={{ width: `${Math.round(sysLevel * 100)}%` }}
                  />
                </div>

                {!hasSystemAudioTrack && (
                  <p className="text-[11px] text-slate-500 leading-relaxed">
                    Al compartir pantalla o pestaña, activa la casilla «Compartir audio del sistema» en el selector del navegador.
                  </p>
                )}
              </div>
            </section>

            {/* Video Encoding Settings */}
            <section className="pt-5 border-t border-white/[0.08] space-y-3">
              <h3 className="text-xs font-semibold text-slate-200">Parámetros de captura</h3>

              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1.5">
                  <span className="text-[11px] text-slate-400">Fluidez</span>
                  <div className="grid grid-cols-2 gap-1 p-1 bg-[#0B0D11] rounded-lg">
                    {[30, 60].map((val) => (
                      <button
                        key={val}
                        type="button"
                        onClick={() => onChangeFps(val)}
                        className={`py-1 text-xs font-mono tabular-nums rounded-md transition-colors ${
                          fps === val
                            ? 'bg-[#1D222D] text-white'
                            : 'text-slate-400 hover:text-slate-200'
                        }`}
                      >
                        {val} fps
                      </button>
                    ))}
                  </div>
                </div>

                <div className="space-y-1.5">
                  <span className="text-[11px] text-slate-400">Tasa de bits</span>
                  <select
                    aria-label="Calidad de captura"
                    value={captureBitrate}
                    onChange={(e) => onChangeCaptureBitrate(Number(e.target.value))}
                    className="w-full px-2.5 py-1.5 text-xs text-slate-200 bg-[#0B0D11] border border-white/[0.1] rounded-lg focus:outline-none focus:border-blue-500"
                  >
                    <option value={8000000}>Alta (8 Mbps)</option>
                    <option value={4500000}>Media (4.5 Mbps)</option>
                    <option value={2200000}>Compacta (2.2 Mbps)</option>
                  </select>
                </div>
              </div>
            </section>
          </>
        )}

        {activeTab === 'mask' && (
          <>
            {/* Camera Visibility & Mask Shape */}
            <section className="space-y-3">
              <div className="flex items-center justify-between">
                <h3 className="text-xs font-semibold text-slate-200">Forma de máscara</h3>
                <button
                  type="button"
                  onClick={() =>
                    onChangeCameraConfig((prev) => ({ ...prev, visible: !prev.visible }))
                  }
                  className={`px-2.5 py-1 text-xs font-medium rounded-md transition-colors ${
                    cameraConfig.visible
                      ? 'bg-blue-600/20 text-blue-300'
                      : 'bg-white/[0.06] text-slate-400'
                  }`}
                >
                  {cameraConfig.visible ? 'Visible' : 'Oculta'}
                </button>
              </div>

              <div className="grid grid-cols-2 gap-2">
                {(
                  [
                    { id: 'circle', label: 'Circular', icon: Circle },
                    { id: 'rounded-rect', label: 'Cuadrada', icon: Square },
                    { id: 'polygon', label: 'Polígono', icon: Hexagon },
                    { id: 'custom-polygon', label: 'Polígono libre', icon: PenTool },
                  ] as { id: MaskType; label: string; icon: React.ComponentType<{ className?: string }> }[]
                ).map((shape) => {
                  const Icon = shape.icon;
                  const active = cameraConfig.maskType === shape.id;
                  return (
                    <button
                      key={shape.id}
                      type="button"
                      onClick={() =>
                        onChangeCameraConfig((prev) => ({ ...prev, maskType: shape.id }))
                      }
                      className={`flex items-center gap-2 px-3 py-2.5 text-xs font-medium rounded-lg border transition-colors whitespace-nowrap ${
                        active
                          ? 'bg-blue-600/15 border-blue-500/50 text-white'
                          : 'bg-white/[0.03] border-white/[0.08] text-slate-300 hover:bg-white/[0.06]'
                      }`}
                    >
                      <Icon className={`w-4 h-4 shrink-0 ${active ? 'text-blue-400' : 'text-slate-400'}`} />
                      <span>{shape.label}</span>
                    </button>
                  );
                })}
              </div>
            </section>

            {/* Shape-specific parameters */}
            {cameraConfig.maskType === 'rounded-rect' && (
              <section className="pt-5 border-t border-white/[0.08] space-y-4">
                <div className="space-y-2">
                  <div className="flex items-center justify-between text-xs">
                    <span className="text-slate-300">Redondez de esquinas</span>
                    <span className="font-mono tabular-nums text-slate-400">
                      {Math.round(cameraConfig.cornerRadius * 2)}%
                    </span>
                  </div>
                  <input
                    type="range"
                    min={0}
                    max={50}
                    step={1}
                    value={cameraConfig.cornerRadius}
                    onChange={(e) =>
                      onChangeCameraConfig((prev) => ({
                        ...prev,
                        cornerRadius: Number(e.target.value),
                      }))
                    }
                    className="studio-range w-full"
                  />
                </div>

                <div className="space-y-2">
                  <span className="text-xs text-slate-300 block">Proporción</span>
                  <div className="grid grid-cols-4 gap-1 p-1 bg-[#0B0D11] rounded-lg">
                    {(['1:1', '4:3', '16:9', '3:4'] as CameraAspect[]).map((ar) => (
                      <button
                        key={ar}
                        type="button"
                        onClick={() =>
                          onChangeCameraConfig((prev) => ({ ...prev, aspectRatio: ar }))
                        }
                        className={`py-1.5 text-xs font-mono tabular-nums rounded-md transition-colors ${
                          cameraConfig.aspectRatio === ar
                            ? 'bg-[#1D222D] text-white'
                            : 'text-slate-400 hover:text-slate-200'
                        }`}
                      >
                        {ar}
                      </button>
                    ))}
                  </div>
                </div>
              </section>
            )}

            {cameraConfig.maskType === 'polygon' && (
              <section className="pt-5 border-t border-white/[0.08] space-y-4">
                <div className="space-y-2">
                  <span className="text-xs text-slate-300 block">Preajustes de polígono</span>
                  <div className="flex flex-wrap gap-1.5">
                    {POLYGON_PRESETS.map((p) => (
                      <button
                        key={p.label}
                        type="button"
                        onClick={() =>
                          onChangeCameraConfig((prev) => ({
                            ...prev,
                            polygonSides: p.sides,
                            polygonRotation: p.rotation,
                            starDepth: p.starDepth,
                          }))
                        }
                        className="px-2.5 py-1 text-xs font-medium rounded-md bg-white/[0.05] hover:bg-white/[0.1] text-slate-300 border border-white/[0.08] transition-colors whitespace-nowrap"
                      >
                        {p.label}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="space-y-2">
                  <div className="flex items-center justify-between text-xs">
                    <span className="text-slate-300">Número de lados</span>
                    <span className="font-mono tabular-nums text-slate-400">
                      {cameraConfig.polygonSides}
                    </span>
                  </div>
                  <input
                    type="range"
                    min={3}
                    max={12}
                    step={1}
                    value={cameraConfig.polygonSides}
                    onChange={(e) =>
                      onChangeCameraConfig((prev) => ({
                        ...prev,
                        polygonSides: Number(e.target.value),
                      }))
                    }
                    className="studio-range w-full"
                  />
                </div>

                <div className="space-y-2">
                  <div className="flex items-center justify-between text-xs">
                    <span className="text-slate-300">Rotación</span>
                    <span className="font-mono tabular-nums text-slate-400">
                      {Math.round(cameraConfig.polygonRotation)}°
                    </span>
                  </div>
                  <input
                    type="range"
                    min={0}
                    max={360}
                    step={1}
                    value={cameraConfig.polygonRotation}
                    onChange={(e) =>
                      onChangeCameraConfig((prev) => ({
                        ...prev,
                        polygonRotation: Number(e.target.value),
                      }))
                    }
                    className="studio-range w-full"
                  />
                </div>

                <div className="space-y-2">
                  <div className="flex items-center justify-between text-xs">
                    <span className="text-slate-300">Profundidad de estrella</span>
                    <span className="font-mono tabular-nums text-slate-400">
                      {Math.round(cameraConfig.starDepth * 100)}%
                    </span>
                  </div>
                  <input
                    type="range"
                    min={0}
                    max={0.65}
                    step={0.01}
                    value={cameraConfig.starDepth}
                    onChange={(e) =>
                      onChangeCameraConfig((prev) => ({
                        ...prev,
                        starDepth: Number(e.target.value),
                      }))
                    }
                    className="studio-range w-full"
                  />
                </div>

                <div className="space-y-2">
                  <div className="flex items-center justify-between text-xs">
                    <span className="text-slate-300">Suavizado de vértices</span>
                    <span className="font-mono tabular-nums text-slate-400">
                      {Math.round(cameraConfig.vertexRoundness * 100)}%
                    </span>
                  </div>
                  <input
                    type="range"
                    min={0}
                    max={1}
                    step={0.02}
                    value={cameraConfig.vertexRoundness}
                    onChange={(e) =>
                      onChangeCameraConfig((prev) => ({
                        ...prev,
                        vertexRoundness: Number(e.target.value),
                      }))
                    }
                    className="studio-range w-full"
                  />
                </div>
              </section>
            )}

            {cameraConfig.maskType === 'custom-polygon' && (
              <section className="pt-5 border-t border-white/[0.08] space-y-4">
                <PolygonVertexEditor
                  config={cameraConfig}
                  onChangePoints={(points) =>
                    onChangeCameraConfig((prev) => ({ ...prev, customPoints: points }))
                  }
                />

                <div className="space-y-2">
                  <div className="flex items-center justify-between text-xs">
                    <span className="text-slate-300">Suavizado de vértices</span>
                    <span className="font-mono tabular-nums text-slate-400">
                      {Math.round(cameraConfig.vertexRoundness * 100)}%
                    </span>
                  </div>
                  <input
                    type="range"
                    min={0}
                    max={1}
                    step={0.02}
                    value={cameraConfig.vertexRoundness}
                    onChange={(e) =>
                      onChangeCameraConfig((prev) => ({
                        ...prev,
                        vertexRoundness: Number(e.target.value),
                      }))
                    }
                    className="studio-range w-full"
                  />
                </div>
              </section>
            )}

            {/* Size & Opacity */}
            <section className="pt-5 border-t border-white/[0.08] space-y-4">
              <div className="space-y-2">
                <div className="flex items-center justify-between text-xs">
                  <span className="text-slate-300">Tamaño en pantalla</span>
                  <span className="font-mono tabular-nums text-slate-400">
                    {Math.round(cameraConfig.widthRatio * 100)}%
                  </span>
                </div>
                <input
                  type="range"
                  min={0.08}
                  max={0.55}
                  step={0.01}
                  value={cameraConfig.widthRatio}
                  onChange={(e) =>
                    onChangeCameraConfig((prev) => ({
                      ...prev,
                      widthRatio: Number(e.target.value),
                    }))
                  }
                  className="studio-range w-full"
                />
              </div>

              <div className="space-y-2">
                <div className="flex items-center justify-between text-xs">
                  <span className="text-slate-300">Opacidad</span>
                  <span className="font-mono tabular-nums text-slate-400">
                    {Math.round(cameraConfig.opacity * 100)}%
                  </span>
                </div>
                <input
                  type="range"
                  min={0.1}
                  max={1}
                  step={0.02}
                  value={cameraConfig.opacity}
                  onChange={(e) =>
                    onChangeCameraConfig((prev) => ({
                      ...prev,
                      opacity: Number(e.target.value),
                    }))
                  }
                  className="studio-range w-full"
                />
              </div>
            </section>

            {/* Border & Shadow */}
            <section className="pt-5 border-t border-white/[0.08] space-y-3">
              <div className="flex items-center justify-between text-xs">
                <span className="text-slate-300">Grosor de borde</span>
                <span className="font-mono tabular-nums text-slate-400">
                  {cameraConfig.borderWidth} px
                </span>
              </div>
              <input
                type="range"
                min={0}
                max={10}
                step={1}
                value={cameraConfig.borderWidth}
                onChange={(e) =>
                  onChangeCameraConfig((prev) => ({
                    ...prev,
                    borderWidth: Number(e.target.value),
                  }))
                }
                className="studio-range w-full"
              />

              <div className="flex items-center justify-between pt-1">
                <div className="flex items-center gap-1.5">
                  {BORDER_SWATCHES.map((hex) => (
                    <button
                      key={hex}
                      type="button"
                      aria-label={`Color de borde ${hex}`}
                      onClick={() =>
                        onChangeCameraConfig((prev) => ({ ...prev, borderColor: hex }))
                      }
                      className={`w-5 h-5 rounded-full border transition-transform ${
                        cameraConfig.borderColor === hex
                          ? 'scale-110 border-blue-400 ring-2 ring-blue-500/40'
                          : 'border-white/20 hover:scale-105'
                      }`}
                      style={{ backgroundColor: hex }}
                    />
                  ))}
                </div>

                <button
                  type="button"
                  onClick={() =>
                    onChangeCameraConfig((prev) => ({ ...prev, shadow: !prev.shadow }))
                  }
                  className={`px-2.5 py-1 text-xs font-medium rounded-md border transition-colors ${
                    cameraConfig.shadow
                      ? 'bg-white/[0.08] border-white/15 text-white'
                      : 'bg-transparent border-white/[0.08] text-slate-400'
                  }`}
                >
                  Sombra
                </button>
              </div>
            </section>

            {/* Quick Position Presets */}
            <section className="pt-5 border-t border-white/[0.08] space-y-2.5">
              <span className="text-xs font-semibold text-slate-200 block">
                Posición rápida
              </span>
              <div className="grid grid-cols-5 gap-1.5">
                {(
                  [
                    { id: 'tl', label: '↖' },
                    { id: 'tr', label: '↗' },
                    { id: 'center', label: 'Centro' },
                    { id: 'bl', label: '↙' },
                    { id: 'br', label: '↘' },
                  ] as const
                ).map((pos) => (
                  <button
                    key={pos.id}
                    type="button"
                    onClick={() => snapCamera(pos.id)}
                    className="py-1.5 text-xs font-medium rounded-md bg-white/[0.05] hover:bg-white/[0.1] text-slate-200 border border-white/[0.08] transition-colors whitespace-nowrap"
                  >
                    {pos.label}
                  </button>
                ))}
              </div>
            </section>
          </>
        )}

        {activeTab === 'subtitles' && (
          <div className="space-y-5">
            <section className="space-y-3">
              <div className="flex items-center justify-between">
                <h3 className="text-xs font-semibold text-slate-200">
                  Dictado y transcripción automática
                </h3>
                <button
                  type="button"
                  onClick={() =>
                    onChangeSubtitleStyle((prev) => ({ ...prev, enabled: !prev.enabled }))
                  }
                  className={`px-2.5 py-1 text-xs font-medium rounded-md transition-colors ${
                    subtitleStyle.enabled
                      ? 'bg-emerald-500/15 text-emerald-300'
                      : 'bg-white/[0.06] text-slate-400'
                  }`}
                >
                  {subtitleStyle.enabled ? 'Activados' : 'Desactivados'}
                </button>
              </div>

              <p className="text-[11px] text-slate-400 leading-relaxed">
                Los subtítulos se transcriben directo en tu navegador sin claves ni APIs externas, y puedes editarlos después antes de incrustarlos al exportar.
              </p>

              {/* Engine Selection */}
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => onChangeSubtitleEngine('webspeech')}
                  className={`text-left p-2.5 rounded-lg border transition-colors ${
                    subtitleEngine === 'webspeech'
                      ? 'bg-blue-600/15 border-blue-500/50 text-white'
                      : 'bg-white/[0.03] border-white/[0.08] text-slate-300 hover:bg-white/[0.06]'
                  }`}
                >
                  <div className="flex items-center gap-1.5 text-xs font-semibold">
                    <Mic className="w-3.5 h-3.5 text-blue-400 shrink-0" />
                    <span>Dictado Chrome</span>
                  </div>
                  <p className="text-[10px] text-slate-400 mt-1">
                    En tiempo real durante la grabación.
                  </p>
                </button>

                <button
                  type="button"
                  onClick={() => onChangeSubtitleEngine('whisper-local')}
                  className={`text-left p-2.5 rounded-lg border transition-colors ${
                    subtitleEngine === 'whisper-local'
                      ? 'bg-blue-600/15 border-blue-500/50 text-white'
                      : 'bg-white/[0.03] border-white/[0.08] text-slate-300 hover:bg-white/[0.06]'
                  }`}
                >
                  <div className="flex items-center gap-1.5 text-xs font-semibold">
                    <Cpu className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                    <span>Whisper local</span>
                  </div>
                  <p className="text-[10px] text-slate-400 mt-1">
                    IA local en el navegador al detener.
                  </p>
                </button>
              </div>

              {subtitleEngine === 'webspeech' && !webSpeechAvailable && (
                <div className="p-2.5 rounded-lg bg-amber-950/35 border border-amber-500/30 space-y-1.5">
                  <p className="text-[11px] text-amber-200/90 leading-relaxed">
                    Este navegador no expone dictado en vivo (Web Speech API). Cambia a «Whisper local» para transcribir directamente en tu navegador.
                  </p>
                  <button
                    type="button"
                    onClick={() => onChangeSubtitleEngine('whisper-local')}
                    className="px-2.5 py-1 text-[11px] font-semibold text-white bg-blue-600 hover:bg-blue-500 rounded-md transition-colors"
                  >
                    Cambiar a Whisper local
                  </button>
                </div>
              )}

              {subtitleEngine === 'whisper-local' && (
                <p className="text-[11px] text-slate-400 bg-white/[0.03] border border-white/[0.08] rounded-lg p-2.5 leading-relaxed">
                  Al detener la grabación, Whisper se descarga una sola vez en caché (~40 MB, sin API keys) y genera los subtítulos localmente usando WebGPU/WebAssembly.
                </p>
              )}

              {/* Language */}
              <div className="space-y-1.5">
                <label className="text-[11px] text-slate-400 block">Idioma hablado</label>
                <select
                  aria-label="Idioma de transcripción"
                  value={subtitleLanguage}
                  onChange={(e) => onChangeSubtitleLanguage(e.target.value)}
                  className="w-full px-3 py-2 text-xs text-slate-200 bg-[#0B0D11] border border-white/[0.1] rounded-lg focus:outline-none focus:border-blue-500"
                >
                  {SUBTITLE_LANGUAGES.map((lang) => (
                    <option key={lang.code} value={lang.code}>
                      {lang.label}
                    </option>
                  ))}
                </select>
              </div>
            </section>

            {/* Full Pre-recording Visual & Animation Styling */}
            <section className="pt-4 border-t border-white/[0.08] space-y-3">
              <div className="flex items-center justify-between">
                <h3 className="text-xs font-semibold text-slate-200">
                  Diseño y efectos de subtítulo
                </h3>
                <span className="text-[10px] text-slate-500">Arrastrable en el lienzo</span>
              </div>

              <SubtitleStyleControls
                style={subtitleStyle}
                onChangeStyle={onChangeSubtitleStyle}
              />
            </section>
          </div>
        )}

        {activeTab === 'export' && (
          <>
            {!selectedClip ? (
              <div className="py-12 text-center space-y-2">
                <Camera className="w-8 h-8 text-slate-600 mx-auto" />
                <p className="text-sm font-medium text-slate-300">
                  Aún no hay grabaciones
                </p>
                <p className="text-xs text-slate-500 max-w-xs mx-auto leading-relaxed">
                  Cuando detengas una grabación, aparecerá aquí lista para previsualizar, editar subtítulos y exportar.
                </p>
              </div>
            ) : (
              <div className="space-y-5">
                {clips.length > 1 && (
                  <div className="space-y-1.5">
                    <span className="text-xs text-slate-400">Grabación seleccionada</span>
                    <select
                      value={selectedClip.id}
                      onChange={(e) => onSelectClipId(e.target.value)}
                      className="w-full px-3 py-2 text-xs text-slate-200 bg-[#0B0D11] border border-white/[0.1] rounded-lg focus:outline-none focus:border-blue-500"
                    >
                      {clips.map((c) => (
                        <option key={c.id} value={c.id}>
                          {c.name} ({formatTimecode(c.durationMs)})
                        </option>
                      ))}
                    </select>
                  </div>
                )}

                {/* Video Preview with live non-destructive Subtitle Overlay */}
                <div className="space-y-2">
                  <div className="relative rounded-lg overflow-hidden bg-black border border-white/[0.08] aspect-video">
                    <video
                      ref={previewVideoRef}
                      key={selectedClip.id}
                      src={selectedClip.url}
                      controls
                      playsInline
                      className="w-full h-full object-contain"
                    />
                    <canvas
                      ref={previewCanvasRef}
                      className="pointer-events-none absolute inset-0 w-full h-full object-contain"
                    />
                  </div>
                  <div className="flex items-center gap-2 text-xs text-slate-400 font-mono tabular-nums">
                    <span>
                      {selectedClip.width}×{selectedClip.height}
                    </span>
                    <span aria-hidden="true">·</span>
                    <span>{formatTimecode(selectedClip.durationMs)}</span>
                    <span aria-hidden="true">·</span>
                    <span>{formatBytes(selectedClip.blob.size)}</span>
                  </div>
                </div>

                {/* Subtitle Editing & Burn-in Controls */}
                <div className="p-3 rounded-lg bg-[#0B0D11] border border-white/[0.08] space-y-2.5">
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <Captions className="w-4 h-4 text-blue-400 shrink-0" />
                      <div>
                        <span className="text-xs font-semibold text-slate-200 block">
                          Subtítulos ({selectedClip.subtitles.length})
                        </span>
                        <span className="text-[10px] text-slate-400 block">
                          No destructivos hasta exportar
                        </span>
                      </div>
                    </div>

                    <button
                      type="button"
                      onClick={() => onOpenSubtitleEditor(selectedClip.id)}
                      className="px-2.5 py-1.5 text-xs font-semibold text-white bg-white/[0.08] hover:bg-white/[0.15] rounded-md transition-colors whitespace-nowrap"
                    >
                      {selectedClip.subtitles.length > 0
                        ? 'Editar subtítulos'
                        : 'Crear / Transcribir'}
                    </button>
                  </div>

                  {selectedClip.subtitles.length > 0 && (
                    <label className="flex items-center justify-between gap-2 pt-2 border-t border-white/[0.06] cursor-pointer">
                      <span className="text-[11px] text-slate-300">
                        Incrustar subtítulos al exportar video
                      </span>
                      <input
                        type="checkbox"
                        checked={
                          selectedClip.burnSubtitlesOnExport &&
                          selectedClip.subtitleStyle.enabled
                        }
                        onChange={(e) =>
                          onToggleBurnSubtitlesOnExport(selectedClip.id, e.target.checked)
                        }
                        className="accent-blue-500 w-3.5 h-3.5"
                      />
                    </label>
                  )}
                </div>

                {/* File Name */}
                <div className="space-y-1.5">
                  <label className="text-xs text-slate-300 block">Nombre del archivo</label>
                  <input
                    type="text"
                    value={selectedClip.name}
                    onChange={(e) => onRenameClip(selectedClip.id, e.target.value)}
                    className="w-full px-3 py-2 text-xs text-white bg-[#0B0D11] border border-white/[0.1] rounded-lg focus:outline-none focus:border-blue-500"
                  />
                </div>

                {/* Format Selection */}
                {(() => {
                  const nativeExt = getNativeExtensionFromMime(selectedClip.mimeType);
                  const isStaticHost =
                    typeof window !== 'undefined' &&
                    window.location.hostname.endsWith('.github.io');
                  const willBurnSubtitles =
                    selectedClip.burnSubtitlesOnExport &&
                    selectedClip.subtitles.length > 0 &&
                    selectedClip.subtitleStyle.enabled;
                  const estimatedWait =
                    exportFormat !== 'native' || willBurnSubtitles
                      ? estimateConversionTimeText(
                          selectedClip,
                          exportFormat,
                          exportQuality,
                          isStaticHost,
                          willBurnSubtitles
                        )
                      : null;

                  return (
                    <>
                      <div className="space-y-2.5 pt-3 border-t border-white/[0.08]">
                        <span className="text-xs font-semibold text-slate-200 block">
                          Formato de descarga
                        </span>

                        {/* Default: Native recorded format (0s wait) */}
                        <button
                          type="button"
                          onClick={() => onChangeExportFormat('native')}
                          className={`w-full text-left p-3 rounded-lg border transition-colors ${
                            exportFormat === 'native'
                              ? 'bg-emerald-500/12 border-emerald-500/50 text-white'
                              : 'bg-white/[0.03] border-white/[0.08] text-slate-300 hover:bg-white/[0.06]'
                          }`}
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span className="inline-flex items-center gap-1.5 text-xs font-semibold">
                              <CheckCircle2
                                className={`w-3.5 h-3.5 shrink-0 ${
                                  exportFormat === 'native'
                                    ? 'text-emerald-400'
                                    : 'text-slate-400'
                                }`}
                              />
                              <span>Original grabado (.{nativeExt})</span>
                            </span>
                            <span className="text-[11px] font-mono text-emerald-300">
                              {willBurnSubtitles ? 'Con incrustación' : 'Instantáneo'}
                            </span>
                          </div>
                          <p className="text-[11px] text-slate-400 mt-1">
                            {willBurnSubtitles
                              ? 'Conserva el formato nativo del navegador e incrusta tus subtítulos con efectos al exportar.'
                              : 'Entrega el archivo exacto con el que grabó tu navegador, sin recodificación ni esperas.'}
                          </p>
                        </button>

                        {/* Optional format conversion */}
                        <div className="pt-1 space-y-2">
                          <span className="text-[11px] text-slate-400 block">
                            O convertir a otro formato (requiere procesamiento):
                          </span>
                          <div className="grid grid-cols-2 gap-2">
                            {EXPORT_FORMATS.map((fmt) => {
                              const active = exportFormat === fmt.id;
                              return (
                                <button
                                  key={fmt.id}
                                  type="button"
                                  onClick={() => onChangeExportFormat(fmt.id)}
                                  className={`text-left p-2.5 rounded-lg border transition-colors ${
                                    active
                                      ? 'bg-blue-600/15 border-blue-500/50 text-white'
                                      : 'bg-white/[0.03] border-white/[0.08] text-slate-300 hover:bg-white/[0.06]'
                                  }`}
                                >
                                  <div className="flex items-center justify-between">
                                    <span className="text-xs font-semibold">{fmt.label}</span>
                                    <span className="text-[10px] font-mono text-slate-400">
                                      {fmt.codecLabel}
                                    </span>
                                  </div>
                                </button>
                              );
                            })}
                          </div>
                        </div>

                        {exportFormat !== 'native' && (
                          <p className="text-[11px] text-slate-400 leading-relaxed">
                            {EXPORT_FORMATS.find((f) => f.id === exportFormat)?.description}
                          </p>
                        )}
                      </div>

                      {/* Quality selector (when converting to another format) */}
                      {exportFormat !== 'native' && (
                        <div className="space-y-1.5">
                          <span className="text-xs text-slate-300 block">Calidad de conversión</span>
                          <div className="grid grid-cols-3 gap-1 p-1 bg-[#0B0D11] rounded-lg">
                            {(
                              [
                                { id: 'high', label: 'Alta' },
                                { id: 'medium', label: 'Media' },
                                { id: 'compact', label: 'Compacta' },
                              ] as const
                            ).map((q) => (
                              <button
                                key={q.id}
                                type="button"
                                onClick={() => onChangeExportQuality(q.id)}
                                className={`py-1.5 text-xs font-medium rounded-md transition-colors ${
                                  exportQuality === q.id
                                    ? 'bg-[#1D222D] text-white'
                                    : 'text-slate-400 hover:text-slate-200'
                                }`}
                              >
                                {q.label}
                              </button>
                            ))}
                          </div>
                        </div>
                      )}

                      {/* Conversion / Subtitle Burn Time Warning */}
                      {estimatedWait && (
                        <div className="p-3 rounded-lg bg-amber-950/35 border border-amber-500/30 space-y-1">
                          <div className="flex items-center gap-2 text-xs font-semibold text-amber-200">
                            <Clock className="w-3.5 h-3.5 text-amber-400 shrink-0" />
                            <span>Tiempo estimado: {estimatedWait}</span>
                          </div>
                          <p className="text-[11px] text-amber-100/80 leading-relaxed">
                            {willBurnSubtitles && exportFormat === 'native'
                              ? 'Incrustar subtítulos re-renderiza los fotogramas con aceleración por hardware (hasta 4× más rápido que la duración real). Si prefieres descarga instantánea sin incrustar, desmarca «Incrustar subtítulos al exportar video».'
                              : willBurnSubtitles
                                ? `Se incrustarán los subtítulos (modo acelerado) y luego se recodificará a ${exportFormat.toUpperCase()}${isStaticHost ? ' (motor local en navegador).' : '.'}`
                                : `Convertir a ${exportFormat.toUpperCase()} requiere recodificar fotograma por fotograma según la duración y resolución del video${isStaticHost ? ' (procesamiento local en navegador; la primera vez descarga el motor ~31 MB).' : '.'}`}
                          </p>
                        </div>
                      )}

                      {exportError && (
                        <p className="text-xs text-rose-400 leading-relaxed">{exportError}</p>
                      )}

                      <button
                        type="button"
                        disabled={isExporting}
                        onClick={() => onExportClip(selectedClip)}
                        className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 text-xs font-semibold text-white bg-blue-600 hover:bg-blue-500 disabled:bg-slate-800 disabled:text-slate-400 rounded-lg transition-colors whitespace-nowrap"
                      >
                        {isExporting ? (
                          <>
                            <Loader2 className="w-4 h-4 animate-spin" />
                            <span>{exportStatusText || 'Procesando video...'}</span>
                          </>
                        ) : exportFormat === 'native' ? (
                          <>
                            <Download className="w-4 h-4" />
                            <span>
                              {willBurnSubtitles
                                ? `Incrustar y descargar (.${nativeExt})`
                                : `Descargar original (.${nativeExt})`}
                            </span>
                          </>
                        ) : (
                          <>
                            <Download className="w-4 h-4" />
                            <span>
                              {willBurnSubtitles
                                ? `Incrustar, convertir y descargar (.${exportFormat})`
                                : `Convertir y descargar (.${exportFormat})`}
                            </span>
                          </>
                        )}
                      </button>
                    </>
                  );
                })()}
              </div>
            )}
          </>
        )}
      </div>
    </aside>
  );
};
