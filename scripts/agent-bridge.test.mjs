import assert from "node:assert/strict";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";
import { readAccess, writeAccess } from "../agent-bridge.cjs";

test("local agent settings preserve nested paths and reject invalid scopes without widening access", (t) => {
  const profile = mkdtempSync(join(tmpdir(), "ordn-access-"));
  t.after(() => rmSync(profile, { recursive: true, force: true }));
  const scope = { access: "write", project: "Проект/" + "я".repeat(110) + "/И\u0306ога" };
  for (const settings of [{ access: "read", project: "" }, scope]) {
    assert.deepEqual(writeAccess(profile, settings), settings);
    assert.deepEqual(readAccess(profile), settings);
  }
  for (const project of [
    "/Проект",
    "Проект/",
    "Проект//Идеи",
    "Проект/../Сосед",
    "Проект/.скрытая",
    "Проект/ /План",
    "Проект/а\\б",
    "Проект/а:б",
    "Проект/а\nб",
    "Проект/\uD800",
    "Проект/" + "я".repeat(111),
    ("а".repeat(100) + "/").repeat(21) + "План",
  ]) {
    assert.throws(() => writeAccess(profile, { access: "read", project }));
    assert.deepEqual(readAccess(profile), scope);
  }
  const invalid = { access: "write", project: "Проект/../Сосед" };
  writeFileSync(join(profile, "agent-access.json"), JSON.stringify(invalid));
  assert.deepEqual(readAccess(profile), { access: "off", project: "" });
});
