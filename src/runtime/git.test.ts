import { describe, expect, it } from "vitest";
import { currentBranch, defaultBase, repoRoot, runGit } from "./git";
import { git, tempDir, tempRepo } from "./testing";

describe("git helpers", () => {
  it("finds the repo root from a subfolder", async () => {
    const repo = tempRepo();
    git(repo, "checkout", "--quiet", "-b", "feature/x");

    expect(await repoRoot(repo)).toBe(repo);
    expect(await currentBranch(repo)).toBe("feature/x");
  });

  it("explains when the folder is not a repository", async () => {
    await expect(repoRoot(tempDir())).rejects.toThrow(/is not inside a git repository/);
  });

  it("explains a detached HEAD", async () => {
    const repo = tempRepo();
    git(repo, "checkout", "--quiet", "--detach");

    await expect(currentBranch(repo)).rejects.toThrow(/detached HEAD/);
  });

  it("uses main, then master, then the remote default branch as base", async () => {
    const repo = tempRepo();
    expect(await defaultBase(repo)).toBe("main");

    git(repo, "branch", "-m", "main", "master");
    expect(await defaultBase(repo)).toBe("master");

    git(repo, "update-ref", "refs/remotes/origin/trunk", "HEAD");
    git(repo, "symbolic-ref", "refs/remotes/origin/HEAD", "refs/remotes/origin/trunk");
    expect(await defaultBase(repo)).toBe("origin/trunk");
  });

  it("fails with git's message", async () => {
    await expect(runGit(["rev-parse", "nope"], tempRepo())).rejects.toThrow(/git rev-parse failed/);
  });
});
