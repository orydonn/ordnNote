import { build } from "esbuild";
import { readFile, mkdir, writeFile } from "node:fs/promises";
import sharp from "sharp";
const editions = {
  refinements: {
    title: "Детали оформления",
    entry: "src/refinements/main.jsx",
    styles: ["app/shell", "app/editor", "app/tools", "refinements/style"],
    fonts: ["Inter"],
    images: [],
    file: "ordnNote-v5.html",
    inline: "refinements.html",
  },
  classic: {
    title: "десять вариантов",
    entry: "src/main.jsx",
    styles: ["reading", "collection", "special", "dialog"],
    fonts: ["Caveat", "Lora"],
    images: ["kyoto", "lake"],
    file: "ordnNote.html",
    inline: "inline.html",
  },
  modern: {
    title: "Notion × T3 Code",
    entry: "src/modern/main.jsx",
    styles: ["modern/base", "modern/blocks", "modern/layouts"],
    fonts: ["Inter"],
    images: ["chrome", "ink", "paper"],
    file: "ordnNote-v2.html",
    inline: "modern.html",
  },
  lab: {
    title: "Лаборатория",
    entry: "src/lab/main.jsx",
    styles: [
      "modern/blocks",
      ...[
        "common",
        "room",
        "vinyl",
        "keys",
        "transit",
        "fern",
        "books",
        "orbit",
        "mosaic",
        "fan",
        "cabin",
      ].map((name) => "lab/" + name),
    ],
    fonts: ["Inter", "Lora"],
    images: ["room", "orbit", "fern", "grain", "sky", "cabin"],
    file: "ordnNote-v3.html",
    inline: "lab.html",
  },
  desktop: {
    title: "Дизайн редактора",
    entry: "src/desktop/main.jsx",
    styles: ["modern/blocks", "desktop/base", "desktop/designs"],
    fonts: ["Inter", "Lora"],
    images: ["interior", "speakers", "table"],
    file: "ordnNote-v4.html",
    inline: "desktop.html",
  },
};
const mode = Object.keys(editions).find((key) => process.argv.includes("--" + key)) ?? "desktop";
const edition = editions[mode];
const result = await build({
  entryPoints: [edition.entry],
  bundle: true,
  format: "iife",
  minify: true,
  write: false,
  define: { "process.env.NODE_ENV": '"production"' },
  legalComments: "inline",
  target: "chrome120",
});
const js = result.outputFiles[0].text.replaceAll("</script", "<\\/script");
const styles = mode === "refinements" ? edition.styles : ["gallery", ...edition.styles];
const css = (await Promise.all(styles.map((key) => readFile("src/" + key + ".css", "utf8")))).join("\n");
const asset = async (file, type) => "data:" + type + ";base64," + (await readFile(file)).toString("base64");
const logo = await asset("assets/icon.svg", "image/svg+xml");
let fonts = "";
for (const dep of ["lucide-react", "react", "react-dom", "scheduler"]) {
  fonts +=
    "/* " + (await readFile("node_modules/" + dep + "/LICENSE", "utf8")).replaceAll("*/", "* /") + " */\n";
}
for (const name of edition.fonts) {
  const dir = "node_modules/@fontsource-variable/" + name.toLowerCase();
  const weights = ["desktop", "refinements"].includes(mode) && name === "Inter" ? "100 900" : "400 700";
  for (const [subset, range] of [
    ["cyrillic", "U+0400-045F,U+0490-0491,U+04B0-04B1,U+2116"],
    ["latin", "U+0000-00FF,U+2000-206F,U+20AC,U+2122"],
  ]) {
    const url = await asset(
      dir + "/files/" + name.toLowerCase() + "-" + subset + "-wght-normal.woff2",
      "font/woff2",
    );
    fonts += `@font-face{font-family:${name};src:url("${url}") format("woff2");font-style:normal;font-weight:${weights};unicode-range:${range}}\n`;
  }
  fonts += "/* " + (await readFile(dir + "/LICENSE", "utf8")).replaceAll("*/", "* /") + " */\n";
}
await Promise.all([".out", "design"].map((dir) => mkdir(dir, { recursive: true })));
for (const inline of [false, true]) {
  let imgs = "";
  for (const name of edition.images) {
    const file = "assets/" + (mode === "modern" ? "cover-" : "") + name + ".webp";
    const suffix = mode === "lab" ? "-art" : mode === "modern" ? "-cover" : "";
    const width = mode === "lab" ? { room: 840, orbit: 1360, fern: 1360, sky: 1120 }[name] : 970;
    const src =
      inline && width
        ? "data:image/webp;base64," +
          (
            await sharp(file)
              .resize(width)
              .webp({ quality: mode === "lab" ? 79 : 69 })
              .toBuffer()
          ).toString("base64")
        : await asset(file, "image/webp");
    imgs += "--" + name + suffix + ':url("' + src + '");';
  }
  const standalone = `body{background:#f6f6f8;margin:0;padding:20px 28px;color:#27272a;font-family:system-ui,sans-serif}
  @media(max-width:740px){body{padding:14px 10px}}
  @media(prefers-color-scheme:dark){body{background:#1b1b1e;--foreground:#fafafa;--muted-foreground:#afafb6;--secondary:#303034;--border:#454549}}`;
  const html = `<!DOCTYPE html><html lang="ru"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>ordnNote — ${edition.title}</title><link rel="icon" href="${logo}"><style>${inline ? "" : standalone}
${fonts}
.window{--logo:url("${logo}");${imgs}}
${css}
</style></head><body><div id="root"></div><script>window.__inline=${inline};${js}</script></body></html>`;
  await writeFile(inline ? ".out/" + edition.inline : "design/" + edition.file, html);
}
