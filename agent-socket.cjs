const fs = require("node:fs");
const net = require("node:net");
const path = require("node:path");
const { isUtf8 } = require("node:buffer");
const { createHash, randomBytes } = require("node:crypto");
const { once } = require("node:events");

const requestLimit = 1024 * 1024;
const responseLimit = 4 * requestLimit;
const timeout = 15_000;
const failure = (code, message) => Object.assign(new Error(message), { code });
const unavailable = () => failure("UNAVAILABLE", "Откройте ordnNote и включите доступ в разделе «Агенты».");
const busy = () => failure("EADDRINUSE", "Для этого профиля уже запущена другая копия ordnNote.");
const unsafe = () => failure("UNSAFE_SOCKET", "Небезопасный путь или права доступа к сокету ordnNote.");
const stat = (file) => fs.lstatSync(file, { throwIfNoEntry: false });

function directory(profile) {
  if (typeof profile !== "string" || !path.isAbsolute(profile)) {
    throw failure("INVALID_PROFILE", "Укажите абсолютный путь к профилю ordnNote.");
  }
  // Keep the entire socket path below Darwin's 104-byte sun_path, even for long profiles.
  const hash = createHash("sha256").update(fs.realpathSync.native(profile)).digest("hex").slice(0, 32);
  return `/tmp/ordnnote-${process.getuid()}-${hash}`;
}

function endpoint(dir) {
  const folder = stat(dir);
  if (!folder) return;
  if (!folder.isDirectory() || folder.uid !== process.getuid() || (folder.mode & 0o7777) !== 0o700) {
    throw unsafe();
  }
  let names;
  try {
    names = fs.readdirSync(dir);
  } catch (error) {
    if (error.code === "ENOENT") return;
    throw error;
  }
  if (!names.length) return;
  if (names.length !== 1 || !/^[a-f0-9]{16}\.sock$/.test(names[0])) throw unsafe();
  const file = path.join(dir, names[0]);
  const info = stat(file);
  if (!info) return;
  if (!info.isSocket() || info.uid !== process.getuid() || (info.mode & 0o7777) !== 0o600) {
    throw unsafe();
  }
  return { dir, folder, file, info };
}

function removeSocket({ dir, folder, file, info }) {
  const same = (a, b) => a?.dev === b.dev && a.ino === b.ino;
  if (!same(stat(dir), folder)) return;
  const now = stat(file);
  if (!now?.isSocket() || !same(now, info)) return;
  try {
    fs.unlinkSync(file);
    fs.rmdirSync(dir);
  } catch (error) {
    if (!["ENOENT", "ENOTEMPTY", "EEXIST"].includes(error.code)) throw error;
  }
}

function deadline(socket, ms) {
  // An absolute deadline also bounds a peer that trickles data without ever finishing.
  const timer = setTimeout(() => {
    socket.destroy(failure("TIMEOUT", "Истекло время ожидания ответа ordnNote."));
  }, ms);
  timer.unref();
  socket.once("close", () => clearTimeout(timer));
}

async function connect(file, ms) {
  const socket = net.createConnection({ path: file });
  deadline(socket, ms);
  await once(socket, "connect");
  return socket;
}

async function clearStale(dir) {
  const old = endpoint(dir);
  if (!old) return;
  let probe;
  try {
    probe = await connect(old.file, 1_000);
  } catch (error) {
    if (error.code === "ECONNREFUSED") removeSocket(old);
    else if (error.code !== "ENOENT") throw error;
    return;
  }
  probe.destroy();
  throw busy();
}

function tooLarge(limit) {
  return limit === requestLimit
    ? failure("REQUEST_TOO_LARGE", "Размер запроса превышает 1 МиБ.")
    : failure("RESPONSE_TOO_LARGE", "Размер ответа превышает 4 МиБ.");
}

function encode(value, limit) {
  let text;
  try {
    text = JSON.stringify(value);
  } catch {
    throw failure("INVALID_JSON", "Не удалось преобразовать данные в JSON.");
  }
  if (Buffer.byteLength(text) > limit) throw tooLarge(limit);
  return text;
}

