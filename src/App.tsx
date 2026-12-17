import React, { useCallback, useEffect, useRef, useState } from 'react';
import { InspectorPanel, type InspectorTab } from './components/InspectorPanel';
import { LibraryView } from './components/LibraryView';
import { ShortcutsModal } from './components/ShortcutsModal';
import { StageCanvas } from './components/StageCanvas';
import { SubtitleEditorModal } from './components/SubtitleEditorModal';
import { TopBar, type WorkspaceView } from './components/TopBar';
import { TransportDock } from './components/TransportDock';
import type {
  CameraConfig,
  CaptureMode,
  CropRect,
  ExportFormat,
  ExportQuality,
  MediaDeviceOption,
  RecordingClip,
  RecordingState,
  SubtitleCue,
  SubtitleEngine,
  SubtitleStyle,
} from './types/studio';
import { StudioAudioMixer } from './utils/audioMixer';
import { convertVideoInBrowser } from './utils/browserFfmpeg';
import { createFrameTicker } from './utils/compositorWorker';
import { getNativeExtensionFromMime, triggerBlobDownload } from './utils/formatters';
import {
  CUSTOM_POLYGON_PRESETS,
  getCameraBoxDimensions,
  traceMaskPath,
} from './utils/maskGeometry';
import {
  isWebSpeechSupported,
  LiveSpeechDictator,
  transcribeClipWithBrowserWhisper,
} from './utils/speechTranscriber';
import { DEFAULT_SUBTITLE_STYLE } from './utils/subtitleRenderer';
import { burnSubtitlesIntoVideo } from './utils/videoSubtitleBurner';

const INITIAL_CAMERA_CONFIG: CameraConfig = {
  visible: true,
  x: 0.74,
  y: 0.63,
  widthRatio: 0.22,
  aspectRatio: '1:1',
  maskType: 'circle',
  cornerRadius: 18,
  polygonSides: 6,
  polygonRotation: 0,
  starDepth: 0,
  vertexRoundness: 0.15,
  customPoints: CUSTOM_POLYGON_PRESETS.shield.points,
  opacity: 1,
  mirror: true,
  borderWidth: 3,
  borderColor: '#FFFFFF',
  shadow: true,
};

const INITIAL_CROP_RECT: CropRect = {
  x: 0.1,
  y: 0.1,
  width: 0.8,
  height: 0.8,
};

function roundEven(val: number): number {
  return Math.max(2, Math.round(val / 2) * 2);
}

function pickSupportedRecorderMime(): string {
  const candidates = [
    'video/webm;codecs=vp9,opus',
    'video/webm;codecs=vp8,opus',
    'video/webm;codecs=h264,opus',
    'video/webm',
    'video/mp4',
  ];
  for (const mime of candidates) {
    if (typeof MediaRecorder !== 'undefined' && MediaRecorder.isTypeSupported(mime)) {
      return mime;
    }
  }
  return '';
}

