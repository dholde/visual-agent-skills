import { join } from "node:path";
import { branchDir } from "../runtime/paths";
import type { SkillLayout } from "../runtime/skill";

/**
 * Where the files of a visual review live (docs/decisions.md #10, #12):
 * `.visual-review/<branch>/` with review.json (committed if the user wants),
 * and the local-only session.json and draft.json.
 */
export const LAYOUT: SkillLayout = {
  command: "vr",
  dataDir: ".visual-review",
  localOnly: ["**/session.json", "**/draft.json"],
};

export const REVIEW_FILE = "review.json";
export const SESSION_FILE = "session.json";
export const DRAFT_FILE = "draft.json";

export function reviewFile(root: string, branch: string): string {
  return join(branchDir(LAYOUT, root, branch), REVIEW_FILE);
}

export function draftFile(root: string, branch: string): string {
  return join(branchDir(LAYOUT, root, branch), DRAFT_FILE);
}
