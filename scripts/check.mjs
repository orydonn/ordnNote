import { _electron as electron } from "playwright-core";
import assert from "node:assert/strict";
import path from "node:path";
import sharp from "sharp";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
const dir = await mkdtemp(path.join(tmpdir(), "ordnnote-check-"));
let app;
try {
  app = await electron.launch({ args: ["--user-data-dir=" + dir, ".", "--classic"], timeout: 18000 });
  const p = await app.firstWindow({ timeout: 15000 });
  const errors = [];
  p.on("pageerror", (e) => errors.push(e.message));
  p.on("console", (m) => {
    if (m.type() === "error") errors.push(m.text());
  });
  p.setDefaultTimeout(4000);
  await p.waitForSelector(".viewport .window");
  await p.evaluate(() => document.fonts.ready);
  const win = p.locator(".viewport .window");
  const variants = p.locator(".strip>button");
  assert.equal(await variants.count(), 10);
  const view = (i) => variants.nth(i - 1).click();
  for (let i = 1; i <= 10; i++) {
    await view(i);
    const shot = await p.locator(".viewport").screenshot({ animations: "disabled" });
    await sharp(shot)
      .resize(840)
      .png()
      .toFile(".out/v" + i + ".png");
    console.log(
      i,
      await p.locator(".bar .name b").textContent(),
      await win.evaluate((el) =>
        [...el.querySelectorAll("h1,h2,h3,aside,main,.scroll,.leaf,.node b,.studioTab,.row,.article")]
          .filter((k) => k.scrollWidth > k.clientWidth + 2 && k.clientWidth > 0)
          .map((k) => [k.className, k.scrollWidth - k.clientWidth]),
      ),
    );
  }
  await p.locator(".bar .pick").click();
  await p.locator(".viewall").click();
  assert.equal(await p.locator(".preview").count(), 10);
  assert.equal(
    await p.locator(".overview .leaf1").evaluate((leaf) => getComputedStyle(leaf).position),
    "absolute",
  );
  await p.locator(".overview .pick").first().click();
  await p.locator(".viewall").click();
  assert.equal(await p.locator(".preview").count(), 2);
  await p.locator(".preview").first().click();
  await win.locator(".searchbar").click();
  await win.locator(".dialog input").fill("лодочной");
  assert.equal(await win.locator(".results button").count(), 1);
  await p.keyboard.press("Enter");
  assert.equal(await win.locator("h1").innerText(), "Озеро Кавагути");
  await win.locator(".sideItem").filter({ hasText: "Пять дней" }).click();
  await win.locator(".task button").nth(1).click();
  await win.locator("h1").fill("Киото осенью");
  await p.keyboard.press("ArrowRight");
  await p.keyboard.type(" 2026");
  assert.equal(await win.locator("h1").innerText(), "Киото осенью 2026");
  await view(2);
  assert.equal(await win.locator("h1").innerText(), "Киото осенью 2026");
  assert.equal(await win.locator(".task.done").count(), 2);
  await view(3);
  await win.locator(".sideItem").filter({ hasText: "Проекты" }).click();
  assert.equal(await win.locator("h1").innerText(), "Идеи для ordnNote");
  await view(4);
  await win.getByRole("button", { name: "17", exact: true }).click();
  assert.equal(await win.locator("article h1").innerText(), "Озеро Кавагути");
  await view(5);
  const grip = win.locator(".leaf0 .handle");
  const from = await grip.boundingBox();
  await p.mouse.move(from.x + 50, from.y + 12);
  await p.mouse.down();
  await p.mouse.move(from.x + 120, from.y + 44, { steps: 6 });
  await p.mouse.up();
  assert.ok((await grip.boundingBox()).x > from.x + 40);
  await view(6);
  await win.locator(".tile0").click();
  await win.locator(".compose>input").fill("Тест");
  await win.locator(".confirm").click();
  await view(7);
  assert.ok((await win.locator("textarea").inputValue()).startsWith("# Тест"));
  await win.locator("textarea").fill("# Тест Markdown\nТекст\n## Список\n- [ ] Купить");
  assert.equal(await win.locator("article h1").innerText(), "Тест Markdown");
  await win.locator(".task button").click();
  assert.ok((await win.locator("textarea").inputValue()).includes("- [x] Купить"));
  await view(8);
  await win.locator(".n1").click();
  assert.equal(await win.locator("h1").innerText(), "Кофейни Киото");
  await view(9);
  await win.locator("textarea").fill("Вторая поездка\nНа север");
  await win.locator(".writebox button").click();
  assert.equal(await win.locator(".post h2").first().innerText(), "Вторая поездка");
  await view(10);
  await win.locator('[aria-label="Следующая заметка"]').click();
  assert.equal(await win.locator("h1").innerText(), "Тест Markdown");
  await p.keyboard.press("ArrowRight");
  await win.locator(".addline").click();
  await win.locator(".compose input").fill("Пример");
  await win.locator(".confirm").click();
  assert.equal(await win.locator("h1").innerText(), "Пример");
  assert.deepEqual(errors, []);
  console.log("All ten designs and shared edits passed");
} finally {
  await app?.close();
  await rm(dir, { recursive: true, force: true });
}
