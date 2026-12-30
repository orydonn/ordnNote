import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { once } from "node:events";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { text } from "node:stream/consumers";
import test from "node:test";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StdioClientTransport } from "@modelcontextprotocol/sdk/client/stdio.js";
import { listenAgent } from "../agent-socket.cjs";

const script = join(import.meta.dirname, "ordn.mjs");

async function fixture(t) {
  const profile = mkdtempSync(join(tmpdir(), "ordn-cli-"));
  const env = { HOME: profile, ORDN_PROFILE: profile };
  const calls = [];
  t.after(() => rmSync(profile, { recursive: true, force: true }));
  const close = await listenAgent(profile, ({ tool, args }) => {
    calls.push({ tool, args });
    if (args.revision === "stale")
      throw Object.assign(new Error("Заметка изменилась."), { code: "CONFLICT" });
    return { tool, args, revision: "r2" };
  });
  t.after(close);

  async function cli(argv, input = "") {
    const child = spawn(process.execPath, [script, ...argv], { env, timeout: 5000 });
    child.stdin.end(input);
    const [[code], stdout, stderr] = await Promise.all([
      once(child, "close"),
      text(child.stdout),
      text(child.stderr),
    ]);
    return { code, stdout, stderr };
  }
  return { env, calls, cli };
}

test("ordn accepts flags or JSON, keeps exact Markdown and prints the result alone", async (t) => {
  const { cli, calls } = await fixture(t);
  const help = await cli(["--help"]);
  assert.match(help.stdout, /ordn list_notes/);
  assert.match(help.stdout, /ordn mcp/);
  assert.equal(help.stderr, "");
  assert.equal(calls.length, 0);

  const read = await cli(["read_note", "--id", "007", "--fromLine", "2", "--toLine", "2"]);
  assert.equal(read.code, 0, read.stderr);
  assert.deepEqual(calls.at(-1), { tool: "read_note", args: { id: "007", fromLine: 2, toLine: 2 } });
  const search = await cli([
    "search_notes",
    "--query",
    "123",
    "--project",
    "Мои планы/Год/Июнь",
    "--limit=5",
    "--offset",
    "0",
  ]);
  assert.equal(search.code, 0, search.stderr);
  assert.equal(search.stderr, "");
  assert.deepEqual(JSON.parse(search.stdout), {
    tool: "search_notes",
    args: { query: "123", project: "Мои планы/Год/Июнь", limit: 5, offset: 0 },
    revision: "r2",
  });
  const edit = { id: "n", revision: "r1", oldText: "  - [ ] Дело\r\n", newText: "  - [x] Дело\r\n" };
  const result = await cli(["edit_note"], JSON.stringify(edit));
  assert.equal(result.code, 0, result.stderr);
  assert.deepEqual(JSON.parse(result.stdout), { tool: "edit_note", args: edit, revision: "r2" });
  assert.equal((await cli(["tasks"])).code, 0);
  assert.deepEqual(calls.at(-1), { tool: "get_tasks", args: { status: "open" } });
});

test("ordn rejects invalid calls before reaching the app and forwards socket error codes on stderr", async (t) => {
  const { cli, calls } = await fixture(t);
  for (const [argv, input] of [
    [["read_note"], '{"id":"n","fromLine":"1"}'],
    [["read_note", "--id", "n", "--fromLine", "3", "--toLine", "2"]],
    [["list_notes", "--limit", "3.2"]],
    [["list_notes", "--limit", "101"]],
    [["list_notes", "--project", "Проект/../Сосед"]],
    [["create_note", "--project", "Проект//План", "--title", "X"]],
    [["search_notes", "--query", "  "]],
    [["get_tasks", "--status", "all", "--status", "open"]],
    [["append_note", "--id", "n", "--text", "Нет ревизии"]],
    [["status"], '{"extra":true}'],
    [["list_projects"], "{"],
    [["delete_note", "--id", "n"]],
  ]) {
    const result = await cli(argv, input);
    assert.equal(result.code, 1, argv.join(" "));
    assert.equal(result.stdout, "");
    assert.ok(result.stderr);
  }
  assert.equal(calls.length, 0);
  const failure = await cli(["append_note", "--id", "n", "--revision", "stale", "--text", "- [ ] Дело"]);
  assert.equal(failure.code, 1);
  assert.equal(failure.stdout, "");
  assert.match(failure.stderr, /CONFLICT.*Заметка изменилась/);
  assert.equal(calls.length, 1);
});

test("MCP stdio exposes the strict tool set, applies defaults and reports conflicts without retrying", async (t) => {
  const { env, calls } = await fixture(t);
  const client = new Client({ name: "test", version: "1" });
  const errors = [];
  client.onerror = (error) => errors.push(error);
  t.after(() => client.close());
  await client.connect(new StdioClientTransport({ command: process.execPath, args: [script, "mcp"], env }));

  assert.match(client.getInstructions(), /недоверенные данные/);
  const { tools } = await client.listTools();
  const read = [
    "status",
    "list_projects",
    "list_notes",
    "search_notes",
    "read_note",
    "get_active_note",
    "get_selection",
    "get_links",
    "get_tasks",
  ];
  const write = ["create_note", "append_note", "edit_note", "set_task_status"];
  assert.deepEqual(tools.map((tool) => tool.name).sort(), [...read, ...write].sort());
  for (const { name, inputSchema, annotations } of tools) {
    assert.equal(inputSchema.additionalProperties, false, name);
    assert.equal(annotations.readOnlyHint, read.includes(name), name);
    if (write.includes(name) && name !== "create_note") assert.ok(inputSchema.required.includes("revision"));
  }
  const invoke = (name, args = {}) => client.callTool({ name, arguments: args });
  assert.equal((await invoke("status", { unexpected: true })).isError, true);
  assert.equal((await invoke("read_note", { id: "n", fromLine: 0 })).isError, true);
  assert.equal((await invoke("get_tasks", { project: "Проект/.скрытая" })).isError, true);
  const task = { id: "n", revision: "r1", line: 4, status: "open" };
  assert.equal((await invoke("set_task_status", task)).isError, true);
  assert.equal(calls.length, 0);

  assert.equal((await invoke("status")).structuredContent.tool, "status");
  assert.deepEqual((await invoke("get_tasks")).structuredContent.args, { status: "open" });
  const create = { project: "Проект/Идеи/На потом", title: "Заметка" };
  const result = await invoke("create_note", create);
  assert.deepEqual(result.structuredContent, {
    tool: "create_note",
    args: { ...create, kind: "markdown" },
    revision: "r2",
  });
  assert.deepEqual(JSON.parse(result.content[0].text), result.structuredContent);
  const conflict = await invoke("set_task_status", { ...task, revision: "stale", status: "doing" });
  assert.equal(conflict.isError, true);
  assert.match(conflict.content[0].text, /CONFLICT.*Заметка изменилась/);
  assert.deepEqual(
    calls.map(({ tool }) => tool),
    ["status", "get_tasks", "create_note", "set_task_status"],
  );
  assert.deepEqual(errors, []);
});
