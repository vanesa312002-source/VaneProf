import 'dotenv/config';
import express from 'express';
import type { Request, Response } from 'express';
import fs from 'node:fs';
import fsp from 'node:fs/promises';
import path from 'node:path';
import os from 'node:os';
import crypto from 'node:crypto';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

type ExportFormat = 'mp4' | 'webm' | 'mov' | 'mkv' | 'avi' | 'gif';
type QualityPreset = 'high' | 'medium' | 'compact';

interface FormatSpec {
  ext: string;
  mime: string;
  buildArgs: (quality: QualityPreset) => string[];
}

const FORMAT_SPECS: Record<ExportFormat, FormatSpec> = {
  mp4: {
    ext: 'mp4',
    mime: 'video/mp4',
    buildArgs: (quality) => {
      const crf = quality === 'high' ? '18' : quality === 'medium' ? '23' : '28';
      const preset = quality === 'high' ? 'fast' : 'veryfast';
      return [
        '-vf',
        'scale=trunc(iw/2)*2:trunc(ih/2)*2',
        '-c:v',
        'libx264',
        '-preset',
        preset,
        '-crf',
        crf,
        '-pix_fmt',
        'yuv420p',
        '-c:a',
        'aac',
        '-b:a',
        '192k',
        '-movflags',
        '+faststart',
      ];
    },
  },
  mov: {
    ext: 'mov',
    mime: 'video/quicktime',
    buildArgs: (quality) => {
      const crf = quality === 'high' ? '18' : quality === 'medium' ? '23' : '28';
      return [
        '-vf',
        'scale=trunc(iw/2)*2:trunc(ih/2)*2',
        '-c:v',
        'libx264',
        '-preset',
        'fast',
        '-crf',
        crf,
        '-pix_fmt',
        'yuv420p',
        '-c:a',
        'aac',
        '-b:a',
        '192k',
        '-movflags',
        '+faststart',
      ];
    },
  },
  mkv: {
    ext: 'mkv',
    mime: 'video/x-matroska',
    buildArgs: (quality) => {
      const crf = quality === 'high' ? '18' : quality === 'medium' ? '23' : '28';
      return [
        '-vf',
        'scale=trunc(iw/2)*2:trunc(ih/2)*2',
        '-c:v',
        'libx264',
        '-preset',
        'fast',
        '-crf',
        crf,
        '-pix_fmt',
        'yuv420p',
        '-c:a',
        'aac',
        '-b:a',
        '192k',
      ];
    },
  },
  webm: {
    ext: 'webm',
    mime: 'video/webm',
    buildArgs: (quality) => {
      const crf = quality === 'high' ? '24' : quality === 'medium' ? '31' : '37';
      return [
        '-vf',
        'scale=trunc(iw/2)*2:trunc(ih/2)*2',
        '-c:v',
        'libvpx-vp9',
        '-crf',
        crf,
        '-b:v',
        '0',
        '-deadline',
        'realtime',
        '-cpu-used',
        '4',
        '-c:a',
        'libopus',
        '-b:a',
        '160k',
      ];
    },
  },
  avi: {
    ext: 'avi',
    mime: 'video/x-msvideo',
    buildArgs: (quality) => {
      const qscale = quality === 'high' ? '3' : quality === 'medium' ? '6' : '10';
      return [
        '-vf',
        'scale=trunc(iw/2)*2:trunc(ih/2)*2',
        '-c:v',
        'mpeg4',
        '-q:v',
        qscale,
        '-c:a',
        'libmp3lame',
        '-b:a',
        '192k',
      ];
    },
  },
  gif: {
    ext: 'gif',
    mime: 'image/gif',
    buildArgs: (quality) => {
      const fps = quality === 'high' ? '15' : quality === 'medium' ? '12' : '10';
      const width = quality === 'high' ? '960' : quality === 'medium' ? '720' : '540';
      return [
        '-vf',
        `fps=${fps},scale=${width}:-1:flags=lanczos,split[s0][s1];[s0]palettegen[p];[s1][p]paletteuse`,
        '-loop',
        '0',
      ];
    },
  },
};

function isValidFormat(value: unknown): value is ExportFormat {
  return typeof value === 'string' && value in FORMAT_SPECS;
}

function parseQuality(value: unknown): QualityPreset {
  if (value === 'high' || value === 'medium' || value === 'compact') {
    return value;
  }
  return 'high';
}

function sanitizeBaseName(raw: unknown): string {
  if (typeof raw !== 'string' || !raw.trim()) {
    return 'captura-studio';
  }
  const cleaned = raw
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9-_]+/gi, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 64);
  return cleaned || 'captura-studio';
}

