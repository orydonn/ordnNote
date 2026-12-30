const fs = require("node:fs");
const path = require("node:path");
const { isUtf8 } = require("node:buffer");

const indexName = ".ordnnote.json";
const stat = (file) => fs.lstatSync(file, { throwIfNoEntry: false });
const key = (file) => file.normalize("NFC").toLowerCase();
const fileKey = (group, file) => key(path.join(group, file));
const object = (value) => value && typeof value === "object" && !Array.isArray(value);
const extension = (kind) => (kind === "canvas" ? ".excalidraw" : ".md");

function check(ok, message = "Некорректные данные хранилища заметок") {
  if (!ok) throw new Error(message);
}

function safeName(name) {
  return (
    typeof name === "string" &&
    name.isWellFormed() &&
    name.trim() &&
    !/^[.]|[\\/:\x00-\x1f]/.test(name) &&
    Buffer.byteLength(name) <= 220
  );
}

const safeGroup = (group) => typeof group === "string" && group.split("/").every(safeName);
const inBranch = (group, parent) => group === parent || group.startsWith(parent + "/");

function sameDirectory(dir, original) {
  const current = stat(dir);
  return current?.isDirectory() && current.ino === original?.ino && current.dev === original.dev;
}

// Keep parents before children, even in old indexes with only note paths.
// The order and optional fields of the caller's preferences stay intact.
function knownGroups(prefs, notes) {
  check(object(prefs) && (prefs.groups === undefined || Array.isArray(prefs.groups)));
  const groups = new Set();
  function add(group) {
    if (groups.has(group)) return;
    check(safeGroup(group), "Некорректное имя папки заметок");
    for (let i = group.indexOf("/"); i !== -1; i = group.indexOf("/", i + 1)) groups.add(group.slice(0, i));
    groups.add(group);
  }
  for (const group of prefs.groups ?? []) add(group);
  for (const row of notes) add(row.group);
  return groups;
}

