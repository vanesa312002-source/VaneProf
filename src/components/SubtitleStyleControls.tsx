import React, { useEffect, useRef, useState } from 'react';
import {
  AlignCenter,
  AlignLeft,
  AlignRight,
  Italic,
  RotateCw,
} from 'lucide-react';
import type {
  SubtitleAlign,
  SubtitleAnimation,
  SubtitleCue,
  SubtitlePositionPreset,
  SubtitleStyle,
} from '../types/studio';
import {
  drawSubtitleOnCanvas,
  SUBTITLE_FONT_OPTIONS,
  SUBTITLE_STYLE_PRESETS,
} from '../utils/subtitleRenderer';

interface SubtitleStyleControlsProps {
  style: SubtitleStyle;
  onChangeStyle: (updater: (prev: SubtitleStyle) => SubtitleStyle) => void;
}

const ANIMATION_OPTIONS: { id: SubtitleAnimation; label: string }[] = [
  { id: 'none', label: 'Ninguna' },
  { id: 'fade', label: 'Fundido' },
  { id: 'pop', label: 'Pop' },
  { id: 'slide-up', label: 'Deslizar' },
  { id: 'bounce', label: 'Rebote' },
  { id: 'typewriter', label: 'Máquina' },
  { id: 'karaoke', label: 'Karaoke' },
];

const TEXT_COLOR_SWATCHES = ['#FFFFFF', '#FACC15', '#38BDF8', '#34D399', '#F472B6', '#F87171'];

const PREVIEW_LOOP_MS = 2800;