export default function App() {
  // Workspace navigation & modals
  const [activeView, setActiveView] = useState<WorkspaceView>('studio');
  const [inspectorTab, setInspectorTab] = useState<InspectorTab>('sources');
  const [shortcutsOpen, setShortcutsOpen] = useState(false);

  // Capture sources & dimensions
  const [captureMode, setCaptureMode] = useState<CaptureMode>('monitor');
  const [hasScreenStream, setHasScreenStream] = useState(false);
  const [screenSourceKind, setScreenSourceKind] = useState<'none' | 'display' | 'demo' | 'file'>('none');
  const [screenBlockedByIframe, setScreenBlockedByIframe] = useState<boolean>(() => {
    if (typeof document === 'undefined') return false;
    const doc = document as unknown as {
      permissionsPolicy?: { allowsFeature?: (f: string) => boolean };
      featurePolicy?: { allowsFeature?: (f: string) => boolean };
    };
    const policy = doc.permissionsPolicy ?? doc.featurePolicy;
    return policy?.allowsFeature ? !policy.allowsFeature('display-capture') : false;
  });
  const [hasSystemAudioTrack, setHasSystemAudioTrack] = useState(false);
  const [sourceSize, setSourceSize] = useState({ width: 1920, height: 1080 });
  const [cropRect, setCropRect] = useState<CropRect>(INITIAL_CROP_RECT);
  const [cropBackup, setCropBackup] = useState<CropRect>(INITIAL_CROP_RECT);
  const [isEditingCrop, setIsEditingCrop] = useState(false);

  // Camera & Mic devices
  const [videoDevices, setVideoDevices] = useState<MediaDeviceOption[]>([]);
  const [audioDevices, setAudioDevices] = useState<MediaDeviceOption[]>([]);
  const [selectedCameraId, setSelectedCameraId] = useState('');
  const [selectedMicId, setSelectedMicId] = useState('');
  const [hasCameraStream, setHasCameraStream] = useState(false);
  const [isTestPatternCamera, setIsTestPatternCamera] = useState(false);
  const [cameraError, setCameraError] = useState<string | null>(null);

  // Audio controls & VU levels
  const [micEnabled, setMicEnabled] = useState(true);
  const [micVolume, setMicVolume] = useState(1);
  const [micLevel, setMicLevel] = useState(0);
  const [sysAudioEnabled, setSysAudioEnabled] = useState(true);
  const [sysVolume, setSysVolume] = useState(1);
  const [sysLevel, setSysLevel] = useState(0);

  // Video parameters & Camera mask config
  const [fps, setFps] = useState(30);
  const [captureBitrate, setCaptureBitrate] = useState(8000000);
  const [cameraConfig, setCameraConfig] = useState<CameraConfig>(INITIAL_CAMERA_CONFIG);

  // Recording state
  const [recordingState, setRecordingState] = useState<RecordingState>('idle');
  const [elapsedMs, setElapsedMs] = useState(0);
  const [useCountdown, setUseCountdown] = useState(true);
  const [countdownSeconds, setCountdownSeconds] = useState(3);

  // Subtitles state
  const [subtitleStyle, setSubtitleStyle] = useState<SubtitleStyle>(DEFAULT_SUBTITLE_STYLE);
  const [subtitleEngine, setSubtitleEngine] = useState<SubtitleEngine>(() =>
    isWebSpeechSupported() ? 'webspeech' : 'whisper-local'
  );
  const [subtitleLanguage, setSubtitleLanguage] = useState<string>('es-ES');
  const [liveCues, setLiveCues] = useState<SubtitleCue[]>([]);
  const [interimSubtitleText, setInterimSubtitleText] = useState<string>('');
  const [editingSubtitlesClipId, setEditingSubtitlesClipId] = useState<string | null>(null);
  const [whisperStatusText, setWhisperStatusText] = useState<string | null>(null);

  // Clips & Export state
  const [clips, setClips] = useState<RecordingClip[]>([]);
  const [selectedClipId, setSelectedClipId] = useState<string | null>(null);
  const [exportFormat, setExportFormat] = useState<ExportFormat>('native');
  const [exportQuality, setExportQuality] = useState<ExportQuality>('high');
  const [isExporting, setIsExporting] = useState(false);
  const [exportingClipId, setExportingClipId] = useState<string | null>(null);
  const [exportStatusText, setExportStatusText] = useState<string | null>(null);
  const [exportError, setExportError] = useState<string | null>(null);
  const [bannerError, setBannerError] = useState<string | null>(null);

  // Refs for media streams, elements, compositor & recorder
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const screenVideoRef = useRef<HTMLVideoElement | null>(null);
  const cameraVideoRef = useRef<HTMLVideoElement | null>(null);

  const screenStreamRef = useRef<MediaStream | null>(null);
  const screenCleanupRef = useRef<(() => void) | null>(null);
  const cameraStreamRef = useRef<MediaStream | null>(null);
  const micStreamRef = useRef<MediaStream | null>(null);
  const testPatternCleanupRef = useRef<(() => void) | null>(null);

  const audioMixerRef = useRef<StudioAudioMixer | null>(null);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const recordedChunksRef = useRef<Blob[]>([]);
  const drawFrameRef = useRef<(() => void) | null>(null);
  const liveSpeechRef = useRef<LiveSpeechDictator | null>(null);
  const liveCuesRef = useRef<SubtitleCue[]>([]);

  // Timing refs for pause-safe elapsed timer
  const accumulatedMsRef = useRef(0);
  const segmentStartMsRef = useRef(0);
  const countdownTimerRef = useRef<number | null>(null);

  // Latest state refs read by compositor loop & speech callbacks without stale closures
  const recordingStateRef = useRef<RecordingState>(recordingState);
  recordingStateRef.current = recordingState;
  const subtitleStyleRef = useRef(subtitleStyle);
  subtitleStyleRef.current = subtitleStyle;
  const subtitleEngineRef = useRef(subtitleEngine);
  subtitleEngineRef.current = subtitleEngine;
  const subtitleLanguageRef = useRef(subtitleLanguage);
  subtitleLanguageRef.current = subtitleLanguage;
  const cameraConfigRef = useRef(cameraConfig);
  cameraConfigRef.current = cameraConfig;
  const captureModeRef = useRef(captureMode);
  captureModeRef.current = captureMode;
  const cropRectRef = useRef(cropRect);
  cropRectRef.current = cropRect;
  const isEditingCropRef = useRef(isEditingCrop);
  isEditingCropRef.current = isEditingCrop;
  const hasScreenStreamRef = useRef(hasScreenStream);
  hasScreenStreamRef.current = hasScreenStream;
  const hasCameraStreamRef = useRef(hasCameraStream);
  hasCameraStreamRef.current = hasCameraStream;
  const sourceSizeRef = useRef(sourceSize);
  sourceSizeRef.current = sourceSize;

  // Compute logical output resolution (guaranteed even dimensions for H.264/VP9)
  const computeOutputSize = useCallback(() => {
    if (captureMode === 'camera-only') {
      return { width: 1280, height: 720 };
    }
    if (isEditingCrop || captureMode !== 'custom-area' || !hasScreenStream) {
      const sw = sourceSize.width || 1920;
      const sh = sourceSize.height || 1080;
      const scale = Math.min(1, 1920 / Math.max(sw, sh));
      return {
        width: roundEven(sw * scale),
        height: roundEven(sh * scale),
      };
    }
    const sw = Math.max(2, sourceSize.width * cropRect.width);
    const sh = Math.max(2, sourceSize.height * cropRect.height);
    const scale = Math.min(1, 1920 / Math.max(sw, sh));
    return {
      width: roundEven(sw * scale),
      height: roundEven(sh * scale),
    };
  }, [captureMode, isEditingCrop, hasScreenStream, sourceSize, cropRect]);

  const { width: outputWidth, height: outputHeight } = computeOutputSize();

  // Initialize hidden video elements & audio mixer once
  useEffect(() => {
    const mixer = new StudioAudioMixer();
    audioMixerRef.current = mixer;

    const screenVideo = document.createElement('video');
    screenVideo.muted = true;
    screenVideo.playsInline = true;
    screenVideo.autoplay = true;
    screenVideoRef.current = screenVideo;

    const camVideo = document.createElement('video');
    camVideo.muted = true;
    camVideo.playsInline = true;
    camVideo.autoplay = true;
    cameraVideoRef.current = camVideo;

    return () => {
      liveSpeechRef.current?.stop();
      mixer.dispose();
      screenCleanupRef.current?.();
      screenStreamRef.current?.getTracks().forEach((t) => t.stop());
      cameraStreamRef.current?.getTracks().forEach((t) => t.stop());
      micStreamRef.current?.getTracks().forEach((t) => t.stop());
      testPatternCleanupRef.current?.();
      if (countdownTimerRef.current) window.clearInterval(countdownTimerRef.current);
    };
  }, []);

  // Device enumeration
  const refreshDevices = useCallback(async () => {
    if (!navigator.mediaDevices?.enumerateDevices) return;
    try {
      const all = await navigator.mediaDevices.enumerateDevices();
      const vids = all
        .filter((d) => d.kind === 'videoinput')
        .map((d, idx) => ({
          deviceId: d.deviceId,
          label: d.label || `Cámara ${idx + 1}`,
        }));
      const auds = all
        .filter((d) => d.kind === 'audioinput')
        .map((d, idx) => ({
          deviceId: d.deviceId,
          label: d.label || `Micrófono ${idx + 1}`,
        }));

      setVideoDevices(vids);
      setAudioDevices(auds);

      setSelectedCameraId((prev) =>
        prev && vids.some((v) => v.deviceId === prev) ? prev : vids[0]?.deviceId ?? ''
      );
      setSelectedMicId((prev) =>
        prev && auds.some((a) => a.deviceId === prev) ? prev : auds[0]?.deviceId ?? ''
      );
    } catch {
      // Ignore enumeration errors before permission
    }
  }, []);

  useEffect(() => {
    void refreshDevices();
    navigator.mediaDevices?.addEventListener?.('devicechange', refreshDevices);
    return () => {
      navigator.mediaDevices?.removeEventListener?.('devicechange', refreshDevices);
    };
  }, [refreshDevices]);

  // Sync audio mixer gains when sliders or mutes change
  useEffect(() => {
    audioMixerRef.current?.updateMicConfig(micEnabled, micVolume);
  }, [micEnabled, micVolume]);

  useEffect(() => {
    audioMixerRef.current?.updateSystemConfig(sysAudioEnabled, sysVolume);
  }, [sysAudioEnabled, sysVolume]);

  // Live VU meter polling
  useEffect(() => {
    const id = window.setInterval(() => {
      if (!audioMixerRef.current) return;
      const levels = audioMixerRef.current.getLevels();
      setMicLevel(levels.mic);
      setSysLevel(levels.system);
    }, 60);
    return () => window.clearInterval(id);
  }, []);

  // Start Microphone capture
  const startMicCapture = useCallback(
    async (deviceId?: string) => {
      if (!navigator.mediaDevices?.getUserMedia) return;
      micStreamRef.current?.getTracks().forEach((t) => t.stop());
      micStreamRef.current = null;

      try {
        const stream = await navigator.mediaDevices.getUserMedia({
          audio: deviceId
            ? {
                deviceId: { exact: deviceId },
                echoCancellation: true,
                noiseSuppression: true,
                autoGainControl: true,
              }
            : {
                echoCancellation: true,
                noiseSuppression: true,
                autoGainControl: true,
              },
          video: false,
        });
        micStreamRef.current = stream;
        audioMixerRef.current?.setMicStream(stream);
        void refreshDevices();
      } catch {
        audioMixerRef.current?.setMicStream(null);
      }
    },
    [refreshDevices]
  );

  // Stop camera stream cleanly
  const stopCameraCapture = useCallback(() => {
    testPatternCleanupRef.current?.();
    testPatternCleanupRef.current = null;
    cameraStreamRef.current?.getTracks().forEach((t) => t.stop());
    cameraStreamRef.current = null;
    if (cameraVideoRef.current) {
      cameraVideoRef.current.srcObject = null;
    }
    setHasCameraStream(false);
    setIsTestPatternCamera(false);
  }, []);

  // Synthetic test pattern camera for devices without webcam or testing masks
  const enableTestPatternCamera = useCallback(() => {
    stopCameraCapture();
    setCameraError(null);
    const patCanvas = document.createElement('canvas');
    patCanvas.width = 640;
    patCanvas.height = 480;
    const pctx = patCanvas.getContext('2d');

    let frame = 0;
    const drawPattern = () => {
      if (!pctx) return;
      frame += 1;
      const grad = pctx.createLinearGradient(0, 0, 640, 480);
      grad.addColorStop(0, '#1E293B');
      grad.addColorStop(1, '#0F172A');
      pctx.fillStyle = grad;
      pctx.fillRect(0, 0, 640, 480);

      // Subtle animated geometric rings simulating live camera feed
      const cx = 320 + Math.sin(frame * 0.03) * 28;
      const cy = 220 + Math.cos(frame * 0.025) * 18;
      pctx.fillStyle = '#3B82F6';
      pctx.beginPath();
      pctx.arc(cx, cy, 74, 0, Math.PI * 2);
      pctx.fill();

      pctx.fillStyle = '#E2E8F0';
      pctx.beginPath();
      pctx.arc(cx, cy - 10, 32, 0, Math.PI * 2);
      pctx.fill();

      pctx.beginPath();
      pctx.arc(cx, cy + 75, 58, Math.PI, 0);
      pctx.fill();

      pctx.fillStyle = 'rgba(248, 250, 252, 0.75)';
      pctx.font = '600 18px "Plus Jakarta Sans", sans-serif';
      pctx.textAlign = 'center';
      pctx.fillText('Cámara de prueba', 320, 430);
    };

    drawPattern();
    const timerId = window.setInterval(drawPattern, 33);
    const stream = patCanvas.captureStream(30);
    testPatternCleanupRef.current = () => {
      window.clearInterval(timerId);
    };

    cameraStreamRef.current = stream;
    if (cameraVideoRef.current) {
      cameraVideoRef.current.srcObject = stream;
      void cameraVideoRef.current.play().catch(() => undefined);
    }
    setHasCameraStream(true);
    setIsTestPatternCamera(true);
    setCameraConfig((prev) => ({ ...prev, visible: true }));
  }, [stopCameraCapture]);

  // Start real hardware camera
  const startCameraCapture = useCallback(
    async (deviceId?: string) => {
      if (!navigator.mediaDevices?.getUserMedia) {
        setCameraError('Tu navegador no admite acceso a cámara.');
        return;
      }
      stopCameraCapture();
      setCameraError(null);

      try {
        const stream = await navigator.mediaDevices.getUserMedia({
          video: deviceId
            ? {
                deviceId: { exact: deviceId },
                width: { ideal: 1280 },
                height: { ideal: 720 },
              }
            : {
                width: { ideal: 1280 },
                height: { ideal: 720 },
              },
          audio: false,
        });

        cameraStreamRef.current = stream;
        if (cameraVideoRef.current) {
          cameraVideoRef.current.srcObject = stream;
          await cameraVideoRef.current.play().catch(() => undefined);
        }
        setHasCameraStream(true);
        setIsTestPatternCamera(false);
        setCameraConfig((prev) => ({ ...prev, visible: true }));
        void refreshDevices();
      } catch (err) {
        const name = err instanceof Error ? err.name : '';
        if (name === 'NotAllowedError' || name === 'PermissionDeniedError') {
          setCameraError(
            'Permiso de cámara denegado. Puedes habilitarlo en tu navegador o usar la señal de prueba.'
          );
        } else if (name === 'NotFoundError' || name === 'DevicesNotFoundError') {
          setCameraError(
            'No se encontró una cámara física conectada. Puedes usar la señal de prueba para probar máscaras.'
          );
        } else {
          setCameraError('No se pudo iniciar la cámara seleccionada.');
        }
      }
    },
    [refreshDevices, stopCameraCapture]
  );

  // Switch camera device when user changes select
  const handleSelectCameraId = (id: string) => {
    setSelectedCameraId(id);
    if (hasCameraStream || id) {
      void startCameraCapture(id);
    }
  };

  // Switch microphone device when user changes select
  const handleSelectMicId = (id: string) => {
    setSelectedMicId(id);
    if (micEnabled) {
      void startMicCapture(id);
    }
  };

  // Start Mic automatically when mic is enabled and user interacts
  const handleToggleMic = () => {
    setMicEnabled((prev) => {
      const next = !prev;
      if (next && !micStreamRef.current) {
        void startMicCapture(selectedMicId || undefined);
      }
      return next;
    });
  };

  const stopScreenCapture = useCallback(() => {
    screenCleanupRef.current?.();
    screenCleanupRef.current = null;
    screenStreamRef.current?.getTracks().forEach((t) => t.stop());
    screenStreamRef.current = null;
    if (screenVideoRef.current) {
      screenVideoRef.current.srcObject = null;
      screenVideoRef.current.removeAttribute('src');
    }
    setHasScreenStream(false);
    setHasSystemAudioTrack(false);
    setScreenSourceKind('none');
    audioMixerRef.current?.setSystemStream(null);
  }, []);

  // Demo desktop canvas source (works even inside restricted iframes)
  const enableDemoScreen = useCallback(
    (modeOverride?: CaptureMode) => {
      const targetMode = modeOverride ?? captureMode;
      stopScreenCapture();
      setBannerError(null);

      const demoCanvas = document.createElement('canvas');
      demoCanvas.width = 1920;
      demoCanvas.height = 1080;
      const dctx = demoCanvas.getContext('2d');

      let tick = 0;
      const renderDemo = () => {
        if (!dctx) return;
        tick += 1;
        // Desktop backdrop
        const bg = dctx.createLinearGradient(0, 0, 1920, 1080);
        bg.addColorStop(0, '#0F172A');
        bg.addColorStop(1, '#1E293B');
        dctx.fillStyle = bg;
        dctx.fillRect(0, 0, 1920, 1080);

        // Simulated Window 1: Code / Editor
        dctx.fillStyle = '#111827';
        dctx.strokeStyle = 'rgba(255,255,255,0.12)';
        dctx.lineWidth = 2;
        dctx.beginPath();
        dctx.roundRect(110, 95, 1040, 820, 16);
        dctx.fill();
        dctx.stroke();

        dctx.fillStyle = '#1F2937';
        dctx.fillRect(110, 95, 1040, 48);
        dctx.fillStyle = '#94A3B8';
        dctx.font = '600 18px "Plus Jakarta Sans", sans-serif';
        dctx.fillText('Proyecto Web — Editor principal', 140, 126);

        // Animated code/content bars
        for (let i = 0; i < 12; i++) {
          const w = 240 + ((Math.sin(i * 1.7 + tick * 0.015) + 1) * 0.5) * 520;
          dctx.fillStyle = i % 3 === 0 ? '#3B82F6' : i % 3 === 1 ? '#334155' : '#475569';
          dctx.fillRect(150, 190 + i * 54, w, 18);
        }

        // Simulated Window 2: Preview / Dashboard
        dctx.fillStyle = '#0B1120';
        dctx.strokeStyle = 'rgba(59,130,246,0.35)';
        dctx.beginPath();
        dctx.roundRect(1190, 140, 620, 740, 16);
        dctx.fill();
        dctx.stroke();

        dctx.fillStyle = '#172554';
        dctx.fillRect(1190, 140, 620, 48);
        dctx.fillStyle = '#E2E8F0';
        dctx.font = '600 18px "Plus Jakarta Sans", sans-serif';
        dctx.fillText('Vista previa de ventana', 1220, 171);

        // Animated pulse wave graph inside window 2
        dctx.strokeStyle = '#38BDF8';
        dctx.lineWidth = 4;
        dctx.beginPath();
        for (let x = 0; x <= 540; x += 12) {
          const y = 420 + Math.sin(x * 0.025 + tick * 0.08) * 65;
          if (x === 0) dctx.moveTo(1230 + x, y);
          else dctx.lineTo(1230 + x, y);
        }
        dctx.stroke();

        dctx.fillStyle = 'rgba(226,232,240,0.65)';
        dctx.font = '500 20px "DM Sans", sans-serif';
        dctx.fillText(
          'Escena de demostración · Selecciona «Área libre» para recortar una ventana',
          110,
          990
        );
      };

      renderDemo();
      const timerId = window.setInterval(renderDemo, 33);
      const stream = demoCanvas.captureStream(30);
      screenCleanupRef.current = () => {
        window.clearInterval(timerId);
      };
      screenStreamRef.current = stream;

      if (screenVideoRef.current) {
        screenVideoRef.current.srcObject = stream;
        void screenVideoRef.current.play().catch(() => undefined);
      }

      setSourceSize({ width: 1920, height: 1080 });
      setHasScreenStream(true);
      setScreenSourceKind('demo');
      setHasSystemAudioTrack(false);

      if (targetMode === 'custom-area') {
        setCropBackup(cropRectRef.current);
        setIsEditingCrop(true);
      } else {
        setIsEditingCrop(false);
      }
    },
    [captureMode, stopScreenCapture]
  );

  // Load local video or image file as screen/background source
  const loadMediaFileAsScreen = useCallback(
    async (file: File) => {
      stopScreenCapture();
      setBannerError(null);

      if (file.type.startsWith('image/')) {
        const imgUrl = URL.createObjectURL(file);
        const img = new Image();
        img.onload = () => {
          const w = roundEven(Math.min(1920, img.naturalWidth || 1920));
          const h = roundEven(Math.min(1080, img.naturalHeight || 1080));
          const c = document.createElement('canvas');
          c.width = w;
          c.height = h;
          const ctx = c.getContext('2d');
          const draw = () => {
            ctx?.drawImage(img, 0, 0, w, h);
          };
          draw();
          const id = window.setInterval(draw, 250);
          const stream = c.captureStream(10);
          screenCleanupRef.current = () => {
            window.clearInterval(id);
            URL.revokeObjectURL(imgUrl);
          };
          screenStreamRef.current = stream;
          if (screenVideoRef.current) {
            screenVideoRef.current.srcObject = stream;
            void screenVideoRef.current.play().catch(() => undefined);
          }
          setSourceSize({ width: w, height: h });
          setHasScreenStream(true);
          setScreenSourceKind('file');
          if (captureModeRef.current === 'custom-area') {
            setCropBackup(cropRectRef.current);
            setIsEditingCrop(true);
          }
        };
        img.src = imgUrl;
        return;
      }

      if (file.type.startsWith('video/')) {
        const vidUrl = URL.createObjectURL(file);
        if (screenVideoRef.current) {
          const sv = screenVideoRef.current;
          sv.srcObject = null;
          sv.src = vidUrl;
          sv.loop = true;
          sv.muted = true;
          sv.onloadedmetadata = () => {
            setSourceSize({
              width: sv.videoWidth || 1920,
              height: sv.videoHeight || 1080,
            });
          };
          await sv.play().catch(() => undefined);
          screenCleanupRef.current = () => {
            URL.revokeObjectURL(vidUrl);
          };
          setHasScreenStream(true);
          setScreenSourceKind('file');
          if (captureModeRef.current === 'custom-area') {
            setCropBackup(cropRectRef.current);
            setIsEditingCrop(true);
          }
        }
      }
    },
    [stopScreenCapture]
  );

  // Screen / Window / Custom Area capture
  const startScreenCapture = useCallback(
    async (modeOverride?: CaptureMode) => {
      const targetMode = modeOverride ?? captureMode;
      setBannerError(null);

      if (!navigator.mediaDevices?.getDisplayMedia) {
        setScreenBlockedByIframe(true);
        setBannerError(
          'Este entorno no expone getDisplayMedia en el iframe. Abre la app en una nueva pestaña o usa la escena demo / archivo local.'
        );
        return;
      }

      const tryDisplayMedia = async (opts: DisplayMediaStreamOptions) => {
        return navigator.mediaDevices.getDisplayMedia(opts);
      };

      const startTime = performance.now();
      let stream: MediaStream | null = null;
      let lastError: unknown = null;

      try {
        stream = await tryDisplayMedia({
          video: {
            displaySurface: targetMode === 'window' ? 'window' : 'monitor',
            frameRate: { ideal: fps },
          } as MediaTrackConstraints,
          audio: true,
        });
      } catch (err) {
        lastError = err;
        const name = err instanceof Error ? err.name : '';
        if (name === 'TypeError' || name === 'OverconstrainedError') {
          try {
            stream = await tryDisplayMedia({ video: true, audio: true });
          } catch (err2) {
            lastError = err2;
            const n2 = err2 instanceof Error ? err2.name : '';
            if (n2 === 'TypeError' || n2 === 'OverconstrainedError') {
              try {
                stream = await tryDisplayMedia({ video: true, audio: false });
              } catch (err3) {
                lastError = err3;
              }
            }
          }
        }
      }

      if (!stream) {
        const elapsed = performance.now() - startTime;
        const errName = lastError instanceof Error ? lastError.name : '';
        const errMsg =
          lastError instanceof Error ? lastError.message.toLowerCase() : '';

        const isPolicyBlocked =
          errMsg.includes('policy') ||
          errMsg.includes('disallowed') ||
          (errName === 'NotAllowedError' && elapsed < 140);

        if (isPolicyBlocked) {
          setScreenBlockedByIframe(true);
          setBannerError(
            'La vista previa incrustada bloquea la captura de pantalla del navegador (display-capture). Ábrela en una pestaña nueva para elegir pantalla/ventana real o usa la escena de demostración.'
          );
        } else if (errName === 'NotAllowedError' || errName === 'AbortError') {
          setBannerError(
            'Selección de pantalla cancelada. Vuelve a hacer clic en Pantalla, Ventana o Área libre cuando quieras elegir.'
          );
        } else {
          setBannerError(
            'No se pudo iniciar la captura de pantalla en este navegador.'
          );
        }
        return;
      }

      setScreenBlockedByIframe(false);
      stopScreenCapture();
      screenStreamRef.current = stream;

      const videoTrack = stream.getVideoTracks()[0];
      const audioTracks = stream.getAudioTracks();
      setHasSystemAudioTrack(audioTracks.length > 0);
      audioMixerRef.current?.setSystemStream(stream);

      if (screenVideoRef.current) {
        screenVideoRef.current.srcObject = stream;
        screenVideoRef.current.onloadedmetadata = () => {
          const vw = screenVideoRef.current?.videoWidth || 1920;
          const vh = screenVideoRef.current?.videoHeight || 1080;
          setSourceSize({ width: vw, height: vh });
        };
        await screenVideoRef.current.play().catch(() => undefined);
      }

      const settings = videoTrack?.getSettings();
      if (settings?.width && settings?.height) {
        setSourceSize({ width: settings.width, height: settings.height });
      }

      if (videoTrack) {
        videoTrack.onended = () => {
          setHasScreenStream(false);
          setScreenSourceKind('none');
          setHasSystemAudioTrack(false);
          audioMixerRef.current?.setSystemStream(null);
          setIsEditingCrop(false);
        };
      }

      setHasScreenStream(true);
      setScreenSourceKind('display');
      if (targetMode === 'custom-area') {
        setCropBackup(cropRectRef.current);
        setIsEditingCrop(true);
      } else {
        setIsEditingCrop(false);
      }

      // Ensure mic stream is also initialized if enabled
      if (micEnabled && !micStreamRef.current) {
        void startMicCapture(selectedMicId || undefined);
      }
    },
    [captureMode, fps, micEnabled, selectedMicId, startMicCapture, stopScreenCapture]
  );

  const handleSelectCaptureMode = (mode: CaptureMode) => {
    const previousMode = captureMode;
    setCaptureMode(mode);

    if (mode === 'camera-only') {
      setIsEditingCrop(false);
      if (!hasCameraStream) {
        void startCameraCapture(selectedCameraId || undefined);
      }
      return;
    }

    if (mode === 'custom-area') {
      if (!hasScreenStream) {
        void startScreenCapture('custom-area');
      } else {
        setCropBackup(cropRect);
        setIsEditingCrop(true);
      }
      return;
    }

    // Monitor or Window: prompt picker if no stream yet OR switching between monitor <-> window
    setIsEditingCrop(false);
    if (!hasScreenStream || (screenSourceKind === 'display' && mode !== previousMode)) {
      void startScreenCapture(mode);
    }
  };

  // Real-time Canvas Compositor Loop
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    if (canvas.width !== outputWidth) canvas.width = outputWidth;
    if (canvas.height !== outputHeight) canvas.height = outputHeight;

    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const drawFrame = () => {
      const cw = canvas.width;
      const ch = canvas.height;
      const mode = captureModeRef.current;
      const editingCrop = isEditingCropRef.current;
      const screenReady =
        hasScreenStreamRef.current &&
        screenVideoRef.current &&
        screenVideoRef.current.readyState >= 2;
      const camReady =
        hasCameraStreamRef.current &&
        cameraVideoRef.current &&
        cameraVideoRef.current.readyState >= 2;

      ctx.clearRect(0, 0, cw, ch);
      ctx.fillStyle = '#0D1016';
      ctx.fillRect(0, 0, cw, ch);

      // 1. Draw Screen / Window / Cropped Region
      if (mode !== 'camera-only' && screenReady && screenVideoRef.current) {
        const sv = screenVideoRef.current;
        const svW = sv.videoWidth || sourceSizeRef.current.width;
        const svH = sv.videoHeight || sourceSizeRef.current.height;
        ctx.imageSmoothingEnabled = true;
        ctx.imageSmoothingQuality = 'high';

        if (mode === 'custom-area' && !editingCrop) {
          const cr = cropRectRef.current;
          const sx = cr.x * svW;
          const sy = cr.y * svH;
          const sw = Math.max(2, cr.width * svW);
          const sh = Math.max(2, cr.height * svH);
          ctx.drawImage(sv, sx, sy, sw, sh, 0, 0, cw, ch);
        } else {
          ctx.drawImage(sv, 0, 0, svW, svH, 0, 0, cw, ch);
        }
      }

      // 2. Draw Masked Camera Overlay
      const camCfg = cameraConfigRef.current;
      if (camCfg.visible && camReady && cameraVideoRef.current && !editingCrop) {
        const cv = cameraVideoRef.current;
        const cvW = cv.videoWidth || 640;
        const cvH = cv.videoHeight || 480;

        const box = getCameraBoxDimensions(cw, ch, camCfg);

        // Cover-crop camera feed into box preserving aspect ratio
        const boxAspect = box.width / box.height;
        const vidAspect = cvW / cvH;
        let sx = 0;
        let sy = 0;
        let sw = cvW;
        let sh = cvH;
        if (vidAspect > boxAspect) {
          sw = cvH * boxAspect;
          sx = (cvW - sw) / 2;
        } else {
          sh = cvW / boxAspect;
          sy = (cvH - sh) / 2;
        }

        ctx.save();
        ctx.globalAlpha = camCfg.opacity;

        // Optional shadow on mask silhouette
        if (camCfg.shadow) {
          ctx.save();
          ctx.shadowColor = 'rgba(0, 0, 0, 0.52)';
          ctx.shadowBlur = Math.max(12, cw * 0.015);
          ctx.shadowOffsetX = 0;
          ctx.shadowOffsetY = Math.max(4, cw * 0.005);
          traceMaskPath(ctx, box.x, box.y, box.width, box.height, camCfg);
          ctx.lineWidth = Math.max(2, camCfg.borderWidth * (cw / 1280));
          ctx.strokeStyle =
            camCfg.borderWidth > 0 ? camCfg.borderColor : 'rgba(0,0,0,0.35)';
          ctx.stroke();
          ctx.restore();
        }

        // Clip and draw camera video
        ctx.save();
        traceMaskPath(ctx, box.x, box.y, box.width, box.height, camCfg);
        ctx.clip();

        if (camCfg.mirror) {
          ctx.translate(box.x + box.width, box.y);
          ctx.scale(-1, 1);
          ctx.drawImage(cv, sx, sy, sw, sh, 0, 0, box.width, box.height);
        } else {
          ctx.drawImage(cv, sx, sy, sw, sh, box.x, box.y, box.width, box.height);
        }
        ctx.restore();

        // Crisp border ring over masked camera
        if (camCfg.borderWidth > 0) {
          traceMaskPath(ctx, box.x, box.y, box.width, box.height, camCfg);
          ctx.lineWidth = camCfg.borderWidth * (cw / 1280);
          ctx.strokeStyle = camCfg.borderColor;
          ctx.stroke();
        }

        ctx.restore();
      }
    };

    drawFrameRef.current = drawFrame;

    if (recordingState === 'recording' || recordingState === 'paused') {
      // Background-safe Web Worker loop so recording never stalls if user switches windows
      const stopWorker = createFrameTicker(fps, drawFrame);
      return stopWorker;
    }

    let rafId = 0;
    const loop = () => {
      drawFrame();
      rafId = window.requestAnimationFrame(loop);
    };
    rafId = window.requestAnimationFrame(loop);
    return () => window.cancelAnimationFrame(rafId);
  }, [outputWidth, outputHeight, fps, recordingState]);

  // Recording elapsed time ticker
  useEffect(() => {
    if (recordingState !== 'recording') return;
    const id = window.setInterval(() => {
      setElapsedMs(accumulatedMsRef.current + (Date.now() - segmentStartMsRef.current));
    }, 100);
    return () => window.clearInterval(id);
  }, [recordingState]);

  const canStartRecording =
    (captureMode === 'camera-only' && hasCameraStream) ||
    (captureMode !== 'camera-only' && (hasScreenStream || hasCameraStream));

  const beginActualRecording = useCallback(async () => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    setBannerError(null);
    await audioMixerRef.current?.resumeAsync();

    // Draw a fresh frame before captureStream so frame 0 is immediately populated
    drawFrameRef.current?.();

    const canvasStream = canvas.captureStream(fps);
    const audioStream = audioMixerRef.current?.getOutputStream();
    const tracks: MediaStreamTrack[] = [...canvasStream.getVideoTracks()];
    if (audioStream) {
      tracks.push(...audioStream.getAudioTracks());
    }

    const combinedStream = new MediaStream(tracks);
    const mimeType = pickSupportedRecorderMime();
    const options: MediaRecorderOptions = {
      videoBitsPerSecond: captureBitrate,
    };
    if (mimeType) {
      options.mimeType = mimeType;
    }

    let recorder: MediaRecorder;
    try {
      recorder = new MediaRecorder(combinedStream, options);
    } catch {
      recorder = new MediaRecorder(combinedStream);
    }

    recordedChunksRef.current = [];
    accumulatedMsRef.current = 0;
    segmentStartMsRef.current = Date.now();
    setElapsedMs(0);
    liveCuesRef.current = [];
    setLiveCues([]);
    setInterimSubtitleText('');

    recorder.ondataavailable = (e) => {
      if (e.data && e.data.size > 0) {
        recordedChunksRef.current.push(e.data);
      }
    };

    recorder.onstop = () => {
      liveSpeechRef.current?.stop();
      liveSpeechRef.current = null;
      setInterimSubtitleText('');

      const totalMs = accumulatedMsRef.current;
      const finalMime = recorder.mimeType || mimeType || 'video/webm';
      const blob = new Blob(recordedChunksRef.current, { type: finalMime });
      const url = URL.createObjectURL(blob);
      const id = crypto.randomUUID();
      const clipStyle: SubtitleStyle = { ...subtitleStyleRef.current };
      const snapshotCues = liveCuesRef.current.map((c) => ({ ...c }));
      const hasAudio = tracks.some((t) => t.kind === 'audio');

      setClips((prev) => {
        const clipNumber = prev.length + 1;
        const newClip: RecordingClip = {
          id,
          name: `Grabación ${String(clipNumber).padStart(2, '0')}`,
          blob,
          url,
          durationMs: totalMs,
          width: canvas.width,
          height: canvas.height,
          createdAt: Date.now(),
          mimeType: finalMime,
          hasAudio,
          subtitles: snapshotCues,
          subtitleStyle: clipStyle,
          burnSubtitlesOnExport: clipStyle.enabled,
        };
        return [newClip, ...prev];
      });
      liveCuesRef.current = [];
      setLiveCues([]);
      setSelectedClipId(id);
      setExportFormat('native');
      setInspectorTab('export');
      recordingStateRef.current = 'idle';
      setRecordingState('idle');

      // If local Whisper engine is selected and subtitles are enabled, run automatic transcription in browser
      if (clipStyle.enabled && subtitleEngineRef.current === 'whisper-local' && hasAudio) {
        setWhisperStatusText('Transcribiendo subtítulos con Whisper local...');
        void transcribeClipWithBrowserWhisper(
          blob,
          subtitleLanguageRef.current,
          (msg) => setWhisperStatusText(msg)
        )
          .then((cues) => {
            setClips((prev) =>
              prev.map((c) => (c.id === id ? { ...c, subtitles: cues } : c))
            );
            setWhisperStatusText(null);
          })
          .catch((err) => {
            setWhisperStatusText(null);
            setBannerError(
              err instanceof Error
                ? `Whisper local: ${err.message}`
                : 'No se pudo transcribir con Whisper local.'
            );
          });
      }
    };

    mediaRecorderRef.current = recorder;
    recorder.start(1000);
    recordingStateRef.current = 'recording';
    setRecordingState('recording');

    // Start Chrome/Chromium live voice dictation if enabled
    if (
      subtitleStyleRef.current.enabled &&
      subtitleEngineRef.current === 'webspeech' &&
      isWebSpeechSupported()
    ) {
      const dictator = new LiveSpeechDictator({
        lang: subtitleLanguageRef.current,
        getElapsedMs: () =>
          accumulatedMsRef.current +
          (recordingStateRef.current === 'recording'
            ? Date.now() - segmentStartMsRef.current
            : 0),
        onInterim: (text) => setInterimSubtitleText(text),
        onCuesCommitted: (newCues) => {
          const next = [...liveCuesRef.current, ...newCues];
          liveCuesRef.current = next;
          setLiveCues(next);
          setInterimSubtitleText('');
        },
        onError: (msg) => setBannerError(msg),
      });
      liveSpeechRef.current = dictator;
      dictator.start();
    }
  }, [captureBitrate, fps]);

  const handleStartRecording = useCallback(() => {
    if (!canStartRecording || recordingState !== 'idle') return;

    // Ensure AudioContext resumes inside direct user gesture and close crop mode before capture starts
    void audioMixerRef.current?.resumeAsync();
    if (isEditingCropRef.current) {
      setIsEditingCrop(false);
    }

    if (micEnabled && !micStreamRef.current) {
      void startMicCapture(selectedMicId || undefined);
    }

    if (!useCountdown) {
      window.requestAnimationFrame(() => {
        void beginActualRecording();
      });
      return;
    }

    setRecordingState('countdown');
    setCountdownSeconds(3);
    let remaining = 3;
    countdownTimerRef.current = window.setInterval(() => {
      remaining -= 1;
      if (remaining <= 0) {
        if (countdownTimerRef.current) {
          window.clearInterval(countdownTimerRef.current);
          countdownTimerRef.current = null;
        }
        void beginActualRecording();
      } else {
        setCountdownSeconds(remaining);
      }
    }, 1000);
  }, [
    beginActualRecording,
    canStartRecording,
    micEnabled,
    recordingState,
    selectedMicId,
    startMicCapture,
    useCountdown,
  ]);

  const handlePauseRecording = useCallback(() => {
    const rec = mediaRecorderRef.current;
    if (!rec || rec.state !== 'recording') return;
    rec.pause();
    liveSpeechRef.current?.pause();
    accumulatedMsRef.current += Date.now() - segmentStartMsRef.current;
    setElapsedMs(accumulatedMsRef.current);
    recordingStateRef.current = 'paused';
    setRecordingState('paused');
  }, []);

  const handleResumeRecording = useCallback(() => {
    const rec = mediaRecorderRef.current;
    if (!rec || rec.state !== 'paused') return;
    segmentStartMsRef.current = Date.now();
    rec.resume();
    liveSpeechRef.current?.resume();
    recordingStateRef.current = 'recording';
    setRecordingState('recording');
  }, []);

  const handleStopRecording = useCallback(() => {
    if (recordingState === 'countdown') {
      if (countdownTimerRef.current) {
        window.clearInterval(countdownTimerRef.current);
        countdownTimerRef.current = null;
      }
      recordingStateRef.current = 'idle';
      setRecordingState('idle');
      return;
    }

    const rec = mediaRecorderRef.current;
    if (!rec || rec.state === 'inactive') return;
    if (rec.state === 'recording') {
      accumulatedMsRef.current += Date.now() - segmentStartMsRef.current;
      setElapsedMs(accumulatedMsRef.current);
    }
    liveSpeechRef.current?.stop();
    setInterimSubtitleText('');
    rec.stop();
  }, [recordingState]);

  // Keyboard shortcuts
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.tagName === 'SELECT')
      ) {
        return;
      }
      const key = e.key.toLowerCase();
      if (key === 'r') {
        if (recordingState === 'idle') handleStartRecording();
        else handleStopRecording();
      } else if (key === 'p') {
        if (recordingState === 'recording') handlePauseRecording();
        else if (recordingState === 'paused') handleResumeRecording();
      } else if (key === 'm') {
        handleToggleMic();
      } else if (key === 'c') {
        setCameraConfig((prev) => ({ ...prev, visible: !prev.visible }));
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  });

  // Export Clip (burns edited subtitles only at export time when enabled, then delivers native or transcoded format)
  const exportClipWithFormat = async (clip: RecordingClip, format: ExportFormat) => {
    setExportError(null);
    setIsExporting(true);
    setExportingClipId(clip.id);

    const safeFileBase =
      clip.name
        .trim()
        .toLowerCase()
        .replace(/[^a-z0-9-_]+/gi, '-')
        .replace(/^-+|-+$/g, '') || 'grabacion';

    try {
      const willBurnSubtitles =
        clip.burnSubtitlesOnExport &&
        clip.subtitles.length > 0 &&
        clip.subtitleStyle.enabled;

      let sourceBlob = clip.blob;
      if (willBurnSubtitles) {
        setExportStatusText('Incrustando subtítulos en el video...');
        sourceBlob = await burnSubtitlesIntoVideo(clip, (status) =>
          setExportStatusText(status)
        );
      }

      if (format === 'native') {
        const nativeExt = getNativeExtensionFromMime(sourceBlob.type || clip.mimeType);
        setExportStatusText(`Preparando descarga (${nativeExt.toUpperCase()})...`);
        triggerBlobDownload(sourceBlob, `${safeFileBase}.${nativeExt}`);
        return;
      }

      const canTryServer =
        typeof window !== 'undefined' && !window.location.hostname.endsWith('.github.io');

      if (canTryServer) {
        setExportStatusText(`Convirtiendo a ${format.toUpperCase()}...`);
        const params = new URLSearchParams({
          format,
          quality: exportQuality,
          name: safeFileBase,
        });

        try {
          const response = await fetch(`/api/convert?${params.toString()}`, {
            method: 'POST',
            headers: {
              'Content-Type': 'application/octet-stream',
            },
            body: sourceBlob,
          });

          const contentType = response.headers.get('content-type') || '';
          const isMediaResponse =
            response.ok &&
            (contentType.startsWith('video/') ||
              contentType.startsWith('image/gif') ||
              contentType.includes('octet-stream'));

          if (isMediaResponse) {
            const convertedBlob = await response.blob();
            triggerBlobDownload(convertedBlob, `${safeFileBase}.${format}`);
            return;
          }

          if (response.status !== 404 && response.status !== 405 && !response.ok) {
            let errMessage = 'No se pudo completar la conversión del video.';
            try {
              const json = (await response.json()) as { error?: string };
              if (json.error) errMessage = json.error;
            } catch {
              // ignore
            }
            throw new Error(errMessage);
          }
        } catch (serverErr) {
          // Fall through to browser WebAssembly FFmpeg if endpoint is unreachable
          if (serverErr instanceof Error && serverErr.message !== 'Failed to fetch') {
            throw serverErr;
          }
        }
      }

      // Client-side WebAssembly FFmpeg conversion (static hosting / GitHub Pages)
      const convertedBlob = await convertVideoInBrowser(
        sourceBlob,
        format,
        exportQuality,
        (status) => setExportStatusText(status)
      );
      triggerBlobDownload(convertedBlob, `${safeFileBase}.${format}`);
    } catch (err) {
      setExportError(
        err instanceof Error ? err.message : 'Error al exportar el video.'
      );
    } finally {
      setIsExporting(false);
      setExportingClipId(null);
      setExportStatusText(null);
    }
  };

  const handleRenameClip = (id: string, name: string) => {
    setClips((prev) => prev.map((c) => (c.id === id ? { ...c, name } : c)));
  };

  const handleDeleteClip = (id: string) => {
    setClips((prev) => {
      const target = prev.find((c) => c.id === id);
      if (target) URL.revokeObjectURL(target.url);
      const next = prev.filter((c) => c.id !== id);
      if (selectedClipId === id) {
        setSelectedClipId(next[0]?.id ?? null);
      }
      if (editingSubtitlesClipId === id) {
        setEditingSubtitlesClipId(null);
      }
      return next;
    });
  };

  const handleUpdateClipSubtitles = (clipId: string, cues: SubtitleCue[]) => {
    setClips((prev) =>
      prev.map((c) =>
        c.id === clipId
          ? {
              ...c,
              subtitles: cues,
              burnSubtitlesOnExport: cues.length > 0 ? c.burnSubtitlesOnExport : c.burnSubtitlesOnExport,
            }
          : c
      )
    );
  };

  const handleUpdateClipStyle = (
    clipId: string,
    updater: (prev: SubtitleStyle) => SubtitleStyle
  ) => {
    setClips((prev) =>
      prev.map((c) =>
        c.id === clipId ? { ...c, subtitleStyle: updater(c.subtitleStyle) } : c
      )
    );
  };

  const handleToggleBurnSubtitlesOnExport = (clipId: string, burn: boolean) => {
    setClips((prev) =>
      prev.map((c) =>
        c.id === clipId
          ? {
              ...c,
              burnSubtitlesOnExport: burn,
              subtitleStyle: burn ? { ...c.subtitleStyle, enabled: true } : c.subtitleStyle,
            }
          : c
      )
    );
  };

  const editingSubtitlesClip =
    clips.find((c) => c.id === editingSubtitlesClipId) ?? null;

  return (
    <div className="h-screen flex flex-col bg-[#0B0D11] text-slate-100 overflow-hidden">
      <TopBar
        activeView={activeView}
        onSelectView={setActiveView}
        clipCount={clips.length}
        onOpenShortcuts={() => setShortcutsOpen(true)}
        onPickScreenSource={() => {
          setActiveView('studio');
          if (captureMode === 'camera-only') {
            setCaptureMode('monitor');
            void startScreenCapture('monitor');
          } else {
            void startScreenCapture(captureMode);
          }
        }}
        hasScreenStream={hasScreenStream}
      />

      {bannerError && (
        <div className="px-6 py-2.5 bg-amber-950/60 border-b border-amber-500/30 flex flex-wrap items-center justify-between gap-3 text-xs text-amber-100">
          <span>{bannerError}</span>
          <div className="flex items-center gap-3 shrink-0">
            {screenBlockedByIframe && (
              <>
                <a
                  href={typeof window !== 'undefined' ? window.location.href : '#'}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="px-3 py-1 font-semibold bg-blue-600 hover:bg-blue-500 text-white rounded-md transition-colors whitespace-nowrap"
                >
                  Abrir en nueva pestaña
                </a>
                <button
                  type="button"
                  onClick={() => enableDemoScreen(captureMode)}
                  className="px-3 py-1 font-medium bg-white/10 hover:bg-white/20 text-white rounded-md transition-colors whitespace-nowrap"
                >
                  Usar escena demo
                </button>
              </>
            )}
            <button
              type="button"
              onClick={() => setBannerError(null)}
              className="text-amber-300 hover:text-white underline"
            >
              Ocultar
            </button>
          </div>
        </div>
      )}

      {whisperStatusText && (
        <div className="px-6 py-2 bg-blue-950/60 border-b border-blue-500/30 text-xs text-blue-100 flex items-center justify-between gap-3">
          <span>{whisperStatusText}</span>
        </div>
      )}

      {activeView === 'studio' ? (
        <main className="flex-1 min-h-0 flex flex-col lg:flex-row gap-4 p-4 overflow-hidden">
          {/* Left / Center Dominant Studio Stage + Transport Dock */}
          <div className="flex-1 min-w-0 min-h-0 flex flex-col gap-3">
            <StageCanvas
              canvasRef={canvasRef}
              outputWidth={outputWidth}
              outputHeight={outputHeight}
              sourceWidth={sourceSize.width}
              sourceHeight={sourceSize.height}
              captureMode={captureMode}
              hasScreenStream={hasScreenStream}
              screenBlockedByIframe={screenBlockedByIframe}
              hasCameraStream={hasCameraStream}
              cameraConfig={cameraConfig}
              onChangeCameraConfig={setCameraConfig}
              cropRect={cropRect}
              onChangeCropRect={setCropRect}
              isEditingCrop={isEditingCrop}
              onConfirmCrop={() => setIsEditingCrop(false)}
              onCancelCrop={() => {
                setCropRect(cropBackup);
                setIsEditingCrop(false);
              }}
              onStartCaptureMode={(mode) => {
                setCaptureMode(mode);
                void startScreenCapture(mode);
              }}
              onEnableDemoScreen={() => enableDemoScreen(captureMode)}
              onLoadMediaFile={(file) => void loadMediaFileAsScreen(file)}
              onEnableCamera={() => void startCameraCapture(selectedCameraId || undefined)}
              recordingState={recordingState}
              countdownSeconds={countdownSeconds}
              subtitleStyle={subtitleStyle}
              onChangeSubtitleStyle={setSubtitleStyle}
              liveCues={liveCues}
              interimSubtitleText={interimSubtitleText}
              elapsedMs={elapsedMs}
              showSubtitlePreview={inspectorTab === 'subtitles'}
            />

            <TransportDock
              recordingState={recordingState}
              elapsedMs={elapsedMs}
              countdownSeconds={countdownSeconds}
              useCountdown={useCountdown}
              onToggleCountdown={() => setUseCountdown((v) => !v)}
              canStartRecording={canStartRecording}
              onStartRecording={handleStartRecording}
              onPauseRecording={handlePauseRecording}
              onResumeRecording={handleResumeRecording}
              onStopRecording={handleStopRecording}
              micEnabled={micEnabled}
              onToggleMic={handleToggleMic}
              sysAudioEnabled={sysAudioEnabled}
              hasSystemAudioTrack={hasSystemAudioTrack}
              onToggleSysAudio={() => setSysAudioEnabled((v) => !v)}
              cameraVisible={cameraConfig.visible}
              onToggleCameraVisible={() =>
                setCameraConfig((prev) => ({ ...prev, visible: !prev.visible }))
              }
              outputWidth={outputWidth}
              outputHeight={outputHeight}
              fps={fps}
            />
          </div>

          {/* Right Studio Inspector */}
          <InspectorPanel
            activeTab={inspectorTab}
            onSelectTab={setInspectorTab}
            captureMode={captureMode}
            onSelectCaptureMode={handleSelectCaptureMode}
            hasScreenStream={hasScreenStream}
            screenSourceKind={screenSourceKind}
            screenBlockedByIframe={screenBlockedByIframe}
            onPickScreen={() => void startScreenCapture(captureMode)}
            onEnableDemoScreen={() => enableDemoScreen(captureMode)}
            onLoadMediaFile={(file) => void loadMediaFileAsScreen(file)}
            onEditCrop={() => {
              setCropBackup(cropRect);
              setIsEditingCrop(true);
            }}
            videoDevices={videoDevices}
            audioDevices={audioDevices}
            selectedCameraId={selectedCameraId}
            onSelectCameraId={handleSelectCameraId}
            selectedMicId={selectedMicId}
            onSelectMicId={handleSelectMicId}
            onRefreshDevices={() => void refreshDevices()}
            hasCameraStream={hasCameraStream}
            isTestPatternCamera={isTestPatternCamera}
            onToggleCameraStream={() => {
              if (hasCameraStream) {
                stopCameraCapture();
              } else {
                void startCameraCapture(selectedCameraId || undefined);
              }
            }}
            onEnableTestPatternCamera={enableTestPatternCamera}
            cameraError={cameraError}
            micEnabled={micEnabled}
            onToggleMic={handleToggleMic}
            micVolume={micVolume}
            onChangeMicVolume={setMicVolume}
            micLevel={micLevel}
            sysAudioEnabled={sysAudioEnabled}
            hasSystemAudioTrack={hasSystemAudioTrack}
            onToggleSysAudio={() => setSysAudioEnabled((v) => !v)}
            sysVolume={sysVolume}
            onChangeSysVolume={setSysVolume}
            sysLevel={sysLevel}
            fps={fps}
            onChangeFps={setFps}
            captureBitrate={captureBitrate}
            onChangeCaptureBitrate={setCaptureBitrate}
            cameraConfig={cameraConfig}
            onChangeCameraConfig={setCameraConfig}
            clips={clips}
            selectedClipId={selectedClipId}
            onSelectClipId={setSelectedClipId}
            onRenameClip={handleRenameClip}
            exportFormat={exportFormat}
            onChangeExportFormat={setExportFormat}
            exportQuality={exportQuality}
            onChangeExportQuality={setExportQuality}
            isExporting={isExporting}
            exportStatusText={exportStatusText}
            exportError={exportError}
            onExportClip={(clip) => void exportClipWithFormat(clip, exportFormat)}
            subtitleStyle={subtitleStyle}
            onChangeSubtitleStyle={setSubtitleStyle}
            subtitleEngine={subtitleEngine}
            onChangeSubtitleEngine={setSubtitleEngine}
            subtitleLanguage={subtitleLanguage}
            onChangeSubtitleLanguage={setSubtitleLanguage}
            onOpenSubtitleEditor={(clipId) => setEditingSubtitlesClipId(clipId)}
            onToggleBurnSubtitlesOnExport={handleToggleBurnSubtitlesOnExport}
          />
        </main>
      ) : (
        <LibraryView
          clips={clips}
          onRenameClip={handleRenameClip}
          onDeleteClip={handleDeleteClip}
          onOpenSubtitleEditor={(clipId) => setEditingSubtitlesClipId(clipId)}
          onExportClipWithFormat={(clip, fmt) => void exportClipWithFormat(clip, fmt)}
          exportingClipId={exportingClipId}
          onBackToStudio={() => setActiveView('studio')}
        />
      )}

      <SubtitleEditorModal
        clip={editingSubtitlesClip}
        defaultLang={subtitleLanguage}
        onClose={() => setEditingSubtitlesClipId(null)}
        onUpdateClipSubtitles={handleUpdateClipSubtitles}
        onUpdateClipStyle={handleUpdateClipStyle}
        onToggleBurnOnExport={handleToggleBurnSubtitlesOnExport}
      />

      <ShortcutsModal open={shortcutsOpen} onClose={() => setShortcutsOpen(false)} />
    </div>
  );
}
