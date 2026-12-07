import { execFile } from "node:child_process";

/** Git as the server and the `vr` commands use it. All calls run `git` without a shell. */

export class GitError extends Error {}

/** Runs git in `cwd` and returns its output. Fails with git's own message. */
export function runGit(args: readonly string[], cwd: string): Promise<string> {
  return new Promise((resolve, reject) => {
    execFile(
      "git",
      args,
      { cwd, maxBuffer: 256 * 1024 * 1024, encoding: "utf8" },
      (error, stdout, stderr) => {
        if (error) {
          const detail = stderr.trim() || error.message;
          reject(new GitError(`git ${args[0] ?? ""} failed: ${detail}`));
        } else {
          resolve(stdout);
        }
      },
    );
  });
}

/** The top folder of the worktree that contains `cwd`. */
export async function repoRoot(cwd: string): Promise<string> {
  try {
    return (await runGit(["rev-parse", "--show-toplevel"], cwd)).trim();
  } catch {
    throw new GitError(`"${cwd}" is not inside a git repository.`);
  }
}

/** The checked-out branch. */
export async function currentBranch(cwd: string): Promise<string> {
  const branch = (await runGit(["branch", "--show-current"], cwd)).trim();
  if (!branch) {
    throw new GitError("No branch is checked out (detached HEAD). Check out the branch to review.");
  }
  return branch;
}

async function refExists(ref: string, cwd: string): Promise<boolean> {
  try {
    await runGit(["rev-parse", "--verify", "--quiet", `${ref}^{commit}`], cwd);
    return true;
  } catch {
    return false;
  }
}

/**
 * The branch a change is compared against when none is given: the remote's
 * default branch (`origin/HEAD`), else `main`, else `master`.
 */
export async function defaultBase(cwd: string): Promise<string> {
  try {
    const remoteHead = (
      await runGit(["symbolic-ref", "--quiet", "--short", "refs/remotes/origin/HEAD"], cwd)
    ).trim();
    if (remoteHead) return remoteHead;
  } catch {
    // No remote default branch; fall back to the usual names.
  }
  for (const candidate of ["main", "master"]) {
    if (await refExists(candidate, cwd)) return candidate;
  }
  throw new GitError("Could not find the base branch. Pass it with --base <branch>.");
}
