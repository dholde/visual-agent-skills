import { type ParsedArgs, UsageError } from "./args";
import { dataFileOf, findContext } from "./context";
import { CommandError } from "./errors";
import { FileError, readJsonFile } from "./files";
import { stateFileFor } from "./server";
import type { SkillDefinition } from "./skill";
import { callServer, isRunning, readServerInfo } from "./state";

/**
 * `status`: everything about the branch's work in one place, for the agent
 * that started it or another one taking over (docs/decisions.md #8). The
 * skill writes its part; the runtime adds the server and the agent.
 */
export async function statusCommand<D, S>(
  skill: SkillDefinition<D, S>,
  args: ParsedArgs,
  cwd = process.cwd(),
): Promise<void> {
  if (args.positional.length > 0) {
    throw new UsageError(`${skill.command} status takes no arguments.`);
  }
  const context = await findContext(skill, cwd);
  const file = dataFileOf(skill, context);

  let data: D | undefined;
  try {
    data = await readJsonFile(file, skill.data.schema);
  } catch (error) {
    if (error instanceof FileError) throw new CommandError(error.message);
    throw error;
  }
  const state =
    data === undefined
      ? undefined
      : ((await readJsonFile(stateFileFor(skill, file), skill.state.schema).catch(
          () => undefined,
        )) ?? skill.state.empty(data));
  const lines = (await skill.status?.lines?.(context, data, state, cwd)) ?? [];

  const info = await readServerInfo(skill, context.root);
  if (info && (await isRunning(info))) {
    const status = await callServer(info, "GET", "/api/status");
    const agent =
      status.status === 200
        ? (JSON.parse(status.body) as { agent: { listening: boolean; name?: string } }).agent
        : { listening: false };
    lines.push(
      `Server: running at http://127.0.0.1:${info.port}/#token=${info.token}`,
      `  Agent: ${
        agent.listening
          ? `${agent.name ?? "an agent"} is listening`
          : `no agent is listening (run ${skill.command} wait)`
      }`,
    );
  } else {
    lines.push(`Server: not running (start it with ${skill.command} serve)`);
  }

  console.log(lines.join("\n"));
}
