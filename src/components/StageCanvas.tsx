import React, { useEffect, useRef, useState } from 'react';
import {
  AppWindow,
  Camera,
  Check,
  Crop,
  ExternalLink,
  FolderOpen,
  Monitor,
  PlaySquare,
  RotateCcw,
} from 'lucide-react';
import type {
  CameraConfig,
  CaptureMode,
  CropRect,
  RecordingState,
  SubtitleCue,
  SubtitleStyle,
} from '../types/studio';
import {
  buildSvgMaskPath,
  getAspectNumeric,
  getCameraBoxDimensions,
} from '../utils/maskGeometry';
import { drawSubtitleOnCanvas } from '../utils/subtitleRenderer';

interface StageCanvasProps {
  canvasRef: React.RefObject<HTMLCanvasElement | null>;
  outputWidth: number;
  outputHeight: number;
  sourceWidth: number;
  sourceHeight: number;
  captureMode: CaptureMode;
  hasScreenStream: boolean;
  screenBlockedByIframe: boolean;
  hasCameraStream: boolean;
  cameraConfig: CameraConfig;
  onChangeCameraConfig: (updater: (prev: CameraConfig) => CameraConfig) => void;
  cropRect: CropRect;
  onChangeCropRect: (next: CropRect) => void;
  isEditingCrop: boolean;
  onConfirmCrop: () => void;
  onCancelCrop: () => void;
  onStartCaptureMode: (mode: CaptureMode) => void;
  onEnableDemoScreen: () => void;
  onLoadMediaFile: (file: File) => void;
  onEnableCamera: () => void;
  recordingState: RecordingState;
  countdownSeconds: number;
  subtitleStyle: SubtitleStyle;
  onChangeSubtitleStyle: (updater: (prev: SubtitleStyle) => SubtitleStyle) => void;
  liveCues: SubtitleCue[];
  interimSubtitleText: string;
  elapsedMs: number;
  showSubtitlePreview: boolean;
}

type DragTarget =
  | { kind: 'cam-move'; startClientX: number; startClientY: number; startX: number; startY: number }
  | {
      kind: 'cam-resize';
      corner: 'nw' | 'ne' | 'sw' | 'se';
      startClientX: number;
      startClientY: number;
      startBox: { x: number; y: number; width: number; height: number };
    }
  | {
      kind: 'crop-move';
      startClientX: number;
      startClientY: number;
      startCrop: CropRect;
    }
  | {
      kind: 'crop-resize';
      handle: 'nw' | 'n' | 'ne' | 'e' | 'se' | 's' | 'sw' | 'w';
      startClientX: number;
      startClientY: number;
      startCrop: CropRect;
    }
  | {
      kind: 'sub-move';
      startClientX: number;
      startClientY: number;
      startX: number;
      startY: number;
    };

