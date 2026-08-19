export interface Target {
  host: string;
  port: number;
}

export class TargetError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "TargetError";
  }
}

const NAMED_PORTS: Record<string, number> = {
  postgres: 5432,
  postgresql: 5432,
  redis: 6379,
  http: 80,
  https: 443,
};

export function resolvePort(raw: string): number {
  const named = NAMED_PORTS[raw.toLowerCase()];
  const port = named === undefined ? Number(raw) : named;
  if (!Number.isInteger(port) || port < 1 || port > 65535) {
    throw new TargetError(`port must be 1-65535 or a known name, got: ${raw}`);
  }
  return port;
}

export function parseTarget(raw: string): Target {
  const text = raw.trim();
  if (text.length === 0) {
    throw new TargetError("target is empty");
  }
  let host: string;
  let portText: string;
  if (text.startsWith("[")) {
    const end = text.indexOf("]");
    if (end < 0 || text[end + 1] !== ":") {
      throw new TargetError(`malformed IPv6 target: ${raw}`);
    }
    host = text.slice(1, end);
    portText = text.slice(end + 2);
  } else {
    const split = text.lastIndexOf(":");
    if (split <= 0 || split === text.length - 1) {
      throw new TargetError(`target must be host:port, got: ${raw}`);
    }
    host = text.slice(0, split);
    portText = text.slice(split + 1);
  }
  if (host.length === 0) {
    throw new TargetError("host is empty");
  }
  return { host, port: resolvePort(portText) };
}

export function formatTarget(target: Target): string {
  const host = target.host.includes(":") ? `[${target.host}]` : target.host;
  return `${host}:${target.port}`;
}
