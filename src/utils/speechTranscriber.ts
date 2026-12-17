import type { SubtitleCue } from '../types/studio';

export const SUBTITLE_LANGUAGES: { code: string; whisperLang: string; label: string }[] = [
  { code: 'es-ES', whisperLang: 'spanish', label: 'Español' },
  { code: 'es-MX', whisperLang: 'spanish', label: 'Español (México / Latam)' },
  { code: 'en-US', whisperLang: 'english', label: 'Inglés (EE. UU.)' },
  { code: 'pt-BR', whisperLang: 'portuguese', label: 'Portugués' },
  { code: 'fr-FR', whisperLang: 'french', label: 'Francés' },
  { code: 'it-IT', whisperLang: 'italian', label: 'Italiano' },
  { code: 'de-DE', whisperLang: 'german', label: 'Alemán' },
];

interface BrowserSpeechRecognitionAlternative {
  transcript: string;
  confidence: number;
}

interface BrowserSpeechRecognitionResult {
  isFinal: boolean;
  length: number;
  [index: number]: BrowserSpeechRecognitionAlternative;
}

interface BrowserSpeechRecognitionEvent {
  resultIndex: number;
  results: {
    length: number;
    [index: number]: BrowserSpeechRecognitionResult;
  };
}

interface BrowserSpeechRecognitionErrorEvent {
  error: string;
}

interface BrowserSpeechRecognition {
  continuous: boolean;
  interimResults: boolean;
  lang: string;
  onresult: ((ev: BrowserSpeechRecognitionEvent) => void) | null;
  onerror: ((ev: BrowserSpeechRecognitionErrorEvent) => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
  abort: () => void;
}

type SpeechRecognitionCtor = new () => BrowserSpeechRecognition;

function getSpeechRecognitionCtor(): SpeechRecognitionCtor | null {
  if (typeof window === 'undefined') return null;
  const win = window as unknown as {
    SpeechRecognition?: SpeechRecognitionCtor;
    webkitSpeechRecognition?: SpeechRecognitionCtor;
  };
  return win.SpeechRecognition ?? win.webkitSpeechRecognition ?? null;
}

export function isWebSpeechSupported(): boolean {
  return getSpeechRecognitionCtor() !== null;
}

/**
 * Splits a long phrase into readable chunks (<= 8 words or <= 46 chars) distributed evenly across [startMs..endMs].
 */
export function splitTextIntoCues(
  text: string,
  startMs: number,
  endMs: number
): SubtitleCue[] {
  const cleaned = text.trim().replace(/\s+/g, ' ');
  if (!cleaned) return [];

  const words = cleaned.split(' ');
  const chunks: string[] = [];
  let current: string[] = [];

  for (const w of words) {
    const candidate = [...current, w].join(' ');
    if ((current.length >= 8 || candidate.length > 46) && current.length > 0) {
      chunks.push(current.join(' '));
      current = [w];
    } else {
      current.push(w);
    }
  }
  if (current.length > 0) {
    chunks.push(current.join(' '));
  }

  const safeStart = Math.max(0, Math.round(startMs));
  const safeEnd = Math.max(safeStart + 900, Math.round(endMs));
  const totalSpan = safeEnd - safeStart;
  const totalWords = Math.max(1, words.length);

  const cues: SubtitleCue[] = [];
  let cursorMs = safeStart;

  chunks.forEach((chunkText, idx) => {
    const chunkWordCount = chunkText.split(' ').length;
    const isLast = idx === chunks.length - 1;
    const sliceMs = isLast
      ? safeEnd - cursorMs
      : Math.max(650, Math.round((chunkWordCount / totalWords) * totalSpan));
    const cueEnd = isLast ? safeEnd : Math.min(safeEnd, cursorMs + sliceMs);
    cues.push({
      id: crypto.randomUUID(),
      startMs: cursorMs,
      endMs: Math.max(cursorMs + 450, cueEnd),
      text: chunkText,
    });
    cursorMs = cueEnd;
  });

  return cues;
}

export class LiveSpeechDictator {
  private recognition: BrowserSpeechRecognition | null = null;
  private active = false;
  private paused = false;
  private lang = 'es-ES';
  private getElapsedMs: () => number;
  private onInterim: (text: string) => void;
  private onCuesCommitted: (cues: SubtitleCue[]) => void;
  private onError: (message: string) => void;
  private currentSegmentStartMs: number | null = null;
  private lastInterimText = '';
  private restartTimer: number | null = null;

