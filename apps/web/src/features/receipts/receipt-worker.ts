import type { Worker as TesseractWorker } from 'tesseract.js';
import { prepareReceiptImage } from './image-validation';
/** The image/text never leaves this device. Worker, WASM, and English language
 * files are served from our own /ocr assets prepared from pinned npm packages. */
export async function recognizeReceipt(
  file: File,
  progress: (value: number) => void,
  signal: AbortSignal,
): Promise<string> {
  if (signal.aborted) throw new DOMException('Scan cancelled.', 'AbortError');
  const state: {
    worker: TesseractWorker | null;
  } = { worker: null };
  let stopped = false;
  let rejectStop: (reason: Error) => void = () => {};
  const cancelled = new Promise<never>((_resolve, reject) => {
    rejectStop = reject;
  });
  const stop = (reason: Error) => {
    stopped = true;
    if (state.worker) {
      void state.worker.terminate().catch(() => {});
      state.worker = null;
    }
    rejectStop(reason);
  };
  const abort = () => stop(new DOMException('Scan cancelled.', 'AbortError'));
  signal.addEventListener('abort', abort, { once: true });
  const timeout = window.setTimeout(
    () =>
      stop(
        new Error(
          'Scanning timed out. Try a smaller, clearer image or enter the receipt manually.',
        ),
      ),
    90000,
  );
  try {
    return await Promise.race([
      cancelled,
      (async () => {
        const image = await prepareReceiptImage(file);
        if (stopped) throw new DOMException('Scan cancelled.', 'AbortError');
        const { createWorker } = await import('tesseract.js');
        if (stopped) throw new DOMException('Scan cancelled.', 'AbortError');
        const created = await createWorker('eng', 1, {
          workerPath: '/ocr/worker.min.js',
          corePath: '/ocr/core',
          langPath: '/ocr/lang',
          workerBlobURL: false,
          cacheMethod: 'none',
          gzip: true,
          logger: (event) => {
            if (!stopped && event.status === 'recognizing text')
              progress(Math.round(event.progress * 100));
          },
        });
        if (stopped) {
          await created.terminate();
          throw new DOMException('Scan cancelled.', 'AbortError');
        }
        state.worker = created;
        const result = await created.recognize(image, {}, { text: true });
        return result.data.text;
      })(),
    ]);
  } finally {
    stopped = true;
    window.clearTimeout(timeout);
    signal.removeEventListener('abort', abort);
    if (state.worker) {
      await state.worker.terminate().catch(() => {});
      state.worker = null;
    }
  }
}
