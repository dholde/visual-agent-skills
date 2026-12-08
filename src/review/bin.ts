import { runSkill } from "../runtime/cli";
import { visualReview } from "./skill";

// The entry point of the bundled `vr` command (scripts/build-server.mjs).
runSkill(visualReview, process.argv.slice(2)).then((code) => {
  if (code !== 0) process.exitCode = code;
});
