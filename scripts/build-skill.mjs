// Builds the skill folder that `npx skills add` installs (docs/decisions.md #16):
// skills/visual-review/ui/ (the built UI) and skills/visual-review/vr.mjs (the
// bundled vr command), plus THIRD-PARTY-NOTICES.md for the code and fonts they
// bundle. SKILL.md and review-format.md are written by hand.
import { execFileSync } from "node:child_process";

const skill = "skills/visual-review";

execFileSync(
  "npx",
  ["vite", "build", "--outDir", `../../${skill}/ui`, "--emptyOutDir", "--logLevel", "warn"],
  { stdio: "inherit" },
);
execFileSync(process.execPath, ["scripts/build-server.mjs", `${skill}/vr.mjs`], {
  stdio: "inherit",
});
execFileSync(
  process.execPath,
  ["scripts/third-party-notices.mjs", `${skill}/THIRD-PARTY-NOTICES.md`],
  {
    stdio: "inherit",
  },
);