export const SubtitleStyleControls: React.FC<SubtitleStyleControlsProps> = ({
  style,
  onChangeStyle,
}) => {
  const previewCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const [sampleText, setSampleText] = useState(
    'Así se verán tus subtítulos con efectos y animación'
  );
  const cycleStartRef = useRef<number>(performance.now());

  useEffect(() => {
    cycleStartRef.current = performance.now();
  }, [style.animation, sampleText]);

  useEffect(() => {
    let rafId = 0;
    const render = () => {
      const canvas = previewCanvasRef.current;
      if (canvas) {
        const w = 640;
        const h = 360;
        if (canvas.width !== w) canvas.width = w;
        if (canvas.height !== h) canvas.height = h;

        const ctx = canvas.getContext('2d');
        if (ctx) {
          ctx.clearRect(0, 0, w, h);

          // Subtle studio grid background so transparency is visually clear
          ctx.fillStyle = '#0B0F17';
          ctx.fillRect(0, 0, w, h);
          ctx.strokeStyle = 'rgba(255,255,255,0.04)';
          ctx.lineWidth = 1;
          for (let x = 0; x <= w; x += 32) {
            ctx.beginPath();
            ctx.moveTo(x, 0);
            ctx.lineTo(x, h);
            ctx.stroke();
          }
          for (let y = 0; y <= h; y += 32) {
            ctx.beginPath();
            ctx.moveTo(0, y);
            ctx.lineTo(w, y);
            ctx.stroke();
          }

          if (!style.enabled) {
            ctx.fillStyle = 'rgba(148,163,184,0.65)';
            ctx.font = '500 18px "DM Sans", sans-serif';
            ctx.textAlign = 'center';
            ctx.textBaseline = 'middle';
            ctx.fillText('Subtítulos desactivados', w / 2, h / 2);
          } else {
            const elapsed = (performance.now() - cycleStartRef.current) % PREVIEW_LOOP_MS;
            const demoCue: SubtitleCue = {
              id: 'preview-cue',
              startMs: 0,
              endMs: PREVIEW_LOOP_MS,
              text: sampleText.trim() || 'Vista previa de subtítulo',
            };
            drawSubtitleOnCanvas(ctx, w, h, [demoCue], elapsed, style);
          }
        }
      }
      rafId = window.requestAnimationFrame(render);
    };
    rafId = window.requestAnimationFrame(render);
    return () => window.cancelAnimationFrame(rafId);
  }, [style, sampleText]);

  return (
    <div className="space-y-5">
      {/* Live Animated Preview */}
      <section className="space-y-2">
        <div className="flex items-center justify-between">
          <span className="text-xs font-semibold text-slate-200">
            Vista previa en vivo
          </span>
          <button
            type="button"
            onClick={() => {
              cycleStartRef.current = performance.now();
            }}
            title="Repetir animación"
            className="inline-flex items-center gap-1 px-2 py-0.5 text-[11px] font-medium text-slate-300 hover:text-white bg-white/[0.06] hover:bg-white/[0.12] rounded transition-colors"
          >
            <RotateCw className="w-3 h-3" />
            <span>Repetir</span>
          </button>
        </div>

        <div className="rounded-lg overflow-hidden border border-white/[0.1] bg-[#0B0F17] aspect-video">
          <canvas ref={previewCanvasRef} className="block w-full h-full object-contain" />
        </div>

        <input
          type="text"
          aria-label="Texto de prueba para vista previa"
          value={sampleText}
          onChange={(e) => setSampleText(e.target.value)}
          placeholder="Escribe un texto de prueba..."
          className="w-full px-2.5 py-1.5 text-[11px] text-slate-200 bg-[#0B0D11] border border-white/[0.08] rounded-md focus:outline-none focus:border-blue-500"
        />
      </section>

      {/* Presets */}
      <section className="pt-4 border-t border-white/[0.08] space-y-2">
        <span className="text-xs font-semibold text-slate-200 block">
          Estilos rápidos
        </span>
        <div className="grid grid-cols-2 gap-1.5">
          {SUBTITLE_STYLE_PRESETS.map((preset) => (
            <button
              key={preset.id}
              type="button"
              onClick={() =>
                onChangeStyle((prev) => ({
                  ...prev,
                  ...preset.patch,
                }))
              }
              className="px-2.5 py-2 text-left text-xs font-medium rounded-lg bg-white/[0.04] hover:bg-white/[0.09] border border-white/[0.08] text-slate-200 transition-colors truncate"
            >
              {preset.label}
            </button>
          ))}
        </div>
      </section>

      {/* Position & Alignment */}
      <section className="pt-4 border-t border-white/[0.08] space-y-3">
        <span className="text-xs font-semibold text-slate-200 block">
          Posición y alineación
        </span>

        <div className="grid grid-cols-4 gap-1 p-1 bg-[#0B0D11] rounded-lg">
          {(
            [
              { id: 'top', label: 'Arriba' },
              { id: 'center', label: 'Centro' },
              { id: 'bottom', label: 'Abajo' },
              { id: 'custom', label: 'Libre' },
            ] as { id: SubtitlePositionPreset; label: string }[]
          ).map((pos) => (
            <button
              key={pos.id}
              type="button"
              onClick={() =>
                onChangeStyle((prev) => ({
                  ...prev,
                  positionPreset: pos.id,
                  y:
                    pos.id === 'top'
                      ? 0.12
                      : pos.id === 'center'
                        ? 0.5
                        : pos.id === 'bottom'
                          ? 0.86
                          : prev.y,
                }))
              }
              className={`py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                style.positionPreset === pos.id
                  ? 'bg-[#1D222D] text-white'
                  : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              {pos.label}
            </button>
          ))}
        </div>

        {style.positionPreset === 'custom' && (
          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1">
              <div className="flex justify-between text-[11px] text-slate-400">
                <span>Posición X</span>
                <span className="font-mono tabular-nums">{Math.round(style.x * 100)}%</span>
              </div>
              <input
                type="range"
                min={0.08}
                max={0.92}
                step={0.01}
                value={style.x}
                onChange={(e) =>
                  onChangeStyle((prev) => ({ ...prev, x: Number(e.target.value) }))
                }
                className="studio-range w-full"
              />
            </div>

            <div className="space-y-1">
              <div className="flex justify-between text-[11px] text-slate-400">
                <span>Posición Y</span>
                <span className="font-mono tabular-nums">{Math.round(style.y * 100)}%</span>
              </div>
              <input
                type="range"
                min={0.08}
                max={0.94}
                step={0.01}
                value={style.y}
                onChange={(e) =>
                  onChangeStyle((prev) => ({ ...prev, y: Number(e.target.value) }))
                }
                className="studio-range w-full"
              />
            </div>
          </div>
        )}

        <div className="flex items-center gap-2">
          <div className="grid grid-cols-3 gap-1 p-1 bg-[#0B0D11] rounded-lg flex-1">
            {(
              [
                { id: 'left', icon: AlignLeft, label: 'Izquierda' },
                { id: 'center', icon: AlignCenter, label: 'Centro' },
                { id: 'right', icon: AlignRight, label: 'Derecha' },
              ] as { id: SubtitleAlign; icon: React.ComponentType<{ className?: string }>; label: string }[]
            ).map((al) => {
              const Icon = al.icon;
              return (
                <button
                  key={al.id}
                  type="button"
                  title={al.label}
                  onClick={() => onChangeStyle((prev) => ({ ...prev, align: al.id }))}
                  className={`flex items-center justify-center py-1.5 rounded-md transition-colors ${
                    style.align === al.id
                      ? 'bg-[#1D222D] text-white'
                      : 'text-slate-400 hover:text-slate-200'
                  }`}
                >
                  <Icon className="w-3.5 h-3.5" />
                </button>
              );
            })}
          </div>

          <div className="flex-1 space-y-1">
            <div className="flex justify-between text-[11px] text-slate-400">
              <span>Ancho máx.</span>
              <span className="font-mono tabular-nums">
                {Math.round(style.maxWidthPct * 100)}%
              </span>
            </div>
            <input
              type="range"
              min={0.35}
              max={0.94}
              step={0.01}
              value={style.maxWidthPct}
              onChange={(e) =>
                onChangeStyle((prev) => ({ ...prev, maxWidthPct: Number(e.target.value) }))
              }
              className="studio-range w-full"
            />
          </div>
        </div>

        {/* Max visible lines (rows) */}
        <div className="space-y-1.5 pt-1">
          <div className="flex items-center justify-between text-[11px]">
            <span className="text-slate-300">Máximo de filas visibles</span>
            <span className="font-mono tabular-nums text-slate-400">
              {style.maxLines === 0
                ? 'Sin límite'
                : `${style.maxLines} ${style.maxLines === 1 ? 'fila' : 'filas'}`}
            </span>
          </div>
          <div className="grid grid-cols-5 gap-1 p-1 bg-[#0B0D11] rounded-lg">
            {[
              { value: 1, label: '1' },
              { value: 2, label: '2' },
              { value: 3, label: '3' },
              { value: 4, label: '4' },
              { value: 0, label: '∞' },
            ].map((opt) => (
              <button
                key={opt.value}
                type="button"
                title={
                  opt.value === 0
                    ? 'Sin límite de filas'
                    : `Máximo ${opt.value} ${opt.value === 1 ? 'fila' : 'filas'}`
                }
                onClick={() =>
                  onChangeStyle((prev) => ({ ...prev, maxLines: opt.value }))
                }
                className={`py-1 text-xs font-mono rounded-md transition-colors ${
                  style.maxLines === opt.value
                    ? 'bg-[#1D222D] text-white'
                    : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>
        </div>
      </section>

      {/* Typography */}
      <section className="pt-4 border-t border-white/[0.08] space-y-3">
        <span className="text-xs font-semibold text-slate-200 block">
          Tipografía y tamaño
        </span>

        <select
          aria-label="Fuente de subtítulos"
          value={style.fontFamily}
          onChange={(e) =>
            onChangeStyle((prev) => ({ ...prev, fontFamily: e.target.value }))
          }
          className="w-full px-3 py-2 text-xs text-slate-200 bg-[#0B0D11] border border-white/[0.1] rounded-lg focus:outline-none focus:border-blue-500"
        >
          {SUBTITLE_FONT_OPTIONS.map((f) => (
            <option key={f.value} value={f.value}>
              {f.label}
            </option>
          ))}
        </select>

        <div className="space-y-1.5">
          <div className="flex justify-between text-xs">
            <span className="text-slate-300">Tamaño</span>
            <span className="font-mono tabular-nums text-slate-400">{style.fontSize} px</span>
          </div>
          <input
            type="range"
            min={24}
            max={96}
            step={1}
            value={style.fontSize}
            onChange={(e) =>
              onChangeStyle((prev) => ({ ...prev, fontSize: Number(e.target.value) }))
            }
            className="studio-range w-full"
          />
        </div>

        <div className="flex items-center gap-2">
          <select
            aria-label="Peso de fuente"
            value={style.fontWeight}
            onChange={(e) =>
              onChangeStyle((prev) => ({
                ...prev,
                fontWeight: Number(e.target.value) as SubtitleStyle['fontWeight'],
              }))
            }
            className="flex-1 px-2.5 py-1.5 text-xs text-slate-200 bg-[#0B0D11] border border-white/[0.1] rounded-lg focus:outline-none focus:border-blue-500"
          >
            <option value={500}>Medio (500)</option>
            <option value={600}>SemiBold (600)</option>
            <option value={700}>Negrita (700)</option>
            <option value={800}>Extra (800)</option>
          </select>

          <button
            type="button"
            title="Cursiva"
            onClick={() => onChangeStyle((prev) => ({ ...prev, italic: !prev.italic }))}
            className={`px-2.5 py-1.5 text-xs rounded-lg border transition-colors ${
              style.italic
                ? 'bg-blue-600/20 border-blue-500/50 text-white'
                : 'bg-white/[0.03] border-white/[0.08] text-slate-400 hover:text-slate-200'
            }`}
          >
            <Italic className="w-3.5 h-3.5" />
          </button>

          <button
            type="button"
            onClick={() =>
              onChangeStyle((prev) => ({ ...prev, uppercase: !prev.uppercase }))
            }
            className={`px-2.5 py-1.5 text-xs font-semibold rounded-lg border transition-colors ${
              style.uppercase
                ? 'bg-blue-600/20 border-blue-500/50 text-white'
                : 'bg-white/[0.03] border-white/[0.08] text-slate-400 hover:text-slate-200'
            }`}
          >
            AA
          </button>
        </div>

        <div className="space-y-1">
          <div className="flex justify-between text-[11px] text-slate-400">
            <span>Espaciado de letras</span>
            <span className="font-mono tabular-nums">{style.letterSpacing.toFixed(1)} px</span>
          </div>
          <input
            type="range"
            min={0}
            max={8}
            step={0.5}
            value={style.letterSpacing}
            onChange={(e) =>
              onChangeStyle((prev) => ({ ...prev, letterSpacing: Number(e.target.value) }))
            }
            className="studio-range w-full"
          />
        </div>
      </section>

      {/* Color & Gradient */}
      <section className="pt-4 border-t border-white/[0.08] space-y-3">
        <div className="flex items-center justify-between">
          <span className="text-xs font-semibold text-slate-200">Color y degradado</span>
          <button
            type="button"
            onClick={() =>
              onChangeStyle((prev) => ({
                ...prev,
                gradientEnabled: !prev.gradientEnabled,
              }))
            }
            className={`px-2.5 py-1 text-xs font-medium rounded-md transition-colors ${
              style.gradientEnabled
                ? 'bg-blue-600/20 text-blue-300'
                : 'bg-white/[0.06] text-slate-400'
            }`}
          >
            {style.gradientEnabled ? 'Degradado activo' : 'Color sólido'}
          </button>
        </div>

        {!style.gradientEnabled ? (
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-1.5">
              {TEXT_COLOR_SWATCHES.map((hex) => (
                <button
                  key={hex}
                  type="button"
                  aria-label={`Color ${hex}`}
                  onClick={() => onChangeStyle((prev) => ({ ...prev, color: hex }))}
                  className={`w-5 h-5 rounded-full border transition-transform ${
                    style.color === hex
                      ? 'scale-110 border-blue-400 ring-2 ring-blue-500/40'
                      : 'border-white/20 hover:scale-105'
                  }`}
                  style={{ backgroundColor: hex }}
                />
              ))}
            </div>
            <input
              type="color"
              aria-label="Selector de color de texto"
              value={style.color}
              onChange={(e) => onChangeStyle((prev) => ({ ...prev, color: e.target.value }))}
              className="w-7 h-7 rounded bg-transparent border border-white/15 cursor-pointer"
            />
          </div>
        ) : (
          <div className="space-y-2.5">
            <div className="grid grid-cols-2 gap-2">
              <label className="flex items-center justify-between px-2.5 py-1.5 rounded-lg bg-[#0B0D11] border border-white/[0.08] text-xs text-slate-300">
                <span>Inicio</span>
                <input
                  type="color"
                  value={style.gradientStart}
                  onChange={(e) =>
                    onChangeStyle((prev) => ({ ...prev, gradientStart: e.target.value }))
                  }
                  className="w-6 h-6 rounded bg-transparent cursor-pointer"
                />
              </label>
              <label className="flex items-center justify-between px-2.5 py-1.5 rounded-lg bg-[#0B0D11] border border-white/[0.08] text-xs text-slate-300">
                <span>Fin</span>
                <input
                  type="color"
                  value={style.gradientEnd}
                  onChange={(e) =>
                    onChangeStyle((prev) => ({ ...prev, gradientEnd: e.target.value }))
                  }
                  className="w-6 h-6 rounded bg-transparent cursor-pointer"
                />
              </label>
            </div>
            <div className="space-y-1">
              <div className="flex justify-between text-[11px] text-slate-400">
                <span>Ángulo del degradado</span>
                <span className="font-mono tabular-nums">{style.gradientAngle}°</span>
              </div>
              <input
                type="range"
                min={0}
                max={360}
                step={5}
                value={style.gradientAngle}
                onChange={(e) =>
                  onChangeStyle((prev) => ({ ...prev, gradientAngle: Number(e.target.value) }))
                }
                className="studio-range w-full"
              />
            </div>
          </div>
        )}
      </section>

      {/* Text Effects */}
      <section className="pt-4 border-t border-white/[0.08] space-y-3">
        <span className="text-xs font-semibold text-slate-200 block">
          Efectos de texto
        </span>

        {/* Outline */}
        <div className="p-2.5 rounded-lg bg-[#0B0D11] border border-white/[0.08] space-y-2">
          <div className="flex items-center justify-between">
            <span className="text-xs text-slate-200">Contorno (Outline)</span>
            <button
              type="button"
              onClick={() =>
                onChangeStyle((prev) => ({ ...prev, outlineEnabled: !prev.outlineEnabled }))
              }
              className={`px-2 py-0.5 text-[11px] font-medium rounded ${
                style.outlineEnabled
                  ? 'bg-blue-600/25 text-blue-300'
                  : 'bg-white/[0.06] text-slate-400'
              }`}
            >
              {style.outlineEnabled ? 'Activo' : 'Off'}
            </button>
          </div>
          {style.outlineEnabled && (
            <div className="flex items-center gap-2.5">
              <input
                type="range"
                min={1}
                max={14}
                step={0.5}
                value={style.outlineWidth}
                onChange={(e) =>
                  onChangeStyle((prev) => ({ ...prev, outlineWidth: Number(e.target.value) }))
                }
                className="studio-range flex-1"
              />
              <span className="text-[11px] font-mono tabular-nums text-slate-400 w-9 text-right">
                {style.outlineWidth}px
              </span>
              <input
                type="color"
                value={style.outlineColor}
                onChange={(e) =>
                  onChangeStyle((prev) => ({ ...prev, outlineColor: e.target.value }))
                }
                className="w-6 h-6 rounded bg-transparent cursor-pointer"
              />
            </div>
          )}
        </div>

        {/* Shadow */}
        <div className="p-2.5 rounded-lg bg-[#0B0D11] border border-white/[0.08] space-y-2">
          <div className="flex items-center justify-between">
            <span className="text-xs text-slate-200">Sombra</span>
            <button
              type="button"
              onClick={() =>
                onChangeStyle((prev) => ({ ...prev, shadowEnabled: !prev.shadowEnabled }))
              }
              className={`px-2 py-0.5 text-[11px] font-medium rounded ${
                style.shadowEnabled
                  ? 'bg-blue-600/25 text-blue-300'
                  : 'bg-white/[0.06] text-slate-400'
              }`}
            >
              {style.shadowEnabled ? 'Activa' : 'Off'}
            </button>
          </div>
          {style.shadowEnabled && (
            <div className="space-y-2">
              <div className="flex items-center gap-2.5">
                <span className="text-[11px] text-slate-400 w-14">Difuminar</span>
                <input
                  type="range"
                  min={0}
                  max={28}
                  step={1}
                  value={style.shadowBlur}
                  onChange={(e) =>
                    onChangeStyle((prev) => ({ ...prev, shadowBlur: Number(e.target.value) }))
                  }
                  className="studio-range flex-1"
                />
                <input
                  type="color"
                  value={style.shadowColor}
                  onChange={(e) =>
                    onChangeStyle((prev) => ({ ...prev, shadowColor: e.target.value }))
                  }
                  className="w-6 h-6 rounded bg-transparent cursor-pointer"
                />
              </div>
              <div className="grid grid-cols-2 gap-2">
                <div className="flex items-center gap-1.5 text-[11px] text-slate-400">
                  <span>X</span>
                  <input
                    type="range"
                    min={-12}
                    max={12}
                    step={1}
                    value={style.shadowOffsetX}
                    onChange={(e) =>
                      onChangeStyle((prev) => ({
                        ...prev,
                        shadowOffsetX: Number(e.target.value),
                      }))
                    }
                    className="studio-range flex-1"
                  />
                </div>
                <div className="flex items-center gap-1.5 text-[11px] text-slate-400">
                  <span>Y</span>
                  <input
                    type="range"
                    min={-12}
                    max={12}
                    step={1}
                    value={style.shadowOffsetY}
                    onChange={(e) =>
                      onChangeStyle((prev) => ({
                        ...prev,
                        shadowOffsetY: Number(e.target.value),
                      }))
                    }
                    className="studio-range flex-1"
                  />
                </div>
              </div>
            </div>
          )}
        </div>

        {/* 3D Extrusion */}
        <div className="p-2.5 rounded-lg bg-[#0B0D11] border border-white/[0.08] space-y-2">
          <div className="flex items-center justify-between">
            <span className="text-xs text-slate-200">Efecto 3D (Extrusión)</span>
            <button
              type="button"
              onClick={() =>
                onChangeStyle((prev) => ({ ...prev, effect3DEnabled: !prev.effect3DEnabled }))
              }
              className={`px-2 py-0.5 text-[11px] font-medium rounded ${
                style.effect3DEnabled
                  ? 'bg-blue-600/25 text-blue-300'
                  : 'bg-white/[0.06] text-slate-400'
              }`}
            >
              {style.effect3DEnabled ? 'Activo' : 'Off'}
            </button>
          </div>
          {style.effect3DEnabled && (
            <div className="flex items-center gap-2.5">
              <span className="text-[11px] text-slate-400">Prof.</span>
              <input
                type="range"
                min={1}
                max={12}
                step={1}
                value={style.effect3DDepth}
                onChange={(e) =>
                  onChangeStyle((prev) => ({ ...prev, effect3DDepth: Number(e.target.value) }))
                }
                className="studio-range flex-1"
              />
              <span className="text-[11px] font-mono tabular-nums text-slate-400 w-6 text-right">
                {style.effect3DDepth}
              </span>
              <input
                type="color"
                value={style.effect3DColor}
                onChange={(e) =>
                  onChangeStyle((prev) => ({ ...prev, effect3DColor: e.target.value }))
                }
                className="w-6 h-6 rounded bg-transparent cursor-pointer"
              />
            </div>
          )}
        </div>

        {/* Glow / Neon */}
        <div className="p-2.5 rounded-lg bg-[#0B0D11] border border-white/[0.08] space-y-2">
          <div className="flex items-center justify-between">
            <span className="text-xs text-slate-200">Brillo / Neón</span>
            <button
              type="button"
              onClick={() =>
                onChangeStyle((prev) => ({ ...prev, glowEnabled: !prev.glowEnabled }))
              }
              className={`px-2 py-0.5 text-[11px] font-medium rounded ${
                style.glowEnabled
                  ? 'bg-blue-600/25 text-blue-300'
                  : 'bg-white/[0.06] text-slate-400'
              }`}
            >
              {style.glowEnabled ? 'Activo' : 'Off'}
            </button>
          </div>
          {style.glowEnabled && (
            <div className="flex items-center gap-2.5">
              <input
                type="range"
                min={4}
                max={40}
                step={1}
                value={style.glowBlur}
                onChange={(e) =>
                  onChangeStyle((prev) => ({ ...prev, glowBlur: Number(e.target.value) }))
                }
                className="studio-range flex-1"
              />
              <input
                type="color"
                value={style.glowColor}
                onChange={(e) =>
                  onChangeStyle((prev) => ({ ...prev, glowColor: e.target.value }))
                }
                className="w-6 h-6 rounded bg-transparent cursor-pointer"
              />
            </div>
          )}
        </div>

        {/* Subtitle Background (Transparent 100% by default) */}
        <div className="p-2.5 rounded-lg bg-[#0B0D11] border border-white/[0.08] space-y-2">
          <div className="flex items-center justify-between">
            <div>
              <span className="text-xs text-slate-200 block">Fondo del subtítulo</span>
              <span className="text-[10px] text-slate-400">
                {!style.highlightBoxEnabled || style.highlightBoxOpacity <= 0.01
                  ? 'Transparente al 100% (sin fondo)'
                  : `Opacidad ${Math.round(style.highlightBoxOpacity * 100)}%`}
              </span>
            </div>
            <button
              type="button"
              onClick={() =>
                onChangeStyle((prev) => {
                  const willEnable = !(prev.highlightBoxEnabled && prev.highlightBoxOpacity > 0.01);
                  return {
                    ...prev,
                    highlightBoxEnabled: willEnable,
                    highlightBoxOpacity: willEnable
                      ? prev.highlightBoxOpacity > 0.05
                        ? prev.highlightBoxOpacity
                        : 0.72
                      : 0,
                  };
                })
              }
              className={`px-2 py-0.5 text-[11px] font-medium rounded ${
                style.highlightBoxEnabled && style.highlightBoxOpacity > 0.01
                  ? 'bg-blue-600/25 text-blue-300'
                  : 'bg-white/[0.06] text-slate-400'
              }`}
            >
              {style.highlightBoxEnabled && style.highlightBoxOpacity > 0.01
                ? 'Activo'
                : 'Sin fondo'}
            </button>
          </div>

          <div className="space-y-2 pt-1">
            <div className="flex items-center gap-2.5">
              <span className="text-[11px] text-slate-400 w-14">Opacidad</span>
              <input
                type="range"
                min={0}
                max={1}
                step={0.05}
                value={style.highlightBoxEnabled ? style.highlightBoxOpacity : 0}
                onChange={(e) => {
                  const val = Number(e.target.value);
                  onChangeStyle((prev) => ({
                    ...prev,
                    highlightBoxEnabled: val > 0.01,
                    highlightBoxOpacity: val,
                  }));
                }}
                className="studio-range flex-1"
              />
              <span className="text-[11px] font-mono tabular-nums text-slate-400 w-9 text-right">
                {Math.round((style.highlightBoxEnabled ? style.highlightBoxOpacity : 0) * 100)}%
              </span>
              <input
                type="color"
                aria-label="Color de fondo del subtítulo"
                value={style.highlightBoxColor}
                onChange={(e) =>
                  onChangeStyle((prev) => ({
                    ...prev,
                    highlightBoxColor: e.target.value,
                    highlightBoxEnabled:
                      prev.highlightBoxOpacity > 0.01 ? prev.highlightBoxEnabled : true,
                    highlightBoxOpacity:
                      prev.highlightBoxOpacity > 0.01 ? prev.highlightBoxOpacity : 0.72,
                  }))
                }
                className="w-6 h-6 rounded bg-transparent cursor-pointer"
              />
            </div>

            {style.highlightBoxEnabled && style.highlightBoxOpacity > 0.01 && (
              <div className="grid grid-cols-2 gap-2">
                <div className="flex items-center gap-1.5 text-[11px] text-slate-400">
                  <span>Relleno</span>
                  <input
                    type="range"
                    min={6}
                    max={28}
                    step={1}
                    value={style.highlightBoxPadding}
                    onChange={(e) =>
                      onChangeStyle((prev) => ({
                        ...prev,
                        highlightBoxPadding: Number(e.target.value),
                      }))
                    }
                    className="studio-range flex-1"
                  />
                </div>
                <div className="flex items-center gap-1.5 text-[11px] text-slate-400">
                  <span>Radio</span>
                  <input
                    type="range"
                    min={0}
                    max={28}
                    step={1}
                    value={style.highlightBoxRadius}
                    onChange={(e) =>
                      onChangeStyle((prev) => ({
                        ...prev,
                        highlightBoxRadius: Number(e.target.value),
                      }))
                    }
                    className="studio-range flex-1"
                  />
                </div>
              </div>
            )}
          </div>
        </div>
      </section>

      {/* Animation */}
      <section className="pt-4 border-t border-white/[0.08] space-y-2.5">
        <div className="flex items-center justify-between">
          <span className="text-xs font-semibold text-slate-200">
            Animación de entrada
          </span>
        </div>

        <div className="grid grid-cols-3 gap-1.5">
          {ANIMATION_OPTIONS.map((anim) => (
            <button
              key={anim.id}
              type="button"
              onClick={() => onChangeStyle((prev) => ({ ...prev, animation: anim.id }))}
              className={`py-1.5 px-2 text-xs font-medium rounded-lg border transition-colors whitespace-nowrap truncate ${
                style.animation === anim.id
                  ? 'bg-blue-600/20 border-blue-500/50 text-white'
                  : 'bg-white/[0.03] border-white/[0.08] text-slate-300 hover:bg-white/[0.06]'
              }`}
            >
              {anim.label}
            </button>
          ))}
        </div>

        {style.animation === 'karaoke' && (
          <label className="flex items-center justify-between px-3 py-2 rounded-lg bg-[#0B0D11] border border-white/[0.08] text-xs text-slate-300">
            <span>Color de palabra activa</span>
            <input
              type="color"
              value={style.activeWordColor}
              onChange={(e) =>
                onChangeStyle((prev) => ({ ...prev, activeWordColor: e.target.value }))
              }
              className="w-6 h-6 rounded bg-transparent cursor-pointer"
            />
          </label>
        )}
      </section>
    </div>
  );
};
