import React from 'react';
import {
  Camera,
  CameraOff,
  Circle,
  Mic,
  MicOff,
  Pause,
  Play,
  Square,
  Timer,
  Volume2,
  VolumeX,
} from 'lucide-react';
import type { RecordingState } from '../types/studio';
import { formatTimecode } from '../utils/formatters';

interface TransportDockProps {
  recordingState: RecordingState;
  elapsedMs: number;
  countdownSeconds: number;
  useCountdown: boolean;
  onToggleCountdown: () => void;
  canStartRecording: boolean;
  onStartRecording: () => void;
  onPauseRecording: () => void;
  onResumeRecording: () => void;
  onStopRecording: () => void;
  micEnabled: boolean;
  onToggleMic: () => void;
  sysAudioEnabled: boolean;
  hasSystemAudioTrack: boolean;
  onToggleSysAudio: () => void;
  cameraVisible: boolean;
  onToggleCameraVisible: () => void;
  outputWidth: number;
  outputHeight: number;
  fps: number;
}

export const TransportDock: React.FC<TransportDockProps> = ({
  recordingState,
  elapsedMs,
  countdownSeconds,
  useCountdown,
  onToggleCountdown,
  canStartRecording,
  onStartRecording,
  onPauseRecording,
  onResumeRecording,
  onStopRecording,
  micEnabled,
  onToggleMic,
  sysAudioEnabled,
  hasSystemAudioTrack,
  onToggleSysAudio,
  cameraVisible,
  onToggleCameraVisible,
  outputWidth,
  outputHeight,
  fps,
}) => {
  const isRecording = recordingState === 'recording';
  const isPaused = recordingState === 'paused';
  const isCountdown = recordingState === 'countdown';
  const isActive = isRecording || isPaused;

  return (
    <div className="flex flex-wrap items-center justify-between gap-4 px-5 py-3 bg-[#12151C] border border-white/[0.08] rounded-xl">
      {/* Left: Timecode & explicit state */}
      <div className="flex items-center gap-4">
        <div className="flex items-center gap-2.5">
          {isRecording && (
            <Circle className="w-3.5 h-3.5 text-rose-500 fill-rose-500 shrink-0" />
          )}
          {isPaused && (
            <Pause className="w-3.5 h-3.5 text-amber-400 fill-amber-400 shrink-0" />
          )}
          {isCountdown && (
            <Timer className="w-3.5 h-3.5 text-blue-400 shrink-0" />
          )}
          {recordingState === 'idle' && (
            <Circle className="w-3.5 h-3.5 text-slate-500 shrink-0" />
          )}
          <span className="font-mono text-lg font-semibold tracking-tight tabular-nums text-white">
            {formatTimecode(elapsedMs)}
          </span>
        </div>

        <span className="text-xs text-slate-400 whitespace-nowrap">
          {isRecording
            ? 'Grabando'
            : isPaused
              ? 'En pausa'
              : isCountdown
                ? `Iniciando en ${countdownSeconds}s`
                : 'Listo para grabar'}
        </span>

        <span className="hidden sm:inline text-xs text-slate-500 font-mono tabular-nums whitespace-nowrap">
          {outputWidth}×{outputHeight} · {fps} fps
        </span>
      </div>

      {/* Center: Primary Transport Actions */}
      <div className="flex items-center gap-2.5">
        {recordingState === 'idle' && (
          <>
            <button
              type="button"
              onClick={onToggleCountdown}
              title="Activar o desactivar cuenta regresiva de 3 segundos"
              className={`inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium rounded-lg border transition-colors whitespace-nowrap shrink-0 ${
                useCountdown
                  ? 'bg-white/[0.08] border-white/15 text-slate-100'
                  : 'bg-transparent border-white/[0.08] text-slate-400 hover:text-slate-200'
              }`}
            >
              <Timer className="w-3.5 h-3.5 shrink-0" />
              <span>3s</span>
            </button>

            <button
              type="button"
              disabled={!canStartRecording}
              onClick={onStartRecording}
              className="inline-flex items-center gap-2 px-5 py-2 text-xs font-semibold text-white bg-rose-600 hover:bg-rose-500 disabled:bg-slate-800 disabled:text-slate-500 disabled:cursor-not-allowed rounded-lg transition-colors whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-rose-400"
            >
              <Circle className="w-3.5 h-3.5 fill-current shrink-0" />
              <span>Iniciar grabación</span>
            </button>
          </>
        )}

        {isCountdown && (
          <button
            type="button"
            onClick={onStopRecording}
            className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold text-slate-100 bg-slate-800 hover:bg-slate-700 rounded-lg transition-colors whitespace-nowrap shrink-0"
          >
            <Square className="w-3.5 h-3.5 fill-current shrink-0" />
            <span>Cancelar</span>
          </button>
        )}

        {isActive && (
          <>
            {isRecording ? (
              <button
                type="button"
                onClick={onPauseRecording}
                className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold text-amber-100 bg-amber-600/90 hover:bg-amber-500 rounded-lg transition-colors whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-400"
              >
                <Pause className="w-3.5 h-3.5 fill-current shrink-0" />
                <span>Pausar</span>
              </button>
            ) : (
              <button
                type="button"
                onClick={onResumeRecording}
                className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold text-white bg-blue-600 hover:bg-blue-500 rounded-lg transition-colors whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-400"
              >
                <Play className="w-3.5 h-3.5 fill-current shrink-0" />
                <span>Reanudar</span>
              </button>
            )}

            <button
              type="button"
              onClick={onStopRecording}
              className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold text-white bg-rose-600 hover:bg-rose-500 rounded-lg transition-colors whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-rose-400"
            >
              <Square className="w-3.5 h-3.5 fill-current shrink-0" />
              <span>Detener</span>
            </button>
          </>
        )}
      </div>

      {/* Right: Quick Live Toggles */}
      <div className="flex items-center gap-2">
        <button
          type="button"
          onClick={onToggleMic}
          title={micEnabled ? 'Silenciar micrófono (M)' : 'Activar micrófono (M)'}
          className={`inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium rounded-lg border transition-colors whitespace-nowrap shrink-0 ${
            micEnabled
              ? 'bg-white/[0.06] border-white/15 text-slate-100 hover:bg-white/[0.1]'
              : 'bg-rose-500/10 border-rose-500/30 text-rose-300 hover:bg-rose-500/20'
          }`}
        >
          {micEnabled ? <Mic className="w-3.5 h-3.5 shrink-0" /> : <MicOff className="w-3.5 h-3.5 shrink-0" />}
          <span>Mic</span>
        </button>

        <button
          type="button"
          onClick={onToggleSysAudio}
          disabled={!hasSystemAudioTrack}
          title={
            hasSystemAudioTrack
              ? sysAudioEnabled
                ? 'Silenciar audio del equipo'
                : 'Activar audio del equipo'
              : 'Sin pista de audio del equipo compartida'
          }
          className={`inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium rounded-lg border transition-colors whitespace-nowrap shrink-0 disabled:opacity-45 disabled:cursor-not-allowed ${
            sysAudioEnabled && hasSystemAudioTrack
              ? 'bg-white/[0.06] border-white/15 text-slate-100 hover:bg-white/[0.1]'
              : 'bg-transparent border-white/[0.08] text-slate-400 hover:text-slate-200'
          }`}
        >
          {sysAudioEnabled && hasSystemAudioTrack ? (
            <Volume2 className="w-3.5 h-3.5 shrink-0" />
          ) : (
            <VolumeX className="w-3.5 h-3.5 shrink-0" />
          )}
          <span>Sistema</span>
        </button>

        <button
          type="button"
          onClick={onToggleCameraVisible}
          title={cameraVisible ? 'Ocultar cámara en escena (C)' : 'Mostrar cámara en escena (C)'}
          className={`inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium rounded-lg border transition-colors whitespace-nowrap shrink-0 ${
            cameraVisible
              ? 'bg-white/[0.06] border-white/15 text-slate-100 hover:bg-white/[0.1]'
              : 'bg-transparent border-white/[0.08] text-slate-400 hover:text-slate-200'
          }`}
        >
          {cameraVisible ? (
            <Camera className="w-3.5 h-3.5 shrink-0" />
          ) : (
            <CameraOff className="w-3.5 h-3.5 shrink-0" />
          )}
          <span>Cámara</span>
        </button>
      </div>
    </div>
  );
};
