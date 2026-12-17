import { ArrayBufferTarget, Muxer } from 'webm-muxer';
import type { RecordingClip } from '../types/studio';
import { createFrameTicker } from './compositorWorker';
import { drawSubtitleOnCanvas } from './subtitleRenderer';

function roundEven(val: number): number {
  return Math.max(2, Math.round(val / 2) * 2);
}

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

export function isFastWebCodecsBurnSupported(): boolean {
  return (
    typeof window !== 'undefined' &&
    'VideoEncoder' in window &&
    'AudioEncoder' in window &&
    'VideoFrame' in window &&
    'AudioData' in window &&
    typeof HTMLVideoElement !== 'undefined' &&
    'requestVideoFrameCallback' in HTMLVideoElement.prototype
  );
}

async function decodeAudioAt48k(blob: Blob): Promise<AudioBuffer | null> {
  const arrayBuffer = await blob.arrayBuffer();
  const decodeCtx = new AudioContext();
  try {
    const decoded = await decodeCtx.decodeAudioData(arrayBuffer);
    if (decoded.length === 0 || decoded.numberOfChannels === 0) {
      return null;
    }
    if (decoded.sampleRate === 48000) {
      return decoded;
    }
    const targetRate = 48000;
    const channels = Math.min(2, decoded.numberOfChannels);
    const targetLength = Math.max(1, Math.ceil(decoded.duration * targetRate));
    const offline = new OfflineAudioContext(channels, targetLength, targetRate);
    const src = offline.createBufferSource();
    src.buffer = decoded;
    src.connect(offline.destination);
    src.start(0);
    return await offline.startRendering();
  } catch {
    return null;
  } finally {
    await decodeCtx.close().catch(() => undefined);
  }
}

async function pickWebCodecsVideoConfig(
  width: number,
  height: number
): Promise<{ webCodecsCodec: string; muxerCodec: 'V_VP9' | 'V_VP8' } | null> {
  const candidates: { webCodecsCodec: string; muxerCodec: 'V_VP9' | 'V_VP8' }[] = [
    { webCodecsCodec: 'vp09.00.10.08', muxerCodec: 'V_VP9' },
    { webCodecsCodec: 'vp8', muxerCodec: 'V_VP8' },
  ];

  for (const cand of candidates) {
    try {
      const support = await VideoEncoder.isConfigSupported({
        codec: cand.webCodecsCodec,
        width,
        height,
        bitrate: 6_000_000,
        framerate: 30,
      });
      if (support.supported) {
        return cand;
      }
    } catch {
      // try next
    }
  }
  return null;
}

async function loadVideoElement(url: string): Promise<HTMLVideoElement> {
  const video = document.createElement('video');
  video.src = url;
  video.playsInline = true;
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

  return video;
}

