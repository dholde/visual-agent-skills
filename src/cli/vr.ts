import { answerCommand, waitCommand } from "./agent";
import { parseArgs, UsageError } from "./args";
import { buildCommand } from "./build";
import { serveCommand, stopCommand } from "./serve";
import { statusCommand } from "./status";

/**
 * `vr`: the commands an agent runs for a visual review (docs/decisions.md #5).
 * Bundled into one file (dist/vr.mjs, later skill/vr.mjs) with the built UI
 * next to it in ui/.
 */

const USAGE = `Usage: vr <command> [options]

Commands:
  build [--draft <file>] [--base <branch>]
      Check the draft (.visual-review/<branch>/draft.json) against the change
      from the base branch to HEAD, add the facts from git and write
      .visual-review/<branch>/review.json. Prints what to fix if the draft
      does not fit.
  serve [--review <file>] [--no-open]
      Start the review server in the background for the checked-out branch
      (.visual-review/<branch>/review.json) and open the review in the browser.
      Replaces a review server that is already running for this worktree.
  serve --foreground [--review <file>] [--root <dir>] [--port <n>]
      Run the review server in this terminal until it is stopped.
  status
      Show the branch's review: whether it is current, the reviewer's
      progress, the chat and whether the server and an agent are running.
  stop
      Stop the review server of this worktree.
  wait [--timeout <seconds>] [--agent <name>]
      Wait for the reviewer: prints "question <id>" with a prompt to answer,
      "review" with the finished review, "replaced" if another vr wait took
      over, or "idle" after --timeout seconds without anything.
  answer <id> <file> [--timeout <seconds>] [--agent <name>]
      Send the answer in <file> to question <id>, then wait like vr wait.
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

export async function main(argv: readonly string[]): Promise<number> {
  try {
    checkNode();
    const args = parseArgs(argv);
    if (args.flags.help === true || args.command === undefined || args.command === "help") {
      console.log(USAGE);
      return 0;
    }
    switch (args.command) {
      case "build":
        await buildCommand(args);
        return 0;
      case "serve":
        await serveCommand(args);
        return 0;
      case "status":
        await statusCommand(args);
        return 0;
      case "stop":
        await stopCommand(args);
        return 0;
      case "wait":
        await waitCommand(args);
        return 0;
      case "answer":
        await answerCommand(args);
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
