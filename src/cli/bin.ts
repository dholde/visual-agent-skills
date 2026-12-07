import { main } from "./vr";

// The entry point of the bundled `vr` command (scripts/build-server.mjs).
main(process.argv.slice(2)).then((code) => {
  if (code !== 0) process.exitCode = code;
});
