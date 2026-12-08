import { readFile } from "node:fs/promises";
import { resolve } from "node:path";
import { numberFlag, type ParsedArgs, stringFlag, UsageError } from "./args";
import { CommandError } from "./errors";
import { repoRoot } from "./git";
import type { AnySkill } from "./skill";
import { callServer, readServerInfo, type ServerInfo } from "./state";

/**
 * `wait` and `answer`: the agent's side of the conversation with the page
 * (docs/decisions.md #4). `wait` prints one event and exits; `answer` sends
 * an answer and then waits like `wait`.
 */

/** How long one request to the server may stay open; longer waits repeat it. */
const POLL_SECONDS = 50;

interface PollAnswer {
  /** A skill's event kind, or "idle" / "replaced". */
  kind: string;
  id?: string;
  text?: string;
}

async function findServer(skill: AnySkill): Promise<ServerInfo> {
  const root = await repoRoot(process.cwd());
  const info = await readServerInfo(skill, root);
  if (!info) {
    throw new CommandError(
      `No ${skill.serverName} is running for this worktree. Start it with "${skill.command} serve".`,
    );
  }
  return info;
}

function stopped(skill: AnySkill): CommandError {
  return new CommandError(
    `The ${skill.serverName} stopped. Start it again with "${skill.command} serve".`,
  );
}

/** Prints one event. Returns when there is one, or after `--timeout` seconds without. */
async function waitForEvent(
  skill: AnySkill,
  info: ServerInfo,
  args: ParsedArgs,
  fresh: boolean,
): Promise<void> {
  const timeout = numberFlag(args, "timeout");
  const agent = stringFlag(args, "agent");
  const deadline = timeout === undefined ? Number.POSITIVE_INFINITY : Date.now() + timeout * 1000;
  let first = fresh;

  for (;;) {
    const left = Math.ceil((deadline - Date.now()) / 1000);
    const seconds = Math.max(1, Math.min(POLL_SECONDS, left));
    const query = new URLSearchParams({ timeout: String(seconds) });
    if (first) query.set("fresh", "1");
    if (agent) query.set("agent", agent);
    first = false;

    const res = await callServer(
      info,
      "GET",
      `/api/agent/next?${query}`,
      undefined,
      (seconds + 10) * 1000,
    );
    if (res.status === 0) throw stopped(skill);
    if (res.status !== 200) throw new CommandError(errorText(skill, res.body, res.status));
    const event = JSON.parse(res.body) as PollAnswer;

    if (event.kind === "replaced") {
      console.log(`replaced\n\nAnother ${skill.command} wait is listening now; this one stopped.`);
      return;
    }
    if (event.kind !== "idle") {
      console.log(`${event.kind}${event.id ? ` ${event.id}` : ""}\n\n${event.text ?? ""}`);
      return;
    }
    if (Date.now() >= deadline) {
      console.log("idle");
      return;
    }
  }
}

function errorText(skill: AnySkill, body: string, status: number): string {
  const fallback = `The ${skill.serverName} answered ${status}.`;
  try {
    return (JSON.parse(body) as { error?: string }).error ?? fallback;
  } catch {
    return fallback;
  }
}

export async function waitCommand(skill: AnySkill, args: ParsedArgs): Promise<void> {
  if (args.positional.length > 0) throw new UsageError(`${skill.command} wait takes no arguments.`);
  await waitForEvent(skill, await findServer(skill), args, true);
}

export async function answerCommand(skill: AnySkill, args: ParsedArgs): Promise<void> {
  const [id, file] = args.positional;
  if (!id || !file || args.positional.length > 2) {
    throw new UsageError(`Usage: ${skill.command} answer <question id> <answer file>`);
  }
  let text: string;
  try {
    text = await readFile(resolve(process.cwd(), file), "utf8");
  } catch {
    throw new CommandError(`Cannot read the answer file ${file}.`);
  }
  const info = await findServer(skill);
  const res = await callServer(info, "POST", `/api/agent/answers/${encodeURIComponent(id)}`, {
    text,
  });
  if (res.status === 0) throw stopped(skill);
  if (res.status !== 200) throw new CommandError(errorText(skill, res.body, res.status));
  console.log(`Sent the answer to ${id}. Waiting for what comes next…\n`);
  await waitForEvent(skill, info, args, false);
}
