import { UsageError } from "./args";

/**
 * The JavaScript runtime the command runs on (docs/decisions.md #42): Node,
 * Bun or Deno. The bundle uses only Node's built-in modules, which all three
 * provide. Deno must run it with `deno run -A`; a server spawned from
 * `process.execPath` then gets the same permissions.
 */

export interface Platform {
  name: "Node" | "Bun" | "Deno";
  version: string;
  /** The oldest version tested, as [major, minor]. */
  minimum: readonly [number, number];
}

interface DenoGlobal {
  version: { deno: string };
  permissions: { querySync(descriptor: { name: string }): { state: string } };
}

function deno(): DenoGlobal | undefined {
  return (globalThis as { Deno?: DenoGlobal }).Deno;
}

export function currentPlatform(): Platform {
  const bun = process.versions.bun;
  if (bun) return { name: "Bun", version: bun, minimum: [1, 2] };
  const denoVersion = deno()?.version.deno;
  if (denoVersion) return { name: "Deno", version: denoVersion, minimum: [2, 0] };
  return { name: "Node", version: process.versions.node, minimum: [22, 0] };
}

/** Whether `version` ("1.2.3") is at least `minimum`. */
export function isAtLeast(version: string, minimum: readonly [number, number]): boolean {
  const [major = 0, minor = 0] = version.split(".").map(Number);
  return major > minimum[0] || (major === minimum[0] && minor >= minimum[1]);
}

/** The permissions the command needs under Deno. */
const DENO_PERMISSIONS = ["read", "write", "net", "run", "env"];

/** Throws a clear message when this runtime is too old or lacks permissions. */
export function checkPlatform(command: string, platform = currentPlatform()): void {
  const [major, minor] = platform.minimum;
  if (!isAtLeast(platform.version, platform.minimum)) {
    throw new UsageError(
      `${command} needs ${platform.name} ${major}${minor ? `.${minor}` : ""} or newer; this is ${platform.name} ${platform.version}. Install a newer ${platform.name} and run it again.`,
    );
  }
  const missing = (name: string) => deno()?.permissions.querySync({ name }).state !== "granted";
  if (platform.name === "Deno" && DENO_PERMISSIONS.some(missing)) {
    throw new UsageError(`${command} needs all permissions under Deno. Run it with "deno run -A".`);
  }
}
