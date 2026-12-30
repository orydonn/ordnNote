const { test } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const net = require("node:net");
const os = require("node:os");
const path = require("node:path");
const { spawnSync } = require("node:child_process");
const { createHash } = require("node:crypto");
const { once } = require("node:events");
const { listenAgent, callAgent } = require("../agent-socket.cjs");

const request = { tool: "echo", args: { text: "Две строки\n🌿" } };
const unavailable = { code: "UNAVAILABLE", message: /Откройте ordnNote.*включите доступ.*«Агенты»/ };
const MiB = 1024 * 1024;

function fixture(t) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "ordnnote-agent-"));
  const profile = path.join(root, "длинный путь ".repeat(6));
  fs.mkdirSync(profile);
  const hash = createHash("sha256").update(fs.realpathSync.native(profile)).digest("hex").slice(0, 32);
  const dir = `/tmp/ordnnote-${process.getuid()}-${hash}`;
  const cleanup = [];
  t.after(() => {
    for (const close of cleanup) close();
    fs.rmSync(dir, { recursive: true, force: true });
    fs.rmSync(root, { recursive: true, force: true });
  });
  async function listen(handler) {
    const close = await listenAgent(profile, handler);
    cleanup.push(close);
    return close;
  }
  const file = () => path.join(dir, fs.readdirSync(dir)[0]);
  const call = (data = request) => callAgent(profile, data);
  return { root, profile, dir, file, listen, call };
}

async function raw(file, data) {
  const socket = net.createConnection(file);
  socket.end(data);
  let text = "";
  socket.setEncoding("utf8");
  for await (const chunk of socket) text += chunk;
  return JSON.parse(text);
}

test("private short socket, canonical profile, isolated parallel requests and no profile files", async (t) => {
  const a = fixture(t);
  const b = fixture(t);
  const alias = path.join(a.root, "alias");
  fs.symlinkSync(a.profile, alias);
  await assert.rejects(a.call(), unavailable);
  await assert.rejects(callAgent("relative", request), { code: "INVALID_PROFILE" });
  await a.listen(async (data) => data);
  await b.listen(async () => null);
  assert.ok(Buffer.byteLength(a.file()) < 104);
  const folder = fs.lstatSync(a.dir);
  const socket = fs.lstatSync(a.file());
  assert.ok(folder.isDirectory() && socket.isSocket());
  assert.equal(folder.uid, process.getuid());
  assert.equal(socket.uid, process.getuid());
  assert.equal(folder.mode & 0o7777, 0o700);
  assert.equal(socket.mode & 0o7777, 0o600);
  assert.deepEqual(await Promise.all([a.call(), b.call(), callAgent(alias, { tool: "list" })]), [
    request,
    null,
    { tool: "list", args: {} },
  ]);
  assert.deepEqual(fs.readdirSync(a.profile), []);
  assert.deepEqual(fs.readdirSync(b.profile), []);
});

test("handler errors retain their code and message even for transport-like codes", async (t) => {
  const { listen, call } = fixture(t);
  await listen(async ({ args }) => {
    throw Object.assign(new Error("Заметка не найдена"), { code: args.code });
  });
  for (const code of ["NOT_FOUND", "ENOENT", -32001]) {
    await assert.rejects(call({ tool: "get", args: { code } }), { code, message: "Заметка не найдена" });
  }
});

test("crash recovery has one winner and probing a live copy never invokes its handler", async (t) => {
  const { profile, file, listen, call } = fixture(t);
  const child = spawnSync(
    process.execPath,
    [
      "-e",
      'require(process.argv[1]).listenAgent(process.argv[2], async () => null).then(() => process.kill(process.pid, "SIGKILL"))',
      require.resolve("../agent-socket.cjs"),
      profile,
    ],
    { timeout: 5000 },
  );
  assert.equal(child.signal, "SIGKILL", child.stderr.toString());
  const stale = file();
  await assert.rejects(call(), unavailable);
  let calls = 0;
  const start = () => listen(async () => ++calls);
  const attempts = await Promise.allSettled([start(), start()]);
  assert.equal(attempts.filter((a) => a.status === "fulfilled").length, 1);
  assert.equal(attempts.find((a) => a.status === "rejected").reason.code, "EADDRINUSE");
  assert.equal(fs.existsSync(stale), false);
  await assert.rejects(start(), { code: "EADDRINUSE" });
  assert.equal(await call(), 1);
});

test("close immediately cuts off open and pending clients and allows a clean restart", async (t) => {
  const { dir, file, listen, call } = fixture(t);
  const entered = Promise.withResolvers();
  const result = Promise.withResolvers();
  let count = 0;
  const close = await listen(async () => {
    count++;
    entered.resolve();
    return result.promise;
  });
  const partial = net.createConnection(file());
  const disconnected = new Promise((resolve) => partial.once("close", resolve));
  partial.on("error", () => {});
  partial.write('{"tool":');
  const pending = assert.rejects(call(), unavailable);
  await entered.promise;
  assert.equal(close(), undefined);
  assert.equal(fs.existsSync(dir), false);
  result.resolve("private response");
  await Promise.all([pending, disconnected]);
  assert.equal(count, 1);
  await assert.rejects(call(), unavailable);
  await listen(async () => false);
  close();
  assert.equal(await call(), false);
});

