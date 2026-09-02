import { formatTarget } from "./target.ts";

import type { ProbeResult } from "./probe.ts";

export const CSV_HEADER = "host,port,ok,rtt_ms,error";

export function csvEscape(value: string | number | null): string {
  if (value === null) {
    return "";
  }
  const text = String(value);
  if (/[",\n\r]/.test(text)) {
    return `"${text.replace(/"/g, '""')}"`;
  }
  return text;
}

export function toCsvRow(result: ProbeResult): string {
  const cells: (string | number | null)[] = [
    result.target.host,
    result.target.port,
    result.ok ? "true" : "false",
    result.rttMs,
    result.error,
  ];
  return cells.map((cell) => csvEscape(cell)).join(",");
}

export function toTextRow(result: ProbeResult): string {
  const status = result.ok ? "ok" : "fail";
  const rtt = result.rttMs === null ? "-" : result.rttMs.toFixed(2);
  return `${formatTarget(result.target)}\t${status}\t${rtt}\t${result.error ?? "-"}`;
}

export function median(values: number[]): number | null {
  if (values.length === 0) {
    return null;
  }
  const sorted = [...values].sort((a, b) => a - b);
  const middle = Math.floor(sorted.length / 2);
  const raw = sorted.length % 2 === 0 ? (sorted[middle - 1] + sorted[middle]) / 2 : sorted[middle];
  return Math.round(raw * 100) / 100;
}

export interface Summary {
  attempts: number;
  reachable: number;
  minRttMs: number | null;
  medianRttMs: number | null;
}

export function summarize(results: ProbeResult[]): Summary {
  const rtts: number[] = [];
  for (const result of results) {
    if (result.ok && result.rttMs !== null) {
      rtts.push(result.rttMs);
    }
  }
  return {
    attempts: results.length,
    reachable: rtts.length,
    minRttMs: rtts.length === 0 ? null : Math.min(...rtts),
    medianRttMs: median(rtts),
  };
}

export function summaryLine(summary: Summary): string {
  const medianText = summary.medianRttMs === null ? "-" : summary.medianRttMs.toFixed(2);
  const minText = summary.minRttMs === null ? "-" : summary.minRttMs.toFixed(2);
  return `attempts=${summary.attempts} reachable=${summary.reachable} min_ms=${minText} median_ms=${medianText}`;
}
