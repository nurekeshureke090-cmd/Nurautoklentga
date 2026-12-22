import { WebWorkerMLCEngineHandler } from '@mlc-ai/web-llm';
import type { MessageContent } from '@mlc-ai/web-llm/lib/message';

/** Return only static chunk names and line/column numbers, never URLs, prompts,
 * local paths, or exception arguments. This is for diagnosing TVM's disposed
 * object error, whose original WebLLM worker handler discards the stack. */
export function disposedObjectDiagnostic(error: unknown): string | undefined {
  if (!(error instanceof Error) || error.message !== 'Object has already been disposed') return undefined;
  const frames: string[] = [];
  for (const line of (error.stack ?? '').split('\n').slice(1)) {
    const match = line.match(/\/_next\/static\/chunks\/([\w.-]{1,80}\.js):(\d{1,8}):(\d{1,8})(?:\)?\s*$)/);
    if (match) frames.push(`${match[1]}:${match[2]}:${match[3]}`);
    if (frames.length === 3) break;
  }
  return frames.length ? `Error: Object has already been disposed | trace ${frames.join(' > ')}` : undefined;
}

/** Retain WebLLM's message protocol; add safe locations only for this error. */
export class DiagnosticWorkerHandler extends WebWorkerMLCEngineHandler {
  override async handleTask<T extends MessageContent>(uuid: string, task: () => Promise<T>): Promise<void> {
    try {
      this.postMessage({ kind: 'return', uuid, content: await task() });
    } catch (error) {
      const content = disposedObjectDiagnostic(error) ?? String(error);
      this.postMessage({ kind: 'throw', uuid, content });
    }
  }
}
