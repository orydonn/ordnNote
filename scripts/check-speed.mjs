import { _electron as electron } from "playwright-core";
import { executablePath } from "./bundle-path.mjs";
import { mkdirSync, writeFileSync, mkdtempSync, realpathSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import assert from "node:assert/strict";

const root = mkdtempSync(join(realpathSync(tmpdir()), "ordn-bench-"));
const notesDir = join(root, "Notes");
const packaged = process.argv.includes("--bundle");
const nested = process.argv.includes("--nested");
const count = 3000;
let app;
try {
  const notes = [];
  const now = Date.now();
  mkdirSync(notesDir);
  for (let i = 0; i < count; i++) {
    const leaf = "Раздел " + Math.floor(i / 100);
    const group = nested
      ? "Проект " + Math.floor(i / 600) + "/Этап " + Math.floor(i / 200) + "/" + leaf
      : leaf;
    if (!(i % 100)) mkdirSync(join(notesDir, group), { recursive: true });
    const file = "Запись " + i + ".md";
    const text =
      "# Запись " +
      i +
      "\n\n[[Запись " +
      ((i + 1) % count) +
      "]] [[Запись " +
      ((i + 71) % count) +
      "]]\n\n- [ ] Задача " +
      i +
      "\n\n" +
      "Абзац для измерения работы редактора. ".repeat(20);
    writeFileSync(join(notesDir, group, file), text);
    notes.push({ id: "s" + i, group, updated: now - i, star: false, file });
  }
  writeFileSync(
    join(notesDir, ".ordnnote.json"),
    JSON.stringify({
      prefs: { activeId: "s0", tabs: ["s0"], folded: nested ? ["Проект 4", "Проект 4/Этап 14"] : [] },
      notes,
    }),
  );
  const start = performance.now();
  app = await electron.launch({
    env: { ...process.env, ORDN_TEST_BACKGROUND: "1" },
    ...(packaged ? { executablePath } : {}),
    args: ["--user-data-dir=" + root, ...(packaged ? [] : ["."])],
    timeout: 20000,
  });
  assert.equal(await app.evaluate(({ app }) => app.getPath("userData")), root);
  const win = await app.firstWindow();
  win.setDefaultTimeout(7500);
  const errors = [];
  win.on("pageerror", (e) => errors.push(e.message));
  await win.locator(".cm-content").waitFor();
  console.log("Launch to editor, ms:", Math.round(performance.now() - start));
  const rows = await win.locator(".sidebar .note-row").count();
  assert.ok(rows > 0 && rows < 120);
  console.log("Sidebar rows in DOM:", rows, "of", count);
  await win.keyboard.press("Meta+k");
  await win.locator(".finder input").fill("Запись 2999");
  await win.keyboard.press("Enter");
  await win.locator(".note-row[aria-current=page][title='Запись 2999']").waitFor();
  const result = await win.evaluate(async () => {
    const waitFrame = () => new Promise((resolve) => requestAnimationFrame(resolve));
    const out = {};
    for (let i = 0; i < 5; i++) {
      for (const [tool, code, selector] of [
        ["graph", "Digit2", ".graph canvas"],
        ["tasks", "Digit4", ".task-card"],
        ["plots", "Digit5", ".plots canvas"],
      ]) {
        const before = performance.now();
        window.dispatchEvent(new KeyboardEvent("keydown", { code, metaKey: true }));
        await waitFrame();
        if (!document.querySelector(selector)) throw new Error("Missing " + selector);
        await waitFrame();
        (out[tool] ??= []).push(Math.round(performance.now() - before));
      }
    }
    return out;
  });
  console.log("Tool selection through two animation frames, ms:", result);
  await win.keyboard.press("Meta+1");
  await win.locator(".cm-content").click();
  await win.keyboard.press("Meta+ArrowDown");
  await win.keyboard.insertText(" Тест скорости");
  const save = await win.evaluate(() => {
    const before = performance.now();
    window.dispatchEvent(new KeyboardEvent("keydown", { code: "KeyS", metaKey: true }));
    return performance.now() - before;
  });
  await win.locator(".saved").filter({ hasText: "Сохранено" }).waitFor();
  console.log("Single note save IPC, ms:", Math.round(save));
  const layoutStart = performance.now();
  await win.keyboard.press("Meta+2");
  await win.locator('.graph-surface[data-moving="true"]').waitFor();
  assert.ok(win.workers().length, "large graph physics should run off the UI thread");
  await win.locator(".graph-search input").fill("Запись 1044");
  await win.keyboard.press("Enter");
  await win.locator(".graph-notice").filter({ hasText: "Запись 1044" }).waitFor();
  console.log("Graph with search while solver is running, ms:", Math.round(performance.now() - layoutStart));
  await win.locator('.graph-surface[data-moving="false"]').waitFor({ timeout: 15000 });
  console.log("Physics settled, ms:", Math.round(performance.now() - layoutStart));
  await win.locator('.graph-node[data-id="s1044"]').waitFor();
  await win.keyboard.press("Escape");
  await win.locator('.graph-surface[data-camera="idle"]').waitFor();
  await win.locator(".graph-node").first().waitFor();
  await win.keyboard.press("Meta+1");
  await win.locator(".cm-content").waitFor();
  await win.keyboard.press("Meta+2");
  await win.locator('.graph-surface[data-moving="false"]').waitFor();
  assert.equal(win.workers().length, 0, "settled graph restored without another worker");
  assert.ok((await win.locator(".graph-node").count()) <= 90);
  assert.match(await win.locator(".graph-totals").innerText(), /3000 заметок · 6000 связей/);
  await win.keyboard.press("Meta+1");
  await win.locator(".cm-content").waitFor();
  await win.getByRole("button", { name: "Создать", exact: true }).click();
  // Measure from the actual click to the first painted editor, without Playwright's polling interval.
  const timings = await win.evaluate(async () => {
    const nextFrame = () => new Promise((resolve) => requestAnimationFrame(resolve));
    const measure = async (trigger, selector) => {
      const start = performance.now();
      trigger.click();
      while (!document.querySelector(selector)) {
        if (performance.now() - start > 12000) throw new Error("Missing " + selector);
        await nextFrame();
      }
      await nextFrame();
      return Math.round(performance.now() - start);
    };
    const surface = ".sketch-host .excalidraw canvas.interactive";
    const first = await measure(document.querySelector("[data-create=canvas]"), surface);
    const again = [];
    for (let i = 0; i < 3; i++) {
      await measure(document.querySelector(".tab [role=tab]"), ".cm-content");
      again.push(
        await measure(document.querySelector(".tab [role=tab] .doc-icon.canvas").closest("button"), surface),
      );
    }
    return { first, again };
  });
  console.log("Canvas from click to view, ms:", timings);
  assert.deepEqual(errors, []);
} finally {
  await app?.close();
  rmSync(root, { recursive: true, force: true, maxRetries: 3 });
}
