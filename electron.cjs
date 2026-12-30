const { app, BrowserWindow, session, ipcMain, shell, dialog, Menu, clipboard } = require("electron");
const path = require("node:path");
const { pathToFileURL } = require("node:url");
const { createVault } = require("./vault.cjs");
const { registerAgentBridge } = require("./agent-bridge.cjs");
const previous = {
  "--classic": "ordnNote.html",
  "--modern": "ordnNote-v2.html",
  "--lab": "ordnNote-v3.html",
  "--desktop": "ordnNote-v4.html",
};
const flag = !app.isPackaged && Object.keys(previous).find((key) => process.argv.includes(key));
const file = flag
  ? path.join(__dirname, "design", previous[flag])
  : path.join(__dirname, ".out/app/index.html");
const mac = process.platform === "darwin";
// End-to-end tests send input through Playwright in an isolated profile.
const backgroundTest =
  process.env.ORDN_TEST_BACKGROUND === "1" && process.argv.some((arg) => arg.startsWith("--user-data-dir="));
if (mac && backgroundTest) app.setActivationPolicy("accessory");
app.setName("ordnNote");
let mainWindow;
const notesFolder = () => path.join(app.getPath("userData"), "Notes");
const revealNotes = () => shell.openPath(notesFolder());

function registerStorage() {
  let vault;
  const trusted = (e) =>
    e.sender === mainWindow?.webContents &&
    e.senderFrame === e.sender.mainFrame &&
    e.senderFrame.url === pathToFileURL(file).href;
  registerAgentBridge({ app, ipcMain, trusted });
  ipcMain.handle("agent:copy-id", (event, id) => {
    if (!trusted(event) || typeof id !== "string" || !/^[a-z0-9-]{1,60}$/.test(id)) return false;
    clipboard.writeText(id);
    return true;
  });
  const sync = (channel, action) =>
    ipcMain.on(channel, (e, data) => {
      try {
        if (!trusted(e)) throw new Error("Неизвестный источник запроса");
        e.returnValue = action(data);
      } catch (error) {
        e.returnValue = { error: error.message };
      }
    });
  sync("notes:load", () => {
    const next = createVault(notesFolder());
    const data = next.load();
    vault = next;
    return data;
  });
  for (const method of ["save", "patch"]) {
    sync("notes:" + method, (data) => {
      if (!vault) throw new Error("Нет доступа к заметкам");
      vault[method](data);
      return { ok: true };
    });
  }
  ipcMain.handle("notes:remove", async (event, request) => {
    if (!trusted(event) || !vault) return { error: "Нет доступа к заметкам" };
    try {
      await vault.remove(request, async (file) => {
        try {
          await shell.trashItem(file);
        } catch (cause) {
          throw new Error("Не удалось переместить в Корзину. Файлы остались на месте.", { cause });
        }
      });
      return { ok: true };
    } catch (error) {
      return { error: error.message };
    }
  });
  ipcMain.handle("notes:folder", (e) => (trusted(e) ? revealNotes() : "Нет доступа"));
  ipcMain.handle("notes:link", (e, value) => {
    if (!trusted(e) || typeof value !== "string") return;
    try {
      const url = new URL(value);
      if (["https:", "http:"].includes(url.protocol)) return shell.openExternal(url.href).catch(() => {});
    } catch {}
  });
}
function installMenu(win) {
  const shortcuts = new Map();
  const item = (label, accelerator, action) => {
    const click = typeof action === "string" ? () => win.webContents.send("notes:command", action) : action;
    shortcuts.set(accelerator, click);
    return { label, accelerator, click };
  };
  const menu = [];
  if (mac) {
    menu.push(
      {
        role: "appMenu",
        submenu: [
          { label: "Об ordnNote", role: "about" },
          { type: "separator" },
          { label: "Службы", role: "services" },
          { type: "separator" },
          { label: "Скрыть ordnNote", role: "hide" },
          { label: "Скрыть остальные", role: "hideOthers" },
          { label: "Показать все", role: "unhide" },
          { type: "separator" },
          { label: "Завершить ordnNote", role: "quit" },
        ],
      },
      {
        label: "Файл",
        submenu: [
          item("Создать…", "Alt+Cmd+N", "choose"),
          item("Новая заметка", "Cmd+N", "new"),
          item("Новый холст", "Cmd+3", "canvas"),
          { label: "Новый канбан", click: () => win.webContents.send("notes:command", "kanban") },
          {
            label: "Новая заметка с задачами проекта",
            click: () => win.webContents.send("notes:command", "project-tasks"),
          },
          item("Новая папка с заметкой…", "Shift+Cmd+N", "folder"),
          { type: "separator" },
          item("Сохранить", "Cmd+S", "save"),
          { label: "Показать папку заметок в Finder", click: revealNotes },
          { type: "separator" },
          item("Закрыть вкладку", "Cmd+W", "closeTab"),
          item("Закрыть окно", "Shift+Cmd+W", () => win.close()),
        ],
      },
    );
  }
  menu.push({
    label: "Правка",
    submenu: [
      { label: "Отменить", role: "undo" },
      { label: "Повторить", role: "redo" },
      { type: "separator" },
      { label: "Вырезать", role: "cut" },
      { label: "Скопировать", role: "copy" },
      { label: "Вставить", role: "paste" },
      { label: "Выбрать всё", role: "selectAll" },
    ],
  });
  if (mac) {
    menu.push({
      label: "Вид",
      submenu: [
        item("Поиск по заметкам…", "Cmd+K", "find"),
        { type: "separator" },
        item("Боковая панель", "Cmd+\\", "sidebar"),
        item("Исходник Markdown", "Cmd+E", "source"),
        { type: "separator" },
        item("Назад", "Cmd+[", "back"),
        item("Вперёд", "Cmd+]", "forward"),
      ],
    });

    // Use physical keys across layouts. Consume the shortcut before both
    // the renderer's keydown handler and the native menu can run it again.
    const symbols = { Backslash: "\\", BracketLeft: "[", BracketRight: "]" };
    win.webContents.on("before-input-event", (event, input) => {
      if (input.type !== "keyDown" || !input.meta || input.control) return;
      const key = symbols[input.code] ?? input.code.replace(/^(Key|Digit)/, "");
      const run = shortcuts.get((input.alt ? "Alt+" : "") + (input.shift ? "Shift+Cmd+" : "Cmd+") + key);
      if (!run) return;
      event.preventDefault();
      if (!input.isAutoRepeat) run();
    });
  }
  menu.push({
    label: "Окно",
    submenu: [
      { label: "Свернуть", role: "minimize" },
      { label: "Полноэкранный режим", role: "togglefullscreen" },
      ...(!mac ? [{ role: "close" }, { role: "quit" }] : []),
    ],
  });
  Menu.setApplicationMenu(Menu.buildFromTemplate(menu));
}
function launch() {
  const native = mac && !flag;
  const win = new BrowserWindow({
    title: "ordnNote",
    width: 1180,
    height: flag ? 920 : 810,
    minWidth: 740,
    minHeight: 560,
    show: false,
    backgroundColor: flag ? "#222225" : "#111923",
    ...(native ? { titleBarStyle: "hiddenInset", trafficLightPosition: { x: 19, y: 18 } } : {}),
    webPreferences: {
      backgroundThrottling: !backgroundTest,
      contextIsolation: true,
      sandbox: true,
      nodeIntegration: false,
      ...(!flag ? { preload: path.join(__dirname, "preload.cjs") } : {}),
    },
  });
  mainWindow = win;
  if (!flag) installMenu(win);
  win.webContents.setWindowOpenHandler(() => ({ action: "deny" }));
  win.webContents.on("will-navigate", (e) => e.preventDefault());
  win.webContents.on("will-prevent-unload", (e) => {
    const result = dialog.showMessageBoxSync(win, {
      type: "warning",
      message: "Не удалось сохранить изменения",
      detail: "Можно вернуться к заметке и скопировать текст перед выходом.",
      buttons: ["Вернуться к заметке", "Выйти без сохранения"],
      cancelId: 0,
      defaultId: 0,
    });
    if (result === 1) e.preventDefault();
  });
  if (!backgroundTest) win.once("ready-to-show", () => win.show());
  win.loadFile(file);
}
if (!flag && !app.requestSingleInstanceLock()) {
  app.quit();
} else {
  app.on("second-instance", () => {
    if (mainWindow && !mainWindow.isDestroyed()) {
      if (mainWindow.isMinimized()) mainWindow.restore();
      mainWindow.show();
      mainWindow.focus();
    }
  });
  app.whenReady().then(() => {
    session.defaultSession.setPermissionRequestHandler((_contents, _permission, done) => done(false));
    if (!flag) registerStorage();
    launch();
    app.on("activate", () => {
      if (BrowserWindow.getAllWindows().length === 0) launch();
    });
  });
  app.on("window-all-closed", () => app.quit());
}