function title(text) {
  const heading = text.match(/\S[^\r\n]*/)?.[0] || "";
  const clean = heading
    .replace(/[ \t]<!-- ordn:doing -->(?=[ \t]*$)/, "")
    .replace(/^#{1,6}(?:\s+|$)/, "")
    .replace(/[\\/:\x00-\x1f]/g, " ")
    .replace(/\s+/g, " ")
    .replace(/^[. ]+|[. ]+$/g, "");
  // Leave room for a numeric suffix even for long, multibyte headings.
  let name = "";
  for (const char of clean) {
    if (Buffer.byteLength(name + char) > 180) break;
    name += char;
  }
  return name.trim() || "Без названия";
}

function readBytes(file) {
  const info = stat(file);
  if (!info) return null;
  check(info.isFile(), "Небезопасный путь к файлу заметок");
  const fd = fs.openSync(file, fs.constants.O_RDONLY | fs.constants.O_NOFOLLOW);
  try {
    const bytes = fs.readFileSync(fd);
    check(isUtf8(bytes), "Файл заметки должен быть в UTF-8");
    return bytes;
  } finally {
    fs.closeSync(fd);
  }
}
const read = (file) => readBytes(file)?.toString("utf8") ?? null;

function validDrawing(drawing) {
  let scene;
  try {
    scene = JSON.parse(drawing);
  } catch {
    return false;
  }
  if (!object(scene)) return false;
  return (
    scene.type === "excalidraw" &&
    scene.version === 2 &&
    Array.isArray(scene.elements) &&
    object(scene.files) &&
    object(scene.appState)
  );
}

function validate(data, mode) {
  check(object(data) && Array.isArray(data.notes));
  check(object(data.prefs) || (mode === "patch" && data.prefs === undefined));
  const rows = new Map(),
    paths = new Set();
  for (const row of data.notes) {
    check(object(row));
    const { id, group, updated, star, text, file, kind, drawing } = row;
    check(typeof id === "string" && /^[a-z0-9-]{1,60}$/.test(id) && !rows.has(id));
    rows.set(id, row);
    check(safeGroup(group), "Некорректное имя папки заметок");
    check(typeof star === "boolean" && Number.isSafeInteger(updated) && updated >= 0);
    check(kind === undefined || kind === "kanban" || kind === "canvas", "Неизвестный тип документа");
    if (mode !== "disk" || kind === "canvas") check(typeof text === "string" && text.isWellFormed());
    if (kind === "canvas") check(/^#[ \t]+\S/.test(text), "Не указан заголовок холста");
    if (kind === "canvas" && mode !== "disk") check(typeof drawing === "string" && drawing.isWellFormed());
    else check(drawing === undefined);
    if (mode === "disk") {
      check(safeName(file) && file.endsWith(extension(kind)));
      const location = fileKey(group, file);
      check(!paths.has(location));
      paths.add(location);
    }
  }
  return rows;
}

function createVault(rootDir) {
  const root = path.resolve(rootDir);
  fs.mkdirSync(root, { recursive: true, mode: 0o700 });
  const initial = stat(root);
  check(initial.isDirectory(), "Небезопасная папка хранилища");
  const index = path.join(root, indexName);
  let snapshot,
    removing = false;

  function verifyRoot() {
    check(sameDirectory(root, initial), "Папка хранилища изменилась");
  }
  function verifyIndex() {
    const bytes = readBytes(index);
    check(
      snapshot.raw === null ? bytes === null : bytes?.equals(snapshot.raw),
      "Список заметок изменился в другом окне",
    );
  }
  function directory(group, { optional, created, stage } = {}) {
    verifyRoot();
    check(safeGroup(group), "Некорректное имя папки заметок");
    if (stage) check(stat(stage)?.isDirectory(), "Папка удаления изменилась");
    let dir = stage ?? root;
    for (const segment of group.split("/")) {
      dir = path.join(dir, segment);
      let info = stat(dir);
      if (!info && optional) return null;
      if (!info && (created || stage)) {
        fs.mkdirSync(dir, { mode: 0o700 });
        info = stat(dir);
        created?.set(path.relative(root, dir).split(path.sep).join("/"), info);
      }
      check(info?.isDirectory(), "Папка заметок отсутствует или заменена ссылкой");
    }
    return dir;
  }
  function retiringDirectories(groups) {
    const dirs = new Map();
    for (const group of groups) {
      // Older versions stored empty folders in preferences only.
      const dir = directory(group, { optional: true });
      if (dir) dirs.set(group, stat(dir));
    }
    return dirs;
  }
  function prune(dirs, retained = []) {
    // Only try known directories, deepest first. Never enumerate or recursively
    // delete live folders. Recheck every ancestor after publication or rollback.
    if (!dirs.size) return;
    const names = new Map(Array.from(retained, (group) => [key(group), group]));
    for (const [group, original] of [...dirs].reverse()) {
      try {
        const dir = directory(group, { optional: true });
        if (!dir || !sameDirectory(dir, original)) continue;
        // A case-only rename on a case-insensitive volume changes the spelling
        // of the very same directory. Never replace a different directory.
        const alias = names.get(key(group));
        const kept = alias && directory(alias, { optional: true });
        if (kept && sameDirectory(kept, original)) {
          if (path.basename(dir) !== path.basename(kept)) fs.renameSync(dir, kept);
        } else fs.rmdirSync(dir);
      } catch (error) {
        if (!["ENOENT", "ENOTEMPTY", "EEXIST"].includes(error.code))
          console.warn("Не удалось убрать пустую папку проекта", error.code ?? error.message);
      }
    }
  }
  function location(row) {
    return path.join(directory(row.group), row.file);
  }
  function verifyFile(row, file = location(row)) {
    check(read(file) === row.body, "Заметка изменена вне приложения: " + row.file);
  }
  function load() {
    check(!removing, "Дождитесь завершения удаления");
    verifyRoot();
    const raw = readBytes(index);
    const data = raw === null ? { notes: [], prefs: {} } : JSON.parse(raw.toString("utf8"));
    validate(data, "disk");
    const groups = knownGroups(data.prefs, data.notes);
    for (const group of data.prefs.groups ?? []) directory(group, { optional: true });
    const entries = new Map();
    const notes = data.notes.map(({ id, group, file, star, updated, kind, text: caption }) => {
      const body = read(location({ group, file }));
      check(body !== null, "Не найдена заметка " + file);
      const text = kind === "canvas" ? caption : body;
      entries.set(id, { group, file, star, updated, kind, text, body });
      const note = { id, group, star, updated, text };
      if (kind) note.kind = kind;
      if (kind === "canvas") note.drawing = body;
      return note;
    });
    snapshot = { raw, entries, groups, prefs: structuredClone(data.prefs) };
    return { notes, prefs: data.prefs };
  }

  function commit(data, mode) {
    check(!removing, "Дождитесь завершения удаления");
    const changes = validate(data, mode);
    if (!snapshot) load();
    const previous = snapshot.entries;
    const order = mode === "save" ? [...changes.keys()] : data.order;
    if (order === undefined) {
      for (const id of changes.keys()) check(previous.has(id), "Для новой заметки нужен полный порядок");
    } else {
      check(Array.isArray(order));
      const missing = new Set([...previous.keys(), ...changes.keys()]);
      for (const id of order) check(missing.delete(id), "Неизвестный или повторный ID заметки");
      check(!missing.size, "В списке отсутствует заметка");
    }
    // Keep only the JSON value that will go to disk, isolated from caller mutations.
    const prefs = data.prefs === undefined ? snapshot.prefs : JSON.parse(JSON.stringify(data.prefs));
    const ids = order ?? [...previous.keys()];
    const groups = knownGroups(
      prefs,
      ids.map((id) => changes.get(id) ?? previous.get(id)),
    );
    verifyRoot();
    verifyIndex();
    const obsolete = retiringDirectories([...snapshot.groups].filter((group) => !groups.has(group)));
    const created = new Map();
    const before = snapshot;
    try {
      // Create empty folders too, before allocating filenames in their parents.
      for (const group of groups) directory(group, { created });
      publish(ids, changes, mode, prefs, groups);
    } catch (error) {
      if (snapshot === before) prune(created);
      throw error;
    }
    prune(obsolete, groups);
  }

  function publish(ids, changes, mode, prefs, groups) {
    const previous = snapshot.entries;
    const next = new Map(),
      writes = [],
      retired = [];
    let reserved;
    const notes = ids.map((id) => {
      const old = previous.get(id);
      const change = changes.get(id);
      const { group, text, star, updated, kind } = change ?? old;
      if (old) check(kind === old.kind, "Нельзя менять тип документа: " + old.file);
      if (mode === "patch" && change && old) {
        check(updated >= old.updated, "Устаревшая версия заметки: " + old.file);
      }
      const body = kind === "canvas" ? (change?.drawing ?? old.body) : text;
      // Preserve even a damaged external drawing verbatim until the renderer replaces it.
      if (kind === "canvas" && body !== old?.body) check(validDrawing(body), "Некорректный рисунок холста");
      let file = old?.file;
      const changed = !old || old.group !== group || old.text !== text || old.body !== body;
      if (old && (changed || (mode === "patch" && change))) verifyFile(old);
      if (changed) {
        const base = title(text);
        const ext = extension(kind);
        const movedGroup =
          old &&
          old.group !== group &&
          (key(old.group) !== key(group) || !sameDirectory(directory(group), stat(directory(old.group))));
        if (!old || movedGroup || (title(old.text) !== base && key(file) !== key(base + ext))) {
          // Reserve all original paths, including notes that come later in the new order.
          const dir = directory(group);
          reserved ??= new Set(Array.from(previous.values(), (row) => fileKey(row.group, row.file)));
          file = base + ext;
          for (let n = 2; reserved.has(fileKey(group, file)) || stat(path.join(dir, file)); n++) {
            file = base + " (" + n + ")" + ext;
          }
          reserved.add(fileKey(group, file));
        }
        const moved = old && (movedGroup || old.file !== file);
        if (moved) retired.push(old);
        if (moved || old?.body !== body) writes.push({ id, group, file, body, replace: old && !moved });
      }
      next.set(id, change ? { group, file, star, updated, kind, text, body } : old);
      const entry = { id, group, file, star, updated };
      if (kind) entry.kind = kind;
      if (kind === "canvas") entry.text = text;
      return entry;
    });
    const raw = Buffer.from(JSON.stringify({ notes, prefs }));
    if (!writes.length && snapshot.raw?.equals(raw)) return;

    // Stage on the same volume. New names are claimed exclusively, never overwritten.
    const stage = fs.mkdtempSync(path.join(root, ".save-"));
    const originalStage = stat(stage);
    const stagedIndex = path.join(stage, indexName);
    const options = { flag: "wx", mode: 0o600, flush: true };
    const published = [];
    let rollbackError;
    try {
      fs.writeFileSync(stagedIndex, raw, options);
      for (const row of writes) fs.writeFileSync(path.join(stage, row.id), row.body, options);
      verifyIndex();
      for (const row of writes) {
        const from = path.join(stage, row.id),
          to = location(row);
        if (row.replace) {
          fs.linkSync(to, from + ".old");
          verifyFile(previous.get(row.id), from + ".old");
          fs.renameSync(from, to);
        } else {
          fs.linkSync(from, to);
        }
        published.push(row);
      }
      verifyRoot();
      for (const old of retired) verifyFile(old);
      verifyIndex();
      if (snapshot.raw === null) fs.linkSync(stagedIndex, index);
      else fs.renameSync(stagedIndex, index);
      snapshot = { raw, entries: next, groups, prefs };
    } catch (error) {
      for (const row of published) {
        try {
          const file = location(row);
          verifyFile(row, file);
          if (row.replace) fs.renameSync(path.join(stage, row.id + ".old"), file);
          else fs.unlinkSync(file);
        } catch (failure) {
          // Finish restoring other files and retain the original bytes for recovery.
          rollbackError ??= failure;
        }
      }
      if (rollbackError) {
        throw new Error(
          `${error.message}. Не удалось отменить изменения: ${rollbackError.message}. Резервные копии: ${stage}`,
          { cause: error },
        );
      }
      throw error;
    } finally {
      if (!rollbackError && sameDirectory(root, initial) && sameDirectory(stage, originalStage))
        fs.rmSync(stage, { recursive: true, force: true });
    }
    // Only retire an old name after the new file and index have both committed.
    for (const old of retired) {
      try {
        const file = location(old);
        if (read(file) === old.body) fs.unlinkSync(file);
      } catch (error) {
        // The new path is authoritative. A failed cleanup must never send
        // the editor back to the old branch after publishing the index.
        console.warn("Не удалось убрать прежний файл заметки", error.code ?? error.message);
      }
    }
  }

  // Deletion requires an explicit target and the exact set shown in the confirmation.
  // A truncated save, a stale renderer, or a path sent over IPC cannot request removal.
  async function remove({ target, ids, prefs, permanent = false }, trashItem) {
    check(!removing, "Дождитесь завершения удаления");
    if (!snapshot) load();
    check(object(target) && Object.keys(target).length === 1 && Array.isArray(ids) && object(prefs));
    check(typeof permanent === "boolean");
    const project = Object.hasOwn(target, "group");
    const group = target.group;
    if (project) check(safeGroup(group) && snapshot.groups.has(group), "Проект не найден");
    else check(Object.hasOwn(target, "id") && snapshot.entries.has(target.id), "Файл не найден");

    const rows = new Map();
    for (const [id, row] of snapshot.entries) {
      if (project ? inBranch(row.group, group) : id === target.id) rows.set(id, row);
    }
    const confirmed = new Set(ids);
    check(
      ids.length === rows.size && [...rows.keys()].every((id) => confirmed.has(id)),
      "Состав проекта изменился. Откройте меню заново.",
    );
    verifyRoot();
    verifyIndex();
    const branch = project ? [...snapshot.groups].filter((name) => inBranch(name, group)) : [];
    for (const row of rows.values()) verifyFile(row);
    const notes = JSON.parse(snapshot.raw).notes.filter((n) => !rows.has(n.id));
    prefs = JSON.parse(JSON.stringify(prefs));
    const groups = knownGroups(prefs, notes);
    if (project) check(!groups.has(group), "Удаляемая папка осталась в списке проектов");
    const obsolete = retiringDirectories(branch);
    for (const name of prefs.groups ?? []) directory(name, { optional: true });
    const raw = Buffer.from(JSON.stringify({ notes, prefs }));
    const entries = new Map(snapshot.entries);
    for (const id of rows.keys()) entries.delete(id);

    // Keep originals available for rollback until the new index has committed.
    const stage = fs.mkdtempSync(path.join(root, ".trash-"));
    const originalStage = stat(stage);
    const sameStage = () => sameDirectory(root, initial) && sameDirectory(stage, originalStage);
    const stagedIndex = path.join(stage, indexName);
    const name = project ? path.posix.basename(group) : rows.get(target.id).file;
    const item = path.join(stage, name);
    const retired = [];
    let rollbackError;
    removing = true;
    try {
      fs.writeFileSync(stagedIndex, raw, { flag: "wx", mode: 0o600, flush: true });
      if (!permanent) {
        // Trash one item, even for a whole project. Send only indexed files,
        // leaving the live library intact until the OS accepts the request.
        const relative = (folder) => name + folder.slice(group.length);
        for (const folder of branch) directory(relative(folder), { stage });
        for (const row of rows.values()) {
          const dest = project ? path.join(directory(relative(row.group), { stage }), row.file) : item;
          fs.linkSync(location(row), dest);
          verifyFile(row, dest);
        }
        await trashItem(item);
        verifyRoot();
        check(sameStage(), "Папка удаления изменилась");
        check(!stat(item), "Не удалось переместить в Корзину");
        for (const folder of branch) directory(folder, { optional: true });
      }
      verifyIndex();
      check(readBytes(stagedIndex)?.equals(raw), "Список заметок изменился во время удаления");
      for (const row of rows.values()) {
        verifyFile(row);
        const backup = path.join(stage, ".old-" + retired.length);
        fs.renameSync(location(row), backup);
        retired.push({ row, backup });
        verifyFile(row, backup);
      }
      verifyIndex();
      fs.renameSync(stagedIndex, index);
      snapshot = { raw, entries, groups, prefs };
    } catch (error) {
      for (const { row, backup } of retired) {
        try {
          // Don't overwrite a new file a different editor created in the meantime.
          fs.linkSync(backup, location(row));
        } catch (failure) {
          rollbackError ??= failure;
        }
      }
      if (rollbackError)
        throw new Error("Не удалось вернуть часть файлов. Резервные копии в " + stage, { cause: error });
      throw error;
    } finally {
      removing = false;
      if (!rollbackError && sameStage()) fs.rmSync(stage, { recursive: true, force: true });
    }
    prune(obsolete, groups);
  }
  return { load, save: (data) => commit(data, "save"), patch: (data) => commit(data, "patch"), remove };
}
module.exports = { createVault };
