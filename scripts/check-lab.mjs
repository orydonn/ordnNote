import { _electron as electron } from "playwright-core";
import assert from "node:assert/strict";
import { mkdir, mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import sharp from "sharp";
import { directions, seed } from "../src/lab/data.js";

const dir = await mkdtemp(path.join(tmpdir(), "ordnnote-lab-"));
let app;
try {
  await mkdir(".out", { recursive: true });
  app = await electron.launch({ args: ["--user-data-dir=" + dir, ".", "--lab"], timeout: 18000 });
  const page = await app.firstWindow({ timeout: 15000 });
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  page.on("console", (m) => {
    if (m.type() === "error") errors.push(m.text());
  });
  page.setDefaultTimeout(5000);

  const viewport = page.locator(".viewport");
  const win = viewport.locator(".window.lab");
  const variants = page.locator(".strip > [role=button]");
  const bar = page.locator(".bar");
  const previews = page.locator(".overview .preview");
  // Only test the live editor. Each thumbnail has a static copy.
  const title = win.locator(".lx-title[contenteditable]");
  const search = win.locator(".lx-dialog input");
  const initial = (index) => seed.find((note) => note.id === directions[index][3]).title;
  const activeTitle = async (expected) => {
    await title.filter({ hasText: expected }).waitFor();
    assert.equal(await title.textContent(), expected);
  };
  async function findPage(name) {
    await page.keyboard.press("ControlOrMeta+k");
    await search.fill(name);
    await win.locator(".lx-dialog .lx-scroll b").filter({ hasText: name }).waitFor();
    await search.press("Enter");
    await search.waitFor({ state: "hidden" });
    await activeTitle(name);
  }
  async function view(index) {
    await variants.nth(index).click();
    await bar.locator(".name").filter({ hasText: directions[index][0] }).waitFor();
    await activeTitle(initial(index));
  }
  const clipping = [];
  async function checkText(variant) {
    // A scrollable paper or display is intentional. Individual lines must fit their containers.
    const issues = await win.evaluate((root) => {
      const bad = [];
      for (const node of root.querySelectorAll(".lx-editor .lx-title, .lx-editor .mb-text")) {
        const { clientWidth: w, clientHeight: h, scrollWidth: sw, scrollHeight: sh } = node;
        if (!w || !h || sw > w + 3 || sh > h + 3) {
          bad.push({ text: node.textContent.slice(0, 35), width: [w, sw], height: [h, sh] });
        }
      }
      return bad;
    });
    if (issues.length) clipping.push({ variant, issues });
  }

  await win.waitFor();
  assert.equal(await variants.count(), 10);
  assert.equal(directions.length, 10);
  for (const [index, [name]] of directions.entries()) {
    await view(index);
    await page.evaluate(() => document.fonts.ready);
    const shot = await viewport.screenshot({ animations: "disabled" });
    await sharp(shot)
      .resize(864)
      .png()
      .toFile(`.out/lab-${index + 1}.png`);
    await checkText(name);
    await findPage("Киноклуб");
    await findPage(initial(index));
    console.log(index + 1, name, "search and return passed");
  }

  // Save the last design and the first one from the overview. Compare exactly these two.
  await bar.locator(".pick").click();
  await bar.locator(".viewall").click();
  assert.equal(await previews.count(), 10);
  await page.locator(".overview .pick").first().click();
  await bar.locator(".shortlist").click();
  assert.equal(await previews.count(), 2);
  for (const i of [0, 9]) {
    assert.equal(await previews.filter({ hasText: directions[i][0] }).count(), 1);
  }
  await previews.filter({ hasText: directions[0][0] }).click();
  await activeTitle(initial(0));
  const slots = win.locator(".hotspot");
  await slots.nth(3).click();
  await activeTitle(seed[3].title);
  await win.locator(".attach").click();
  await win.locator(".assign button").first().click();
  await slots.nth(3).click();
  await activeTitle(seed[4].title);
  await slots.first().click();
  await activeTitle(seed[3].title);

  await view(1);
  await win.locator(".lp-disc").click();
  await activeTitle(seed[4].title);
  await win.locator(".switchside").click();
  await activeTitle(seed[6].title);
  await view(3);
  await win.locator(".tube-stops button").first().click();
  await activeTitle(seed[0].title);
  await view(4);
  await win.locator(".fern-dot").first().click();
  await activeTitle(seed[0].title);
  await view(5);
  await win.locator(".spine").first().click();
  await activeTitle(seed[0].title);
  const ribbon = win.locator(".red-tape");
  await ribbon.click();
  assert.equal(await ribbon.getAttribute("aria-pressed"), "true");
  await view(6);
  await win.locator(".orb-world").nth(3).click();
  await activeTitle(seed[3].title);
  await view(7);
  const tile = win.locator(".mos-cell").first();
  await tile.click();
  await activeTitle(seed[0].title);
  assert.equal(await tile.getAttribute("title"), initial(7));
  await view(8);
  const grip = await win.locator(".fan-drag").boundingBox();
  await page.mouse.move(grip.x + grip.width / 2, grip.y + grip.height / 2);
  await page.mouse.down();
  await page.mouse.move(grip.x + grip.width / 2 - 120, grip.y + grip.height / 2, { steps: 12 });
  await page.mouse.up();
  await activeTitle(seed[10].title);
  await view(9);
  await win.locator(".cb-tile").first().click();
  await activeTitle(seed[0].title);
  console.log("Object assignments, disc, map, plant, shelf, planets, tiles, swipe and inventory passed.");

  // Exercise physical keys and the mouse-operated controls.
  const keys = directions.findIndex(([name]) => name === "Клавиши");
  await view(keys);
  const caps = win.locator(".kx-keys .kx-cap");
  assert.equal(await caps.count(), 12);
  await page.keyboard.press("q");
  await activeTitle(seed[0].title);
  assert.equal(await caps.first().getAttribute("aria-pressed"), "true");
  await page.keyboard.press("Shift+c");
  await activeTitle(seed[0].title);
  await caps.nth(11).click();
  await activeTitle(seed[11].title);
  await win.locator(".kx-step button").last().click();
  await activeTitle(seed[0].title);
  await page.keyboard.press("w");
  await activeTitle(initial(keys));
  const size = () =>
    win.locator(".mb-blocks").evaluate((node) => parseFloat(getComputedStyle(node).fontSize));
  const before = await size();
  const dial = win.locator(".kx-dial");
  await dial.click();
  const after = await size();
  assert.ok(after > before);
  const bounds = await dial.boundingBox();
  const x = bounds.x + bounds.width / 2,
    y = bounds.y + bounds.height / 2;
  await page.mouse.move(x, y);
  await page.mouse.down();
  await page.mouse.move(x, y + 28, { steps: 6 });
  await page.mouse.up();
  assert.ok((await size()) < after);

  // The keyboard must type letters and digits instead of switching notes or designs.
  const renamed = "Запись q2026";
  await title.fill("Запись");
  await title.press("ArrowRight");
  await page.keyboard.type(" q2026");
  await activeTitle(renamed);
  const task = win.getByRole("checkbox").first();
  const checked = await task.getAttribute("aria-checked");
  assert.ok(["true", "false"].includes(checked));
  await task.click();
  const toggled = String(checked !== "true");
  assert.equal(await task.getAttribute("aria-checked"), toggled);
  await findPage("Киноклуб");
  await findPage(renamed);
  assert.equal(await task.getAttribute("aria-checked"), toggled);

  await page.keyboard.press("ControlOrMeta+n");
  await title.filter({ hasText: renamed }).waitFor({ state: "detached" });
  await title.fill("Ещё одна запись");
  await title.press("Enter");
  await page.keyboard.type("Test 123");
  assert.equal(await win.locator(".mb-text").first().textContent(), "Test 123");
  await findPage(renamed);
  await findPage("Ещё одна запись");
  assert.equal(await win.locator(".mb-text").first().textContent(), "Test 123");
  const long = "План поездки на север и фотографии для выставки в мастерской в конце следующего месяца";
  await title.fill(long);
  for (const [i, [name]] of directions.entries()) {
    await variants.nth(i).click();
    await bar.locator(".name").filter({ hasText: name }).waitFor();
    await findPage(long);
    await checkText(name + " — long title");
    const body = win.locator(".mb-text").first();
    await body.scrollIntoViewIfNeeded();
    assert.equal(await body.textContent(), "Test 123");
    assert.ok(
      await body.evaluate((el) => {
        const { x, y, width, height } = el.getBoundingClientRect();
        return el.contains(document.elementFromPoint(x + width / 2, y + height / 2));
      }),
      name + " body is covered",
    );
  }
  console.log("Long title and body access passed in all ten designs.");
  assert.deepEqual(errors, [], "Renderer errors");
  assert.deepEqual(clipping, [], "Text does not fit");
  console.log("All ten lab designs, favorites, search, keyboard, dial and editing passed.");
} finally {
  try {
    await app?.close();
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
}
