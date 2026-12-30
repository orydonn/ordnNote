#!/usr/bin/env node
import socket from "../agent-socket.cjs";
import metadata from "../package.json" with { type: "json" };
import { homedir } from "node:os";
import { join } from "node:path";
import { text } from "node:stream/consumers";
import { z } from "zod";
import { agentTools, instructions } from "./agent-tools.mjs";

z.config(z.locales.ru());
const { callAgent } = socket;
const profile = process.env.ORDN_PROFILE ?? join(homedir(), "Library", "Application Support", "ordnNote");
const aliases = {
  projects: "list_projects",
  list: "list_notes",
  search: "search_notes",
  read: "read_note",
  tasks: "get_tasks",
};

function call(tool, args) {
  return callAgent(profile, { tool, args });
}

function errorMessage(error) {
  if (error instanceof z.ZodError) return z.prettifyError(error);
  return error.code === undefined ? error.message : `${error.code}: ${error.message}`;
}

async function serve() {
  const { McpServer } = await import("@modelcontextprotocol/sdk/server/mcp.js");
  const { StdioServerTransport } = await import("@modelcontextprotocol/sdk/server/stdio.js");
  const server = new McpServer({ name: "ordnNote", version: metadata.version }, { instructions });
  for (const [tool, definition] of Object.entries(agentTools)) {
    server.registerTool(tool, definition, async (args) => {
      try {
        const result = await call(tool, args);
        const content = [{ type: "text", text: JSON.stringify(result) }];
        if (result && typeof result === "object" && !Array.isArray(result))
          return { content, structuredContent: result };
        return { content };
      } catch (error) {
        return { isError: true, content: [{ type: "text", text: errorMessage(error) }] };
      }
    });
  }
  await server.connect(new StdioServerTransport());
}

function usage(name) {
  const { inputSchema } = agentTools[name];
  const { properties, required = [] } = inputSchema.toJSONSchema({ io: "input" });
  const flags = Object.entries(properties).map(([key, field]) => {
    const value = field.enum?.join("|") ?? (field.type === "integer" ? "N" : "СТРОКА");
    const flag = `--${key} ${value}`;
    return required.includes(key) ? flag : `[${flag}]`;
  });
  return ["ordn", name, ...flags].join(" ");
}

function help() {
  console.log(`ordn — команды для запущенного ordnNote

  ordn mcp                    Запустить сервер MCP через stdio
  ordn <команда> --help       Показать справку по команде
  ${Object.keys(agentTools).map(usage).join("\n  ")}

Короткие имена команд
  ${Object.entries(aliases)
    .map(([alias, name]) => `${alias} = ${name}`)
    .join(", ")}

Передайте параметры флагами или подайте один объект JSON на стандартный ввод.
  ordn list_notes --project "Работа" --limit 10
  ordn search_notes --query "план"
  echo '{"id":"abc","fromLine":1,"toLine":10}' | ordn read_note

Строки нумеруются с 1, обе границы входят в диапазон. Для правки нужна revision из read_note.
ORDN_PROFILE задаёт папку профиля запущенного приложения.`);
}

function flags(properties, argv) {
  const args = {};
  for (let i = 0; i < argv.length; i++) {
    const [, key, inline] = /^--([a-zA-Z]+)(?:=(.*))?$/s.exec(argv[i]) ?? [];
    if (!key || !Object.hasOwn(properties, key)) throw new Error(`Неизвестный параметр ${argv[i]}`);
    if (Object.hasOwn(args, key)) throw new Error(`Параметр --${key} указан дважды.`);
    const value = inline ?? argv[++i];
    if (value === undefined || (inline === undefined && value.startsWith("--"))) {
      throw new Error(
        `Укажите значение --${key}. Для текста с двумя дефисами используйте --${key}=значение.`,
      );
    }
    args[key] = properties[key].type === "integer" && /^\d+$/.test(value) ? Number(value) : value;
  }
  return args;
}

async function stdinArgs() {
  if (process.stdin.isTTY) return {};
  const input = await text(process.stdin);
  if (!input.trim()) return {};
  try {
    return JSON.parse(input);
  } catch {
    throw new Error("На стандартном вводе ожидается один объект JSON.");
  }
}

async function main([command, ...argv]) {
  if (!command || command === "--help" || command === "-h" || command === "help") return help();
  if (command === "mcp") {
    if (argv.length) throw new Error("Запустите ordn mcp без параметров.");
    return serve();
  }
  const tool = Object.hasOwn(aliases, command) ? aliases[command] : command;
  if (!Object.hasOwn(agentTools, tool)) throw new Error(`Неизвестная команда «${command}». См. ordn --help.`);
  const { inputSchema, description } = agentTools[tool];
  const { properties } = inputSchema.toJSONSchema({ io: "input" });
  if (argv.length === 1 && ["--help", "-h"].includes(argv[0])) {
    console.log(usage(tool) + "\n" + description);
    for (const [key, field] of Object.entries(properties)) {
      const byDefault = field.default === undefined ? "" : `По умолчанию ${field.default}.`;
      const hint = [field.description, byDefault].filter(Boolean).join(" ");
      if (hint) console.log(`  --${key}  ${hint}`);
    }
    return;
  }
  const args = inputSchema.parse(argv.length ? flags(properties, argv) : await stdinArgs());
  const result = await call(tool, args);
  console.log(JSON.stringify(result));
}

try {
  await main(process.argv.slice(2));
} catch (error) {
  console.error(errorMessage(error));
  process.exitCode = 1;
}
