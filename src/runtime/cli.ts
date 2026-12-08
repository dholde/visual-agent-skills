import { answerCommand, waitCommand } from "./agent";
import { parseArgs, UsageError } from "./args";
import { serveCommand, stopCommand } from "./serve";
import type { AnySkill } from "./skill";
import { statusCommand } from "./status";

/**
 * The command line of a skill (docs/decisions.md #5): the runtime's commands
 * `serve`, `stop`, `status`, `wait`, `answer` and `help`, plus the skill's own.
 * Bundled into one file per skill with the built UI next to it in ui/.
 */

const MIN_NODE = 22;

function checkNode(skill: AnySkill): void {
  const major = Number(process.versions.node.split(".")[0]);
  if (major < MIN_NODE) {
    throw new UsageError(
      `${skill.command} needs Node ${MIN_NODE} or newer; this is Node ${process.versions.node}. Install a newer Node and run it again.`,
    );
  }
}

export async function runSkill(skill: AnySkill, argv: readonly string[]): Promise<number> {
  try {
    checkNode(skill);
    const args = parseArgs(argv);
    const command = args.command;
    if (args.flags.help === true || command === undefined || command === "help") {
      console.log(skill.help);
      return 0;
    }
    const own = skill.commands && Object.hasOwn(skill.commands, command);
    if (own) {
      await skill.commands?.[command]?.run(args, process.cwd());
      return 0;
    }
    switch (command) {
      case "serve":
        await serveCommand(skill, args);
        return 0;
      case "status":
        await statusCommand(skill, args);
        return 0;
      case "stop":
        await stopCommand(skill, args);
        return 0;
      case "wait":
        await waitCommand(skill, args);
        return 0;
      case "answer":
        await answerCommand(skill, args);
        return 0;
      default:
        throw new UsageError(`Unknown command "${command}".\n\n${skill.help}`);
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
