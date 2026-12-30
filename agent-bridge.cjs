const fs = require("node:fs");
const path = require("node:path");
const { randomUUID } = require("node:crypto");
const { listenAgent } = require("./agent-socket.cjs");

// Access is local to this Mac. Importing or restoring a notebook must never turn it on.
const disabled = { access: "off", project: "" };
const fileName = "agent-access.json";
const settingsLimit = 4096;
const failure = (code, message) => Object.assign(new Error(message), { code });

// Keep in sync with validGroupPath in the renderer. The packaged main
// process has no access to the renderer's source modules.
function validProject(project) {
  return (
    typeof project === "string" &&
    project.isWellFormed() &&
    project.split("/").every(
      (name) => name.trim() && !/^[.]|[\\:\x00-\x1f]/.test(name) && Buffer.byteLength(name) <= 220,
    )
  );
}

function settings(value) {
  const { access, project } = value ?? {};
  if (!["off", "read", "write"].includes(access) || (project !== "" && !validProject(project)))
    throw new Error("Проверьте режим доступа и название проекта.");
  return { access, project };
}

function readAccess(profile) {
  try {
    const file = path.join(profile, fileName);
    const stat = fs.lstatSync(file);
    if (!stat.isFile() || stat.size > settingsLimit || stat.uid !== process.getuid() || stat.mode & 0o077)
      return disabled;
    return settings(JSON.parse(fs.readFileSync(file, "utf8")));
  } catch {
    return disabled;
  }
}

function writeAccess(profile, value) {
  const next = settings(value);
  const json = JSON.stringify(next);
  if (Buffer.byteLength(json) > settingsLimit) throw new Error("Слишком длинный путь к папке.");
  const temp = path.join(profile, ".agent-" + randomUUID());
  try {
    fs.writeFileSync(temp, json, { mode: 0o600, flag: "wx", flush: true });
    fs.renameSync(temp, path.join(profile, fileName));
  } finally {
    fs.rmSync(temp, { force: true });
  }
  return next;
}

function registerAgentBridge({ app, ipcMain, trusted }) {
  const profile = app.getPath("userData");
  let scope = readAccess(profile);
  let owner, close, starting, problem;
  const requests = new Map();
  const status = () => ({
    ...scope,
    version: app.getVersion(),
    online: !!close,
    error: problem,
  });

  function disconnect() {
    for (const request of requests.values()) {
      clearTimeout(request.timer);
      request.reject(failure("UNAVAILABLE", "Доступ изменился. Проверьте состояние ordnNote."));
    }
    requests.clear();
    close?.();
    close = null;
  }

  function handle(request) {
    if (!owner || owner.isDestroyed() || scope.access === "off")
      throw failure("FORBIDDEN", "Доступ агентов выключен.");
    if (request.tool === "status") return Promise.resolve(status());
    if (requests.size >= 24) throw failure("BUSY", "Слишком много запросов. Повторите позже.");
    return new Promise((resolve, reject) => {
      const id = randomUUID();
      const timer = setTimeout(() => {
        requests.delete(id);
        reject(
          failure("TIMEOUT", "Нет ответа редактора. Проверьте текущее состояние перед повторной записью."),
        );
      }, 8000);
      requests.set(id, { request, scope, resolve, reject, timer });
      owner.send("agent:request", id);
    });
  }

  async function connect() {
    if (!owner || scope.access === "off" || close) return;
    if (starting) return starting;
    problem = null;
    starting = listenAgent(profile, handle)
      .then((stop) => {
        if (owner && scope.access !== "off") close = stop;
        else stop();
      })
      .catch(() => {
        problem = "Не удалось запустить локальное подключение. Повторите попытку.";
      })
      .finally(() => {
        starting = null;
      });
    return starting;
  }

  ipcMain.on("agent:ready", (event) => {
    if (!trusted(event)) return;
    if (event.sender !== owner) {
      disconnect();
      owner = event.sender;
      owner.once("destroyed", () => {
        if (owner !== event.sender) return;
        owner = null;
        disconnect();
      });
    }
    void connect();
  });
  ipcMain.handle("agent:settings", async (event, next) => {
    if (!trusted(event)) throw new Error("Неизвестное окно");
    if (next !== undefined) {
      scope = writeAccess(profile, next);
      problem = null;
      if (scope.access === "off") disconnect();
    }
    await connect();
    return status();
  });

  // Take a request just before handling it. A blocked or reloaded renderer
  // cannot apply expired writes or use permissions revoked in the meantime.
  ipcMain.on("agent:take", (event, id) => {
    const item = requests.get(id);
    if (!trusted(event) || owner !== event.sender || !item || item.taken) {
      event.returnValue = null;
      return;
    }
    if (scope !== item.scope || scope.access === "off") {
      clearTimeout(item.timer);
      requests.delete(id);
      item.reject(failure("FORBIDDEN", "Права доступа изменились."));
      event.returnValue = null;
      return;
    }
    item.taken = true;
    event.returnValue = { request: item.request, scope };
  });
  ipcMain.on("agent:result", (event, id, response) => {
    const item = requests.get(id);
    if (!trusted(event) || owner !== event.sender || !item?.taken) return;
    clearTimeout(item.timer);
    requests.delete(id);
    if (response.error) item.reject(failure(response.error.code, response.error.message));
    else item.resolve(response.result);
  });
  app.on("will-quit", () => {
    owner = null;
    disconnect();
  });
}

module.exports = { registerAgentBridge, readAccess, writeAccess };
