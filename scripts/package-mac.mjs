import { execFileSync } from "node:child_process";
import {
  copyFileSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  readdirSync,
  renameSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { join } from "node:path";
import sharp from "sharp";
import { buildAgent } from "./build-agent.mjs";
import { releaseDir as dist, bundle as target } from "./bundle-path.mjs";

if (process.platform !== "darwin" || process.arch !== "arm64") {
  throw new Error("Сборка предназначена для macOS на Apple Silicon.");
}

const root = join(import.meta.dirname, "..");
const { name, productName, version, main } = JSON.parse(readFileSync(join(root, "package.json"), "utf8"));
const bundleID = "local.ordnnote.app";
const electron = join(root, "node_modules/electron/dist");
const files = [
  main,
  "preload.cjs",
  "vault.cjs",
  "agent-bridge.cjs",
  "agent-socket.cjs",
  ".out/app/index.html",
  ".out/app/drawing.js",
];
const run = (tool, args, input) =>
  execFileSync("/usr/bin/" + tool, args, { input, encoding: "utf8", stdio: "pipe" });
const getInfo = (app) =>
  JSON.parse(run("plutil", ["-convert", "json", "-o", "-", join(app, "Contents/Info.plist")]));

for (const file of files) {
  if (!existsSync(join(root, file)))
    throw new Error("Нет файла " + file + ". Сначала выполните npm run build.");
}
if (existsSync(target) && getInfo(target).CFBundleIdentifier !== bundleID) {
  throw new Error("В dist уже есть другое приложение " + productName + ".app.");
}

function renameBundle(app, old, title, id, fields = {}) {
  const contents = join(app, "Contents");
  const info = getInfo(app);
  // The packaged app uses an unpacked Resources/app, without Electron's demo archive.
  delete info.ElectronAsarIntegrity;
  Object.assign(info, {
    CFBundleExecutable: title,
    CFBundleName: title,
    CFBundleDisplayName: title,
    CFBundleIdentifier: id,
    CFBundleShortVersionString: version,
    CFBundleVersion: version,
    ...fields,
  });
  renameSync(join(contents, "MacOS", old), join(contents, "MacOS", title));
  run("plutil", ["-convert", "xml1", "-o", join(contents, "Info.plist"), "--", "-"], JSON.stringify(info));
}

async function writeIcon(staging, resources) {
  const iconset = join(staging, productName + ".iconset");
  mkdirSync(iconset);
  const svg =
    Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="1024" height="1024" viewBox="0 0 1024 1024">
    <defs>
      <path id="tile" d="M512 100H384C280 100 228 100 173 151C100 216 100 280 100 384V640C100 744 100 808 173 873C228 924 280 924 384 924H640C744 924 796 924 851 873C924 808 924 744 924 640V384C924 280 924 216 851 151C796 100 744 100 640 100Z"/>
      <filter id="shadow" x="-10%" y="-10%" width="120%" height="125%"><feGaussianBlur stdDeviation="18"/></filter>
    </defs>
    <use href="#tile" y="18" filter="url(#shadow)" fill-opacity=".26"/>
    <use href="#tile" fill="#17212e" stroke="#25364b" stroke-width="3"/>
    <g transform="translate(128 128) scale(32)" fill="#8dbeff">
      <path d="M3 12c0-4.9 4.1-9 9-9h3.5L9 16.8c-2.6.1-6-1.6-6-4.8Z"/>
      <path d="M21 12c0 4.9-4.1 9-9 9H8.5L15 7.2c2.6-.1 6 1.6 6 4.8Z"/>
    </g>
  </svg>`);
  const png = await sharp(svg).png().toBuffer();
  for (const size of [16, 32, 128, 256, 512]) {
    for (const scale of [1, 2]) {
      const file = `icon_${size}x${size}${scale === 2 ? "@2x" : ""}.png`;
      await sharp(png)
        .resize(size * scale)
        .png()
        .toFile(join(iconset, file));
    }
  }
  run("iconutil", ["-c", "icns", iconset, "-o", join(resources, productName + ".icns")]);
}

function sign(file) {
  run("codesign", ["--force", "--sign", "-", "--timestamp=none", file]);
}

mkdirSync(dist, { recursive: true });
const staging = mkdtempSync(join(dist, ".build-"));
try {
  const app = join(staging, productName + ".app");
  run("ditto", ["--noextattr", join(electron, "Electron.app"), app]);
  const resources = join(app, "Contents/Resources");
  const frameworks = join(app, "Contents/Frameworks");
  const runtime = join(resources, "app");
  await buildAgent(join(resources, "ordn.mjs"));
  rmSync(join(resources, "default_app.asar"));
  rmSync(join(resources, "electron.icns"));
  mkdirSync(join(runtime, ".out/app"), { recursive: true });
  for (const file of files) copyFileSync(join(root, file), join(runtime, file));
  writeFileSync(join(runtime, "package.json"), JSON.stringify({ name, productName, version, main }));
  for (const file of ["LICENSE", "LICENSES.chromium.html"]) {
    copyFileSync(join(electron, file), join(resources, file));
  }
  await writeIcon(staging, resources);
  renameBundle(app, "Electron", productName, bundleID, {
    CFBundleIconFile: productName + ".icns",
    LSApplicationCategoryType: "public.app-category.productivity",
  });
  // Sign inner binaries first so the outer signatures seal their final contents.
  for (const file of readdirSync(frameworks)) {
    if (file.endsWith(".framework")) {
      const framework = join(frameworks, file);
      const current = join(framework, "Versions/Current");
      for (const dir of ["Helpers", "Libraries"]) {
        if (!existsSync(join(current, dir))) continue;
        for (const item of readdirSync(join(current, dir))) sign(join(current, dir, item));
      }
      const shipIt = join(current, "Resources/ShipIt");
      if (existsSync(shipIt)) sign(shipIt);
      sign(framework);
    } else if (file.startsWith("Electron Helper") && file.endsWith(".app")) {
      const old = file.slice(0, -4);
      const title = old.replace("Electron", productName);
      const role = old.match(/\((\w+)\)/)?.[1]?.toLowerCase();
      const helper = join(frameworks, title + ".app");
      renameSync(join(frameworks, file), helper);
      renameBundle(helper, old, title, bundleID + ".helper" + (role ? "." + role : ""));
      sign(helper);
    }
  }
  sign(app);
  run("codesign", ["--verify", "--deep", "--strict", app]);
  const backup = staging + "-previous.app";
  if (existsSync(target)) renameSync(target, backup);
  try {
    renameSync(app, target);
  } catch (error) {
    if (existsSync(backup)) renameSync(backup, target);
    throw error;
  }
  rmSync(backup, { recursive: true, force: true });
  console.log(target);
} finally {
  rmSync(staging, { recursive: true, force: true });
}
