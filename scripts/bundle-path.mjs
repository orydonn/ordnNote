import { join } from "node:path";
import metadata from "../package.json" with { type: "json" };

// Releases can coexist while an earlier build still has an open editing session.
export const releaseDir = join(import.meta.dirname, "..", "dist", metadata.version);
export const bundle = join(releaseDir, metadata.productName + ".app");
export const executablePath = join(bundle, "Contents/MacOS", metadata.productName);
