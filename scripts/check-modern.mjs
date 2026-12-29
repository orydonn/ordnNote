import { _electron as electron } from "playwright-core";
import assert from "node:assert/strict";
import { mkdir, mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import sharp from "sharp";
import { directions } from "../src/modern/data.js";

const dir = await mkdtemp(path.join(tmpdir(), "ordnnote-modern-"));
let app;
try {
  await mkdir(".out", { recursive: true });
  app = await electron.launch({ args: ["--user-data-dir=" + dir, ".", "--modern"], timeout: 18000 });
  const page = await app.firstWindow({ timeout: 15000 });
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  page.on("console", (m) => {
    if (m.type() === "error") errors.push(m.text());
  });
  page.setDefaultTimeout(5000);

  // The strip and overview also render the layouts. Scope editor actions to the live viewport.
  const viewport = page.locator(".viewport");
  const win = viewport.locator(".window");
  const variants = page.locator(".strip > [role=button]");
  const bar = page.locator(".bar");
  const previews = page.locator(".overview .preview");
  const search = win.locator(".cmd-query input");
  await win.waitFor();
  await page.evaluate(() => document.fonts.ready);
  assert.equal(await variants.count(), 10);
  const view = async (number) => {
    await variants.nth(number - 1).click();
    await bar
      .locator(".name")
      .filter({ hasText: directions[number - 1][0] })
      .waitFor();
    await win.waitFor();
  };

  for (let number = 1; number <= 10; number++) {
    await view(number);
    if (number === 6) await search.waitFor();
    const shot = await viewport.screenshot({ animations: "disabled" });
    await sharp(shot).resize(900).png().toFile(`.out/modern-${number}.png`);
    const clipping = await win.evaluate((root) =>
      [...root.querySelectorAll("h1, h2, main, aside, .page-content, .mb-text, .cmd-box")]
        .filter((node) => node.clientWidth > 0 && node.scrollWidth > node.clientWidth + 2)
        .map((node) => [node.className || node.tagName, node.scrollWidth - node.clientWidth]),
    );
    assert.deepEqual(clipping, [], "Unexpected clipping in " + number);
    const night = await win.evaluate((el) => el.classList.contains("night"));
    await bar.locator(".theme-btn").click();
    assert.equal(await win.evaluate((el) => el.classList.contains("night")), !night);
    await bar.locator(".theme-btn").click();
    console.log(number, directions[number - 1][0], "both themes");
  }

  // Select one design from the large view and one from the overview, then filter the gallery.
  await bar.locator(".pick").click();
  await bar.locator(".viewall").click();
  assert.equal(await previews.count(), 10);
  await page.locator(".overview .pick").first().click();
  await bar.locator(".themes-all").click();
  assert.equal(await previews.locator(".night").count(), 10);
  await bar.locator(".themes-all").click();
  assert.equal(await previews.locator(".night").count(), 0);
  await bar.locator(".themes-all").click();
  await bar.locator(".shortlist").click();
  assert.equal(await previews.count(), 2);
  for (const index of [0, 9]) {
    assert.equal(await previews.filter({ hasText: directions[index][0] }).count(), 1);
  }
  await previews.filter({ hasText: directions[0][0] }).click();
  const title = win.locator(".doc-title");
  assert.equal(await title.innerText(), "Личный сайт");

  const isDark = () => win.evaluate((node) => node.classList.contains("night"));
  const initialTheme = await isDark();
  await bar.locator(".theme-btn").click();
  assert.equal(await isDark(), !initialTheme);
  await bar.locator(".theme-btn").click();
  assert.equal(await isDark(), initialTheme);

  // Digits typed into an editable field must not switch designs.
  await title.fill("Новый сайт");
  await title.press("ArrowRight");
  await page.keyboard.type(" 2026");
  assert.equal(await title.innerText(), "Новый сайт 2026");
  const task = win.getByRole("checkbox").first();
  const checked = await task.getAttribute("aria-checked");
  assert.ok(["true", "false"].includes(checked));
  await task.click();
  const toggled = String(checked !== "true");
  assert.equal(await task.getAttribute("aria-checked"), toggled);

  const first = win.locator(".mb-row").first();
  await first.locator(".mb-text").press("ControlOrMeta+ArrowLeft");
  await first.locator(".mb-text").press("/");
  await win.getByRole("menuitem", { name: "Список", exact: true }).click();
  assert.equal(await first.getAttribute("data-kind"), "bullet");

  async function findPage(name) {
    await page.keyboard.press("ControlOrMeta+k");
    await search.fill(name);
    await win.locator(".cmd-item").filter({ hasText: name }).waitFor();
    await search.press("Enter");
    await search.waitFor({ state: "hidden" });
    assert.equal(await title.innerText(), name);
  }
  await findPage("Книжная полка");
  await findPage("Новый сайт 2026");
  assert.equal(await first.getAttribute("data-kind"), "bullet");
  assert.equal(await task.getAttribute("aria-checked"), toggled);
  await view(2);
  await win.locator('[aria-label="Действия со страницей"]').click();
  await win.getByText("Сменить обложку", { exact: true }).click();
  assert.equal(await win.locator(".b-paper").count(), 1);
  await win.locator(".navline").filter({ hasText: "Книжная полка" }).click();
  assert.equal(await title.innerText(), "Книжная полка");
  await view(3);
  const a = await title.nth(0).innerText(),
    b = await title.nth(1).innerText();
  await win.locator(".switchpair").click();
  assert.deepEqual(await title.allInnerTexts(), [b, a]);
  await win.locator(".column-title select").last().selectOption("5");
  assert.equal(await title.last().innerText(), "Книжная полка");
  await view(4);
  await win.locator(".subsets button").filter({ hasText: "Черновик" }).click();
  await win.locator(".table-line").filter({ hasText: "Текст для главной" }).click();
  assert.equal(await title.innerText(), "Текст для главной");
  await win.locator(".sheet .status").click();
  assert.equal(await win.locator(".sheet .status").innerText(), "В работе");
  await view(5);
  const fontSize = () =>
    win.locator(".mb-blocks").evaluate((el) => parseFloat(getComputedStyle(el).fontSize));
  const baseline = await fontSize();
  await win.locator('[aria-label="Увеличить шрифт"]').click();
  assert.equal(await fontSize(), baseline + 1);
  await view(6);
  await search.press("ArrowDown");
  await search.press("Enter");
  assert.equal(await title.innerText(), "Визуальный язык");
  await view(7);
  await win.locator(".toc nav button").nth(2).click();
  const heading = win.locator("[data-kind=heading] .mb-text").nth(1);
  await heading.fill("Как я редактирую");
  assert.match(await win.locator(".toc nav button").nth(2).innerText(), /Как я редактирую/);
  await view(8);
  await win.locator(".week button").nth(4).click();
  assert.equal(await title.innerText(), "18 декабря");
  await win.locator(".quick-v2 button").first().click();
  await win.locator(".quick-v2 input").fill("Проверить версию");
  await win.locator(".quick-v2 input").press("Enter");
  assert.equal(await win.locator("[data-kind=task] .mb-text").last().innerText(), "Проверить версию");
  await view(9);
  await win.locator(".pinned-docs button").first().click();
  assert.equal(await title.innerText(), a);
  await win.locator('[aria-label="К списку"]').click();
  await win.locator(".shelf-side button").filter({ hasText: "Библиотека" }).click();
  assert.ok((await win.locator(".shelf-item").count()) >= 3);
  await view(10);
  const commentTarget = win.locator(".mb-text").nth(2);
  await commentTarget.click();
  const quote = await commentTarget.innerText();
  await win.locator(".compose-v2 textarea").fill("Новая пометка");
  await win.locator(".compose-v2 button").click();
  assert.equal(await win.locator(".thread").count(), 3);
  await commentTarget.press("Alt+ArrowDown");
  assert.equal(await win.locator(".thread blockquote").last().innerText(), quote);
  await page.keyboard.press("ControlOrMeta+n");
  await title.fill("Новая страница");
  await title.press("Enter");
  await page.keyboard.type("Test");
  assert.equal(await win.locator(".mb-text").first().innerText(), "Test");
  assert.deepEqual(errors, []);
  console.log("All ten modern variants, theme switching, favorites, blocks and page search passed.");
} finally {
  try {
    await app?.close();
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
}
