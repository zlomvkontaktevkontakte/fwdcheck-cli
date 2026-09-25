# fwdcheck-cli

A probe for local port forwards. fwdcheck-cli opens a TCP connection through a
forward, measures the handshake round-trip time, and reports the result as a
line of text or as a CSV record that can be appended to an export.

Tunnels fail quietly: the local listener stays up while the remote side refuses
or blackholes traffic. The only trustworthy signal is a connection attempt with
a deadline, which is what this tool does.

## Behaviour

- Targets are written as `host:port`; bracketed IPv6 literals such as `[::1]:5432` are accepted.
- A few service names resolve to their usual port (`postgres`, `redis`, `http`, `https`).
- Each attempt has a hard deadline, default 2 seconds, and reports `timeout` when it expires.
- Socket failures surface the OS error code (`ECONNREFUSED`, `EHOSTUNREACH`, and so on).
- `--attempts` repeats the probe and the summary reports the median of successful runs.
- `--format csv` prints a header plus one row per attempt, in a stable column order.

## Usage

```sh
node --experimental-strip-types src/cli.ts localhost:5432 --timeout 2
```

```
target          status  rtt_ms  error
localhost:5432  ok      0.84    -
attempts=1 reachable=1 min_ms=0.84 median_ms=0.84
```

Exporting a batch of forwards for later analysis:

```sh
node --experimental-strip-types src/cli.ts localhost:5432 --attempts 3 --format csv
```

```
host,port,ok,rtt_ms,error
localhost,5432,true,0.84,
localhost,5432,true,0.79,
```

## Caveats

- A successful handshake only proves the TCP path is open; it says nothing about
  protocol-level health, authentication, or the service behind the forward.
- RTT covers the connect call, so a forward that adds a proxy hop will look slower
  than the raw network path.
- Exit status is 0 when at least one attempt connects, 1 when none do, 2 on bad input.

## Tests

```sh
npm test
```

The suite runs on `node:test` with no network access: target parsing, CSV escaping,
and argument handling are pure functions.