// One UTF-8 JSON document per direction. The client half-closes to delimit its request.
async function receive(socket, limit) {
  const chunks = [];
  let size = 0;
  for await (const chunk of socket.iterator({ destroyOnReturn: false })) {
    size += chunk.length;
    if (size > limit) throw tooLarge(limit);
    chunks.push(chunk);
  }
  if (!size) return;
  const bytes = Buffer.concat(chunks, size);
  if (isUtf8(bytes)) {
    try {
      return JSON.parse(bytes.toString("utf8"));
    } catch {}
  }
  throw failure("INVALID_JSON", "Ожидается один документ JSON в кодировке UTF-8.");
}

function request(value) {
  if (typeof value?.tool !== "string" || !value.tool.trim()) {
    throw failure("INVALID_REQUEST", "Укажите имя инструмента ordnNote.");
  }
  const { tool, args = {} } = value;
  return { tool, args };
}

const validCode = (code) => typeof code === "string" || Number.isInteger(code);

function errorReply(error) {
  const code = error?.code;
  return {
    error: {
      code: validCode(code) ? code : "AGENT_ERROR",
      message: typeof error?.message === "string" ? error.message : "Не удалось выполнить запрос ordnNote.",
    },
  };
}

async function serve(socket, handler) {
  let reply;
  try {
    const data = await receive(socket, requestLimit);
    if (data === undefined || socket.destroyed) return socket.destroy();
    reply = { result: await handler(request(data)) };
  } catch (error) {
    reply = errorReply(error);
  }
  if (socket.destroyed) return;
  let text;
  try {
    text = encode(reply, responseLimit);
  } catch (error) {
    text = JSON.stringify(errorReply(error));
  }
  socket.end(text, () => socket.destroy());
}

async function listenAgent(profile, handler) {
  const dir = directory(profile);
  await clearStale(dir);
  const clients = new Set();
  let current;
  const server = net.createServer({ allowHalfOpen: true }, (socket) => {
    if (!current) return socket.destroy();
    clients.add(socket);
    socket.once("close", () => clients.delete(socket));
    socket.on("error", () => socket.destroy());
    deadline(socket, timeout + 1_000);
    serve(socket, handler).catch(() => socket.destroy());
  });
  function close() {
    if (!current) return;
    const old = current;
    current = undefined;
    server.close();
    for (const socket of clients) socket.destroy();
    removeSocket(old);
  }

  // Publish only after chmod. rename cannot replace a non-empty directory, so even
  // simultaneous restarts after a crash have one winner. Each gets a unique filename.
  const stage = fs.mkdtempSync(dir + "-");
  const file = path.join(stage, randomBytes(8).toString("hex") + ".sock");
  try {
    server.listen({ path: file, exclusive: true });
    await once(server, "listening");
    fs.chmodSync(file, 0o600);
    const ready = endpoint(stage);
    if (!ready) throw unsafe();
    fs.renameSync(stage, dir);
    current = { ...ready, dir, file: path.join(dir, path.basename(file)) };
    server.on("error", close);
    return close;
  } catch (error) {
    server.close();
    fs.rmdirSync(stage);
    if (["EEXIST", "ENOTEMPTY"].includes(error.code)) throw busy();
    throw error;
  }
}

async function callAgent(profile, input) {
  const text = encode(request(input), requestLimit);
  let socket, reply;
  try {
    const current = endpoint(directory(profile));
    if (!current) throw unavailable();
    socket = await connect(current.file, timeout);
    socket.end(text);
    reply = await receive(socket, responseLimit);
    if (reply === undefined) throw unavailable();
  } catch (error) {
    if (
      ["ENOENT", "ECONNREFUSED", "ECONNRESET", "EPIPE", "ERR_STREAM_PREMATURE_CLOSE"].includes(error.code)
    ) {
      throw unavailable();
    }
    throw error;
  } finally {
    socket?.destroy();
  }
  if (typeof reply?.error?.message === "string" && validCode(reply.error.code)) {
    throw failure(reply.error.code, reply.error.message);
  }
  if (!reply || !Object.hasOwn(reply, "result")) {
    throw failure("INVALID_RESPONSE", "Некорректный ответ ordnNote.");
  }
  return reply.result;
}

module.exports = { listenAgent, callAgent };