async function runFfmpeg(args: string[]): Promise<void> {
  return new Promise((resolve, reject) => {
    const proc = spawn('ffmpeg', args, { stdio: ['ignore', 'ignore', 'pipe'] });
    let stderr = '';

    proc.stderr.on('data', (chunk: Buffer) => {
      stderr += chunk.toString();
      if (stderr.length > 8000) {
        stderr = stderr.slice(-8000);
      }
    });

    proc.on('error', (err) => {
      reject(err);
    });

    proc.on('close', (code) => {
      if (code === 0) {
        resolve();
      } else {
        reject(new Error(`ffmpeg exited with code ${code}: ${stderr}`));
      }
    });
  });
}

async function startServer() {
  const app = express();
  const port = Number(process.env.PORT) || 3000;

  app.get('/api/health', (_req: Request, res: Response) => {
    res.json({ ok: true });
  });

  app.post('/api/convert', async (req: Request, res: Response) => {
    const rawFormat = req.query.format;
    if (!isValidFormat(rawFormat)) {
      res.status(400).json({ error: 'Formato de exportación no válido.' });
      return;
    }

    const quality = parseQuality(req.query.quality);
    const baseName = sanitizeBaseName(req.query.name);
    const spec = FORMAT_SPECS[rawFormat];

    const jobId = crypto.randomUUID();
    const tmpDir = os.tmpdir();
    const inputPath = path.join(tmpDir, `captura-in-${jobId}.webm`);
    const outputPath = path.join(tmpDir, `captura-out-${jobId}.${spec.ext}`);

    const cleanup = async () => {
      await Promise.allSettled([
        fsp.unlink(inputPath).catch(() => undefined),
        fsp.unlink(outputPath).catch(() => undefined),
      ]);
    };

    const maxBytes = 600 * 1024 * 1024;
    let totalBytes = 0;

    try {
      await new Promise<void>((resolve, reject) => {
        const writeStream = fs.createWriteStream(inputPath);
        let aborted = false;

        req.on('data', (chunk: Buffer) => {
          totalBytes += chunk.length;
          if (totalBytes > maxBytes && !aborted) {
            aborted = true;
            writeStream.destroy();
            reject(new Error('PAYLOAD_TOO_LARGE'));
          }
        });

        req.on('error', (err) => {
          if (!aborted) {
            aborted = true;
            writeStream.destroy();
            reject(err);
          }
        });

        writeStream.on('error', (err) => {
          if (!aborted) {
            aborted = true;
            reject(err);
          }
        });

        writeStream.on('finish', () => {
          if (!aborted) {
            resolve();
          }
        });

        req.pipe(writeStream);
      });

      if (totalBytes === 0) {
        await cleanup();
        res.status(400).json({ error: 'Archivo de video vacío.' });
        return;
      }

      const cfrArgs = rawFormat === 'gif' ? [] : ['-vsync', 'cfr', '-r', '30'];
      const args = [
        '-y',
        '-i',
        inputPath,
        ...cfrArgs,
        ...spec.buildArgs(quality),
        outputPath,
      ];

      await runFfmpeg(args);

      const stat = await fsp.stat(outputPath);
      res.setHeader('Content-Type', spec.mime);
      res.setHeader('Content-Length', stat.size.toString());
      res.setHeader(
        'Content-Disposition',
        `attachment; filename="${baseName}.${spec.ext}"`
      );

      const readStream = fs.createReadStream(outputPath);
      readStream.on('error', async () => {
        await cleanup();
        if (!res.headersSent) {
          res.status(500).json({ error: 'Error al leer el video convertido.' });
        } else {
          res.end();
        }
      });
      res.on('close', () => {
        void cleanup();
      });
      readStream.pipe(res);
    } catch (error) {
      await cleanup();
      const message = error instanceof Error ? error.message : 'Error al convertir el video.';
      if (message === 'PAYLOAD_TOO_LARGE') {
        res.status(413).json({ error: 'El video excede el límite permitido de 600 MB.' });
        return;
      }
      console.error('Conversion failed:', message);
      if (!res.headersSent) {
        res.status(500).json({ error: 'No se pudo convertir el video al formato solicitado.' });
      }
    }
  });

  const ffmpegCoreDir = path.resolve(__dirname, 'node_modules/@ffmpeg/core/dist/esm');
  if (fs.existsSync(ffmpegCoreDir)) {
    app.use('/ffmpeg', express.static(ffmpegCoreDir));
  }

  if (process.env.NODE_ENV !== 'production') {
    const { createServer } = await import('vite');
    const vite = await createServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req: Request, res: Response) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  app.listen(port, '0.0.0.0', () => {
    console.log(`Captura Studio server listening on http://0.0.0.0:${port}`);
  });
}

void startServer();