async function burnWithWebCodecs(
  clip: RecordingClip,
  onStatus?: (msg: string) => void
): Promise<Blob> {
  onStatus?.('Preparando incrustación acelerada (WebCodecs)...');

  if (document.fonts?.ready) {
    await document.fonts.ready.catch(() => undefined);
  }

  const video = await loadVideoElement(clip.url);
  video.muted = true;
  video.volume = 0;

  const width = roundEven(video.videoWidth || clip.width || 1280);
  const height = roundEven(video.videoHeight || clip.height || 720);

  const codecSpec = await pickWebCodecsVideoConfig(width, height);
  if (!codecSpec) {
    video.removeAttribute('src');
    video.load();
    throw new Error('WEBCODECS_UNSUPPORTED');
  }

  const audioBuffer = clip.hasAudio ? await decodeAudioAt48k(clip.blob) : null;
  const audioChannels = audioBuffer ? Math.min(2, audioBuffer.numberOfChannels) : 0;

  if (audioBuffer) {
    try {
      const audioSupport = await AudioEncoder.isConfigSupported({
        codec: 'opus',
        sampleRate: 48000,
        numberOfChannels: audioChannels,
        bitrate: 128_000,
      });
      if (!audioSupport.supported) {
        throw new Error('OPUS_UNSUPPORTED');
      }
    } catch {
      video.removeAttribute('src');
      video.load();
      throw new Error('WEBCODECS_UNSUPPORTED');
    }
  }

  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    video.removeAttribute('src');
    video.load();
    throw new Error('No se pudo inicializar el lienzo de renderizado.');
  }

  const muxer = new Muxer({
    target: new ArrayBufferTarget(),
    video: {
      codec: codecSpec.muxerCodec,
      width,
      height,
      frameRate: 30,
    },
    ...(audioBuffer
      ? {
          audio: {
            codec: 'A_OPUS',
            numberOfChannels: audioChannels,
            sampleRate: 48000,
          },
        }
      : {}),
    firstTimestampBehavior: 'offset',
  });

  let encoderFailure: Error | null = null;

  const videoEncoder = new VideoEncoder({
    output: (chunk, meta) => {
      muxer.addVideoChunk(chunk, meta);
    },
    error: (err) => {
      encoderFailure = err instanceof Error ? err : new Error(String(err));
    },
  });

  videoEncoder.configure({
    codec: codecSpec.webCodecsCodec,
    width,
    height,
    bitrate: 6_000_000,
    framerate: 30,
  });

  let audioEncoder: AudioEncoder | null = null;
  if (audioBuffer) {
    audioEncoder = new AudioEncoder({
      output: (chunk, meta) => {
        muxer.addAudioChunk(chunk, meta);
      },
      error: (err) => {
        encoderFailure = err instanceof Error ? err : new Error(String(err));
      },
    });
    audioEncoder.configure({
      codec: 'opus',
      sampleRate: 48000,
      numberOfChannels: audioChannels,
      bitrate: 128_000,
    });
  }

  const totalDurationSec =
    Number.isFinite(video.duration) && video.duration > 0
      ? video.duration
      : Math.max(0.5, clip.durationMs / 1000);

  let rvfcId: number | null = null;

  try {
    // 1. Encode full audio offline in ~0.3s while video starts decoding
    if (audioBuffer && audioEncoder) {
      onStatus?.('Procesando audio e incrustando subtítulos...');
      const chunkFrames = 4800; // 100ms at 48kHz
      const totalFrames = audioBuffer.length;
      let chunkCounter = 0;

      for (let offset = 0; offset < totalFrames; offset += chunkFrames) {
        if (encoderFailure) throw encoderFailure;
        const frames = Math.min(chunkFrames, totalFrames - offset);
        const planar = new Float32Array(frames * audioChannels);
        for (let ch = 0; ch < audioChannels; ch++) {
          const chData = audioBuffer.getChannelData(ch);
          planar.set(chData.subarray(offset, offset + frames), ch * frames);
        }
        const timestampUs = Math.round((offset / 48000) * 1_000_000);
        const audioData = new AudioData({
          format: 'f32-planar',
          sampleRate: 48000,
          numberOfFrames: frames,
          numberOfChannels: audioChannels,
          timestamp: timestampUs,
          data: planar,
        });
        audioEncoder.encode(audioData);
        audioData.close();

        chunkCounter += 1;
        if (chunkCounter % 25 === 0) {
          await new Promise((r) => window.setTimeout(r, 0));
        }
      }
    }

    // 2. Decode & draw video frames up to 4x faster than real-time
    video.currentTime = 0;
    const maxRate = width * height > 1920 * 1080 ? 2.5 : 4.0;
    video.playbackRate = maxRate;

    let frameCount = 0;
    let lastTimestampUs = -1000;

    await new Promise<void>((resolve, reject) => {
      let finished = false;

      const finish = () => {
        if (finished) return;
        finished = true;
        if (rvfcId !== null) {
          video.cancelVideoFrameCallback(rvfcId);
          rvfcId = null;
        }
        resolve();
      };

      video.onended = finish;
      video.onerror = () => {
        if (!finished) {
          finished = true;
          reject(new Error('Error leyendo fotogramas durante la incrustación.'));
        }
      };

      const onVideoFrame = (_now: number, metadata: VideoFrameCallbackMetadata) => {
        if (finished) return;
        if (encoderFailure) {
          finished = true;
          reject(encoderFailure);
          return;
        }

        // Adapt speed if encoder queue fills so frames aren't dropped
        if (videoEncoder.encodeQueueSize > 8) {
          video.playbackRate = 1.5;
        } else if (videoEncoder.encodeQueueSize <= 3 && video.playbackRate !== maxRate) {
          video.playbackRate = maxRate;
        }

        const mediaSec = Number.isFinite(metadata.mediaTime)
          ? metadata.mediaTime
          : video.currentTime;
        const tsUs = Math.max(lastTimestampUs + 1000, Math.round(mediaSec * 1_000_000));
        lastTimestampUs = tsUs;

        ctx.clearRect(0, 0, width, height);
        ctx.drawImage(video, 0, 0, width, height);
        drawSubtitleOnCanvas(
          ctx,
          width,
          height,
          clip.subtitles,
          mediaSec * 1000,
          clip.subtitleStyle
        );

        const frame = new VideoFrame(canvas, { timestamp: tsUs });
        videoEncoder.encode(frame, { keyFrame: frameCount % 60 === 0 });
        frame.close();
        frameCount += 1;

        const pct = Math.min(99, Math.round((mediaSec / totalDurationSec) * 100));
        onStatus?.(`Incrustando subtítulos (modo rápido)... ${pct}%`);

        if (video.ended) {
          finish();
        } else {
          rvfcId = video.requestVideoFrameCallback(onVideoFrame);
        }
      };

      rvfcId = video.requestVideoFrameCallback(onVideoFrame);
      void video.play().catch((err) => {
        finished = true;
        reject(err instanceof Error ? err : new Error('No se pudo reproducir el video.'));
      });
    });

    if (encoderFailure) throw encoderFailure;

    onStatus?.('Finalizando archivo con subtítulos...');
    await Promise.all([
      videoEncoder.flush(),
      audioEncoder ? audioEncoder.flush() : Promise.resolve(),
    ]);
    if (encoderFailure) throw encoderFailure;

    muxer.finalize();
    return new Blob([muxer.target.buffer], { type: 'video/webm' });
  } finally {
    if (rvfcId !== null) {
      video.cancelVideoFrameCallback(rvfcId);
    }
    video.pause();
    video.removeAttribute('src');
    video.load();
    try {
      if (videoEncoder.state !== 'closed') videoEncoder.close();
    } catch {
      // ignore
    }
    try {
      if (audioEncoder && audioEncoder.state !== 'closed') audioEncoder.close();
    } catch {
      // ignore
    }
  }
}

