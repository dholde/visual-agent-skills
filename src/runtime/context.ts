import { join, resolve } from "node:path";
import { currentBranch, repoRoot } from "./git";
import { branchDir } from "./paths";
import type { AnySkill, SkillContext, SkillLayout } from "./skill";

/** The worktree and branch a command runs for, and where their files are. */
export async function findContext(
  skill: SkillLayout,
  cwd: string,
  rootFlag?: string,
): Promise<SkillContext> {
  const root = rootFlag ? resolve(cwd, rootFlag) : await repoRoot(cwd);
  const branch = await currentBranch(root);
  return { root, branch, dir: branchDir(skill, root, branch) };
}

/** The branch's data file, e.g. `.visual-review/<branch>/review.json`. */
export function dataFileOf(skill: AnySkill, context: SkillContext): string {
  return join(context.dir, skill.data.file);
}
