import { build } from "esbuild";
import { fileURLToPath } from "node:url";
import { createHash } from "node:crypto";
import { readFile, mkdir, writeFile } from "node:fs/promises";
const worker = await build({
  entryPoints: ["src/app/graph/worker.js"],
  bundle: true,
  minify: true,
  write: false,
  target: "chrome120",
});
const bundle = await build({
  entryPoints: ["src/app/main.jsx"],
  bundle: true,
  format: "iife",
  minify: true,
  write: false,
  define: {
    __ORDN_GRAPH_WORKER__: JSON.stringify(worker.outputFiles[0].text),
    "process.env.NODE_ENV": '"production"',
  },
  legalComments: "inline",
  target: "chrome120",
  metafile: true,
});
const script = bundle.outputFiles[0].text.replaceAll("</script", "<\\/script");
const hash = createHash("sha256").update(script).digest("base64");
const styles = await Promise.all(
  ["shell", "editor", "math/math", "graph/graph", "tasks/tasks", "canvas/canvas", "plots/plots", "tools"].map(
    (file) => readFile("src/app/" + file + ".css", "utf8"),
  ),
);
const packages = new Set(
  Object.keys(bundle.metafile.inputs)
    .map((i) => i.match(/^node_modules\/((?:@[^/]+\/)?[^/]+)/)?.[1])
    .filter(Boolean),
);
const font = "@fontsource-variable/inter";
let css = "";
// Bundle only WOFF2 for the embedded Chromium renderer. No remote fonts or URLs.
const mathCSS = await build({
  stdin: {
    contents: (await readFile("node_modules/katex/dist/katex.min.css", "utf8")).replace(
      /(format\("woff2"\))[^}]+/g,
      "$1",
    ),
    resolveDir: fileURLToPath(new URL("../node_modules/katex/dist/", import.meta.url)),
    loader: "css",
  },
  bundle: true,
  write: false,
  loader: { ".woff2": "dataurl" },
  minify: true,
});
css += mathCSS.outputFiles[0].text;
for (const pkg of [...packages, font]) {
  for (const name of ["LICENSE", "LICENSE.md", "LICENSE.txt", "LICENSE-MIT"]) {
    try {
      const license = await readFile("node_modules/" + pkg + "/" + name, "utf8");
      css += "/* " + pkg + "\n" + license.replaceAll("*/", "* /") + " */\n";
      break;
    } catch (e) {
      if (e.code !== "ENOENT") throw e;
    }
  }
}
for (const [subset, range] of [
  ["cyrillic", "U+0400-045F,U+0490-0491,U+04B0-04B1,U+2116"],
  ["latin", "U+0000-00FF,U+2000-206F,U+20AC,U+2122"],
]) {
  const data = await readFile("node_modules/" + font + "/files/inter-" + subset + "-wght-normal.woff2");
  css +=
    "@font-face{font-family:Inter;src:url(data:font/woff2;base64," +
    data.toString("base64") +
    ') format("woff2");font-weight:100 900;unicode-range:' +
    range +
    "}\n";
}
await mkdir(".out/app", { recursive: true });
await mkdir("design", { recursive: true });
for (const [file, preview] of [
  [".out/app/index.html", false],
  ["design/ordnNote-editor.html", false],
  [".out/editor.html", true],
]) {
  const csp = preview
    ? ""
    : "<meta http-equiv=\"Content-Security-Policy\" content=\"default-src 'none';script-src 'sha256-" +
      hash +
      "';style-src 'unsafe-inline';font-src data:;worker-src blob:;img-src data:;base-uri 'none';form-action 'none'\">";
  const layout = preview ? "" : "body{margin:0;background:#111923}#root{position:fixed;inset:0}";
  await writeFile(
    file,
    '<!doctype html><html lang="ru"><head><meta charset="UTF-8">' +
      csp +
      '<meta name="viewport" content="width=device-width, initial-scale=1"><title>ordnNote</title><style>' +
      layout +
      css +
      styles.join("\n") +
      '</style></head><body><div id="root" class="' +
      (preview ? "preview" : "full") +
      '"></div><script>' +
      script +
      "</script></body></html>",
  );
}