  constructor(opts: {
    lang: string;
    getElapsedMs: () => number;
    onInterim: (text: string) => void;
    onCuesCommitted: (cues: SubtitleCue[]) => void;
    onError: (message: string) => void;
  }) {
    this.lang = opts.lang;
    this.getElapsedMs = opts.getElapsedMs;
    this.onInterim = opts.onInterim;
    this.onCuesCommitted = opts.onCuesCommitted;
    this.onError = opts.onError;
  }

  private flushPendingInterim(): void {
    const pending = this.lastInterimText.trim();
    if (!pending) {
      this.currentSegmentStartMs = null;
      return;
    }
    const nowElapsed = this.getElapsedMs();
    const startMs =
      this.currentSegmentStartMs !== null
        ? Math.max(0, Math.min(this.currentSegmentStartMs, nowElapsed - 400))
        : Math.max(0, nowElapsed - Math.max(1000, pending.split(/\s+/).length * 360));
    const cues = splitTextIntoCues(pending, startMs, nowElapsed);
    if (cues.length > 0) {
      this.onCuesCommitted(cues);
    }
    this.lastInterimText = '';
    this.currentSegmentStartMs = null;
    this.onInterim('');
  }

  public start(): boolean {
    const Ctor = getSpeechRecognitionCtor();
    if (!Ctor) {
      this.onError(
        'Este navegador no incluye dictado de voz nativo (usa Chrome/Chromium o Whisper local al finalizar).'
      );
      return false;
    }

    this.active = true;
    this.paused = false;
    this.currentSegmentStartMs = null;
    this.lastInterimText = '';
    this.spawnRecognition(Ctor);
    return true;
  }

  private spawnRecognition(Ctor: SpeechRecognitionCtor): void {
    if (!this.active || this.paused) return;

    try {
      const rec = new Ctor();
      rec.continuous = true;
      rec.interimResults = true;
      rec.lang = this.lang;

      rec.onresult = (event) => {
        if (!this.active || this.paused) return;
        const nowElapsed = this.getElapsedMs();

        let interimCombined = '';

        for (let i = event.resultIndex; i < event.results.length; i++) {
          const result = event.results[i];
          const transcript = result[0]?.transcript ?? '';
          if (!transcript.trim()) continue;

          if (result.isFinal) {
            const startMs =
              this.currentSegmentStartMs !== null
                ? Math.max(0, Math.min(this.currentSegmentStartMs, nowElapsed - 500))
                : Math.max(0, nowElapsed - Math.max(1200, transcript.trim().split(/\s+/).length * 360));
            const newCues = splitTextIntoCues(transcript, startMs, nowElapsed);
            if (newCues.length > 0) {
              this.onCuesCommitted(newCues);
            }
            this.currentSegmentStartMs = null;
            this.lastInterimText = '';
          } else {
            if (this.currentSegmentStartMs === null) {
              this.currentSegmentStartMs = Math.max(0, nowElapsed - 150);
            }
            interimCombined += (interimCombined ? ' ' : '') + transcript.trim();
          }
        }

        this.lastInterimText = interimCombined;
        this.onInterim(interimCombined);
      };

      rec.onerror = (ev) => {
        if (ev.error === 'not-allowed' || ev.error === 'service-not-allowed') {
          this.active = false;
          this.onError('Permiso de reconocimiento de voz bloqueado en el navegador.');
        }
      };

      rec.onend = () => {
        this.recognition = null;
        if (this.active && !this.paused) {
          this.flushPendingInterim();
          this.restartTimer = window.setTimeout(() => {
            const NextCtor = getSpeechRecognitionCtor();
            if (NextCtor && this.active && !this.paused) {
              this.spawnRecognition(NextCtor);
            }
          }, 180);
        }
      };

      this.recognition = rec;
      rec.start();
    } catch {
      this.onError('No se pudo iniciar el dictado de voz del navegador.');
    }
  }

  public pause(): void {
    this.paused = true;
    this.flushPendingInterim();
    if (this.restartTimer) {
      window.clearTimeout(this.restartTimer);
      this.restartTimer = null;
    }
    try {
      this.recognition?.stop();
    } catch {
      // ignore
    }
  }

