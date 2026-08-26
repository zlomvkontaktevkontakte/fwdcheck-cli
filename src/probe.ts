import net from "node:net";

import type { Target } from "./target.ts";

export interface ProbeOptions {
  timeoutMs?: number;
}

export interface ProbeResult {
  target: Target;
  ok: boolean;
  rttMs: number | null;
  error: string | null;
}

export const DEFAULT_TIMEOUT_MS = 2000;

function roundRtt(started: bigint): number {
  const elapsed = Number(process.hrtime.bigint() - started) / 1e6;
  return Math.round(elapsed * 100) / 100;
}

export function probe(target: Target, options: ProbeOptions = {}): Promise<ProbeResult> {
  const timeoutMs = options.timeoutMs ?? DEFAULT_TIMEOUT_MS;
  if (!Number.isFinite(timeoutMs) || timeoutMs <= 0) {
    return Promise.reject(new RangeError(`timeout must be positive, got: ${timeoutMs}`));
  }
  const started = process.hrtime.bigint();
  return new Promise((resolve) => {
    const socket = new net.Socket();
    let settled = false;
    const settle = (ok: boolean, error: string | null): void => {
      if (settled) {
        return;
      }
      settled = true;
      socket.removeAllListeners();
      socket.destroy();
      resolve({ target, ok, rttMs: ok ? roundRtt(started) : null, error });
    };
    socket.setTimeout(timeoutMs);
    socket.once("connect", () => settle(true, null));
    socket.once("timeout", () => settle(false, "timeout"));
    socket.once("error", (err: Error) => {
      const code = (err as { code?: string }).code;
      settle(false, code ?? err.message);
    });
    socket.connect(target.port, target.host);
  });
}

export async function probeRepeated(
  target: Target,
  attempts: number,
  options: ProbeOptions = {},
): Promise<ProbeResult[]> {
  if (!Number.isInteger(attempts) || attempts < 1) {
    throw new RangeError(`attempts must be a positive integer, got: ${attempts}`);
  }
  const results: ProbeResult[] = [];
  for (let index = 0; index < attempts; index += 1) {
    results.push(await probe(target, options));
  }
  return results;
}
