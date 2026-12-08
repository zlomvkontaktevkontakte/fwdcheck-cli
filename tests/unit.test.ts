import assert from "node:assert/strict";
import test from "node:test";

import { main, parseArgs, UsageError } from "../src/cli.ts";
import { CSV_HEADER, csvEscape, median, summarize, summaryLine, toCsvRow } from "../src/report.ts";
import { formatTarget, parseTarget, resolvePort, TargetError } from "../src/target.ts";

test("parses host and numeric port", () => {
  assert.deepEqual(parseTarget("localhost:5432"), { host: "localhost", port: 5432 });
});

test("accepts named ports and IPv6 literals", () => {
  assert.equal(resolvePort("Postgres"), 5432);
  assert.deepEqual(parseTarget("[::1]:6379"), { host: "::1", port: 6379 });
  assert.equal(formatTarget({ host: "::1", port: 6379 }), "[::1]:6379");
});

test("rejects malformed targets", () => {
  assert.throws(() => parseTarget("localhost"), TargetError);
  assert.throws(() => parseTarget("localhost:0"), TargetError);
  assert.throws(() => parseTarget(""), TargetError);
});

test("csv escaping quotes separators and newlines", () => {
  assert.equal(csvEscape("plain"), "plain");
  assert.equal(csvEscape('a"b'), '"a""b"');
  assert.equal(csvEscape("a,b"), '"a,b"');
  assert.equal(csvEscape(null), "");
  assert.equal(CSV_HEADER, "host,port,ok,rtt_ms,error");
});

test("csv rows keep column order", () => {
  const row = toCsvRow({ target: { host: "localhost", port: 5432 }, ok: true, rttMs: 0.84, error: null });
  assert.equal(row, "localhost,5432,true,0.84,");
});

test("median handles odd and even samples", () => {
  assert.equal(median([3, 1, 2]), 2);
  assert.equal(median([1, 2, 3, 4]), 2.5);
  assert.equal(median([]), null);
});

test("summary counts only successful rtts", () => {
  const summary = summarize([
    { target: { host: "a", port: 1 }, ok: true, rttMs: 2, error: null },
    { target: { host: "a", port: 1 }, ok: false, rttMs: null, error: "timeout" },
    { target: { host: "a", port: 1 }, ok: true, rttMs: 4, error: null },
  ]);
  assert.deepEqual(summary, { attempts: 3, reachable: 2, minRttMs: 2, medianRttMs: 3 });
});

test("summary line formats rtt fields", () => {
  const line = summaryLine({ attempts: 2, reachable: 1, minRttMs: 1.5, medianRttMs: 1.5 });
  assert.equal(line, "attempts=2 reachable=1 min_ms=1.50 median_ms=1.50");
  const empty = summaryLine({ attempts: 1, reachable: 0, minRttMs: null, medianRttMs: null });
  assert.equal(empty, "attempts=1 reachable=0 min_ms=- median_ms=-");
});

test("cli defaults and overrides", () => {
  assert.deepEqual(parseArgs(["localhost:5432"]), {
    target: "localhost:5432",
    timeoutMs: 2000,
    attempts: 1,
    format: "text",
  });
  const options = parseArgs(["db:5432", "--timeout", "0.5", "--attempts", "3", "--format", "csv"]);
  assert.equal(options.timeoutMs, 500);
  assert.equal(options.attempts, 3);
  assert.equal(options.format, "csv");
});

test("cli rejects bad flags", () => {
  assert.throws(() => parseArgs([]), UsageError);
  assert.throws(() => parseArgs(["h:1", "--nope"]), UsageError);
  assert.throws(() => parseArgs(["h:1", "--timeout", "0"]), UsageError);
  assert.throws(() => parseArgs(["h:1", "--attempts", "1.5"]), UsageError);
});

test("main returns 2 for unusable input", async () => {
  assert.equal(await main(["localhost"]), 2);
  assert.equal(await main(["localhost:5432", "--format", "yaml"]), 2);
});
