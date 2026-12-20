import { WebWorkerMLCEngineHandler } from '@mlc-ai/web-llm';

// The model runs in a dedicated worker rather than blocking the interface.
const handler = new WebWorkerMLCEngineHandler();
self.onmessage = (event: MessageEvent) => handler.onmessage(event);
