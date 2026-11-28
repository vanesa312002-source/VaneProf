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
}

export interface MediaDeviceOption {
  deviceId: string;
  label: string;
}
