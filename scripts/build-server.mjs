// Bundles the `vr` command and the server into one file with no runtime
// dependencies: dist/vr.mjs, next to the built UI in dist/ui/.
// Usage: node scripts/build-server.mjs [outfile]
import { build } from "esbuild";

const outfile = process.argv[2] ?? "dist/vr.mjs";

await build({
  entryPoints: ["src/review/bin.ts"],
  outfile,
  bundle: true,
  platform: "node",
  format: "esm",
  target: "node22",
  banner: { js: "#!/usr/bin/env node" },
  legalComments: "none",
  // Smaller, but with the original names so error messages stay readable.
  minifyWhitespace: true,
  minifySyntax: true,
  logLevel: "warning",
});

console.log(`Built ${outfile}`);
