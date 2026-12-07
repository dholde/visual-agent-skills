import { join } from "node:path";

/** Where the files of a visual review live (docs/decisions.md #10, #31). */

/** `.visual-review/` at the top of the worktree. */
export function reviewRoot(root: string): string {
  return join(root, ".visual-review");
}

/** `.visual-review/<branch>/`; a branch like `feature/x` becomes nested folders. */
export function branchDir(root: string, branch: string): string {
  return join(reviewRoot(root), ...branch.split("/"));
}

export function reviewFile(root: string, branch: string): string {
  return join(branchDir(root, branch), "review.json");
}

export function draftFile(root: string, branch: string): string {
  return join(branchDir(root, branch), "draft.json");
}

export function sessionFile(root: string, branch: string): string {
  return join(branchDir(root, branch), "session.json");
}

/** How `vr` commands find the running server: `.visual-review/server.json`. */
export function serverFile(root: string): string {
  return join(reviewRoot(root), "server.json");
}

/** The detached server's log: `.visual-review/server.log`. */
export function serverLog(root: string): string {
  return join(reviewRoot(root), "server.log");
}

/**
 * `.visual-review/.gitignore`: keeps the local-only files out of git in any
 * repository, without touching the project's own .gitignore (#12, #31).
 */
export const LOCAL_ONLY_IGNORE = `# Written by vr: these files stay on this machine.
server.json
server.log
**/session.json
**/draft.json
`;

export function localIgnoreFile(root: string): string {
  return join(reviewRoot(root), ".gitignore");
}
