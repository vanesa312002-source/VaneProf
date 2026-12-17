import type { SubtitleCue, SubtitleStyle } from '../types/studio';

export const SUBTITLE_FONT_OPTIONS: { label: string; value: string }[] = [
  { label: 'Outfit (Geométrica)', value: '"Outfit", sans-serif' },
  { label: 'Plus Jakarta Sans', value: '"Plus Jakarta Sans", sans-serif' },
  { label: 'Oswald (Condensada)', value: '"Oswald", sans-serif' },
  { label: 'Antonio (Impacto)', value: '"Antonio", sans-serif' },
  { label: 'Bricolage Grotesque', value: '"Bricolage Grotesque", sans-serif' },
  { label: 'DM Sans', value: '"DM Sans", sans-serif' },
  { label: 'Playfair Display (Serif)', value: '"Playfair Display", serif' },
  { label: 'Lora (Editorial)', value: '"Lora", serif' },
  { label: 'Space Mono (Técnica)', value: '"Space Mono", monospace' },
];

export const DEFAULT_SUBTITLE_STYLE: SubtitleStyle = {
  enabled: true,
  positionPreset: 'bottom',
  x: 0.5,
  y: 0.87,
  maxWidthPct: 0.82,
  maxLines: 2,
  align: 'center',
  fontFamily: '"Outfit", sans-serif',
  fontSize: 48,
  fontWeight: 700,
  italic: false,
  uppercase: false,
  letterSpacing: 0.5,
  lineHeight: 1.22,
  color: '#FFFFFF',
  gradientEnabled: false,
  gradientStart: '#38BDF8',
  gradientEnd: '#F472B6',
  gradientAngle: 90,
  outlineEnabled: true,
  outlineWidth: 5,
  outlineColor: '#090B10',
  shadowEnabled: true,
  shadowColor: '#000000',
  shadowBlur: 12,
  shadowOffsetX: 0,
  shadowOffsetY: 4,
  effect3DEnabled: false,
  effect3DDepth: 5,
  effect3DColor: '#1E3A8A',
  glowEnabled: false,
  glowColor: '#3B82F6',
  glowBlur: 18,
  highlightBoxEnabled: false,
  highlightBoxColor: '#090D16',
  highlightBoxOpacity: 0,
  highlightBoxPadding: 14,
  highlightBoxRadius: 12,
  activeWordColor: '#FACC15',
  animation: 'pop',
};

export interface SubtitlePreset {
  id: string;
  label: string;
  patch: Partial<SubtitleStyle>;
}

