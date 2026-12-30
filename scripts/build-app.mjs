import { drawingBundle } from "./drawing-bundle.mjs";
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
const drawing = await drawingBundle();
const integrity = (source) => "sha256-" + createHash("sha256").update(source).digest("base64");
const bundle = await build({
  entryPoints: ["src/app/main.jsx"],
  bundle: true,
  format: "iife",
  minify: true,
  write: false,
  define: {
    __DRAWING_HASH__: JSON.stringify(integrity(drawing.code)),
    __ORDN_GRAPH_WORKER__: JSON.stringify(worker.outputFiles[0].text),
    "process.env.NODE_ENV": '"production"',
  },
  legalComments: "inline",
  target: "chrome120",
  metafile: true,
});
const script = bundle.outputFiles[0].text.replaceAll("</script", "<\\/script");

const styles = await Promise.all(
  [
    "shell",
    "editor",
    "math/math",
    "graph/graph",
    "tasks/tasks",
    "canvas/canvas",
    "plots/plots",
    "tools",
    "agents",
  ].map((file) => readFile("src/app/" + file + ".css", "utf8")),
);
const packages = new Set(
  Object.keys({ ...bundle.metafile.inputs, ...drawing.metafile.inputs })
    .map((i) => i.match(/^node_modules\/((?:@[^/]+\/)?[^/]+)/)?.[1])
    .filter(Boolean),
);
const font = "@fontsource-variable/inter";
let css = "/* @excalidraw/excalidraw\n" + (await readFile("licenses/Excalidraw.txt", "utf8")) + " */\n";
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
await writeFile(".out/app/drawing.js", drawing.code);
for (const [file, preview] of [
  [".out/app/index.html", false],
  ["design/ordnNote-editor.html", false],
  [".out/editor.html", true],
]) {
  const native = file === ".out/app/index.html";
  // The inline preview has a fixed 787 px workspace and cannot size itself from the viewport.
  const editor = preview
    ? drawing.code.replace(/(?<![\w/])(\d+)vh\b/g, (_, n) => Math.round(n * 7.87) + "px")
    : drawing.code;
  const code = native ? script : "window.inlineDrawing=()=>{" + editor + "\nreturn ordnDrawing;};\n" + script;
  const scripts = "'" + integrity(code) + "'" + (native ? " '" + integrity(drawing.code) + "'" : "");
  const csp = preview
    ? ""
    : `<meta http-equiv="Content-Security-Policy" content="default-src 'none';script-src ${scripts} 'wasm-unsafe-eval';style-src 'unsafe-inline';font-src data:;connect-src data: blob:;worker-src blob:;img-src data: blob:;base-uri 'none';form-action 'none'">`;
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
      code +
      "</script></body></html>",
  );
}
