import React, { useRef, useState } from 'react';
import { Plus, Trash2 } from 'lucide-react';
import type { CameraConfig, Point2D } from '../types/studio';
import { buildSvgMaskPath, CUSTOM_POLYGON_PRESETS } from '../utils/maskGeometry';

interface PolygonVertexEditorProps {
  config: CameraConfig;
  onChangePoints: (points: Point2D[]) => void;
}

export const PolygonVertexEditor: React.FC<PolygonVertexEditorProps> = ({
  config,
  onChangePoints,
}) => {
  const svgRef = useRef<SVGSVGElement | null>(null);
  const [draggingIndex, setDraggingIndex] = useState<number | null>(null);
  const [selectedIndex, setSelectedIndex] = useState<number>(0);

  const points =
    config.customPoints.length >= 3
      ? config.customPoints
      : CUSTOM_POLYGON_PRESETS.shield.points;

  const size = 200;
  const maskPath = buildSvgMaskPath(size, size, config);

  const getNormalizedPoint = (clientX: number, clientY: number): Point2D => {
    const svg = svgRef.current;
    if (!svg) return { x: 0.5, y: 0.5 };
    const rect = svg.getBoundingClientRect();
    const x = Math.min(0.98, Math.max(0.02, (clientX - rect.left) / rect.width));
    const y = Math.min(0.98, Math.max(0.02, (clientY - rect.top) / rect.height));
    return { x, y };
  };

  const handlePointerMove = (e: React.PointerEvent<SVGSVGElement>) => {
    if (draggingIndex === null) return;
    const pt = getNormalizedPoint(e.clientX, e.clientY);
    const next = points.map((p, idx) => (idx === draggingIndex ? pt : p));
    onChangePoints(next);
  };

  const handlePointerUp = (e: React.PointerEvent<SVGSVGElement>) => {
    if (draggingIndex !== null) {
      if (e.currentTarget.hasPointerCapture(e.pointerId)) {
        e.currentTarget.releasePointerCapture(e.pointerId);
      }
      setDraggingIndex(null);
    }
  };

  const addMidpointAfter = (index: number) => {
    const curr = points[index];
    const nextPt = points[(index + 1) % points.length];
    const mid: Point2D = {
      x: (curr.x + nextPt.x) / 2,
      y: (curr.y + nextPt.y) / 2,
    };
    const updated = [...points.slice(0, index + 1), mid, ...points.slice(index + 1)];
    onChangePoints(updated);
    setSelectedIndex(index + 1);
  };

  const removeSelected = () => {
    if (points.length <= 3) return;
    const idx = Math.min(selectedIndex, points.length - 1);
    const updated = points.filter((_, i) => i !== idx);
    onChangePoints(updated);
    setSelectedIndex(Math.max(0, idx - 1));
  };

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap gap-1.5">
        {Object.entries(CUSTOM_POLYGON_PRESETS).map(([key, preset]) => (
          <button
            key={key}
            type="button"
            onClick={() => {
              onChangePoints(preset.points);
              setSelectedIndex(0);
            }}
            className="px-2.5 py-1 text-xs font-medium rounded-md bg-white/[0.05] hover:bg-white/[0.1] text-slate-300 border border-white/[0.08] transition-colors whitespace-nowrap"
          >
            {preset.label}
          </button>
        ))}
      </div>

      <div className="flex items-center gap-3">
        <div className="relative w-44 h-44 shrink-0 rounded-lg bg-[#0B0D11] border border-white/[0.1] overflow-hidden">
          <svg
            ref={svgRef}
            viewBox={`0 0 ${size} ${size}`}
            onPointerMove={handlePointerMove}
            onPointerUp={handlePointerUp}
            onPointerCancel={handlePointerUp}
            className="w-full h-full touch-none select-none"
          >
            {/* Subtle grid */}
            <line x1={size / 2} y1={0} x2={size / 2} y2={size} stroke="rgba(255,255,255,0.06)" />
            <line x1={0} y1={size / 2} x2={size} y2={size / 2} stroke="rgba(255,255,255,0.06)" />

            {/* Filled mask preview */}
            <path
              d={maskPath}
              fill="rgba(59, 130, 246, 0.2)"
              stroke="#3B82F6"
              strokeWidth="1.5"
            />

            {/* Edge midpoint add handles */}
            {points.map((pt, i) => {
              const nextPt = points[(i + 1) % points.length];
              const mx = ((pt.x + nextPt.x) / 2) * size;
              const my = ((pt.y + nextPt.y) / 2) * size;
              return (
                <circle
                  key={`mid-${i}`}
                  cx={mx}
                  cy={my}
                  r={3.5}
                  fill="#181C25"
                  stroke="rgba(148,163,184,0.6)"
                  strokeWidth="1"
                  className="cursor-pointer hover:fill-blue-500"
                  onClick={() => addMidpointAfter(i)}
                />
              );
            })}

            {/* Draggable vertices */}
            {points.map((pt, i) => {
              const isSelected = i === selectedIndex;
              return (
                <circle
                  key={`v-${i}`}
                  cx={pt.x * size}
                  cy={pt.y * size}
                  r={isSelected ? 6 : 5}
                  fill={isSelected ? '#3B82F6' : '#F8FAFC'}
                  stroke="#0B0D11"
                  strokeWidth="1.5"
                  className="cursor-grab active:cursor-grabbing"
                  onPointerDown={(e) => {
                    e.stopPropagation();
                    svgRef.current?.setPointerCapture(e.pointerId);
                    setDraggingIndex(i);
                    setSelectedIndex(i);
                  }}
                />
              );
            })}
          </svg>
        </div>

        <div className="flex-1 space-y-2 text-xs text-slate-400">
          <p className="leading-relaxed">
            Arrastra los puntos blancos para moldear la máscara o haz clic en los puntos grises para añadir vértices.
          </p>
          <div className="flex flex-col gap-1.5 pt-1">
            <button
              type="button"
              onClick={() => addMidpointAfter(selectedIndex % points.length)}
              className="inline-flex items-center justify-center gap-1.5 px-2.5 py-1.5 rounded-md bg-white/[0.06] hover:bg-white/[0.1] text-slate-200 border border-white/[0.08] transition-colors whitespace-nowrap"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Añadir punto</span>
            </button>
            <button
              type="button"
              disabled={points.length <= 3}
              onClick={removeSelected}
              className="inline-flex items-center justify-center gap-1.5 px-2.5 py-1.5 rounded-md bg-white/[0.04] hover:bg-rose-500/15 hover:text-rose-300 disabled:opacity-40 disabled:cursor-not-allowed text-slate-300 border border-white/[0.08] transition-colors whitespace-nowrap"
            >
              <Trash2 className="w-3.5 h-3.5" />
              <span>Quitar punto ({points.length})</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
