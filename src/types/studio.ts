export type CaptureMode = 'monitor' | 'window' | 'custom-area' | 'camera-only';

export type MaskType = 'circle' | 'rounded-rect' | 'polygon' | 'custom-polygon';

export type CameraAspect = '1:1' | '4:3' | '16:9' | '3:4';

export interface Point2D {
  x: number; // normalized [0..1]
  y: number; // normalized [0..1]
}

export interface CameraConfig {
  visible: boolean;
  x: number; // normalized left [0..1] of output canvas
  y: number; // normalized top [0..1] of output canvas
  widthRatio: number; // normalized width [0.08..0.6] of output canvas width
  aspectRatio: CameraAspect;
  maskType: MaskType;
  cornerRadius: number; // 0..50 (%)
  polygonSides: number; // 3..12
  polygonRotation: number; // 0..360 degrees
  starDepth: number; // 0..0.65
  vertexRoundness: number; // 0..1
  customPoints: Point2D[];
  opacity: number; // 0.1..1
  mirror: boolean;
  borderWidth: number; // 0..10 px at 1080p scale
  borderColor: string;
  shadow: boolean;
}

export interface CropRect {
  x: number; // normalized [0..1] of screen video width
  y: number; // normalized [0..1] of screen video height
  width: number; // normalized [0.05..1]
  height: number; // normalized [0.05..1]
}

export type RecordingState = 'idle' | 'countdown' | 'recording' | 'paused';

export type TranscodeFormat = 'mp4' | 'webm' | 'mov' | 'mkv' | 'avi' | 'gif';
export type ExportFormat = 'native' | TranscodeFormat;
export type ExportQuality = 'high' | 'medium' | 'compact';

export type SubtitleEngine = 'webspeech' | 'whisper-local';

export type SubtitlePositionPreset = 'top' | 'center' | 'bottom' | 'custom';

export type SubtitleAlign = 'left' | 'center' | 'right';

export type SubtitleAnimation =
  | 'none'
  | 'fade'
  | 'pop'
  | 'slide-up'
  | 'typewriter'
  | 'karaoke'
  | 'bounce';

export interface SubtitleCue {
  id: string;
  startMs: number;
  endMs: number;
  text: string;
}

export interface SubtitleStyle {
  enabled: boolean;
  positionPreset: SubtitlePositionPreset;
  x: number; // normalized [0.05..0.95]
  y: number; // normalized [0.05..0.95]
  maxWidthPct: number; // [0.3..0.95]
  maxLines: number; // max visible rows (default 2, 0 = unlimited)
  align: SubtitleAlign;
  fontFamily: string;
  fontSize: number; // px at 1080p height reference
  fontWeight: 500 | 600 | 700 | 800;
  italic: boolean;
  uppercase: boolean;
  letterSpacing: number; // px at 1080p
  lineHeight: number; // multiplier 1.05..1.6
  color: string;
  gradientEnabled: boolean;
  gradientStart: string;
  gradientEnd: string;
  gradientAngle: number; // degrees 0..360
  outlineEnabled: boolean;
  outlineWidth: number; // px at 1080p
  outlineColor: string;
  shadowEnabled: boolean;
  shadowColor: string;
  shadowBlur: number;
  shadowOffsetX: number;
  shadowOffsetY: number;
  effect3DEnabled: boolean;
  effect3DDepth: number; // 1..12
  effect3DColor: string;
  glowEnabled: boolean;
  glowColor: string;
  glowBlur: number;
  highlightBoxEnabled: boolean;
  highlightBoxColor: string;
  highlightBoxOpacity: number; // 0.1..1
  highlightBoxPadding: number; // px at 1080p
  highlightBoxRadius: number; // px at 1080p
  activeWordColor: string;
  animation: SubtitleAnimation;
}

export interface RecordingClip {
  id: string;
  name: string;
  blob: Blob;
  url: string;
  durationMs: number;
  width: number;
  height: number;
  createdAt: number;
  mimeType: string;
  hasAudio: boolean;
  subtitles: SubtitleCue[];
  subtitleStyle: SubtitleStyle;
  burnSubtitlesOnExport: boolean;
}

export interface MediaDeviceOption {
  deviceId: string;
  label: string;
}
