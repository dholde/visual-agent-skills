import { spawn } from "node:child_process";
import { mkdirSync, openSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { numberFlag, type ParsedArgs, stringFlag, UsageError } from "./args";
import { dataFileOf, findContext } from "./context";
import { CommandError } from "./errors";
import { FileError, readJsonFile } from "./files";
import { currentBranch, repoRoot } from "./git";
import { branchDir, dataRoot, serverLog } from "./paths";
import { startServer, stateFileFor } from "./server";
import type { SkillContext, SkillDefinition } from "./skill";
import {
  callServer,
  ensureLocalIgnore,
  isRunning,
  readServerInfo,
  removeServerInfo,
} from "./state";

/** `serve` and `stop` (docs/decisions.md #31). */

interface Target<D> {
  context: SkillContext;
  /** The data file to serve. */
  file: string;
  data: D;
}

/** Capitalized, for the start of a sentence. */
function upper(text: string): string {
  return text.charAt(0).toUpperCase() + text.slice(1);
}

/** The worktree, its branch and the data file to serve, checked. */
async function findTarget<D, S>(
  skill: SkillDefinition<D, S>,
  args: ParsedArgs,
): Promise<Target<D>> {
  const cwd = process.cwd();
  const rootFlag = stringFlag(args, "root");
  const dataFlag = stringFlag(args, "data");

  let context: SkillContext;
  if (dataFlag) {
    // An explicit data file doesn't need a branch (e.g. in tests).
    const root = rootFlag ? resolve(cwd, rootFlag) : await repoRoot(cwd);
    const branch = await currentBranch(root).catch(() => "");
    const file = resolve(cwd, dataFlag);
    context = { root, branch, dir: branch ? branchDir(skill, root, branch) : dirname(file) };
  } else {
    context = await findContext(skill, cwd, rootFlag);
  }
  const file = dataFlag ? resolve(cwd, dataFlag) : dataFileOf(skill, context);

  try {
    const data = await readJsonFile(file, skill.data.schema);
    if (data === undefined) {
      throw new CommandError(
        dataFlag ? `There is no file at ${file}.` : skill.data.missing(context, file),
      );
    }
    // The detached server would fail on a broken state file; say so here.
    await readJsonFile(stateFileFor(skill, file), skill.state.schema);
    return { context, file, data };
  } catch (error) {
    if (error instanceof FileError) {
      throw new CommandError(
        `${error.message}\nFix the file or delete it, then run ${skill.command} serve again.`,
      );
    }
    throw error;
  }
}

/** The built UI shipped next to the bundled command. */
function bundledUi(): string {
  return fileURLToPath(new URL("./ui/", import.meta.url));
}

const sleep = (ms: number) => new Promise((done) => setTimeout(done, ms));

/** Asks the recorded server to stop and waits until it has. */
async function stopRunning<D, S>(skill: SkillDefinition<D, S>, root: string): Promise<boolean> {
  const info = await readServerInfo(skill, root);
  if (!info) return false;
  if (!(await isRunning(info))) {
    await removeServerInfo(skill, root, info.pid);
    return false;
  }
  await callServer(info, "POST", "/api/shutdown");
  for (let i = 0; i < 50 && (await isRunning(info)); i++) await sleep(100);
  return true;
}

function openBrowser(url: string): void {
  const [command, args] =
    process.platform === "darwin"
      ? ["open", [url]]
      : process.platform === "win32"
        ? ["cmd", ["/c", "start", '""', url]]
        : ["xdg-open", [url]];
  try {
    const child = spawn(command, args as string[], { detached: true, stdio: "ignore" });
    child.on("error", () => {});
    child.unref();
  } catch {
    // Opening the browser is a convenience; the URL is printed anyway.
  }
}

/** `serve --foreground`: runs the server in this process until it stops. */
async function serveForeground<D, S>(
  skill: SkillDefinition<D, S>,
  args: ParsedArgs,
): Promise<void> {
  const target = await findTarget(skill, args);
  const idleMinutes = numberFlag(args, "idle-minutes");
  const server = await startServer(skill, {
    context: target.context,
    data: target.file,
    uiDir: stringFlag(args, "ui") ?? bundledUi(),
    port: numberFlag(args, "port"),
    token: stringFlag(args, "token"),
    idleMs: idleMinutes === undefined ? undefined : idleMinutes * 60_000,
  });
  console.log(`${upper(skill.serverName)}: ${server.url}`);

  const stop = () => void server.close();
  process.on("SIGINT", stop);
  process.on("SIGTERM", stop);
  await server.closed;
}

/** `serve`: starts the server in the background and opens the page. */
export async function serveCommand<D, S>(
  skill: SkillDefinition<D, S>,
  args: ParsedArgs,
): Promise<void> {
  if (args.flags.foreground === true) {
    await serveForeground(skill, args);
    return;
  }
  const target = await findTarget(skill, args);
  const { root } = target.context;
  const replaced = await stopRunning(skill, root);

  mkdirSync(dataRoot(skill, root), { recursive: true });
  await ensureLocalIgnore(skill, root);
  const log = openSync(serverLog(skill, root), "a");
  const cli = process.argv[1];
  if (!cli) throw new CommandError(`Cannot tell where the ${skill.command} command is.`);
  const passOn = ["ui", "idle-minutes"].flatMap((name) => {
    const value = stringFlag(args, name);
    return value === undefined ? [] : [`--${name}`, value];
  });
  const child = spawn(
    process.execPath,
    [cli, "serve", "--foreground", "--root", root, "--data", target.file, ...passOn],
    { cwd: root, detached: true, stdio: ["ignore", log, log] },
  );
  child.unref();

  for (let i = 0; i < 100; i++) {
    const info = await readServerInfo(skill, root);
    if (info && info.pid === child.pid && (await isRunning(info))) {
      const url = `http://127.0.0.1:${info.port}/#token=${info.token}`;
      if (replaced) console.log(`Replaced the ${skill.serverName} that was running.`);
      console.log(`${upper(skill.serverName)} running: ${url}`);
      console.log(`Stop it with "${skill.command} stop".`);
      for (const note of (await skill.status?.serveNotes?.(target.context, target.data)) ?? []) {
        console.log(note);
      }
      if (args.flags["no-open"] !== true) openBrowser(url);
      return;
    }
    if (child.exitCode !== null) break;
    await sleep(100);
  }
  throw new CommandError(
    `The ${skill.serverName} did not start. See ${serverLog(skill, root)} for details.`,
  );
}

/** `stop`: stops the worktree's server. */
export async function stopCommand<D, S>(
  skill: SkillDefinition<D, S>,
  args: ParsedArgs,
): Promise<void> {
  if (args.positional.length > 0) throw new UsageError(`${skill.command} stop takes no arguments.`);
  const rootFlag = stringFlag(args, "root");
  const root = rootFlag ? resolve(rootFlag) : await repoRoot(process.cwd());
  console.log(
    (await stopRunning(skill, root))
      ? `Stopped the ${skill.serverName}.`
      : `No ${skill.serverName} is running.`,
  );
}
