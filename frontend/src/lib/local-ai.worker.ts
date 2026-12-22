import { DiagnosticWorkerHandler } from './local-ai-worker-diagnostics';

// The model runs in a dedicated worker rather than blocking the interface.
const handler = new DiagnosticWorkerHandler();
self.onmessage = (event: MessageEvent) => handler.onmessage(event);
