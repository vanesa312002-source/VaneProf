import { FFmpeg } from '@ffmpeg/ffmpeg';
import type { ExportQuality, TranscodeFormat } from '../types/studio';

let ffmpegInstance: FFmpeg | null = null;
let ffmpegLoadingPromise: Promise<FFmpeg> | null = null;

async function getBrowserFfmpeg(onStatus?: (msg: string) => void): Promise<FFmpeg> {
  if (ffmpegInstance && ffmpegInstance.loaded) {
    return ffmpegInstance;
  }
  if (ffmpegLoadingPromise) {
    return ffmpegLoadingPromise;
  }

  ffmpegLoadingPromise = (async () => {
    onStatus?.('Cargando motor de conversión (primera vez)...');
    const ffmpeg = new FFmpeg();
    const coreURL = new URL('./ffmpeg/ffmpeg-core.js', window.location.href).href;
    const wasmURL = new URL('./ffmpeg/ffmpeg-core.wasm', window.location.href).href;

    await ffmpeg.load({ coreURL, wasmURL });
    ffmpegInstance = ffmpeg;
    return ffmpeg;
  })();

  try {
    return await ffmpegLoadingPromise;
  } catch (err) {
    ffmpegLoadingPromise = null;
    throw err;
  }
}

const MIME_BY_FORMAT: Record<TranscodeFormat, string> = {
  mp4: 'video/mp4',
  mov: 'video/quicktime',
  mkv: 'video/x-matroska',
  webm: 'video/webm',
  avi: 'video/x-msvideo',
  gif: 'image/gif',
};

function buildBrowserArgs(
  inputName: string,
  outputName: string,
  format: TranscodeFormat,
  quality: ExportQuality
): string[] {
  const crf = quality === 'high' ? '20' : quality === 'medium' ? '25' : '30';

  switch (format) {
    case 'mp4':
    case 'mov':
      return [
        '-i',
        inputName,
        '-vf',
        'scale=trunc(iw/2)*2:trunc(ih/2)*2',
        '-vsync',
        'cfr',
        '-r',
        '30',
        '-c:v',
        'libx264',
        '-preset',
        'ultrafast',
        '-crf',
        crf,
        '-pix_fmt',
        'yuv420p',
        '-c:a',
        'aac',
        '-b:a',
        '160k',
        '-movflags',
        '+faststart',
        outputName,
      ];
    case 'mkv':
      return [
        '-i',
        inputName,
        '-vf',
        'scale=trunc(iw/2)*2:trunc(ih/2)*2',
        '-vsync',
        'cfr',
        '-r',
        '30',
        '-c:v',
        'libx264',
        '-preset',
        'ultrafast',
        '-crf',
        crf,
        '-pix_fmt',
        'yuv420p',
        '-c:a',
        'aac',
        '-b:a',
        '160k',
        outputName,
      ];
    case 'webm':
      return [
        '-i',
        inputName,
        '-vf',
        'scale=trunc(iw/2)*2:trunc(ih/2)*2',
        '-vsync',
        'cfr',
        '-r',
        '30',
        '-c:v',
        'libvpx',
        '-crf',
        quality === 'high' ? '18' : quality === 'medium' ? '26' : '34',
        '-b:v',
        '2M',
        '-c:a',
        'libopus',
        '-b:a',
        '128k',
        outputName,
      ];
    case 'avi':
      return [
        '-i',
        inputName,
        '-vf',
        'scale=trunc(iw/2)*2:trunc(ih/2)*2',
        '-vsync',
        'cfr',
        '-r',
        '30',
        '-c:v',
        'mpeg4',
        '-q:v',
        quality === 'high' ? '4' : quality === 'medium' ? '7' : '11',
        '-c:a',
        'libmp3lame',
        '-b:a',
        '160k',
        outputName,
      ];
    case 'gif': {
      const fps = quality === 'high' ? '15' : quality === 'medium' ? '12' : '10';
      const width = quality === 'high' ? '800' : quality === 'medium' ? '640' : '480';
      return [
        '-i',
        inputName,
        '-vf',
        `fps=${fps},scale=${width}:-1:flags=lanczos,split[s0][s1];[s0]palettegen[p];[s1][p]paletteuse`,
        '-loop',
        '0',
        outputName,
      ];
    }
  }
}

export async function convertVideoInBrowser(
  sourceBlob: Blob,
  format: TranscodeFormat,
  quality: ExportQuality,
  onStatus?: (msg: string) => void
): Promise<Blob> {
  const ffmpeg = await getBrowserFfmpeg(onStatus);
  const inputName = `in-${Date.now()}.webm`;
  const outputName = `out-${Date.now()}.${format}`;

  const progressHandler = ({ progress }: { progress: number }) => {
    const pct = Math.max(0, Math.min(99, Math.round(progress * 100)));
    onStatus?.(`Convirtiendo a ${format.toUpperCase()}... ${pct}%`);
  };

  ffmpeg.on('progress', progressHandler);

  try {
    onStatus?.(`Convirtiendo a ${format.toUpperCase()}...`);
    const bytes = new Uint8Array(await sourceBlob.arrayBuffer());
    await ffmpeg.writeFile(inputName, bytes);

    const args = buildBrowserArgs(inputName, outputName, format, quality);
    const exitCode = await ffmpeg.exec(args);
    if (exitCode !== 0) {
      throw new Error(`La conversión en el navegador finalizó con código ${exitCode}.`);
    }

    const data = await ffmpeg.readFile(outputName);
    const outBytes =
      data instanceof Uint8Array
        ? new Uint8Array(data)
        : new TextEncoder().encode(String(data));
    return new Blob([outBytes], { type: MIME_BY_FORMAT[format] });
  } finally {
    ffmpeg.off('progress', progressHandler);
    await Promise.allSettled([
      ffmpeg.deleteFile(inputName),
      ffmpeg.deleteFile(outputName),
    ]);
  }
}
