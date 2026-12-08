import { join } from "node:path";
import type { SkillLayout } from "./skill";

/** Where a skill's files live (docs/decisions.md #10, #31). */

/** `<dataDir>/` at the top of the worktree, e.g. `.visual-review/`. */
export function dataRoot(skill: SkillLayout, root: string): string {
  return join(root, skill.dataDir);
}

/** `<dataDir>/<branch>/`; a branch like `feature/x` becomes nested folders. */
export function branchDir(skill: SkillLayout, root: string, branch: string): string {
  return join(dataRoot(skill, root), ...branch.split("/"));
}

/** How the commands find the running server: `<dataDir>/server.json`. */
export function serverFile(skill: SkillLayout, root: string): string {
  return join(dataRoot(skill, root), "server.json");
}

/** The detached server's log: `<dataDir>/server.log`. */
export function serverLog(skill: SkillLayout, root: string): string {
  return join(dataRoot(skill, root), "server.log");
}

/** `<dataDir>/.gitignore`: keeps the local-only files out of git without touching the project's own (#12, #31). */
export function localIgnoreFile(skill: SkillLayout, root: string): string {
  return join(dataRoot(skill, root), ".gitignore");
}

export function localIgnoreText(skill: SkillLayout): string {
  return [
    `# Written by ${skill.command}: these files stay on this machine.`,
    "server.json",
    "server.log",
    ...skill.localOnly,
    "",
  ].join("\n");
}
