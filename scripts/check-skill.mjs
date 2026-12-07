// Fails when the committed skill folder is not what the sources build to.
// Usage: node scripts/check-skill.mjs (for CI and before releases).
import { execFileSync } from "node:child_process";

execFileSync(process.execPath, ["scripts/build-skill.mjs"], { stdio: "inherit" });
const changed = execFileSync(
  "git",
  ["status", "--porcelain", "--untracked-files=all", "--", "skills/visual-review"],
  { encoding: "utf8" },
).trim();

if (changed) {
  console.error(
    `skills/visual-review is out of date with the sources. Run "npm run build:skill" and commit the result:\n${changed}`,
  );
  process.exit(1);
}
console.log("skills/visual-review matches the sources.");
