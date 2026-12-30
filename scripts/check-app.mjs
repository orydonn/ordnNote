import { _electron as electron } from "playwright-core";
import { executablePath } from "./bundle-path.mjs";
import assert from "node:assert/strict";
import { mkdtemp, readFile, rm, realpath } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import sharp from "sharp";
const temp = await mkdtemp(path.join(tmpdir(), "ordnnote-live-"));
let app, page;
const packaged = process.argv.includes("--bundle");
const errors = [];
const launch = async (first = false) => {
  app = await electron.launch({
    env: { ...process.env, ORDN_TEST_BACKGROUND: "1" },
    ...(packaged ? { executablePath } : {}),
    args: ["--user-data-dir=" + temp, ...(packaged ? [] : ["."])],
    timeout: 18000,
  });
  page = await app.firstWindow({ timeout: 15000 });
  page.setDefaultTimeout(4500);
  page.on("pageerror", (e) => errors.push(e.message));
  page.on("console", (m) => {
    if (m.type() === "error") errors.push(m.text());
  });
  assert.equal(await app.evaluate(({ app }) => app.getPath("userData")), await realpath(temp));
  if (first) {
    const examples = page.getByRole("button", { name: "Открыть примеры" });
    await examples.waitFor();
    await page.evaluate(() => document.fonts.ready);
    await shot("app-welcome");
    await examples.click();
  }
  await page.locator(".cm-content").waitFor();
  await page.evaluate(() => document.fonts.ready);
};
async function shot(name) {
  const image = await page.screenshot({ animations: "disabled" });
  await sharp(image)
    .resize(1120)
    .png()
    .toFile(".out/" + name + ".png");
}
const type = (text) => page.keyboard.insertText(text);
const key = (ch) => page.keyboard.press(ch);
const line = (n) => page.locator(".cm-content .cm-line").nth(n - 1);
const font = (element) => element.evaluate((el) => getComputedStyle(el).fontFamily);
const noteStatus = () => page.locator(".md-meta").evaluate((el) => getComputedStyle(el, "::before").content);
const saved = async () => {
  await key("Meta+s");
  await page.locator(".saved").filter({ hasText: "Сохранено" }).waitFor();
};
async function checkLineNumbers(mode) {
  const rows = await page.locator(`.editor-host.${mode}`).evaluate(async (editor) => {
    await document.fonts.ready;
    await new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)));
    const glyphs = (element) => {
      const walker = document.createTreeWalker(element, NodeFilter.SHOW_TEXT);
      const range = document.createRange();
      const rects = [];
      for (let node; (node = walker.nextNode()); ) {
        if (!node.data.trim() || node.parentElement.closest(".md-punct, .md-listmark")) continue;
        range.selectNodeContents(node);
        rects.push(...range.getClientRects());
      }
      return rects.filter((r) => r.width && r.height);
    };
    const center = (rect) => rect.top + rect.height / 2;
    const lines = editor.querySelectorAll(".cm-content .cm-line");
    const numbers = [...editor.querySelectorAll(".cm-lineNumbers .cm-gutterElement")].filter(
      (el) => getComputedStyle(el).visibility === "visible" && el.textContent.trim(),
    );
    return numbers.map((number, i) => {
      const text = glyphs(lines[i]);
      return {
        line: Number(number.textContent),
        offset: center(glyphs(number)[0]) - center(text[0] ?? lines[i].getBoundingClientRect()),
        wrapped: text.length > 1 && text.at(-1).top > text[0].bottom,
      };
    });
  });
  assert.deepEqual(
    rows.map((row) => row.line),
    [1, 2, 3, 4, 5, 6, 7],
  );
  assert.ok(rows[3].wrapped, `${mode}: expected task on line 4 to wrap`);
  for (const { line, offset } of rows)
    assert.ok(Math.abs(offset) <= 1.5, `${mode}: line ${line} number offset ${offset}px`);
}
const folder = path.join(temp, "Notes", "Студия");
const read = async (n) => readFile(path.join(folder, n + ".md"), "utf8");
try {
  await launch(true);
  await saved();
  const profile = await page.locator(".sidebar .user").boundingBox();
  const status = await page.locator("footer.status").boundingBox();
  assert.equal(profile.y, status.y, "Sidebar and editor footer dividers must align");
  assert.equal(profile.height, status.height, "Sidebar and editor footers must have equal heights");
  await shot("app-live");
  const main = await read("Домашняя студия");
  assert.ok(main.startsWith("# Домашняя студия"));
  assert.equal(await page.locator(".tab.selected .clip").textContent(), "Домашняя студия");
  const project = page.locator(".project:has([aria-current=page])");
  assert.equal(
    Number(await project.locator(".file-count").textContent()),
    await project.locator(".note-row").count(),
  );
  assert.equal(await line(1).textContent(), "Домашняя студия");
  assert.match(await font(line(1)), /^Inter/);
  assert.match(await font(line(5)), /^Inter/);
  assert.match(await font(page.locator(".cm-gutterElement").first()), /monospace/);
  assert.equal(await noteStatus(), '"В работе"');
  assert.equal(await page.locator(".md-meta .md-tag").count(), 2);
  assert.equal(await page.locator(".md-links .md-wiki").count(), 3);
  assert.equal(await page.locator(".completion").textContent(), "1 из 3");
  assert.equal(await page.locator(".md-check").count(), 3);
  await page.locator(".md-check").nth(1).click();
  await saved();
  assert.equal(await page.locator(".completion").textContent(), "2 из 3");
  assert.equal(await read("Домашняя студия"), main.replace("- [ ] Заказать", "- [x] Заказать"));
  await page.locator(".md-check").last().click();
  await saved();
  assert.equal(await page.locator(".completion").textContent(), "3 из 3");
  assert.equal(await noteStatus(), '"Готово"');
  await page.locator(".md-check").last().click();
  await key("Meta+e");
  await page.locator(".source").waitFor();
  assert.equal(await line(1).textContent(), "# Домашняя студия");
  assert.match(await font(line(5)), /monospace/);
  assert.equal(await page.locator(".md-meta, .md-links, .completion, .working").count(), 0);
  await shot("app-source");
  await key("Meta+e");
  await page.locator(".md-wiki").first().click();
  await page.locator(".tab.selected").filter({ hasText: "Свет и цвет" }).waitFor();
  await page.getByRole("button", { name: "Назад", exact: true }).click();
  await page.locator(".tab.selected").filter({ hasText: "Домашняя студия" }).waitFor();
  await key("Meta+n");
  await page.locator(".cm-placeholder").waitFor();
  await type("# Мой тест");
  assert.equal(await line(1).textContent(), "# Мой тест");
  await key("Enter");
  assert.equal(await line(1).textContent(), "Мой тест");
  await type("Мой **жирный** и *курсив*, ~~старый~~, ==маркер==, `код`.");
  await key("Enter");
  const l = line(2);
  assert.equal(await l.textContent(), "Мой жирный и курсив, старый, маркер, код.");
  for (const tag of ["bold", "italic", "strike", "highlight", "code"])
    assert.equal(await l.locator(".md-" + tag).count(), 1);
  assert.match(await font(l.locator(".md-code")), /monospace/);
  await l.locator(".md-bold").click();
  assert.ok((await l.textContent()).includes("**жирный**"));
  await key("Meta+ArrowDown");
  await type("- [ ] Купить лампу");
  await key("Enter");
  await type("Проверить");
  await key("Enter");
  await key("Enter");
  await type("> Цитата");
  await key("Enter");
  await key("Enter");
  await type("```md\n# Пример **текста**\n```\n");
  await saved();
  const doc = await read("Мой тест");
  console.log("Saved Markdown", JSON.stringify(doc));
  assert.ok(doc.includes("- [ ] Купить лампу\n- [ ] Проверить\n> Цитата\n```md"));
  assert.equal(await page.locator(".md-codeblock .md-bold").count(), 0);
  assert.match(await font(page.locator(".md-codeblock").first()), /monospace/);
  await shot("app-input");
  await key("Meta+k");
  await page.locator(".finder input").fill("Домашняя студия");
  await key("Enter");
  assert.equal(await line(1).textContent(), "Домашняя студия");
  await page.getByRole("tab", { name: /Мой тест$/ }).click();
  await key("Meta+ArrowDown");
  await type("Конец");
  assert.equal(await page.locator(".cm-content .cm-line").last().textContent(), "Конец");
  await Promise.all([app.waitForEvent("close", { timeout: 6000 }), page.evaluate(() => window.close())]);
  assert.equal(await read("Мой тест"), doc + "Конец");
  await launch();
  await page.locator(".tab.selected").filter({ hasText: "Мой тест" }).waitFor();
  assert.equal(await line(1).textContent(), "Мой тест");
  assert.equal(await page.locator(".md-check").count(), 2);
  assert.equal(await page.locator(".cm-content .cm-line").last().textContent(), "Конец");
  await key("Meta+n");
  await page.keyboard.type("# One");
  await key("Enter");
  await page.keyboard.type("**bold** and *italic*");
  assert.equal(await line(2).textContent(), "bold and italic");
  await key("Enter");
  await key("Meta+b");
  await page.keyboard.type("second");
  await key("Meta+ArrowRight");
  await key("Enter");
  await page.keyboard.type("- [ ] First");
  await key("Enter");
  await page.keyboard.type("Second");
  await key("Enter");
  await key("Enter");
  await page.keyboard.type("1. First");
  await key("Enter");
  await page.keyboard.type("Next");
  await key("Enter");
  await key("Enter");
  await page.keyboard.type("[Label](https://example.com) [[Link]]");
  await key("Enter");
  await page.locator(".saved").filter({ hasText: "Сохранено" }).waitFor();
  const typed = await read("One");
  assert.ok(
    typed.includes(
      "**second**\n- [ ] First\n- [ ] Second\n1. First\n2. Next\n[Label](https://example.com) [[Link]]",
    ),
    typed,
  );
  assert.equal(await page.locator(".md-url").first().textContent(), "Label");
  await page.getByRole("button", { name: "Вид текста" }).click();
  await page.locator('[role="switch"]').click();
  assert.equal(await page.locator(".cm-lineNumbers").count(), 0);
  await key("Escape");
  await key("Meta+e");
  await page.locator(".source").waitFor();
  assert.equal(
    await page
      .locator(".cm-content")
      .innerText()
      .then((s) => s.includes("**second**")),
    true,
  );
  await key("Meta+e");
  await page.getByRole("button", { name: "Создать папку с заметкой" }).click();
  await page.locator(".create input").fill("Новая папка");
  await key("Enter");
  await type("# Черновик");
  await saved();
  assert.equal(await readFile(path.join(temp, "Notes", "Новая папка", "Черновик.md"), "utf8"), "# Черновик");
  await key("Enter");
  await type("[[свет");
  await page
    .locator(".cm-tooltip-autocomplete li[aria-selected]")
    .filter({ hasText: "Свет и цвет" })
    .waitFor();
  await shot("app-links");
  await key("Enter");
  await saved();
  assert.equal(
    await readFile(path.join(temp, "Notes", "Новая папка", "Черновик.md"), "utf8"),
    "# Черновик\n[[Свет и цвет]]",
  );
  await page.getByRole("button", { name: "Вид текста" }).click();
  await page.getByRole("switch", { name: "Номера строк" }).click();
  await key("Escape");
  await key("Meta+n");
  await page.locator(".cm-placeholder").waitFor();
  await type(
    [
      "# Проверка нумерации",
      "Обычная строка",
      "- [ ] Первый пункт",
      "- [ ] " + "Длинная задача с переносом текста. ".repeat(6).trim(),
      "- [x] Последний пункт",
      "",
      "# Ещё один заголовок",
    ].join("\n"),
  );
  await page.locator(".live .md-check").nth(2).waitFor();
  await checkLineNumbers("live");
  await page.getByRole("button", { name: "Вид текста" }).click();
  await page.getByRole("button", { name: "Уменьшить", exact: true }).click();
  await key("Escape");
  await checkLineNumbers("live");
  await key("Meta+e");
  await checkLineNumbers("source");
  assert.deepEqual(errors, []);
  console.log("Live Markdown, source, line numbers, checkboxes, links, search, tabs and relaunch passed.");
} catch (err) {
  console.error(errors);
  if (page && !page.isClosed()) {
    console.log((await page.locator("body").innerText()).slice(0, 1600));
    await shot("app-fail");
  }
  throw err;
} finally {
  await app?.close().catch(() => {});
  await rm(temp, { recursive: true, force: true });
}
