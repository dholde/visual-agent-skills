import { spawn } from "node:child_process";
import { mkdirSync, openSync } from "node:fs";
import { resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { FileError, readJsonFile } from "../server/files";
import { reviewFreshness } from "../server/freshness";
import { currentBranch, repoRoot } from "../server/git";
import { reviewFile, reviewRoot, serverLog } from "../server/paths";
import { sessionFileFor, startReviewServer } from "../server/review-server";
import {
  callServer,
  ensureLocalIgnore,
  isRunning,
  readServerInfo,
  removeServerInfo,
} from "../server/state";
import { type Review, ReviewSchema } from "../shared/review";
import { SessionSchema } from "../shared/session";
import { numberFlag, type ParsedArgs, stringFlag, UsageError } from "./args";
import { CommandError } from "./errors";

/** `vr serve` and `vr stop` (docs/decisions.md #31). */

interface Target {
  root: string;
  branch: string;
  review: string;
  /** The parsed review, to check whether it is current. */
  parsed: Review;
}

/** The worktree, its branch and the review to serve. */
async function findTarget(args: ParsedArgs): Promise<Target> {
  const cwd = process.cwd();
  const rootFlag = stringFlag(args, "root");
  const root = rootFlag ? resolve(cwd, rootFlag) : await repoRoot(cwd);
  const reviewFlag = stringFlag(args, "review");

  let branch: string;
  try {
    branch = await currentBranch(root);
  } catch (error) {
    // An explicit review file doesn't need a branch (e.g. in tests).
    if (!reviewFlag) throw error;
    branch = "";
  }
  const review = reviewFlag ? resolve(cwd, reviewFlag) : reviewFile(root, branch);

  let parsed: Review | undefined;
  try {
    parsed = await readJsonFile(review, ReviewSchema);
    if (!parsed) {
      throw new CommandError(
        reviewFlag
          ? `There is no review file at ${review}.`
          : `There is no review for the branch "${branch}" yet (expected ${review}). Write a draft and run "vr build" first.`,
      );
    }
    // The detached server would fail on a broken session file; say so here.
    await readJsonFile(sessionFileFor(review), SessionSchema);
  } catch (error) {
    if (error instanceof FileError) {
      throw new CommandError(
        `${error.message}\nFix the file or delete it, then run vr serve again.`,
      );
    }
    throw error;
  }
  return { root, branch, review, parsed };
}

/** The built UI shipped next to the bundled `vr.mjs`. */
function bundledUi(): string {
  return fileURLToPath(new URL("./ui/", import.meta.url));
}

const sleep = (ms: number) => new Promise((done) => setTimeout(done, ms));

/** Asks the recorded server to stop and waits until it has. */
async function stopRunning(root: string): Promise<boolean> {
  const info = await readServerInfo(root);
  if (!info) return false;
  if (!(await isRunning(info))) {
    await removeServerInfo(root, info.pid);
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

/** `vr serve --foreground`: runs the server in this process until it stops. */
async function serveForeground(args: ParsedArgs): Promise<void> {
  const target = await findTarget(args);
  const idleMinutes = numberFlag(args, "idle-minutes");
  const { parsed: _, ...where } = target;
  const server = await startReviewServer({
    ...where,
    uiDir: stringFlag(args, "ui") ?? bundledUi(),
    port: numberFlag(args, "port"),
    token: stringFlag(args, "token"),
    idleMs: idleMinutes === undefined ? undefined : idleMinutes * 60_000,
  });
  console.log(`Review server: ${server.url}`);

  const stop = () => void server.close();
  process.on("SIGINT", stop);
  process.on("SIGTERM", stop);
  await server.closed;
}

/** `vr serve`: starts the server in the background and opens the review. */
export async function serveCommand(args: ParsedArgs): Promise<void> {
  if (args.flags.foreground === true) {
    await serveForeground(args);
    return;
  }
  const target = await findTarget(args);
  const replaced = await stopRunning(target.root);

  mkdirSync(reviewRoot(target.root), { recursive: true });
  await ensureLocalIgnore(target.root);
  const log = openSync(serverLog(target.root), "a");
  const cli = process.argv[1];
  if (!cli) throw new CommandError("Cannot tell where the vr command is.");
  const passOn = ["ui", "idle-minutes"].flatMap((name) => {
    const value = stringFlag(args, name);
    return value === undefined ? [] : [`--${name}`, value];
  });
  const child = spawn(
    process.execPath,
    [cli, "serve", "--foreground", "--root", target.root, "--review", target.review, ...passOn],
    { cwd: target.root, detached: true, stdio: ["ignore", log, log] },
  );
  child.unref();

  for (let i = 0; i < 100; i++) {
    const info = await readServerInfo(target.root);
    if (info && info.pid === child.pid && (await isRunning(info))) {
      const url = `http://127.0.0.1:${info.port}/#token=${info.token}`;
      if (replaced) console.log("Replaced the review server that was running.");
      console.log(`Review server running: ${url}`);
      console.log('Stop it with "vr stop".');
      if ((await reviewFreshness(target.root, target.parsed)) === "outdated") {
        console.log(
          "Note: the branch has changed since this review was written. Write a new draft and run vr build to update it.",
        );
      }
      if (args.flags["no-open"] !== true) openBrowser(url);
      return;
    }
    if (child.exitCode !== null) break;
    await sleep(100);
  }
  throw new CommandError(
    `The review server did not start. See ${serverLog(target.root)} for details.`,
  );
}

/** `vr stop`: stops the worktree's review server. */
export async function stopCommand(args: ParsedArgs): Promise<void> {
  if (args.positional.length > 0) throw new UsageError("vr stop takes no arguments.");
  const rootFlag = stringFlag(args, "root");
  const root = rootFlag ? resolve(rootFlag) : await repoRoot(process.cwd());
  console.log(
    (await stopRunning(root)) ? "Stopped the review server." : "No review server is running.",
  );
}
