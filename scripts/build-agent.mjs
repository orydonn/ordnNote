import { build } from "esbuild";
import { readFile, writeFile } from "node:fs/promises";
import { join } from "node:path";

// A standalone Node client. The SDK is never loaded into the renderer or the Electron main process.
export async function buildAgent(file) {
  const built = await build({
    entryPoints: ["scripts/ordn.mjs"],
    platform: "node",
    target: "node22",
    format: "esm",
    bundle: true,
    minify: true,
    write: false,
    metafile: true,
    legalComments: "inline",
    banner: {
      js: 'import {createRequire as makeRequire} from "node:module";const require=makeRequire(import.meta.url);',
    },
  });
  const deps = new Set(
    Object.keys(built.metafile.inputs)
      .map((f) => f.match(/^node_modules\/((?:@[^/]+\/)?[^/]+)/)?.[1])
      .filter(Boolean),
  );
  let script = built.outputFiles[0].text;
  for (const name of deps) {
    for (const license of ["LICENSE", "LICENSE.md", "LICENSE.txt", "LICENSE-MIT"]) {
      try {
        const text = await readFile(join("node_modules", name, license), "utf8");
        script += "\n/* " + name + "\n" + text.replaceAll("*/", "* /") + " */\n";
        break;
      } catch (error) {
        if (error.code !== "ENOENT") throw error;
      }
    }
  }
  await writeFile(file, script, { mode: 0o755 });
}
