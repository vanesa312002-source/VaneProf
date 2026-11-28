import type { CameraAspect, CameraConfig, Point2D } from '../types/studio';

export const CUSTOM_POLYGON_PRESETS: Record<string, { label: string; points: Point2D[] }> = {
  shield: {
    label: 'Escudo',
    points: [
      { x: 0.5, y: 0.04 },
      { x: 0.94, y: 0.18 },
      { x: 0.88, y: 0.62 },
      { x: 0.5, y: 0.96 },
      { x: 0.12, y: 0.62 },
      { x: 0.06, y: 0.18 },
    ],
  },
  diamond: {
    label: 'Diamante',
    points: [
      { x: 0.25, y: 0.08 },
      { x: 0.75, y: 0.08 },
      { x: 0.96, y: 0.36 },
      { x: 0.5, y: 0.94 },
      { x: 0.04, y: 0.36 },
    ],
  },
  arrow: {
    label: 'Flecha',
    points: [
      { x: 0.06, y: 0.28 },
      { x: 0.58, y: 0.28 },
      { x: 0.58, y: 0.08 },
      { x: 0.96, y: 0.5 },
      { x: 0.58, y: 0.92 },
      { x: 0.58, y: 0.72 },
      { x: 0.06, y: 0.72 },
    ],
  },
  crown: {
    label: 'Corona',
    points: [
      { x: 0.08, y: 0.84 },
      { x: 0.08, y: 0.26 },
      { x: 0.3, y: 0.52 },
      { x: 0.5, y: 0.16 },
      { x: 0.7, y: 0.52 },
      { x: 0.92, y: 0.26 },
      { x: 0.92, y: 0.84 },
    ],
  },
  cross: {
    label: 'Cruz',
    points: [
      { x: 0.34, y: 0.06 },
      { x: 0.66, y: 0.06 },
      { x: 0.66, y: 0.34 },
      { x: 0.94, y: 0.34 },
      { x: 0.94, y: 0.66 },
      { x: 0.66, y: 0.66 },
      { x: 0.66, y: 0.94 },
      { x: 0.34, y: 0.94 },
      { x: 0.34, y: 0.66 },
      { x: 0.06, y: 0.66 },
      { x: 0.06, y: 0.34 },
      { x: 0.34, y: 0.34 },
    ],
  },
  trapezoid: {
    label: 'Trapecio',
    points: [
      { x: 0.18, y: 0.1 },
      { x: 0.82, y: 0.1 },
      { x: 0.96, y: 0.9 },
      { x: 0.04, y: 0.9 },
    ],
  },
};

export function getAspectNumeric(aspect: CameraAspect, maskType: CameraConfig['maskType']): number {
  if (maskType === 'circle' || maskType === 'polygon') {
    return 1;
  }
  switch (aspect) {
    case '1:1':
      return 1;
    case '4:3':
      return 4 / 3;
    case '16:9':
      return 16 / 9;
    case '3:4':
      return 3 / 4;
  }
}

export function getCameraBoxDimensions(
  canvasWidth: number,
  canvasHeight: number,
  config: CameraConfig
): { width: number; height: number; x: number; y: number } {
  const width = Math.max(40, canvasWidth * config.widthRatio);
  const aspect = getAspectNumeric(config.aspectRatio, config.maskType);
  const height = Math.max(40, width / aspect);

  const maxX = Math.max(0, canvasWidth - width);
  const maxY = Math.max(0, canvasHeight - height);
  const x = Math.min(Math.max(0, config.x * canvasWidth), maxX);
  const y = Math.min(Math.max(0, config.y * canvasHeight), maxY);

  return { x, y, width, height };
}

export function getParametricPolygonPoints(
  sides: number,
  rotationDeg: number,
  starDepth: number
): Point2D[] {
  const count = Math.max(3, Math.min(12, Math.round(sides)));
  const useStar = starDepth > 0.01;
  const totalVertices = useStar ? count * 2 : count;
  const rotRad = ((rotationDeg - 90) * Math.PI) / 180;
  const outerR = 0.48;
  const innerR = outerR * (1 - Math.min(0.75, Math.max(0, starDepth)));

  const points: Point2D[] = [];
  for (let i = 0; i < totalVertices; i++) {
    const angle = rotRad + (i * 2 * Math.PI) / totalVertices;
    const radius = useStar && i % 2 === 1 ? innerR : outerR;
    points.push({
      x: 0.5 + radius * Math.cos(angle),
      y: 0.5 + radius * Math.sin(angle),
    });
  }
  return points;
}

export function getPolygonVertices(config: CameraConfig): Point2D[] {
  if (config.maskType === 'custom-polygon') {
    return config.customPoints.length >= 3
      ? config.customPoints
      : CUSTOM_POLYGON_PRESETS.shield.points;
  }
  return getParametricPolygonPoints(
    config.polygonSides,
    config.polygonRotation,
    config.starDepth
  );
}

/**
 * Traces a polygon with optional vertex roundness [0..1] onto a Canvas 2D context.
 */
