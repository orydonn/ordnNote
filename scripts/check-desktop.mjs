import { _electron as electron } from "playwright-core";
import assert from "node:assert/strict";
import { mkdir, mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import sharp from "sharp";
import { directions, seed } from "../src/desktop/data.js";

const dir = await mkdtemp(path.join(tmpdir(), "ordnnote-desktop-"));
let app;
try {
  await mkdir(".out", { recursive: true });
  app = await electron.launch({ args: ["--user-data-dir=" + dir, ".", "--desktop"], timeout: 18000 });
  const page = await app.firstWindow({ timeout: 15000 });
  page.setDefaultTimeout(5000);
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  page.on("console", (m) => {
    if (m.type() === "error") errors.push(m.text());
  });

  // Thumbnails also contain editors. Act only on the open design.
  const viewport = page.locator(".viewport");
  const win = viewport.locator(".window.desktop");
  const title = win.locator(".d-title[contenteditable]");
  const search = win.locator(".d-search input");
  const variants = page.locator(".strip > [role=button]");
  const bar = page.locator(".bar");
  const previews = page.locator(".overview .preview");
  const night = () => win.evaluate((el) => el.classList.contains("night"));
  const [first, second] = seed;
  async function expectTitle(name) {
    await title.filter({ hasText: name }).waitFor();
    assert.equal(await title.textContent(), name);
  }
  async function findPage(name) {
    await page.keyboard.press("ControlOrMeta+k");
    await search.fill(name);
    await search.press("Enter");
    await search.waitFor({ state: "hidden" });
    await expectTitle(name);
  }
  const overflow = [];
  async function checkWidth(name) {
    const clipped = await win.evaluate((root) => {
      const bounds = root.getBoundingClientRect();
      return [...root.querySelectorAll(".d-title[contenteditable], .mb-text")]
        .filter((node) => {
          const rect = node.getBoundingClientRect();
          return (
            !rect.width ||
            rect.left < bounds.left - 1 ||
            rect.right > bounds.right + 1 ||
            node.scrollWidth > node.clientWidth + 2
          );
        })
        .map((node) => [node.textContent.slice(0, 40), node.clientWidth, node.scrollWidth]);
    });
    if (clipped.length) overflow.push({ name, night: await night(), clipped });
  }

  await win.waitFor();
  assert.equal(directions.length, 10);
  assert.equal(await variants.count(), 10);
  for (const [i, [name]] of directions.entries()) {
    await variants.nth(i).click();
    await bar.locator(".name").filter({ hasText: name }).waitFor();
    await expectTitle(first.title);
    await page.evaluate(() => document.fonts.ready);
    const image = await viewport.screenshot({ animations: "disabled" });
    await sharp(image)
      .resize(1000)
      .png()
      .toFile(`.out/desk-${i + 1}.png`);
    const original = await night();
    await checkWidth(name);
    await bar.locator(".theme-btn").click();
    assert.equal(await night(), !original);
    await checkWidth(name);
    await bar.locator(".theme-btn").click();
    assert.equal(await night(), original);
    await findPage(second.title);
    await findPage(first.title);
    console.log(i + 1, name, "both themes and search passed");
  }

  // Save the last design from the editor, then the first from the overview.
  await bar.locator(".pick").click();
  await bar.locator(".viewall").click();
  assert.equal(await previews.count(), 10);
  await page.locator(".overview .pick").first().click();
  const darkPreviews = previews.locator(".window.desktop.night");
  const initialDark = await darkPreviews.count();
  if (initialDark > 0 && initialDark < 10) {
    for (const count of [10, 0, initialDark]) {
      await bar.locator(".themes-all").click();
      assert.equal(await darkPreviews.count(), count);
    }
  }
  await bar.locator(".shortlist").click();
  assert.equal(await previews.count(), 2);
  assert.deepEqual(await previews.locator(".name b").allTextContents(), [directions[0][0], directions[9][0]]);
  await previews.first().click();
  await expectTitle(first.title);
  const task = win.getByRole("checkbox").first();
  const before = await task.getAttribute("aria-checked");
  assert.ok(["true", "false"].includes(before));
  await task.click();
  const toggled = String(before !== "true");
  assert.equal(await task.getAttribute("aria-checked"), toggled);

  await page.keyboard.press("ControlOrMeta+n");
  await title.filter({ hasText: first.title }).waitFor({ state: "detached" });
  const created = "План поездки 2026";
  await title.fill(created);
  await title.press("Enter");
  await page.keyboard.type("Draft 123");
  const body = win.locator(".mb-text").first();
  assert.equal(await body.textContent(), "Draft 123");
  await findPage(first.title);
  assert.equal(await task.getAttribute("aria-checked"), toggled);
  await findPage(created);
  assert.equal(await body.textContent(), "Draft 123");

  // Compare a custom note across layouts, then try the controls that distinguish each design.
  await variants.nth(1).click();
  await expectTitle(created);
  await findPage(first.title);
  await win.locator(".d-node").nth(1).click();
  await expectTitle(second.title);
  await win.getByRole("button", { name: "Назад", exact: true }).click();
  await expectTitle(first.title);
  await variants.nth(2).click();
  await win.locator(".d-preview").nth(1).click();
  await expectTitle(seed[4].title);
  await variants.nth(3).click();
  await win.locator(".d-tab").filter({ hasText: first.title }).locator("button").first().click();
  await expectTitle(first.title);
  await variants.nth(4).click();
  const fontSize = () => win.locator(".mb-blocks").evaluate((e) => parseFloat(getComputedStyle(e).fontSize));
  const old = await fontSize();
  await win.locator(".d-aa").click();
  await win.getByRole("button", { name: "Больше", exact: true }).click();
  assert.ok((await fontSize()) > old);
  await page.keyboard.press("Escape");
  await variants.nth(5).click();
  await win.locator(".d-status").click();
  assert.equal(await win.locator(".d-status").textContent(), "Черновик");
  await variants.nth(6).click();
  await win.locator(".d-photo-large").click();
  await win.locator(".d-photo-view").waitFor();
  await page.keyboard.press("Escape");
  await variants.nth(7).click();
  await win.locator(".d-top [aria-label='Переключить разметку']").click();
  assert.equal(await viewport.locator(".codeview").count(), 0);
  await variants.nth(8).click();
  await win.locator(".d-outline button").last().click();
  await page.waitForFunction(() => document.querySelector(".viewport .d-main")?.scrollTop > 0);
  await variants.nth(9).click();
  await win.locator(".d-choose").click();
  await search.fill(seed[2].title);
  await search.press("Enter");
  assert.equal(await win.locator(".d-alt-title").textContent(), seed[2].title);
  await win.locator("[aria-label='Поменять местами']").click();
  await expectTitle(seed[2].title);
  await findPage(first.title);
  await variants.first().click();
  await win.locator(".d-cover").click();
  await win.locator(".d-covers button:not(.d-tool)").nth(1).click();
  assert.equal(await win.locator(".d-cover").evaluate((e) => e.style.backgroundImage), "var(--table)");
  assert.deepEqual(errors, [], "Renderer errors");
  assert.deepEqual(overflow, [], "Unexpected horizontal overflow");
  console.log("All desktop designs, gallery, favorites and editing passed.");
} finally {
  try {
    await app?.close();
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
}