async function burnWithMediaRecorder(
  clip: RecordingClip,
  onStatus?: (msg: string) => void
): Promise<Blob> {
  onStatus?.('Preparando incrustación de subtítulos...');

  if (document.fonts?.ready) {
    await document.fonts.ready.catch(() => undefined);
  }

  const video = await loadVideoElement(clip.url);
  video.muted = false;
  video.volume = 1;

  const width = video.videoWidth || clip.width || 1280;
  const height = video.videoHeight || clip.height || 720;

  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('No se pudo inicializar el lienzo de renderizado.');
  }

  const audioCtx = new AudioContext();
  if (audioCtx.state === 'suspended') {
    await audioCtx.resume().catch(() => undefined);
  }
  const dest = audioCtx.createMediaStreamDestination();
  const sourceNode = audioCtx.createMediaElementSource(video);
  sourceNode.connect(dest);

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

export async function burnSubtitlesIntoVideo(
  clip: RecordingClip,
  onStatus?: (msg: string) => void
): Promise<Blob> {
  if (isFastWebCodecsBurnSupported()) {
    try {
      return await burnWithWebCodecs(clip, onStatus);
    } catch (err) {
      console.warn('WebCodecs fast subtitle burn fallback to MediaRecorder:', err);
    }
  }
  return burnWithMediaRecorder(clip, onStatus);
}