test("unsafe directories, links, ordinary files and loose socket permissions are refused", async (t) => {
  const a = fixture(t);
  const b = fixture(t);
  await b.listen(async () => true);
  async function refused() {
    await assert.rejects(a.call(), { code: "UNSAFE_SOCKET" });
    await assert.rejects(
      a.listen(async () => null),
      { code: "UNSAFE_SOCKET" },
    );
  }
  fs.symlinkSync(b.dir, a.dir);
  await refused();
  fs.unlinkSync(a.dir);
  fs.mkdirSync(a.dir, { mode: 0o700 });
  fs.chmodSync(a.dir, 0o755);
  await refused();
  fs.chmodSync(a.dir, 0o700);
  const fake = path.join(a.dir, path.basename(b.file()));
  fs.symlinkSync(b.file(), fake);
  await refused();
  fs.unlinkSync(fake);
  fs.writeFileSync(fake, "untouched", { mode: 0o600 });
  await refused();
  assert.equal(fs.readFileSync(fake, "utf8"), "untouched");
  fs.unlinkSync(fake);
  const close = await a.listen(async () => true);
  const live = a.file();
  fs.chmodSync(live, 0o666);
  await refused();
  fs.unlinkSync(live);
  fs.writeFileSync(live, "replacement");
  close();
  assert.equal(fs.readFileSync(live, "utf8"), "replacement");
  assert.equal(await b.call(), true);
});

test("both endpoints reject a directory or socket owned by another user", async (t) => {
  const { dir, file, listen, call } = fixture(t);
  await listen(async () => true);
  const lstat = fs.lstatSync;
  for (const foreign of [dir, file()]) {
    // Simulate a different uid without elevated privileges or changing real ownership.
    const mock = t.mock.method(fs, "lstatSync", (name, options) => {
      const info = lstat(name, options);
      if (name === foreign) info.uid++;
      return info;
    });
    await assert.rejects(call(), { code: "UNSAFE_SOCKET" });
    await assert.rejects(
      listen(async () => null),
      { code: "UNSAFE_SOCKET" },
    );
    mock.mock.restore();
  }
  assert.equal(await call(), true);
});

test("bad UTF-8, malformed frames and oversized raw requests never reach the handler", async (t) => {
  const { file, listen, call } = fixture(t);
  let count = 0;
  await listen(async () => ++count);
  const invalid = Buffer.concat([Buffer.from('{"tool":"'), Buffer.from([255]), Buffer.from('"}')]);
  for (const data of [invalid, "{", JSON.stringify(request).repeat(2)]) {
    assert.equal((await raw(file(), data)).error.code, "INVALID_JSON");
  }
  assert.equal((await raw(file(), "{}")).error.code, "INVALID_REQUEST");
  assert.equal((await raw(file(), Buffer.alloc(MiB + 1))).error.code, "REQUEST_TOO_LARGE");
  assert.equal(await call(), 1);
});

test("both JSON limits are inclusive and measured in UTF-8 bytes", async (t) => {
  const { listen, call } = fixture(t);
  const payload = (bytes) => "я".repeat(Math.floor(bytes / 2)) + "a".repeat(bytes % 2);
  const replySize = 4 * MiB - Buffer.byteLength(JSON.stringify({ result: "" }));
  await listen(async ({ tool, args }) => {
    if (tool === "length") return Buffer.byteLength(args.text);
    if (tool === "fail") throw new Error(payload(4 * MiB));
    return payload(args.size);
  });
  const data = { tool: "length", args: { text: "" } };
  const size = MiB - Buffer.byteLength(JSON.stringify(data));
  data.args.text = payload(size);
  assert.equal(await call(data), size);
  data.args.text += "!";
  await assert.rejects(call(data), { code: "REQUEST_TOO_LARGE" });
  assert.equal(Buffer.byteLength(await call({ tool: "read", args: { size: replySize } })), replySize);
  await assert.rejects(call({ tool: "read", args: { size: replySize + 1 } }), { code: "RESPONSE_TOO_LARGE" });
  await assert.rejects(call({ tool: "fail" }), { code: "RESPONSE_TOO_LARGE" });
});

test("client independently bounds responses from a misbehaving peer", async (t) => {
  const { dir, call } = fixture(t);
  fs.mkdirSync(dir, { mode: 0o700 });
  const file = path.join(dir, "0123456789abcdef.sock");
  const server = net.createServer((socket) => {
    socket.on("error", () => socket.destroy());
    socket.resume();
    socket.end(Buffer.alloc(4 * MiB + 1));
  });
  server.listen(file);
  await once(server, "listening");
  fs.chmodSync(file, 0o600);
  try {
    await assert.rejects(call(), { code: "RESPONSE_TOO_LARGE" });
  } finally {
    server.close();
    await once(server, "close");
  }
});

test("absolute deadlines bound stalled handlers and unfinished requests", async (t) => {
  const { file, listen, call } = fixture(t);
  const entered = Promise.withResolvers();
  const result = Promise.withResolvers();
  t.mock.timers.enable({ apis: ["setTimeout"] });
  await listen(async () => {
    entered.resolve();
    return result.promise;
  });
  const partial = net.createConnection(file());
  partial.on("error", () => {});
  const disconnected = new Promise((resolve) => partial.once("close", resolve));
  partial.write("{");
  const timedOut = assert.rejects(call(), { code: "TIMEOUT" });
  await entered.promise;
  t.mock.timers.tick(15_000);
  await timedOut;
  t.mock.timers.tick(1_000);
  await disconnected;
  result.resolve(true);
});
