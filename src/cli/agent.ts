import { readFile } from "node:fs/promises";
import { resolve } from "node:path";
import { repoRoot } from "../server/git";
import { callServer, readServerInfo, type ServerInfo } from "../server/state";
import { numberFlag, type ParsedArgs, stringFlag, UsageError } from "./args";
import { CommandError } from "./errors";

/**
 * `vr wait` and `vr answer`: the agent's side of the conversation with the
 * page (docs/decisions.md #4). `vr wait` prints one event and exits; `vr
 * answer` sends an answer and then waits like `vr wait`.
 */

/** How long one request to the server may stay open; longer waits repeat it. */
const POLL_SECONDS = 50;

interface PollAnswer {
  kind: "question" | "review" | "idle" | "replaced";
  id?: string;
  prompt?: string;
  summary?: string;
}

async function findServer(): Promise<ServerInfo> {
  const root = await repoRoot(process.cwd());
  const info = await readServerInfo(root);
  if (!info) {
    throw new CommandError(
      'No review server is running for this worktree. Start it with "vr serve".',
    );
  }
  return info;
}

/** Prints one event. Returns when there is one, or after `--timeout` seconds without. */
async function waitForEvent(info: ServerInfo, args: ParsedArgs, fresh: boolean): Promise<void> {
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
    if (res.status === 0) {
      throw new CommandError('The review server stopped. Start it again with "vr serve".');
    }
    if (res.status !== 200) throw new CommandError(errorText(res.body, res.status));
    const event = JSON.parse(res.body) as PollAnswer;

    if (event.kind === "question") {
      console.log(`question ${event.id}\n\n${event.prompt}`);
      return;
    }
    if (event.kind === "review") {
      console.log(`review\n\n${event.summary ?? ""}`);
      return;
    }
    if (event.kind === "replaced") {
      console.log("replaced\n\nAnother vr wait is listening now; this one stopped.");
      return;
    }
    if (Date.now() >= deadline) {
      console.log("idle");
      return;
    }
  }
}

function errorText(body: string, status: number): string {
  try {
    return (
      (JSON.parse(body) as { error?: string }).error ?? `The review server answered ${status}.`
    );
  } catch {
    return `The review server answered ${status}.`;
  }
}

export async function waitCommand(args: ParsedArgs): Promise<void> {
  if (args.positional.length > 0) throw new UsageError("vr wait takes no arguments.");
  await waitForEvent(await findServer(), args, true);
}

export async function answerCommand(args: ParsedArgs): Promise<void> {
  const [id, file] = args.positional;
  if (!id || !file || args.positional.length > 2) {
    throw new UsageError("Usage: vr answer <question id> <answer file>");
  }
  let text: string;
  try {
    text = await readFile(resolve(process.cwd(), file), "utf8");
  } catch {
    throw new CommandError(`Cannot read the answer file ${file}.`);
  }
  const info = await findServer();
  const res = await callServer(info, "POST", `/api/agent/answers/${encodeURIComponent(id)}`, {
    text,
  });
  if (res.status === 0) {
    throw new CommandError('The review server stopped. Start it again with "vr serve".');
  }
  if (res.status !== 200) throw new CommandError(errorText(res.body, res.status));
  console.log(`Sent the answer to ${id}. Waiting for what comes next…\n`);
  await waitForEvent(info, args, false);
}
