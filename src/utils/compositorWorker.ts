/**
 * Creates a lightweight Web Worker ticker that continues firing at the target FPS
 * even when the browser tab is backgrounded while recording another window.
 */
export function createFrameTicker(fps: number, onTick: () => void): () => void {
  const intervalMs = Math.max(12, Math.round(1000 / Math.max(15, fps)));
  const workerCode = `
    let timer = null;
    self.onmessage = function(e) {
      if (e.data && e.data.type === 'start') {
        if (timer) clearInterval(timer);
        timer = setInterval(function() { self.postMessage('tick'); }, e.data.interval);
      } else if (e.data && e.data.type === 'stop') {
        if (timer) {
          clearInterval(timer);
          timer = null;
        }
      }
    };
  `;

  try {
    const blob = new Blob([workerCode], { type: 'application/javascript' });
    const url = URL.createObjectURL(blob);
    const worker = new Worker(url);
    worker.onmessage = () => onTick();
    worker.postMessage({ type: 'start', interval: intervalMs });

    return () => {
      worker.postMessage({ type: 'stop' });
      worker.terminate();
      URL.revokeObjectURL(url);
    };
  } catch {
    const id = window.setInterval(onTick, intervalMs);
    return () => window.clearInterval(id);
  }
}