  public resume(): void {
    if (!this.active) return;
    this.paused = false;
    const Ctor = getSpeechRecognitionCtor();
    if (Ctor && !this.recognition) {
      this.spawnRecognition(Ctor);
    }
  }

  public stop(): void {
    this.active = false;
    this.paused = false;
    this.flushPendingInterim();
    if (this.restartTimer) {
      window.clearTimeout(this.restartTimer);
      this.restartTimer = null;
    }
    try {
      this.recognition?.stop();
    } catch {
      // ignore
    }
    this.recognition = null;
  }
}

type WhisperPipeline = (
  audio: Float32Array,
  options: Record<string, unknown>
) => Promise<{
  text?: string;
  chunks?: { text: string; timestamp: [number | null, number | null] }[];
}>;

let whisperPipelinePromise: Promise<WhisperPipeline> | null = null;

async function decodeBlobTo16kMono(blob: Blob): Promise<Float32Array> {
  const arrayBuffer = await blob.arrayBuffer();
  const audioCtx = new AudioContext();
  try {
    const decoded = await audioCtx.decodeAudioData(arrayBuffer);
    const targetRate = 16000;
    const length = Math.max(1, Math.ceil(decoded.duration * targetRate));
    const offline = new OfflineAudioContext(1, length, targetRate);
    const src = offline.createBufferSource();
    src.buffer = decoded;
    src.connect(offline.destination);
    src.start(0);
    const rendered = await offline.startRendering();
    return rendered.getChannelData(0);
  } finally {
    await audioCtx.close().catch(() => undefined);
  }
}

export async function transcribeClipWithBrowserWhisper(
  blob: Blob,
  langCode: string,
  onStatus?: (msg: string) => void
): Promise<SubtitleCue[]> {
  onStatus?.('Extrayendo audio de la grabación...');
  const audioData = await decodeBlobTo16kMono(blob);

  if (!whisperPipelinePromise) {
    whisperPipelinePromise = (async () => {
      onStatus?.('Descargando Whisper local en el navegador (primera vez ~40 MB)...');
      const { pipeline, env } = await import('@huggingface/transformers');
      env.allowLocalModels = false;

      const hasWebGpu =
        typeof navigator !== 'undefined' &&
        'gpu' in navigator &&
        Boolean((navigator as Navigator & { gpu?: unknown }).gpu);

      const transcriber = await pipeline(
        'automatic-speech-recognition',
        'onnx-community/whisper-tiny',
        {
          dtype: 'q8',
          device: hasWebGpu ? 'webgpu' : 'wasm',
          progress_callback: (info: { status?: string; progress?: number; file?: string }) => {
            if (info.status === 'progress' && typeof info.progress === 'number') {
              onStatus?.(
                `Descargando modelo Whisper local... ${Math.round(info.progress)}%`
              );
            }
          },
        }
      );
      return transcriber as unknown as WhisperPipeline;
    })();
  }

  let transcriber: WhisperPipeline;
  try {
    transcriber = await whisperPipelinePromise;
  } catch (err) {
    whisperPipelinePromise = null;
    throw err;
  }

  const langMeta = SUBTITLE_LANGUAGES.find((l) => l.code === langCode);
  const whisperLang = langMeta?.whisperLang ?? 'spanish';

  onStatus?.('Transcribiendo audio localmente en el navegador...');
  const result = await transcriber(audioData, {
    language: whisperLang,
    task: 'transcribe',
    return_timestamps: true,
    chunk_length_s: 30,
    stride_length_s: 5,
  });

  const chunks = result.chunks ?? [];
  const cues: SubtitleCue[] = [];

  for (const ch of chunks) {
    const text = ch.text?.trim();
    if (!text) continue;
    const startSec = ch.timestamp?.[0] ?? 0;
    const endSec = ch.timestamp?.[1] ?? startSec + 2.5;
    const split = splitTextIntoCues(text, startSec * 1000, Math.max(startSec + 0.8, endSec) * 1000);
    cues.push(...split);
  }

  if (cues.length === 0 && result.text?.trim()) {
    cues.push(...splitTextIntoCues(result.text.trim(), 0, (audioData.length / 16000) * 1000));
  }

  return cues;
}
