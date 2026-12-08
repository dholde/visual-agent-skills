import { runGit } from "../runtime/git";
import type { Review } from "../shared/review";
import { readChange } from "./change";

/**
 * Is the review still about the code? It is current while the diff from its
 * base to HEAD still has the review's fingerprint (docs/decisions.md #13).
 */
export type Freshness = "current" | "outdated" | "unknown";

export async function reviewFreshness(root: string, review: Review): Promise<Freshness> {
  try {
    // A review from another repository (or with commits that are gone) can't be checked.
    await runGit(["cat-file", "-e", `${review.change.headCommit}^{commit}`], root);
    const change = await readChange(root, review.change.base);
    return change.fingerprint === review.change.fingerprint ? "current" : "outdated";
  } catch {
    return "unknown";
  }
}

/**
 * Remembers the answer until HEAD, the base branch or the review changes, so
 * the page can ask often without running a full diff every time.
 */
export class FreshnessCache {
  private key = "";
  private value: Freshness = "unknown";

  constructor(private readonly root: string) {}

  async get(review: Review): Promise<Freshness> {
    let key: string;
    try {
      const heads = await runGit(["rev-parse", "HEAD", review.change.base], this.root);
      key = `${heads.trim()}|${review.change.fingerprint}`;
    } catch {
      return "unknown";
    }
    if (key !== this.key) {
      this.value = await reviewFreshness(this.root, review);
      this.key = key;
    }
    return this.value;
  }
}