export const StageCanvas: React.FC<StageCanvasProps> = ({
  canvasRef,
  outputWidth,
  outputHeight,
  sourceWidth,
  sourceHeight,
  captureMode,
  hasScreenStream,
  screenBlockedByIframe,
  hasCameraStream,
  cameraConfig,
  onChangeCameraConfig,
  cropRect,
  onChangeCropRect,
  isEditingCrop,
  onConfirmCrop,
  onCancelCrop,
  onStartCaptureMode,
  onEnableDemoScreen,
  onLoadMediaFile,
  onEnableCamera,
  recordingState,
  countdownSeconds,
  subtitleStyle,
  onChangeSubtitleStyle,
  liveCues,
  interimSubtitleText,
  elapsedMs,
  showSubtitlePreview,
}) => {
  const svgRef = useRef<SVGSVGElement | null>(null);
  const subtitleCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [dragTarget, setDragTarget] = useState<DragTarget | null>(null);
  const [hoverCam, setHoverCam] = useState(false);
  const [subtitleBox, setSubtitleBox] = useState<{
    x: number;
    y: number;
    width: number;
    height: number;
  } | null>(null);

  const stageW = isEditingCrop ? sourceWidth : outputWidth;
  const stageH = isEditingCrop ? sourceHeight : outputHeight;

  // Render non-destructive subtitle preview overlay (live dictation during recording OR sample preview on Subtítulos tab)
  useEffect(() => {
    const subCanvas = subtitleCanvasRef.current;
    if (!subCanvas) return;
    if (subCanvas.width !== stageW) subCanvas.width = stageW;
    if (subCanvas.height !== stageH) subCanvas.height = stageH;

    const ctx = subCanvas.getContext('2d');
    if (!ctx) return;

    ctx.clearRect(0, 0, stageW, stageH);

    if (isEditingCrop || !subtitleStyle.enabled) {
      setSubtitleBox(null);
      return;
    }

    const isActivelyRecording =
      recordingState === 'recording' || recordingState === 'paused';

    let textOverride: string | null = null;
    if (isActivelyRecording) {
      if (interimSubtitleText.trim()) {
        textOverride = interimSubtitleText;
      }
    } else if (showSubtitlePreview) {
      textOverride = 'Así se verán tus subtítulos en el video';
    }

    const isRollingLive = Boolean(isActivelyRecording && interimSubtitleText.trim());

    const { box } = drawSubtitleOnCanvas(
      ctx,
      stageW,
      stageH,
      isActivelyRecording ? liveCues : [],
      elapsedMs,
      subtitleStyle,
      textOverride,
      isRollingLive
    );

    setSubtitleBox(box ?? null);
  }, [
    stageW,
    stageH,
    isEditingCrop,
    subtitleStyle,
    recordingState,
    liveCues,
    interimSubtitleText,
    elapsedMs,
    showSubtitlePreview,
  ]);

  const camBox = getCameraBoxDimensions(stageW, stageH, cameraConfig);
  const camMaskSvg = buildSvgMaskPath(camBox.width, camBox.height, cameraConfig);

  const cropX = cropRect.x * stageW;
  const cropY = cropRect.y * stageH;
  const cropW = cropRect.width * stageW;
  const cropH = cropRect.height * stageH;

  const clientDeltaToNormalized = (dxClient: number, dyClient: number) => {
    const svg = svgRef.current;
    if (!svg) return { dx: 0, dy: 0 };
    const rect = svg.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return { dx: 0, dy: 0 };
    return {
      dx: dxClient / rect.width,
      dy: dyClient / rect.height,
    };
  };

  const handlePointerMove = (e: React.PointerEvent<SVGSVGElement>) => {
    if (!dragTarget) return;
    const { dx, dy } = clientDeltaToNormalized(
      e.clientX - dragTarget.startClientX,
      e.clientY - dragTarget.startClientY
    );

    if (dragTarget.kind === 'cam-move') {
      const boxWFrac = camBox.width / stageW;
      const boxHFrac = camBox.height / stageH;
      const nextX = Math.min(Math.max(0, dragTarget.startX + dx), Math.max(0, 1 - boxWFrac));
      const nextY = Math.min(Math.max(0, dragTarget.startY + dy), Math.max(0, 1 - boxHFrac));
      onChangeCameraConfig((prev) => ({ ...prev, x: nextX, y: nextY }));
      return;
    }

    if (dragTarget.kind === 'cam-resize') {
      const dxPx = dx * stageW;
      const dyPx = dy * stageH;
      const sb = dragTarget.startBox;
      const aspect = getAspectNumeric(cameraConfig.aspectRatio, cameraConfig.maskType);

      let newW = sb.width;
      if (dragTarget.corner === 'se' || dragTarget.corner === 'ne') {
        newW = sb.width + dxPx;
      } else {
        newW = sb.width - dxPx;
      }
      // Allow vertical drag influence too
      const altW =
        dragTarget.corner === 'se' || dragTarget.corner === 'sw'
          ? sb.width + dyPx * aspect
          : sb.width - dyPx * aspect;
      if (Math.abs(dyPx) > Math.abs(dxPx)) {
        newW = altW;
      }

      const minW = stageW * 0.08;
      const maxW = Math.min(stageW * 0.65, stageH * aspect * 0.9);
      newW = Math.min(Math.max(minW, newW), maxW);
      const newH = newW / aspect;

      let newX = sb.x;
      let newY = sb.y;
      if (dragTarget.corner === 'nw' || dragTarget.corner === 'sw') {
        newX = sb.x + (sb.width - newW);
      }
      if (dragTarget.corner === 'nw' || dragTarget.corner === 'ne') {
        newY = sb.y + (sb.height - newH);
      }

      newX = Math.min(Math.max(0, newX), Math.max(0, stageW - newW));
      newY = Math.min(Math.max(0, newY), Math.max(0, stageH - newH));

      onChangeCameraConfig((prev) => ({
        ...prev,
        widthRatio: newW / stageW,
        x: newX / stageW,
        y: newY / stageH,
      }));
      return;
    }

    if (dragTarget.kind === 'crop-move') {
      const sc = dragTarget.startCrop;
      const nextX = Math.min(Math.max(0, sc.x + dx), 1 - sc.width);
      const nextY = Math.min(Math.max(0, sc.y + dy), 1 - sc.height);
      onChangeCropRect({ ...sc, x: nextX, y: nextY });
      return;
    }

    if (dragTarget.kind === 'sub-move') {
      const nextX = Math.min(Math.max(0.08, dragTarget.startX + dx), 0.92);
      const nextY = Math.min(Math.max(0.08, dragTarget.startY + dy), 0.94);
      onChangeSubtitleStyle((prev) => ({
        ...prev,
        positionPreset: 'custom',
        x: nextX,
        y: nextY,
      }));
      return;
    }

    if (dragTarget.kind === 'crop-resize') {
      const sc = dragTarget.startCrop;
      const minSize = 0.08;
      let left = sc.x;
      let top = sc.y;
      let right = sc.x + sc.width;
      let bottom = sc.y + sc.height;

      const h = dragTarget.handle;
      if (h.includes('w')) {
        left = Math.min(Math.max(0, sc.x + dx), right - minSize);
      }
      if (h.includes('e')) {
        right = Math.max(Math.min(1, sc.x + sc.width + dx), left + minSize);
      }
      if (h.includes('n')) {
        top = Math.min(Math.max(0, sc.y + dy), bottom - minSize);
      }
      if (h.includes('s')) {
        bottom = Math.max(Math.min(1, sc.y + sc.height + dy), top + minSize);
      }

      onChangeCropRect({
        x: left,
        y: top,
        width: right - left,
        height: bottom - top,
      });
    }
  };

  const handlePointerUp = (e: React.PointerEvent<SVGSVGElement>) => {
    if (dragTarget) {
      if (e.currentTarget.hasPointerCapture(e.pointerId)) {
        e.currentTarget.releasePointerCapture(e.pointerId);
      }
      setDragTarget(null);
    }
  };

  const startDrag = (e: React.PointerEvent, target: DragTarget) => {
    e.stopPropagation();
    svgRef.current?.setPointerCapture(e.pointerId);
    setDragTarget(target);
  };

  const showOnboarding =
    !hasScreenStream && captureMode !== 'camera-only' && !hasCameraStream;

  const cropPixelW = Math.max(2, Math.round(cropRect.width * sourceWidth));
  const cropPixelH = Math.max(2, Math.round(cropRect.height * sourceHeight));
  const handleRadius = Math.max(6, stageW * 0.0065);

  return (
    <div className="relative flex-1 min-h-0 flex items-center justify-center bg-[#07090C] border border-white/[0.08] rounded-xl overflow-hidden p-3">
      {/* Aspect-preserving stage frame */}
      <div
        className="relative max-w-full max-h-full shadow-2xl rounded-lg overflow-hidden bg-[#0E1117] border border-white/[0.06]"
        style={{
          aspectRatio: `${stageW} / ${stageH}`,
          width: stageW >= stageH ? '100%' : 'auto',
          height: stageW < stageH ? '100%' : 'auto',
        }}
      >
        <canvas
          ref={canvasRef}
          className="block w-full h-full object-contain"
        />

        {/* Live Subtitle Preview Canvas (non-destructive; never baked into raw recording) */}
        <canvas
          ref={subtitleCanvasRef}
          className="pointer-events-none absolute inset-0 w-full h-full object-contain"
        />

        {/* Interactive SVG Overlay Layer */}
        <svg
          ref={svgRef}
          viewBox={`0 0 ${stageW} ${stageH}`}
          onPointerMove={handlePointerMove}
          onPointerUp={handlePointerUp}
          onPointerCancel={handlePointerUp}
          className="absolute inset-0 w-full h-full touch-none select-none"
        >
          {/* Crop Selection UI */}
          {isEditingCrop && hasScreenStream && (
            <g>
              {/* Darkened outside scrim with hole */}
              <path
                fill="rgba(0,0,0,0.62)"
                fillRule="evenodd"
                d={`M 0 0 H ${stageW} V ${stageH} H 0 Z M ${cropX} ${cropY} H ${cropX + cropW} V ${cropY + cropH} H ${cropX} Z`}
              />

              {/* Rule of thirds subtle lines */}
              <line
                x1={cropX + cropW / 3}
                y1={cropY}
                x2={cropX + cropW / 3}
                y2={cropY + cropH}
                stroke="rgba(255,255,255,0.2)"
                strokeWidth={Math.max(1, stageW * 0.001)}
              />
              <line
                x1={cropX + (2 * cropW) / 3}
                y1={cropY}
                x2={cropX + (2 * cropW) / 3}
                y2={cropY + cropH}
                stroke="rgba(255,255,255,0.2)"
                strokeWidth={Math.max(1, stageW * 0.001)}
              />
              <line
                x1={cropX}
                y1={cropY + cropH / 3}
                x2={cropX + cropW}
                y2={cropY + cropH / 3}
                stroke="rgba(255,255,255,0.2)"
                strokeWidth={Math.max(1, stageW * 0.001)}
              />
              <line
                x1={cropX}
                y1={cropY + (2 * cropH) / 3}
                x2={cropX + cropW}
                y2={cropY + (2 * cropH) / 3}
                stroke="rgba(255,255,255,0.2)"
                strokeWidth={Math.max(1, stageW * 0.001)}
              />

              {/* Draggable crop body */}
              <rect
                x={cropX}
                y={cropY}
                width={cropW}
                height={cropH}
                fill="transparent"
                stroke="#3B82F6"
                strokeWidth={Math.max(2, stageW * 0.002)}
                className="cursor-move"
                onPointerDown={(e) =>
                  startDrag(e, {
                    kind: 'crop-move',
                    startClientX: e.clientX,
                    startClientY: e.clientY,
                    startCrop: cropRect,
                  })
                }
              />

              {/* 8 Crop Resize Handles */}
              {(
                [
                  { id: 'nw', cx: cropX, cy: cropY, cursor: 'cursor-nwse-resize' },
                  { id: 'n', cx: cropX + cropW / 2, cy: cropY, cursor: 'cursor-ns-resize' },
                  { id: 'ne', cx: cropX + cropW, cy: cropY, cursor: 'cursor-nesw-resize' },
                  { id: 'e', cx: cropX + cropW, cy: cropY + cropH / 2, cursor: 'cursor-ew-resize' },
                  { id: 'se', cx: cropX + cropW, cy: cropY + cropH, cursor: 'cursor-nwse-resize' },
                  { id: 's', cx: cropX + cropW / 2, cy: cropY + cropH, cursor: 'cursor-ns-resize' },
                  { id: 'sw', cx: cropX, cy: cropY + cropH, cursor: 'cursor-nesw-resize' },
                  { id: 'w', cx: cropX, cy: cropY + cropH / 2, cursor: 'cursor-ew-resize' },
                ] as const
              ).map((h) => (
                <circle
                  key={h.id}
                  cx={h.cx}
                  cy={h.cy}
                  r={handleRadius * 1.15}
                  fill="#ffffff"
                  stroke="#3B82F6"
                  strokeWidth={Math.max(2, stageW * 0.002)}
                  className={h.cursor}
                  onPointerDown={(e) =>
                    startDrag(e, {
                      kind: 'crop-resize',
                      handle: h.id,
                      startClientX: e.clientX,
                      startClientY: e.clientY,
                      startCrop: cropRect,
                    })
                  }
                />
              ))}
            </g>
          )}

          {/* Camera Overlay Interactive Drag & Resize */}
          {!isEditingCrop && cameraConfig.visible && hasCameraStream && (
            <g
              onPointerEnter={() => setHoverCam(true)}
              onPointerLeave={() => setHoverCam(false)}
            >
              {/* Mask-shaped drag surface */}
              <g transform={`translate(${camBox.x}, ${camBox.y})`}>
                <path
                  d={camMaskSvg}
                  fill="transparent"
                  className="cursor-grab active:cursor-grabbing"
                  onPointerDown={(e) =>
                    startDrag(e, {
                      kind: 'cam-move',
                      startClientX: e.clientX,
                      startClientY: e.clientY,
                      startX: camBox.x / stageW,
                      startY: camBox.y / stageH,
                    })
                  }
                />
              </g>

              {/* Bounding box & handles on hover or active drag */}
              {(hoverCam || dragTarget?.kind === 'cam-move' || dragTarget?.kind === 'cam-resize') && (
                <>
                  <rect
                    x={camBox.x}
                    y={camBox.y}
                    width={camBox.width}
                    height={camBox.height}
                    fill="none"
                    stroke="rgba(59, 130, 246, 0.85)"
                    strokeWidth={Math.max(1.5, stageW * 0.0015)}
                    strokeDasharray={`${Math.max(4, stageW * 0.004)} ${Math.max(3, stageW * 0.003)}`}
                    pointerEvents="none"
                  />

                  {(
                    [
                      { id: 'nw', cx: camBox.x, cy: camBox.y, cursor: 'cursor-nwse-resize' },
                      {
                        id: 'ne',
                        cx: camBox.x + camBox.width,
                        cy: camBox.y,
                        cursor: 'cursor-nesw-resize',
                      },
                      {
                        id: 'sw',
                        cx: camBox.x,
                        cy: camBox.y + camBox.height,
                        cursor: 'cursor-nesw-resize',
                      },
                      {
                        id: 'se',
                        cx: camBox.x + camBox.width,
                        cy: camBox.y + camBox.height,
                        cursor: 'cursor-nwse-resize',
                      },
                    ] as const
                  ).map((corner) => (
                    <circle
                      key={corner.id}
                      cx={corner.cx}
                      cy={corner.cy}
                      r={handleRadius}
                      fill="#ffffff"
                      stroke="#3B82F6"
                      strokeWidth={Math.max(2, stageW * 0.0018)}
                      className={corner.cursor}
                      onPointerDown={(e) =>
                        startDrag(e, {
                          kind: 'cam-resize',
                          corner: corner.id,
                          startClientX: e.clientX,
                          startClientY: e.clientY,
                          startBox: camBox,
                        })
                      }
                    />
                  ))}
                </>
              )}
            </g>
          )}
          {/* Draggable Subtitle Preview Handle */}
          {!isEditingCrop && subtitleBox && (
            <rect
              x={subtitleBox.x}
              y={subtitleBox.y}
              width={subtitleBox.width}
              height={subtitleBox.height}
              rx={8}
              fill="transparent"
              stroke={dragTarget?.kind === 'sub-move' ? '#3B82F6' : 'rgba(255,255,255,0.22)'}
              strokeWidth={Math.max(1.5, stageW * 0.0014)}
              strokeDasharray={`${Math.max(4, stageW * 0.004)} ${Math.max(3, stageW * 0.003)}`}
              className="cursor-grab active:cursor-grabbing"
              onPointerDown={(e) => {
                const startX =
                  subtitleStyle.positionPreset === 'custom'
                    ? subtitleStyle.x
                    : subtitleStyle.align === 'left'
                      ? 0.25
                      : subtitleStyle.align === 'right'
                        ? 0.75
                        : 0.5;
                const startY =
                  subtitleStyle.positionPreset === 'top'
                    ? 0.12
                    : subtitleStyle.positionPreset === 'center'
                      ? 0.5
                      : subtitleStyle.positionPreset === 'bottom'
                        ? 0.86
                        : subtitleStyle.y;
                startDrag(e, {
                  kind: 'sub-move',
                  startClientX: e.clientX,
                  startClientY: e.clientY,
                  startX,
                  startY,
                });
              }}
            />
          )}
        </svg>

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

        {/* Empty Stage Onboarding (when nothing shared yet) */}
        {showOnboarding && (
          <div className="absolute inset-0 flex flex-col items-center justify-center p-6 text-center bg-[#0D1016]/90">
            <div className="max-w-xl space-y-5">
              <div className="space-y-2">
                <h2 className="font-display text-xl font-semibold text-white">
                  Prepara tu escena de grabación
                </h2>
                <p className="text-sm text-slate-400">
                  Elige si deseas capturar toda la pantalla, una ventana específica o un área personalizada, y combina tu cámara con máscaras configurables.
                </p>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                <button
                  type="button"
                  onClick={() => onStartCaptureMode('monitor')}
                  className="flex flex-col items-center gap-2 p-3.5 rounded-xl bg-white/[0.04] hover:bg-white/[0.08] border border-white/[0.08] text-slate-200 transition-colors"
                >
                  <Monitor className="w-5 h-5 text-blue-400" />
                  <span className="text-xs font-medium whitespace-nowrap">Pantalla</span>
                </button>
                <button
                  type="button"
                  onClick={() => onStartCaptureMode('window')}
                  className="flex flex-col items-center gap-2 p-3.5 rounded-xl bg-white/[0.04] hover:bg-white/[0.08] border border-white/[0.08] text-slate-200 transition-colors"
                >
                  <AppWindow className="w-5 h-5 text-blue-400" />
                  <span className="text-xs font-medium whitespace-nowrap">Ventana</span>
                </button>
                <button
                  type="button"
                  onClick={() => onStartCaptureMode('custom-area')}
                  className="flex flex-col items-center gap-2 p-3.5 rounded-xl bg-white/[0.04] hover:bg-white/[0.08] border border-white/[0.08] text-slate-200 transition-colors"
                >
                  <Crop className="w-5 h-5 text-blue-400" />
                  <span className="text-xs font-medium whitespace-nowrap">Área libre</span>
                </button>
                <button
                  type="button"
                  onClick={onEnableCamera}
                  className="flex flex-col items-center gap-2 p-3.5 rounded-xl bg-white/[0.04] hover:bg-white/[0.08] border border-white/[0.08] text-slate-200 transition-colors"
                >
                  <Camera className="w-5 h-5 text-emerald-400" />
                  <span className="text-xs font-medium whitespace-nowrap">Activar cámara</span>
                </button>
              </div>

              {screenBlockedByIframe && (
                <div className="p-4 rounded-xl bg-amber-950/40 border border-amber-500/30 text-left space-y-3">
                  <p className="text-xs text-amber-100 leading-relaxed">
                    El contenedor de vista previa bloquea la captura de pantalla del navegador (<code className="font-mono">display-capture</code>). Para elegir cualquier pantalla o ventana real, abre la aplicación en una pestaña independiente, o prueba ahora mismo con una escena demo o archivo local:
                  </p>
                  <div className="flex flex-wrap items-center gap-2">
                    <a
                      href={typeof window !== 'undefined' ? window.location.href : '#'}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-white bg-blue-600 hover:bg-blue-500 rounded-lg transition-colors whitespace-nowrap"
                    >
                      <ExternalLink className="w-3.5 h-3.5" />
                      <span>Abrir en nueva pestaña</span>
                    </a>
                    <button
                      type="button"
                      onClick={onEnableDemoScreen}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-100 bg-white/[0.08] hover:bg-white/[0.14] rounded-lg transition-colors whitespace-nowrap"
                    >
                      <PlaySquare className="w-3.5 h-3.5" />
                      <span>Usar escena demo</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => fileInputRef.current?.click()}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-100 bg-white/[0.08] hover:bg-white/[0.14] rounded-lg transition-colors whitespace-nowrap"
                    >
                      <FolderOpen className="w-3.5 h-3.5" />
                      <span>Cargar video o imagen</span>
                    </button>
                  </div>
                </div>
              )}
            </div>
          </div>
        )}

        {/* Helpful bar when camera is active and screen hasn't been picked yet */}
        {!hasScreenStream && captureMode !== 'camera-only' && hasCameraStream && (
          <div className="absolute top-4 left-4 right-4 sm:right-auto max-w-2xl flex flex-col gap-2.5 p-3 rounded-xl bg-[#12151C]/92 border border-white/[0.12] backdrop-blur-sm">
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-xs text-slate-300 mr-1">
                Cámara activa · Elige fondo a grabar:
              </span>
              <button
                type="button"
                onClick={() => onStartCaptureMode('monitor')}
                className="inline-flex items-center gap-1.5 px-2.5 py-1 text-xs font-semibold text-white bg-blue-600 hover:bg-blue-500 rounded-md transition-colors whitespace-nowrap"
              >
                <Monitor className="w-3.5 h-3.5" />
                <span>Pantalla</span>
              </button>
              <button
                type="button"
                onClick={() => onStartCaptureMode('window')}
                className="inline-flex items-center gap-1.5 px-2.5 py-1 text-xs font-semibold text-white bg-blue-600 hover:bg-blue-500 rounded-md transition-colors whitespace-nowrap"
              >
                <AppWindow className="w-3.5 h-3.5" />
                <span>Ventana</span>
              </button>
              <button
                type="button"
                onClick={() => onStartCaptureMode('custom-area')}
                className="inline-flex items-center gap-1.5 px-2.5 py-1 text-xs font-semibold text-white bg-blue-600 hover:bg-blue-500 rounded-md transition-colors whitespace-nowrap"
              >
                <Crop className="w-3.5 h-3.5" />
                <span>Área libre</span>
              </button>
              <button
                type="button"
                onClick={onEnableDemoScreen}
                className="inline-flex items-center gap-1.5 px-2.5 py-1 text-xs font-medium text-slate-200 bg-white/[0.08] hover:bg-white/[0.14] rounded-md transition-colors whitespace-nowrap"
              >
                <PlaySquare className="w-3.5 h-3.5" />
                <span>Escena demo</span>
              </button>
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="inline-flex items-center gap-1.5 px-2.5 py-1 text-xs font-medium text-slate-200 bg-white/[0.08] hover:bg-white/[0.14] rounded-md transition-colors whitespace-nowrap"
              >
                <FolderOpen className="w-3.5 h-3.5" />
                <span>Archivo</span>
              </button>
            </div>

            {screenBlockedByIframe && (
              <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-white/[0.08] text-[11px] text-amber-200">
                <span>
                  El iframe actual restringe la captura de pantalla nativa; ábrelo en nueva pestaña o usa Escena demo / Archivo.
                </span>
                <a
                  href={typeof window !== 'undefined' ? window.location.href : '#'}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 px-2.5 py-1 font-semibold bg-amber-500/20 hover:bg-amber-500/30 text-amber-100 rounded transition-colors whitespace-nowrap"
                >
                  <ExternalLink className="w-3 h-3" />
                  <span>Nueva pestaña</span>
                </a>
              </div>
            )}
          </div>
        )}

        {/* Custom Area Crop Floating Toolbar */}
        {isEditingCrop && hasScreenStream && (
          <div className="absolute bottom-4 left-1/2 -translate-x-1/2 flex items-center gap-3 px-4 py-2.5 rounded-xl bg-[#12151C]/95 border border-white/15 shadow-2xl backdrop-blur-md">
            <span className="text-xs font-mono tabular-nums text-slate-300 whitespace-nowrap">
              Área: {cropPixelW} × {cropPixelH} px
            </span>
            <button
              type="button"
              onClick={() => onChangeCropRect({ x: 0.1, y: 0.1, width: 0.8, height: 0.8 })}
              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium text-slate-300 hover:text-white bg-white/[0.06] hover:bg-white/[0.12] rounded-lg transition-colors whitespace-nowrap"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>Restablecer</span>
            </button>
            <button
              type="button"
              onClick={onCancelCrop}
              className="px-2.5 py-1.5 text-xs font-medium text-slate-400 hover:text-slate-200 transition-colors whitespace-nowrap"
            >
              Cancelar
            </button>
            <button
              type="button"
              onClick={onConfirmCrop}
              className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-semibold text-white bg-blue-600 hover:bg-blue-500 rounded-lg transition-colors whitespace-nowrap"
            >
              <Check className="w-3.5 h-3.5" />
              <span>Aplicar área</span>
            </button>
          </div>
        )}

        {/* Live drag hint */}
        {dragTarget && (dragTarget.kind === 'cam-move' || dragTarget.kind === 'cam-resize') && (
          <div className="absolute top-3 right-3 px-3 py-1.5 rounded-lg bg-[#12151C]/90 border border-white/15 text-xs font-mono tabular-nums text-slate-200 pointer-events-none">
            {Math.round(camBox.width)}×{Math.round(camBox.height)} px · {Math.round(cameraConfig.opacity * 100)}% opacidad
          </div>
        )}

        {/* Countdown Overlay */}
        {recordingState === 'countdown' && (
          <div className="absolute inset-0 flex flex-col items-center justify-center bg-black/65 backdrop-blur-xs pointer-events-none">
            <span className="text-xs font-medium text-slate-300 mb-2">
              Iniciando grabación
            </span>
            <span className="font-display text-7xl font-bold text-white tabular-nums">
              {countdownSeconds}
            </span>
          </div>
        )}
      </div>
    </div>
  );
};
