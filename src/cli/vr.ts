import { randomBytes } from "node:crypto";
import { fileURLToPath } from "node:url";
import { createServer, listen } from "../server/http";
import { numberFlag, type ParsedArgs, parseArgs, stringFlag, UsageError } from "./args";

/**
 * `vr`: the commands an agent runs for a visual review (docs/decisions.md #5).
 * Bundled into one file (dist/vr.mjs, later skill/vr.mjs) with the built UI
 * next to it in ui/.
 */

const USAGE = `Usage: vr <command> [options]

Commands:
  serve --foreground [--port <n>] [--ui <dir>]
      Run the review server in this terminal until stopped.
  help
      Show this text.
`;

const MIN_NODE = 22;

function checkNode(): void {
  const major = Number(process.versions.node.split(".")[0]);
  if (major < MIN_NODE) {
    throw new UsageError(
      `vr needs Node ${MIN_NODE} or newer; this is Node ${process.versions.node}. Install a newer Node and run it again.`,
    );
  }
}

/** The built UI shipped next to this file. */
function bundledUi(): string {
  return fileURLToPath(new URL("./ui/", import.meta.url));
}

async function serveForeground(args: ParsedArgs): Promise<void> {
  if (args.flags.foreground !== true) {
    throw new UsageError("For now, vr serve only runs with --foreground.");
  }
  const token = randomBytes(32).toString("base64url");
  const server = createServer({
    token,
    uiDir: stringFlag(args, "ui") ?? bundledUi(),
    routes: [{ method: "GET", path: "/api/health", handler: () => ({ ok: true }) }],
  });
  const port = await listen(server, numberFlag(args, "port"));
  console.log(`Review server: http://127.0.0.1:${port}/#token=${token}`);

  const stop = () => server.close(() => process.exit(0));
  process.on("SIGINT", stop);
  process.on("SIGTERM", stop);
}

export async function main(argv: readonly string[]): Promise<number> {
  try {
    checkNode();
    const args = parseArgs(argv);
    if (args.flags.help === true || args.command === undefined || args.command === "help") {
      console.log(USAGE);
      return 0;
    }
    switch (args.command) {
      case "serve":
        await serveForeground(args);
        return 0;
      default:
        throw new UsageError(`Unknown command "${args.command}".\n\n${USAGE}`);
    }
  } catch (error) {
    if (error instanceof UsageError) {
      console.error(error.message);
      return 2;
    }
    console.error(error instanceof Error ? error.message : String(error));
    return 1;
  }
}
