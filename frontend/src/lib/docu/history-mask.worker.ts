import * as ort from 'onnxruntime-web';
import { MASK_SIZE, maskAlpha, maskInput } from './history-mask-core';

const scope = self as unknown as { location: Location; postMessage: (message: unknown, transfer?: Transferable[]) => void; onmessage: ((event: MessageEvent<{ rgba: Uint8ClampedArray }>) => void) | null };
let sessionPromise: Promise<ort.InferenceSession> | undefined;
function session() {
  ort.env.wasm.numThreads = 1;
  ort.env.wasm.wasmPaths = new URL('/history-assets/ort/', scope.location.origin).href;
  sessionPromise ??= ort.InferenceSession.create(new URL('/history-assets/u2netp.onnx', scope.location.origin).href, { executionProviders: ['wasm'] });
  return sessionPromise;
}
scope.onmessage = async ({ data }) => {
  try {
    const model = await session();
    const input = new ort.Tensor('float32', maskInput(data.rgba), [1, 3, MASK_SIZE, MASK_SIZE]);
    const result = await model.run({ [model.inputNames[0]!]: input });
    const tensor = result[model.outputNames[0]!];
    const alpha = tensor?.data instanceof Float32Array ? maskAlpha(tensor.data) : null;
    if (alpha) scope.postMessage({ alpha }, [alpha.buffer as ArrayBuffer]);
    else scope.postMessage({ alpha: null });
  } catch {
    scope.postMessage({ error: 'AI portrait model unavailable' });
  }
};
