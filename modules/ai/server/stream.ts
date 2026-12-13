import 'server-only';
import { headers } from 'next/headers';
import { AIRunError } from './pipeline';
import { ENGINE_HEADER, parseEngineChoice, runWithEngineContext } from './engine-choice';
import type { OnStep } from './suggestions.server';

/** How often a quiet run sends a blank line; the page treats a much longer silence as a lost connection. */
export const HEARTBEAT_MS = 10_000;

/**
 * Runs an AI job and streams what it does as newline-delimited JSON, so the
 * page can show each step as it happens:
 *   {"type":"step","id":"read","label":"…","state":"running"}
 *   {"type":"step","id":"read","label":"…","state":"done","detail":"…"}
 *   {"type":"result","result":{…}}   or   {"type":"error","error":"…","code":"…"}
 */
export async function streamRun<T>(
  work: (onStep: OnStep) => Promise<T>,
  fallbackError: string,
  logLabel: string,
): Promise<Response> {
  const choice = parseEngineChoice((await headers()).get(ENGINE_HEADER));
  const encoder = new TextEncoder();
  const body = new ReadableStream<Uint8Array>({
    async start(controller) {
      let open = true;
      const write = (text: string) => {
        if (open) controller.enqueue(encoder.encode(text));
      };
      const send = (value: unknown) => write(`${JSON.stringify(value)}\n`);
      // A blank line every few seconds while a step runs, so proxies and
      // browsers don't drop a quiet connection during a long AI call. The page
      // skips blank lines, and uses them to know the run is still alive.
      const heartbeat = setInterval(() => write('\n'), HEARTBEAT_MS);
      try {
        const onStep: OnStep = (step) => send({ type: 'step', ...step });
        const result = await runWithEngineContext({ choice, onStep }, () => work(onStep));
        send({ type: 'result', result });
      } catch (e) {
        if (e instanceof AIRunError) {
          send({
            type: 'error',
            code: e.code,
            ...(e.data ? { data: e.data } : {}),
            error:
              e.code === 'invalid_output' || e.code === 'uncited_evidence'
                ? 'The AI’s answer couldn’t be checked, so nothing was saved. Try again.'
                : e.message,
          });
        } else {
          console.error(`[ai] ${logLabel} failed`, e);
          send({ type: 'error', code: null, error: fallbackError });
        }
      } finally {
        clearInterval(heartbeat);
        open = false;
        controller.close();
      }
    },
  });
  return new Response(body, {
    headers: {
      'content-type': 'application/x-ndjson; charset=utf-8',
      'cache-control': 'no-store',
      'x-accel-buffering': 'no',
    },
  });
}