export const SUBTITLE_STYLE_PRESETS: SubtitlePreset[] = [
  {
    id: 'cinema',
    label: 'Clásico Cine',
    patch: {
      fontFamily: '"DM Sans", sans-serif',
      fontSize: 44,
      fontWeight: 600,
      italic: false,
      uppercase: false,
      color: '#F8FAFC',
      gradientEnabled: false,
      outlineEnabled: true,
      outlineWidth: 4,
      outlineColor: '#000000',
      shadowEnabled: true,
      shadowBlur: 10,
      shadowOffsetX: 0,
      shadowOffsetY: 3,
      effect3DEnabled: false,
      glowEnabled: false,
      highlightBoxEnabled: false,
      highlightBoxOpacity: 0,
      animation: 'fade',
    },
  },
  {
    id: 'creator-pop',
    label: 'Impacto 3D',
    patch: {
      fontFamily: '"Oswald", sans-serif',
      fontSize: 56,
      fontWeight: 700,
      italic: false,
      uppercase: true,
      color: '#FFFFFF',
      gradientEnabled: false,
      outlineEnabled: true,
      outlineWidth: 7,
      outlineColor: '#0B0F19',
      shadowEnabled: true,
      shadowBlur: 12,
      shadowOffsetX: 0,
      shadowOffsetY: 6,
      effect3DEnabled: true,
      effect3DDepth: 6,
      effect3DColor: '#2563EB',
      glowEnabled: false,
      highlightBoxEnabled: false,
      animation: 'pop',
    },
  },
  {
    id: 'gradient-modern',
    label: 'Degradado Vivo',
    patch: {
      fontFamily: '"Outfit", sans-serif',
      fontSize: 52,
      fontWeight: 800,
      italic: false,
      uppercase: false,
      gradientEnabled: true,
      gradientStart: '#38BDF8',
      gradientEnd: '#C084FC',
      gradientAngle: 45,
      outlineEnabled: true,
      outlineWidth: 5,
      outlineColor: '#090D16',
      shadowEnabled: true,
      shadowBlur: 14,
      shadowOffsetX: 0,
      shadowOffsetY: 4,
      effect3DEnabled: false,
      glowEnabled: false,
      highlightBoxEnabled: false,
      animation: 'slide-up',
    },
  },
  {
    id: 'karaoke',
    label: 'Karaoke Activo',
    patch: {
      fontFamily: '"Bricolage Grotesque", sans-serif',
      fontSize: 50,
      fontWeight: 800,
      italic: false,
      uppercase: false,
      color: '#E2E8F0',
      activeWordColor: '#FACC15',
      gradientEnabled: false,
      outlineEnabled: true,
      outlineWidth: 5,
      outlineColor: '#0F172A',
      shadowEnabled: true,
      shadowBlur: 10,
      effect3DEnabled: false,
      glowEnabled: false,
      highlightBoxEnabled: false,
      highlightBoxOpacity: 0,
      animation: 'karaoke',
    },
  },
  {
    id: 'neon',
    label: 'Brillo Neón',
    patch: {
      fontFamily: '"Outfit", sans-serif',
      fontSize: 50,
      fontWeight: 700,
      italic: false,
      uppercase: false,
      color: '#F0F9FF',
      gradientEnabled: false,
      outlineEnabled: true,
      outlineWidth: 3,
      outlineColor: '#1E3A8A',
      shadowEnabled: false,
      effect3DEnabled: false,
      glowEnabled: true,
      glowColor: '#38BDF8',
      glowBlur: 24,
      highlightBoxEnabled: false,
      animation: 'fade',
    },
  },
  {
    id: 'editorial',
    label: 'Editorial Serif',
    patch: {
      fontFamily: '"Playfair Display", serif',
      fontSize: 46,
      fontWeight: 700,
      italic: true,
      uppercase: false,
      color: '#FEF3C7',
      gradientEnabled: false,
      outlineEnabled: false,
      shadowEnabled: true,
      shadowColor: '#000000',
      shadowBlur: 14,
      shadowOffsetX: 0,
      shadowOffsetY: 3,
      effect3DEnabled: false,
      glowEnabled: false,
      highlightBoxEnabled: false,
      highlightBoxOpacity: 0,
      animation: 'typewriter',
    },
  },
];

function hexToRgba(hex: string, alpha: number): string {
  const clean = hex.replace('#', '');
  const full =
    clean.length === 3
      ? clean
          .split('')
          .map((c) => c + c)
          .join('')
      : clean;
  const num = parseInt(full, 16);
  if (Number.isNaN(num)) return `rgba(0,0,0,${alpha})`;
  const r = (num >> 16) & 255;
  const g = (num >> 8) & 255;
  const b = num & 255;
  return `rgba(${r}, ${g}, ${b}, ${alpha})`;
}

interface WordToken {
  word: string;
  wordIndex: number;
}

interface WrappedLine {
  tokens: WordToken[];
  text: string;
  width: number;
}

