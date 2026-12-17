import type { RecordingClip } from '../types/studio';
import { createFrameTicker } from './compositorWorker';
import { drawSubtitleOnCanvas } from './subtitleRenderer';

function pickSupportedBurnMime(preferredMime: string): string {
  const candidates = [
    preferredMime,
    'video/webm;codecs=vp9,opus',
    'video/webm;codecs=vp8,opus',
    'video/webm',
    'video/mp4',
  ].filter(Boolean);

  for (const mime of candidates) {
    if (typeof MediaRecorder !== 'undefined' && MediaRecorder.isTypeSupported(mime)) {
      return mime;
    }
  }
  return '';
}

export async function burnSubtitlesIntoVideo(
  clip: RecordingClip,
  onStatus?: (msg: string) => void
): Promise<Blob> {
  onStatus?.('Preparando incrustación de subtítulos...');

  const video = document.createElement('video');
  video.src = clip.url;
  video.playsInline = true;
  video.muted = false;
  video.volume = 1;
  video.preload = 'auto';

  await new Promise<void>((resolve, reject) => {
    const onLoaded = () => {
      cleanup();
      resolve();
    };
    const onErr = () => {
      cleanup();
      reject(new Error('No se pudo cargar el video para incrustar subtítulos.'));
    };
    const cleanup = () => {
      video.removeEventListener('loadeddata', onLoaded);
      video.removeEventListener('error', onErr);
    };
    video.addEventListener('loadeddata', onLoaded);
    video.addEventListener('error', onErr);
  });

  const width = video.videoWidth || clip.width || 1280;
  const height = video.videoHeight || clip.height || 720;

  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('No se pudo inicializar el lienzo de renderizado.');
  }

  // Ensure all Google Fonts used by subtitles are ready before drawing
  if (document.fonts?.ready) {
    await document.fonts.ready.catch(() => undefined);
  }

  const audioCtx = new AudioContext();
  if (audioCtx.state === 'suspended') {
    await audioCtx.resume().catch(() => undefined);
  }
  const dest = audioCtx.createMediaStreamDestination();
  const sourceNode = audioCtx.createMediaElementSource(video);
  sourceNode.connect(dest);

  // Keepalive silent track so audio stream stays continuous
  const osc = audioCtx.createOscillator();
  const gain = audioCtx.createGain();
  gain.gain.value = 0;
  osc.connect(gain);
  gain.connect(dest);
  osc.start();

  const drawFrame = () => {
    ctx.clearRect(0, 0, width, height);
    ctx.drawImage(video, 0, 0, width, height);
    drawSubtitleOnCanvas(
      ctx,
      width,
      height,
      clip.subtitles,
      video.currentTime * 1000,
      clip.subtitleStyle
    );
  };

  video.currentTime = 0;
  drawFrame();

  const canvasStream = canvas.captureStream(30);
  const tracks: MediaStreamTrack[] = [
    ...canvasStream.getVideoTracks(),
    ...dest.stream.getAudioTracks(),
  ];
  const combinedStream = new MediaStream(tracks);
  const mimeType = pickSupportedBurnMime(clip.mimeType);

  const recorder = new MediaRecorder(combinedStream, {
    ...(mimeType ? { mimeType } : {}),
    videoBitsPerSecond: 6000000,
  });

  const chunks: Blob[] = [];
  recorder.ondataavailable = (e) => {
    if (e.data && e.data.size > 0) {
      chunks.push(e.data);
    }
  };

  const totalDurationSec =
    Number.isFinite(video.duration) && video.duration > 0
      ? video.duration
      : Math.max(0.5, clip.durationMs / 1000);

  const tickerHolder: { stop: (() => void) | null } = { stop: null };

  try {
    const resultBlob = await new Promise<Blob>((resolve, reject) => {
      let stopped = false;

      recorder.onstop = () => {
        const finalMime = recorder.mimeType || mimeType || 'video/webm';
        resolve(new Blob(chunks, { type: finalMime }));
      };

      recorder.onerror = () => {
        reject(new Error('Error al grabar el video con subtítulos incrustados.'));
      };

      const finishBurn = () => {
        if (stopped) return;
        stopped = true;
        tickerHolder.stop?.();
        tickerHolder.stop = null;
        drawFrame();
        window.setTimeout(() => {
          if (recorder.state !== 'inactive') {
            recorder.stop();
          }
        }, 120);
      };

      video.onended = finishBurn;

      tickerHolder.stop = createFrameTicker(30, () => {
        drawFrame();
        const pct = Math.min(99, Math.round((video.currentTime / totalDurationSec) * 100));
        onStatus?.(`Incrustando subtítulos... ${pct}%`);
        if (video.ended) {
          finishBurn();
        }
      });

      recorder.start(500);
      void video.play().catch((err) => {
        tickerHolder.stop?.();
        reject(err instanceof Error ? err : new Error('No se pudo reproducir el video.'));
      });
    });

    return resultBlob;
  } finally {
    tickerHolder.stop?.();
    video.pause();
    video.removeAttribute('src');
    video.load();
    try {
      osc.stop();
    } catch {
      // ignore
    }
    sourceNode.disconnect();
    await audioCtx.close().catch(() => undefined);
  }
}