function traceRoundedPolygonCanvas(
  ctx: CanvasRenderingContext2D,
  points: Point2D[],
  boxX: number,
  boxY: number,
  boxW: number,
  boxH: number,
  roundness: number
) {
  const n = points.length;
  if (n < 3) return;

  const absPts = points.map((p) => ({
    x: boxX + p.x * boxW,
    y: boxY + p.y * boxH,
  }));

  if (roundness <= 0.01) {
    ctx.moveTo(absPts[0].x, absPts[0].y);
    for (let i = 1; i < n; i++) {
      ctx.lineTo(absPts[i].x, absPts[i].y);
    }
    ctx.closePath();
    return;
  }

  const factor = Math.min(0.48, roundness * 0.48);

  for (let i = 0; i < n; i++) {
    const prev = absPts[(i - 1 + n) % n];
    const curr = absPts[i];
    const next = absPts[(i + 1) % n];

    const startX = curr.x + (prev.x - curr.x) * factor;
    const startY = curr.y + (prev.y - curr.y) * factor;
    const endX = curr.x + (next.x - curr.x) * factor;
    const endY = curr.y + (next.y - curr.y) * factor;

    if (i === 0) {
      ctx.moveTo(startX, startY);
    } else {
      ctx.lineTo(startX, startY);
    }
    ctx.quadraticCurveTo(curr.x, curr.y, endX, endY);
  }
  ctx.closePath();
}

function traceRoundedRectCanvas(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  radiusPx: number
) {
  const r = Math.min(radiusPx, w / 2, h / 2);
  ctx.moveTo(x + r, y);
  ctx.lineTo(x + w - r, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + r);
  ctx.lineTo(x + w, y + h - r);
  ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
  ctx.lineTo(x + r, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - r);
  ctx.lineTo(x, y + r);
  ctx.quadraticCurveTo(x, y, x + r, y);
  ctx.closePath();
}

export function traceMaskPath(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  config: CameraConfig
) {
  ctx.beginPath();
  if (config.maskType === 'circle') {
    const cx = x + w / 2;
    const cy = y + h / 2;
    const rx = w / 2;
    const ry = h / 2;
    ctx.ellipse(cx, cy, rx, ry, 0, 0, Math.PI * 2);
    ctx.closePath();
    return;
  }

  if (config.maskType === 'rounded-rect') {
    const maxR = Math.min(w, h) / 2;
    const r = (Math.min(50, Math.max(0, config.cornerRadius)) / 50) * maxR;
    traceRoundedRectCanvas(ctx, x, y, w, h, r);
    return;
  }

  const vertices = getPolygonVertices(config);
  traceRoundedPolygonCanvas(ctx, vertices, x, y, w, h, config.vertexRoundness);
}

/**
 * Generates an SVG path string in a [0..size] x [0..size] coordinate box for previews & thumbnails.
 */
export function buildSvgMaskPath(w: number, h: number, config: CameraConfig): string {
  if (config.maskType === 'circle') {
    const cx = w / 2;
    const cy = h / 2;
    const rx = w / 2;
    const ry = h / 2;
    return `M ${cx - rx} ${cy} A ${rx} ${ry} 0 1 0 ${cx + rx} ${cy} A ${rx} ${ry} 0 1 0 ${cx - rx} ${cy} Z`;
  }

  if (config.maskType === 'rounded-rect') {
    const maxR = Math.min(w, h) / 2;
    const r = (Math.min(50, Math.max(0, config.cornerRadius)) / 50) * maxR;
    if (r <= 0.5) {
      return `M 0 0 H ${w} V ${h} H 0 Z`;
    }
    return [
      `M ${r} 0`,
      `H ${w - r}`,
      `Q ${w} 0 ${w} ${r}`,
      `V ${h - r}`,
      `Q ${w} ${h} ${w - r} ${h}`,
      `H ${r}`,
      `Q 0 ${h} 0 ${h - r}`,
      `V ${r}`,
      `Q 0 0 ${r} 0`,
      'Z',
    ].join(' ');
  }

  const pts = getPolygonVertices(config);
  const n = pts.length;
  if (n < 3) return '';
  const abs = pts.map((p) => ({ x: p.x * w, y: p.y * h }));

  if (config.vertexRoundness <= 0.01) {
    return (
      abs
        .map((p, i) => `${i === 0 ? 'M' : 'L'} ${p.x.toFixed(2)} ${p.y.toFixed(2)}`)
        .join(' ') + ' Z'
    );
  }

  const factor = Math.min(0.48, config.vertexRoundness * 0.48);
  const segments: string[] = [];
  for (let i = 0; i < n; i++) {
    const prev = abs[(i - 1 + n) % n];
    const curr = abs[i];
    const next = abs[(i + 1) % n];

    const sx = curr.x + (prev.x - curr.x) * factor;
    const sy = curr.y + (prev.y - curr.y) * factor;
    const ex = curr.x + (next.x - curr.x) * factor;
    const ey = curr.y + (next.y - curr.y) * factor;

    segments.push(
      `${i === 0 ? 'M' : 'L'} ${sx.toFixed(2)} ${sy.toFixed(2)} Q ${curr.x.toFixed(2)} ${curr.y.toFixed(2)} ${ex.toFixed(2)} ${ey.toFixed(2)}`
    );
  }
  segments.push('Z');
  return segments.join(' ');
}
