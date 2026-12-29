import { build } from "esbuild";
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";

// Fonts are loaded by the scene engine itself. Resolve them at build time so
// opening, drawing and exporting never need a CDN or a local web server.
const dist = "node_modules/@excalidraw/excalidraw/dist/prod";
function inlineFonts(text, folder) {
  return text.replace(/"(\.\/fonts\/[^"]+?\.woff2)"/g, (_, name) => {
    // Use the system CJK fallback for the optional 12 MB handwriting font.
    if (name.startsWith("./fonts/Xiaolai/")) return '"local:"';
    return '"data:font/woff2;base64,' + readFileSync(join(folder, name)).toString("base64") + '"';
  });
}

export async function drawingBundle() {
  const css = inlineFonts(readFileSync(join(dist, "index.css"), "utf8"), dist);
  const result = await build({
    entryPoints: ["src/app/canvas/Drawing.jsx"],
    bundle: true,
    format: "iife",
    globalName: "ordnDrawing",
    minify: true,
    write: false,
    metafile: true,
    target: "chrome120",
    legalComments: "inline",
    define: { "process.env.NODE_ENV": '"production"', "import.meta.url": "undefined" },
    plugins: [
      {
        name: "offline-drawing",
        setup(build) {
          // The editor and the drawing chunk must share a React dispatcher.
          build.onResolve({ filter: /^(react|react-dom|react\/jsx-runtime)$/ }, ({ path }) => ({
            path,
            namespace: "shared",
          }));
          build.onLoad({ filter: /.*/, namespace: "shared" }, ({ path }) => ({
            contents: "module.exports=window.ordnShared[" + JSON.stringify(path) + "]",
          }));
          build.onLoad({ filter: /excalidraw\/dist\/prod\/chunk-.*\.js$/ }, ({ path }) => ({
            contents: inlineFonts(readFileSync(path, "utf8"), dirname(path)),
            loader: "js",
          }));
          build.onLoad({ filter: /excalidraw\/dist\/prod\/locales\/.*\.js$/ }, ({ path }) =>
            path.includes("/ru-RU-") ? undefined : { contents: "export default {}" },
          );
        },
      },
    ],
  });
  const inject =
    'const style=document.createElement("style");style.textContent=' +
    JSON.stringify(css) +
    ";document.head.append(style);";
  return {
    code: (inject + result.outputFiles[0].text).replaceAll("</script", "<\\/script"),
    metafile: result.metafile,
  };
}