function wrapTokens(
  ctx: CanvasRenderingContext2D,
  rawText: string,
  maxWidth: number
): WrappedLine[] {
  const words = rawText.trim().split(/\s+/).filter(Boolean);
  if (words.length === 0) return [];

  const lines: WrappedLine[] = [];
  let currentTokens: WordToken[] = [];

  for (let i = 0; i < words.length; i++) {
    const candidateTokens = [...currentTokens, { word: words[i], wordIndex: i }];
    const candidateText = candidateTokens.map((t) => t.word).join(' ');
    const width = ctx.measureText(candidateText).width;
    if (width > maxWidth && currentTokens.length > 0) {
      const lineText = currentTokens.map((t) => t.word).join(' ');
      lines.push({
        tokens: currentTokens,
        text: lineText,
        width: ctx.measureText(lineText).width,
      });
      currentTokens = [{ word: words[i], wordIndex: i }];
    } else {
      currentTokens = candidateTokens;
    }
  }

  if (currentTokens.length > 0) {
    const lineText = currentTokens.map((t) => t.word).join(' ');
    lines.push({
      tokens: currentTokens,
      text: lineText,
      width: ctx.measureText(lineText).width,
    });
  }

  return lines;
}

function roundRectPath(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
) {
  const rad = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + rad, y);
  ctx.lineTo(x + w - rad, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + rad);
  ctx.lineTo(x + w, y + h - rad);
  ctx.quadraticCurveTo(x + w, y + h, x + w - rad, y + h);
  ctx.lineTo(x + rad, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - rad);
  ctx.lineTo(x, y + rad);
  ctx.quadraticCurveTo(x, y, x + rad, y);
  ctx.closePath();
}

export function getActiveSubtitleCue(
  cues: SubtitleCue[],
  currentMs: number
): SubtitleCue | null {
  for (let i = cues.length - 1; i >= 0; i--) {
    const cue = cues[i];
    if (currentMs >= cue.startMs && currentMs <= cue.endMs) {
      return cue;
    }
  }
  return null;
}

