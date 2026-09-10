import { pathToFileURL } from "node:url";

import { probeRepeated } from "./probe.ts";
import { CSV_HEADER, summaryLine, summarize, toCsvRow, toTextRow } from "./report.ts";
import { parseTarget, TargetError } from "./target.ts";

import type { Target } from "./target.ts";

export type OutputFormat = "text" | "csv";

export interface CliOptions {
  target: string;
  timeoutMs: number;
  attempts: number;
  format: OutputFormat;
}

export class UsageError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "UsageError";
  }
}

export const USAGE = [
  "usage: fwdcheck <host:port> [options]",
  "",
  "options:",
  "  --timeout <seconds>   connect deadline per attempt (default: 2)",
  "  --attempts <n>        probes to run, median reported (default: 1)",
  "  --format <text|csv>   output format (default: text)",
  "  --help                print this message",
].join("\n");

const DEFAULT_TIMEOUT_S = 2;

function readValue(argv: string[], index: number, flag: string): string {
  const value = argv[index + 1];
  if (value === undefined || value.startsWith("--")) {
    throw new UsageError(`${flag} requires a value`);
  }
  return value;
}

function positiveNumber(raw: string, flag: string): number {
  const value = Number(raw);
  if (!Number.isFinite(value) || value <= 0) {
    throw new UsageError(`${flag} must be a positive number, got: ${raw}`);
  }
  return value;
}

export function parseArgs(argv: string[]): CliOptions {
  let target = "";
  let timeoutS = DEFAULT_TIMEOUT_S;
  let attempts = 1;
  let format: OutputFormat = "text";

  for (let index = 0; index < argv.length; index += 1) {
    const arg = argv[index];
    if (arg === "--help" || arg === "-h") {
      throw new UsageError(USAGE);
    }
    if (arg === "--timeout") {
      timeoutS = positiveNumber(readValue(argv, index, arg), arg);
      index += 1;
    } else if (arg === "--attempts") {
      const value = positiveNumber(readValue(argv, index, arg), arg);
      if (!Number.isInteger(value)) {
        throw new UsageError(`--attempts must be an integer, got: ${value}`);
      }
      attempts = value;
      index += 1;
    } else if (arg === "--format") {
      const value = readValue(argv, index, arg);
      if (value !== "text" && value !== "csv") {
        throw new UsageError(`--format must be text or csv, got: ${value}`);
      }
      format = value;
      index += 1;
    } else if (arg.startsWith("-")) {
      throw new UsageError(`unknown flag: ${arg}`);
    } else if (target === "") {
      target = arg;
    } else {
      throw new UsageError(`unexpected argument: ${arg}`);
    }
  }

  if (target === "") {
    throw new UsageError("a host:port target is required");
  }
  return { target, timeoutMs: Math.round(timeoutS * 1000), attempts, format };
}

export async function main(argv: string[]): Promise<number> {
  let options: CliOptions;
  try {
    options = parseArgs(argv);
  } catch (err) {
    const message = err instanceof UsageError ? err.message : String(err);
    process.stderr.write(`${message}\n`);
    return 2;
  }

  let target: Target;
  try {
    target = parseTarget(options.target);
  } catch (err) {
    if (err instanceof TargetError) {
      process.stderr.write(`${err.message}\n`);
      return 2;
    }
    throw err;
  }

  const results = await probeRepeated(target, options.attempts, { timeoutMs: options.timeoutMs });
  const summary = summarize(results);
  const lines: string[] = [];

  if (options.format === "csv") {
    lines.push(CSV_HEADER);
    for (const result of results) {
      lines.push(toCsvRow(result));
    }
  } else {
    lines.push("target\tstatus\trtt_ms\terror");
    for (const result of results) {
      lines.push(toTextRow(result));
    }
    lines.push(summaryLine(summary));
  }

  process.stdout.write(`${lines.join("\n")}\n`);
  return summary.reachable > 0 ? 0 : 1;
}

const entry = process.argv[1];
if (entry !== undefined && import.meta.url === pathToFileURL(entry).href) {
  main(process.argv.slice(2)).then((code) => {
    process.exitCode = code;
  });
}