export function drawSubtitleOnCanvas(
  ctx: CanvasRenderingContext2D,
  canvasWidth: number,
  canvasHeight: number,
  cues: SubtitleCue[],
  currentMs: number,
  style: SubtitleStyle,
  previewTextOverride?: string | null,
  isRollingLive = false
): { box?: { x: number; y: number; width: number; height: number } } {
  if (!style.enabled) return {};

  let activeCue = getActiveSubtitleCue(cues, currentMs);
  let displayRaw = activeCue?.text ?? '';
  let cueElapsedMs = activeCue ? Math.max(0, currentMs - activeCue.startMs) : 0;
  let cueDurationMs = activeCue
    ? Math.max(300, activeCue.endMs - activeCue.startMs)
    : 2000;

  if (previewTextOverride && previewTextOverride.trim()) {
    displayRaw = previewTextOverride.trim();
    if (!activeCue) {
      cueElapsedMs = 350;
      cueDurationMs = 2400;
    }
  }

  if (!displayRaw.trim()) return {};

  const scale = Math.max(0.35, canvasHeight / 1080);
  const fontSize = Math.max(14, style.fontSize * scale);
  const fontPrefix = style.italic ? 'italic ' : '';
  const fontString = `${fontPrefix}${style.fontWeight} ${fontSize}px ${style.fontFamily}`;

  let textToDraw = style.uppercase ? displayRaw.toUpperCase() : displayRaw;

  // Typewriter reveals characters progressively
  if (style.animation === 'typewriter' && activeCue) {
    const progress = Math.min(1, cueElapsedMs / Math.max(300, cueDurationMs * 0.72));
    const charCount = Math.max(1, Math.ceil(textToDraw.length * progress));
    textToDraw = textToDraw.slice(0, charCount);
  }

  ctx.save();
  ctx.font = fontString;
  ctx.textBaseline = 'middle';
  ctx.textAlign = 'left';
  if ('letterSpacing' in ctx) {
    (ctx as CanvasRenderingContext2D & { letterSpacing: string }).letterSpacing = `${(
      style.letterSpacing * scale
    ).toFixed(2)}px`;
  }

  const maxLineWidth = Math.max(120, canvasWidth * style.maxWidthPct);
  const allLines = wrapTokens(ctx, textToDraw, maxLineWidth);
  if (allLines.length === 0) {
    ctx.restore();
    return {};
  }

  // Enforce configurable maxLines (default 2):
  // - During live rolling speech dictation: show the most recent `maxLines` rows
  // - During playback/export of a cue: paginate evenly across cue duration so no words are lost
  const maxLinesLimit = style.maxLines > 0 ? Math.max(1, Math.round(style.maxLines)) : Infinity;
  let lines = allLines;
  if (allLines.length > maxLinesLimit) {
    if (isRollingLive) {
      lines = allLines.slice(-maxLinesLimit);
    } else {
      const totalPages = Math.ceil(allLines.length / maxLinesLimit);
      const pageIdx = activeCue
        ? Math.min(totalPages - 1, Math.floor((cueElapsedMs / cueDurationMs) * totalPages))
        : 0;
      lines = allLines.slice(pageIdx * maxLinesLimit, (pageIdx + 1) * maxLinesLimit);
    }
  }

  const lineAdvance = fontSize * style.lineHeight;
  const blockTextHeight = lines.length * lineAdvance;
  const maxBlockWidth = Math.max(...lines.map((l) => l.width));

  const hasBackground = style.highlightBoxEnabled && style.highlightBoxOpacity > 0.01;
  const padX = hasBackground ? style.highlightBoxPadding * scale * 1.4 : 0;
  const padY = hasBackground ? style.highlightBoxPadding * scale * 0.85 : 0;
  const boxW = maxBlockWidth + padX * 2;
  const boxH = blockTextHeight + padY * 2;

  // Anchor coordinates
  let anchorYFrac = style.y;
  if (style.positionPreset === 'top') anchorYFrac = 0.12;
  else if (style.positionPreset === 'center') anchorYFrac = 0.5;
  else if (style.positionPreset === 'bottom') anchorYFrac = 0.86;

  let anchorXFrac = style.x;
  if (style.positionPreset !== 'custom') {
    if (style.align === 'left') anchorXFrac = 0.08;
    else if (style.align === 'right') anchorXFrac = 0.92;
    else anchorXFrac = 0.5;
  }

  let centerX = anchorXFrac * canvasWidth;
  if (style.positionPreset !== 'custom') {
    if (style.align === 'left') centerX = anchorXFrac * canvasWidth + boxW / 2;
    else if (style.align === 'right') centerX = anchorXFrac * canvasWidth - boxW / 2;
  }

  const centerY = anchorYFrac * canvasHeight;
  const clampedCenterX = Math.min(
    Math.max(boxW / 2 + 12 * scale, centerX),
    Math.max(boxW / 2 + 12 * scale, canvasWidth - boxW / 2 - 12 * scale)
  );
  const clampedCenterY = Math.min(
    Math.max(boxH / 2 + 12 * scale, centerY),
    Math.max(boxH / 2 + 12 * scale, canvasHeight - boxH / 2 - 12 * scale)
  );

  // Animation transforms
  let animAlpha = 1;
  let animScale = 1;
  let animOffsetY = 0;

  if (style.animation === 'fade') {
    const fadeIn = Math.min(1, cueElapsedMs / 150);
    const remaining = Math.max(0, cueDurationMs - cueElapsedMs);
    const fadeOut = activeCue ? Math.min(1, remaining / 130) : 1;
    animAlpha = Math.min(fadeIn, fadeOut);
  } else if (style.animation === 'pop') {
    const t = Math.min(1, cueElapsedMs / 190);
    // Elastic overshoot
    animScale = t < 0.7 ? 0.76 + (t / 0.7) * 0.31 : 1.07 - ((t - 0.7) / 0.3) * 0.07;
    animAlpha = Math.min(1, cueElapsedMs / 90);
  } else if (style.animation === 'slide-up') {
    const t = Math.min(1, cueElapsedMs / 190);
    const easeOut = 1 - Math.pow(1 - t, 3);
    animOffsetY = (1 - easeOut) * 28 * scale;
    animAlpha = easeOut;
  } else if (style.animation === 'bounce') {
    const t = Math.min(1, cueElapsedMs / 280);
    animScale = 1 + Math.sin(t * Math.PI * 2.5) * (1 - t) * 0.14;
    animAlpha = Math.min(1, cueElapsedMs / 80);
  }

  ctx.translate(clampedCenterX, clampedCenterY + animOffsetY);
  ctx.scale(animScale, animScale);
  ctx.globalAlpha = Math.max(0, Math.min(1, animAlpha));

  const boxLeft = -boxW / 2;
  const boxTop = -boxH / 2;

  // 1. Optional subtitle background box (transparent by default)
  if (hasBackground) {
    ctx.save();
    ctx.fillStyle = hexToRgba(style.highlightBoxColor, style.highlightBoxOpacity);
    roundRectPath(
      ctx,
      boxLeft,
      boxTop,
      boxW,
      boxH,
      style.highlightBoxRadius * scale
    );
    ctx.fill();
    ctx.restore();
  }

  // Compute karaoke active word index across full cue tokens
  const allWordsCount = allLines.reduce((acc, l) => acc + l.tokens.length, 0);
  const karaokeProgress =
    style.animation === 'karaoke'
      ? Math.min(0.999, cueElapsedMs / Math.max(300, cueDurationMs))
      : 0;
  const activeWordIdx =
    style.animation === 'karaoke'
      ? Math.floor(karaokeProgress * allWordsCount)
      : -1;

  // Prepare fill style (solid or linear gradient)
  let baseFill: string | CanvasGradient = style.color;
  if (style.gradientEnabled) {
    const angleRad = ((style.gradientAngle - 90) * Math.PI) / 180;
    const halfSpan = Math.max(maxBlockWidth, blockTextHeight) / 2;
    const gx0 = -Math.cos(angleRad) * halfSpan;
    const gy0 = -Math.sin(angleRad) * halfSpan;
    const gx1 = Math.cos(angleRad) * halfSpan;
    const gy1 = Math.sin(angleRad) * halfSpan;
    const grad = ctx.createLinearGradient(gx0, gy0, gx1, gy1);
    grad.addColorStop(0, style.gradientStart);
    grad.addColorStop(1, style.gradientEnd);
    baseFill = grad;
  }

  const startY = -blockTextHeight / 2 + lineAdvance / 2;
  const spaceWidth = ctx.measureText(' ').width;

  const drawTextRun = (
    text: string,
    x: number,
    y: number,
    mode: 'stroke' | 'fill',
    fillColor?: string | CanvasGradient
  ) => {
    if (mode === 'stroke') {
      ctx.strokeText(text, x, y);
    } else {
      ctx.fillStyle = fillColor ?? baseFill;
      ctx.fillText(text, x, y);
    }
  };

  lines.forEach((line, lineIdx) => {
    const y = startY + lineIdx * lineAdvance;
    let lineStartX = -line.width / 2;
    if (style.align === 'left') {
      lineStartX = -maxBlockWidth / 2;
    } else if (style.align === 'right') {
      lineStartX = maxBlockWidth / 2 - line.width;
    }

    // 2. 3D Extrusion layers (drawn back-to-front)
    if (style.effect3DEnabled && style.effect3DDepth > 0) {
      const steps = Math.max(1, Math.round(style.effect3DDepth));
      const stepPx = Math.max(0.8, 1.35 * scale);
      ctx.save();
      ctx.fillStyle = style.effect3DColor;
      ctx.strokeStyle = style.effect3DColor;
      ctx.lineJoin = 'round';
      ctx.miterLimit = 2;
      ctx.lineWidth = style.outlineEnabled ? style.outlineWidth * scale : 2 * scale;
      for (let d = steps; d >= 1; d--) {
        const dx = d * stepPx * 0.65;
        const dy = d * stepPx;
        if (style.outlineEnabled) {
          ctx.strokeText(line.text, lineStartX + dx, y + dy);
        }
        ctx.fillText(line.text, lineStartX + dx, y + dy);
      }
      ctx.restore();
    }

    // 3. Glow effect
    if (style.glowEnabled) {
      ctx.save();
      ctx.shadowColor = style.glowColor;
      ctx.shadowBlur = style.glowBlur * scale;
      ctx.shadowOffsetX = 0;
      ctx.shadowOffsetY = 0;
      ctx.fillStyle = style.glowColor;
      ctx.fillText(line.text, lineStartX, y);
      ctx.restore();
    }

    // 4. Drop shadow + Outline
    ctx.save();
    if (style.shadowEnabled) {
      ctx.shadowColor = hexToRgba(style.shadowColor, 0.85);
      ctx.shadowBlur = style.shadowBlur * scale;
      ctx.shadowOffsetX = style.shadowOffsetX * scale;
      ctx.shadowOffsetY = style.shadowOffsetY * scale;
    }

    if (style.outlineEnabled && style.outlineWidth > 0) {
      ctx.lineJoin = 'round';
      ctx.miterLimit = 2;
      ctx.lineWidth = style.outlineWidth * scale;
      ctx.strokeStyle = style.outlineColor;
      drawTextRun(line.text, lineStartX, y, 'stroke');
    } else if (style.shadowEnabled) {
      // Cast shadow from fill if outline is off
      drawTextRun(line.text, lineStartX, y, 'fill', baseFill);
    }
    ctx.restore();

    // 5. Crisp Foreground Fill (whole line or word-by-word for Karaoke)
    if (style.animation === 'karaoke' && activeWordIdx >= 0) {
      let cursorX = lineStartX;
      line.tokens.forEach((tok, idx) => {
        const wordW = ctx.measureText(tok.word).width;
        const isCurrent = tok.wordIndex === activeWordIdx;
        const isPast = tok.wordIndex < activeWordIdx;
        if (isCurrent) {
          ctx.save();
          // Subtle scale pop on active word
          const wx = cursorX + wordW / 2;
          ctx.translate(wx, y);
          ctx.scale(1.08, 1.08);
          ctx.fillStyle = style.activeWordColor;
          ctx.fillText(tok.word, -wordW / 2, 0);
          ctx.restore();
        } else {
          drawTextRun(
            tok.word,
            cursorX,
            y,
            'fill',
            isPast ? style.activeWordColor : baseFill
          );
        }
        cursorX += wordW + (idx < line.tokens.length - 1 ? spaceWidth : 0);
      });
    } else {
      drawTextRun(line.text, lineStartX, y, 'fill', baseFill);
    }
  });

  ctx.restore();

  return {
    box: {
      x: clampedCenterX - boxW / 2,
      y: clampedCenterY - boxH / 2,
      width: boxW,
      height: boxH,
    },
  };
}

function formatSrtTimestamp(ms: number): string {
  const safe = Math.max(0, Math.round(ms));
  const hrs = Math.floor(safe / 3600000);
  const mins = Math.floor((safe % 3600000) / 60000);
  const secs = Math.floor((safe % 60000) / 1000);
  const millis = safe % 1000;
  return `${String(hrs).padStart(2, '0')}:${String(mins).padStart(2, '0')}:${String(
    secs
  ).padStart(2, '0')},${String(millis).padStart(3, '0')}`;
}

export function generateSrtContent(cues: SubtitleCue[]): string {
  return cues
    .map(
      (cue, idx) =>
        `${idx + 1}\n${formatSrtTimestamp(cue.startMs)} --> ${formatSrtTimestamp(
          cue.endMs
        )}\n${cue.text.trim()}\n`
    )
    .join('\n');
}
